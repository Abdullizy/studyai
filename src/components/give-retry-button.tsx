"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { giveRetry } from "@/app/teacher/exams/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";

export function GiveRetryButton({ examId, entryId, name }: { examId: string; entryId: string; name: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    const res = await giveRetry(examId, entryId);
    setBusy(false);
    if (res.error) return setError(res.error);
    setAsking(false);
    router.refresh();
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => { setError(null); setAsking(true); }} aria-label={`Give ${name} a retry`}>
        <RotateCcw /> Retry
      </Button>
      {asking && (
        <ConfirmDialog
          title={`Give ${name} a retry?`}
          text="Their answers and score are deleted, and the same serial number can take the exam again."
          confirmLabel="Yes, give retry"
          busy={busy}
          error={error}
          onConfirm={go}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
