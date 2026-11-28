"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteExam } from "@/app/teacher/exams/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";

export function DeleteExamButton({ examId, title, hasStudents }: { examId: string; title: string; hasStudents: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await deleteExam(examId);
    setBusy(false);
    if (res.error) return setError(res.error);
    setAsking(false);
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" size="sm" className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { setError(null); setAsking(true); }} aria-label={`Delete ${title}`}>
        <Trash2 /> Delete
      </Button>
      {asking && (
        <ConfirmDialog
          danger
          title={`Delete "${title}"?`}
          text={`Its questions${hasStudents ? ", student entries, answers and scores" : ""} are removed for good. This cannot be undone.`}
          confirmLabel="Yes, delete"
          busy={busy}
          error={error}
          onConfirm={remove}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
