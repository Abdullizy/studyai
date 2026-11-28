"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { setEntryMarks, suggestTheoryMarks } from "@/app/teacher/exams/actions";
import { Button } from "@/components/ui/button";

export function TheoryAI({ examId, entryId, questionId, max, marks, feedback }: { examId: string; entryId: string; questionId: string; max: number; marks: number | null; feedback: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [s, setS] = useState<{ marks: number; feedback: string } | null>(marks !== null ? { marks, feedback: feedback ?? "" } : null);
  const [error, setError] = useState<string | null>(null);

  async function suggest() {
    setBusy(true);
    setError(null);
    const r = await suggestTheoryMarks(examId, entryId, questionId);
    setBusy(false);
    if (r.error) return setError(r.error);
    setS({ marks: r.marks ?? 0, feedback: r.feedback ?? "" });
  }
  async function accept() {
    if (!s) return;
    setBusy(true);
    const r = await setEntryMarks(examId, entryId, questionId, s.marks);
    setBusy(false);
    if (r.error) return setError(r.error);
    router.refresh();
  }

  return (
    <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
      {s ? (
        <>
          <p>
            <span className="font-semibold">AI suggests {s.marks} / {max}.</span> {s.feedback}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={accept} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Use {s.marks} marks</Button>
            <Button size="sm" variant="outline" onClick={suggest} disabled={busy}>Ask again</Button>
          </div>
        </>
      ) : (
        <Button size="sm" variant="outline" onClick={suggest} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Suggest marks with AI
        </Button>
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}
