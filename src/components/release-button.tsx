"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { setResultsReleased } from "@/app/teacher/exams/actions";
import { Button } from "@/components/ui/button";

export function ReleaseButton({ examId, released }: { examId: string; released: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    const res = await setResultsReleased(examId, !released);
    setBusy(false);
    if (res.error) return setError(res.error);
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <Button size="lg" className="w-full" variant={released ? "outline" : "default"} onClick={toggle} disabled={busy}>
        {busy && <Loader2 className="animate-spin" />} {released ? "Hide results again" : "Release results"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">{released ? "Students can see their scores now." : "Students cannot see scores yet."}</p>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    </div>
  );
}
