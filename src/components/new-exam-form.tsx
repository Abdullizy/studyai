"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { setAiBusy } from "@/lib/ai-busy";
import { FileDropzone } from "@/components/file-dropzone";
import { initialPicker, pickerTotal, QuestionTypePicker, type PickerState } from "@/components/question-type-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function NewExamForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [fileText, setFileText] = useState("");
  const [pasted, setPasted] = useState("");
  const [picker, setPicker] = useState<PickerState>(initialPicker);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setAiBusy(busy || reading);
    return () => setAiBusy(false);
  }, [busy, reading]);

  const notes = [fileText, pasted].map((s) => s.trim()).filter(Boolean).join("\n\n");
  const total = pickerTotal(picker);

  async function generate() {
    setError(null);
    if (!title.trim()) return setError("Give your exam a title.");
    if (notes.length < 50) return setError("Upload a file or paste some notes first.");
    if (total === 0) return setError("Turn on at least one question type.");

    const counts = Object.fromEntries(Object.entries(picker).map(([id, v]) => [id, v.on ? v.count : 0]));
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort("timeout"), 280_000);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), subject: subject.trim(), notes, counts }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        setBusy(false);
        return;
      }
      router.push(`/teacher/exams/${data.examId}/review`);
    } catch (e) {
      const timedOut = controller.signal.reason === "timeout";
      setError(
        controller.signal.aborted
          ? timedOut
            ? "That took too long. Try fewer questions or a shorter file."
            : "Cancelled."
          : "Could not reach the server. Check your connection and try again."
      );
      setBusy(false);
    } finally {
      clearTimeout(timer);
    }
  }

  function cancel() {
    abortRef.current?.abort("cancelled");
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.5fr]">
      <Card>
        <CardHeader>
          <CardTitle>1. Upload your material</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <FileDropzone onText={setFileText} onBusyChange={setReading} pasted={pasted} onPastedChange={setPasted} />
          <div className="space-y-2">
            <Label htmlFor="title">Exam title</Label>
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Term 1 biology test" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="subject">Subject (shown to students)</Label>
            <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Biology" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Choose question types</CardTitle>
          <CardDescription>Switch a type on, then set how many questions you want. Ask for a few extra so you can drop weak ones.</CardDescription>
        </CardHeader>
        <CardContent>
          <QuestionTypePicker value={picker} onChange={setPicker} />

          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
            <div>
              <p className="text-sm font-semibold text-muted-foreground">Total to generate</p>
              <p className="text-3xl font-bold tabular-nums">{total} questions</p>
            </div>
            <Button size="lg" onClick={generate} disabled={busy || reading}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {busy ? "Writing questions..." : reading ? "Reading file..." : "Generate questions"}
            </Button>
          </div>
          {busy && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>This usually takes under a minute. Please keep this page open.</span>
              <Button type="button" variant="outline" size="sm" onClick={cancel}>
                Cancel
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
