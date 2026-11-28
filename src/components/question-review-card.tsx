"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { setAiBusy } from "@/lib/ai-busy";
import { deleteQuestion, regenerateQuestion, updateQuestion } from "@/app/teacher/exams/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { questionTypeLabels, type Question } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

const letters = ["A", "B", "C", "D", "E"];

export function QuestionReviewCard({
  examId,
  q,
  index,
  locked,
}: {
  examId: string;
  q: Question;
  index: number;
  locked: boolean;
}) {
  const router = useRouter();
  const id = String(q.id);
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [busy, setBusy] = useState<null | "save" | "regen" | "delete">(null);
  const [error, setError] = useState<string | null>(null);

  const [marks, setMarks] = useState(String(q.marks));
  const [text, setText] = useState(q.text);
  const [options, setOptions] = useState<string[]>(() => {
    const base = q.options ?? [];
    return Array.from({ length: Math.max(4, base.length) }, (_, i) => base[i] ?? "");
  });
  const [correctIndex, setCorrectIndex] = useState(Math.max(0, (q.options ?? []).indexOf(q.answer)));
  const [tf, setTf] = useState(q.answer === "False" ? "False" : "True");
  const [correctText, setCorrectText] = useState(q.answer);
  const [guide, setGuide] = useState(q.guide ?? "");

  async function save() {
    setError(null);
    const t = text.trim();
    if (!t) return setError("The question cannot be empty.");
    const patch: Parameters<typeof updateQuestion>[2] = { text: t };

    if (q.type === "mcq") {
      const trimmed = options.map((o) => o.trim());
      const filled = trimmed.filter(Boolean);
      if (filled.length < 2) return setError("Add at least two options.");
      if (!trimmed[correctIndex]) return setError("Pick which option is correct.");
      patch.options = filled;
      patch.correct_answer = trimmed[correctIndex];
    } else if (q.type === "truefalse") {
      patch.correct_answer = tf;
    } else if (q.type === "short" || q.type === "fill") {
      if (!correctText.trim()) return setError("Add the correct answer.");
      patch.correct_answer = correctText.trim();
    } else {
      patch.marking_guide = guide.trim();
    }

    setBusy("save");
    const res = await updateQuestion(examId, id, patch);
    setBusy(null);
    if (res.error) return setError(res.error);
    setMode("view");
    router.refresh();
  }

  async function saveMarks() {
    const n = Number(marks);
    if (!Number.isFinite(n) || marks.trim() === "") {
      setMarks(String(q.marks));
      return;
    }
    if (n === q.marks) return;
    setError(null);
    const res = await updateQuestion(examId, id, { marks: n });
    if (res.error) setError(res.error);
    else router.refresh();
  }

  async function regenerate() {
    setError(null);
    setBusy("regen");
    setAiBusy(true);
    const res = await regenerateQuestion(examId, id);
    setAiBusy(false);
    setBusy(null);
    if (res.error) return setError(res.error);
    router.refresh();
  }

  async function remove() {
    setError(null);
    setBusy("delete");
    const res = await deleteQuestion(examId, id);
    setBusy(null);
    if (res.error) {
      setMode("view");
      return setError(res.error);
    }
    router.refresh();
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Badge>{questionTypeLabels[q.type]}</Badge>
          <div className="ml-auto flex items-center gap-2">
            <Label htmlFor={`marks-${id}`} className="text-muted-foreground">
              Marks
            </Label>
            <Input
              id={`marks-${id}`}
              type="number"
              min={0}
              value={marks}
              disabled={locked}
              onChange={(e) => setMarks(e.target.value)}
              onBlur={saveMarks}
              className="w-20"
            />
          </div>
        </div>

        {mode === "edit" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`text-${id}`}>Question</Label>
              <Textarea id={`text-${id}`} value={text} onChange={(e) => setText(e.target.value)} rows={3} />
            </div>

            {q.type === "mcq" && (
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold">Options (select the correct one)</legend>
                {options.map((o, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <input
                      type="radio"
                      name={`correct-${id}`}
                      checked={correctIndex === i}
                      onChange={() => setCorrectIndex(i)}
                      className="h-5 w-5 accent-[hsl(var(--primary))]"
                      aria-label={`Option ${letters[i]} is correct`}
                    />
                    <span className="w-5 font-semibold text-muted-foreground">{letters[i]}.</span>
                    <Input
                      value={o}
                      onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))}
                      aria-label={`Option ${letters[i]}`}
                    />
                  </div>
                ))}
              </fieldset>
            )}

            {q.type === "truefalse" && (
              <fieldset className="flex gap-3">
                <legend className="mb-2 text-sm font-semibold">Correct answer</legend>
                {["True", "False"].map((v) => (
                  <label key={v} className={cn("flex min-w-[120px] flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm", tf === v && "border-success bg-success/10")}>
                    <input type="radio" name={`tf-${id}`} checked={tf === v} onChange={() => setTf(v)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                    {v}
                  </label>
                ))}
              </fieldset>
            )}

            {(q.type === "short" || q.type === "fill") && (
              <div className="space-y-2">
                <Label htmlFor={`ans-${id}`}>Correct answer</Label>
                <Input id={`ans-${id}`} value={correctText} onChange={(e) => setCorrectText(e.target.value)} />
              </div>
            )}

            {q.type === "theory" && (
              <div className="space-y-2">
                <Label htmlFor={`guide-${id}`}>AI marking guide</Label>
                <Textarea id={`guide-${id}`} value={guide} onChange={(e) => setGuide(e.target.value)} rows={4} />
              </div>
            )}
          </div>
        ) : (
          <>
            <p className="text-base font-semibold leading-snug">
              {index + 1}. {q.text}
            </p>

            {(q.type === "mcq" || q.type === "truefalse") && (
              <ul className={cn("gap-2", q.type === "truefalse" ? "flex flex-wrap" : "grid sm:grid-cols-2")}>
                {q.options?.map((o, i) => {
                  const correct = o === q.answer;
                  return (
                    <li
                      key={o + i}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-sm",
                        q.type === "truefalse" && "min-w-[120px] flex-1",
                        correct && "border-success bg-success/10"
                      )}
                    >
                      <span>
                        {q.type === "mcq" && <span className="mr-2 font-semibold text-muted-foreground">{letters[i]}.</span>}
                        {o}
                      </span>
                      {correct && <span className="text-xs font-bold text-success">Correct</span>}
                    </li>
                  );
                })}
              </ul>
            )}

            {(q.type === "short" || q.type === "fill") && (
              <div className="rounded-lg bg-muted px-3.5 py-2.5 text-sm">
                <span className="font-semibold">Correct answer: </span>
                {q.answer}
              </div>
            )}

            {q.type === "theory" && (
              <div className="rounded-lg bg-muted px-3.5 py-3 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">AI marking guide: </span>
                {q.guide}
              </div>
            )}
          </>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        {locked ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock className="h-4 w-4" /> Locked because the exam has been opened.
          </p>
        ) : mode === "edit" ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={save} disabled={busy !== null}>
              {busy === "save" && <Loader2 className="animate-spin" />} Save changes
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setMode("view"); setError(null); router.refresh(); }} disabled={busy !== null}>
              Cancel
            </Button>
          </div>
        ) : mode === "delete" ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">Delete this question?</span>
            <Button size="sm" variant="destructive" onClick={remove} disabled={busy !== null}>
              {busy === "delete" && <Loader2 className="animate-spin" />} Yes, delete
            </Button>
            <Button size="sm" variant="outline" onClick={() => setMode("view")} disabled={busy !== null}>
              Keep it
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => { setError(null); setMode("edit"); }} disabled={busy !== null}>
              <Pencil /> Edit
            </Button>
            <Button variant="outline" size="sm" onClick={regenerate} disabled={busy !== null}>
              {busy === "regen" ? <Loader2 className="animate-spin" /> : <RefreshCw />} {busy === "regen" ? "Writing a new one..." : "Regenerate"}
            </Button>
            <Button variant="outline" size="sm" className="border-destructive/30 text-destructive hover:bg-destructive/10" onClick={() => { setError(null); setMode("delete"); }} disabled={busy !== null}>
              <Trash2 /> Delete
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
