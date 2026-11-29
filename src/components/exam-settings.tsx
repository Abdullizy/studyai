"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { updateSettings } from "@/app/teacher/exams/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ExamSettings({ examId, title, subject, minutes, perStudent, pool, locked }: { examId: string; title: string; subject: string; minutes: number; perStudent: number | null; pool: number; locked: boolean }) {
  const router = useRouter();
  const [t, setT] = useState(title);
  const [sub, setSub] = useState(subject);
  const [m, setM] = useState(String(minutes));
  const [per, setPer] = useState(perStudent ? String(perStudent) : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const perChanged = (per.trim() === "" ? null : Number(per)) !== perStudent;
  const changed = (!locked && (t.trim() !== title || sub.trim() !== subject || Number(m) !== minutes)) || perChanged;

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await updateSettings(examId, { title: t, subject: sub, time_limit_minutes: Number(m), questions_per_student: per.trim() === "" ? null : Number(per) });
    setBusy(false);
    if (res.error) return setMsg({ ok: false, text: res.error });
    setMsg({ ok: true, text: "Saved." });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="exam-title">Exam title</Label>
        <Input id="exam-title" value={t} onChange={(e) => setT(e.target.value)} disabled={locked} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="exam-subject">Subject (shown to students)</Label>
        <Input id="exam-subject" value={sub} onChange={(e) => setSub(e.target.value)} disabled={locked} placeholder="e.g. Biology" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="exam-minutes">Time limit (minutes)</Label>
        <Input id="exam-minutes" type="number" min={1} max={600} value={m} onChange={(e) => setM(e.target.value)} disabled={locked} />
      </div>
      {locked && (
        <p className="text-xs text-muted-foreground">
          Title, subject and time limit can&apos;t be changed once the exam is open - changing the time limit would
          shift the clock for anyone already in it. Questions per student is different, and can still be changed
          below.
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="exam-per">Questions per student</Label>
        <Input id="exam-per" type="number" min={1} max={pool} value={per} onChange={(e) => setPer(e.target.value)} placeholder={`All ${pool}`} />
        <p className="text-xs text-muted-foreground">
          You have {pool} questions. Each student gets this many, picked at random and fixed for them. Empty means
          everyone gets all {pool}. Safe to change any time - it only affects students who haven&apos;t started yet.
        </p>
      </div>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-sm font-medium text-success" : "text-sm font-medium text-destructive"}>
          {msg.text}
        </p>
      )}
      <Button variant="outline" className="w-full" onClick={save} disabled={!changed || busy}>
        {busy && <Loader2 className="animate-spin" />} Save settings
      </Button>
    </div>
  );
}
