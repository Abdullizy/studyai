"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2 } from "lucide-react";
import { closeExam, openExam, setClosingTime } from "@/app/teacher/exams/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Entry = { id: string; name: string; status: string; leave_count: number; refresh_count: number };
const label: Record<string, { text: string; variant: "secondary" | "default" | "warning" | "success" | "destructive" }> = {
  pending: { text: "Has the link", variant: "secondary" },
  started: { text: "Writing now", variant: "default" },
  submitted: { text: "Submitted", variant: "success" },
  closed: { text: "Closed (rule broken)", variant: "destructive" },
  failed: { text: "Link expired", variant: "warning" },
};

export function ShareManager({ examId, shareCode, status, questions, perStudent, closesAt }: { examId: string; shareCode: string; status: "draft" | "published" | "closed"; questions: number; perStudent: number | null; closesAt: string | null }) {
  const router = useRouter();
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);

  const [closeAt, setCloseAt] = useState("");
  const [closeMsg, setCloseMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    setOrigin(window.location.origin);
    if (closesAt) {
      const d = new Date(closesAt);
      const pad = (n: number) => String(n).padStart(2, "0");
      setCloseAt(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
    }
  }, [closesAt]);

  async function saveClosing(clear: boolean) {
    setBusy(true);
    setCloseMsg(null);
    const res = await setClosingTime(examId, clear || !closeAt ? null : new Date(closeAt).toISOString());
    setBusy(false);
    if (res.error) return setCloseMsg({ ok: false, text: res.error });
    if (clear) setCloseAt("");
    setCloseMsg({ ok: true, text: clear ? "Closing time removed." : "Saved." });
    router.refresh();
  }
  const url = `${origin}/e/${shareCode}`;

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/exams/${examId}/entries`, { cache: "no-store" });
      if (r.ok) setEntries(((await r.json()) as { entries: Entry[] }).entries);
    } catch {
      /* try again on the next tick */
    }
  }, [examId]);

  useEffect(() => {
    if (status === "draft") return;
    void load();
    const id = setInterval(load, 6000);
    return () => clearInterval(id);
  }, [load, status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the link is shown on screen to copy by hand */
    }
  }

  async function change(action: "open" | "close") {
    setBusy(true);
    setError(null);
    try {
      const res = action === "open" ? await openExam(examId) : await closeExam(examId);
      if (res.error) return setError(res.error);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>General link</CardTitle>
          <CardDescription>
            {status === "draft"
              ? "Open the exam first. Then send one link to every student. Each student logs in with their serial number and password and gets their own unique link and code."
              : "Send this one link to every student (WhatsApp, class group, anywhere)."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm">
            Each student gets <span className="font-semibold">{perStudent ?? questions}</span> of your <span className="font-semibold">{questions}</span> questions, picked at random and fixed for them.
          </p>
          {status !== "draft" && (
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-lg bg-muted px-3 py-2.5 text-sm">{url}</code>
              <Button variant="outline" onClick={copy}>
                {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          )}
          {status === "draft" && (
            <Button size="lg" onClick={() => change("open")} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Open the exam to students
            </Button>
          )}
          {status === "published" && (
            <Button variant="outline" onClick={() => change("close")} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Close the exam (no new students)
            </Button>
          )}
          {status === "closed" && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-warning">This exam is closed. Nobody new can start.</p>
              <Button size="lg" onClick={() => change("open")} disabled={busy}>
                {busy && <Loader2 className="animate-spin" />} Reopen the exam
              </Button>
              <p className="text-xs text-muted-foreground">Reopening makes a new general link and the old link stops working. Students who already finished stay finished.</p>
            </div>
          )}
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Closing time</CardTitle>
          <CardDescription>
            Optional. After this time nobody can start the exam, and anyone still writing is submitted automatically with the answers they have. A student who starts late only gets the time that is left.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="closes-at">Closes at (your local time)</Label>
            <Input id="closes-at" type="datetime-local" value={closeAt} onChange={(e) => setCloseAt(e.target.value)} className="max-w-xs" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => saveClosing(false)} disabled={busy || !closeAt}>
              {busy && <Loader2 className="animate-spin" />} Save closing time
            </Button>
            {closesAt && (
              <Button variant="ghost" onClick={() => saveClosing(true)} disabled={busy}>
                Remove it
              </Button>
            )}
          </div>
          {closeMsg && <p role={closeMsg.ok ? "status" : "alert"} className={closeMsg.ok ? "text-sm font-medium text-success" : "text-sm font-medium text-destructive"}>{closeMsg.text}</p>}
        </CardContent>
      </Card>

      {status !== "draft" && (
        <Card>
          <CardHeader>
            <CardTitle>Who has taken it ({entries.length})</CardTitle>
            <CardDescription>Updates by itself. Open the results page after the exam to see scores and ranks.</CardDescription>
          </CardHeader>
          <CardContent>
            {entries.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nobody yet.</p>
            ) : (
              <ul className="divide-y">
                {entries.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="font-semibold">{e.name}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      {e.leave_count > 0 && <Badge variant="destructive">Left page {e.leave_count}x</Badge>}
                      {e.refresh_count > 0 && <Badge variant="warning">Refreshed {e.refresh_count}x</Badge>}
                      <Badge variant={label[e.status]?.variant ?? "secondary"}>{label[e.status]?.text ?? e.status}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
