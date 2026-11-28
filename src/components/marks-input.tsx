"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { setEntryMarks } from "@/app/teacher/exams/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function MarksInput({ examId, entryId, questionId, max, value }: { examId: string; entryId: string; questionId: string; max: number; value: number | null }) {
  const router = useRouter();
  const [v, setV] = useState(value === null ? "" : String(value));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(next: number) {
    setBusy(true);
    setMsg(null);
    const res = await setEntryMarks(examId, entryId, questionId, next);
    setBusy(false);
    if (res.error) return setMsg({ ok: false, text: res.error });
    setV(String(next));
    setMsg({ ok: true, text: "Saved" });
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="number" min={0} max={max} step="any" value={v} onChange={(e) => setV(e.target.value)} className="h-9 w-20" aria-label="Marks" />
      <span className="text-sm text-muted-foreground">/ {max}</span>
      <Button size="sm" variant="outline" onClick={() => save(Number(v))} disabled={busy || v.trim() === ""}>
        {busy && <Loader2 className="animate-spin" />} Save
      </Button>
      <Button size="sm" variant="ghost" onClick={() => save(max)} disabled={busy}>Full marks</Button>
      <Button size="sm" variant="ghost" onClick={() => save(0)} disabled={busy}>Zero</Button>
      {msg && <span role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-sm text-success" : "text-sm text-destructive"}>{msg.text}</span>}
    </div>
  );
}
