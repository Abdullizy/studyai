import { redirect } from "next/navigation";
import { LogOut, ClipboardList } from "lucide-react";
import { logoutStudent } from "@/app/student/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentStudent } from "@/lib/student-auth";
import { settleEntry, type EntryRow, type ExamInfo } from "@/lib/entry";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const student = await currentStudent().catch(() => null);
  if (!student) redirect("/");

  type Exam = { title: string; subject: string | null; results_released: boolean; time_limit_minutes: number; closes_at: string | null };
  type E = { id: string; status: string; score: number | null; max_score: number | null; created_at: string; started_at: string | null; link_expires_at: string; exams: Exam | Exam[] | null };
  const cols = "id, status, score, max_score, created_at, started_at, link_expires_at, exams(title, subject, results_released, time_limit_minutes, closes_at)";
  const admin = createAdminClient();
  const { data: before } = await admin.from("entries").select(cols).eq("account_id", student.id).in("status", ["pending", "started"]);
  const unsettled = ((before ?? []) as unknown as E[]).map((e) => ({ ...e, exam: Array.isArray(e.exams) ? e.exams[0] : e.exams })).filter((e) => e.exam);
  // A "started" exam the student never came back to finish (closed tab, link lost) otherwise sits as
  // "In progress" here forever, even long after its clock ran out - nothing visits /x/[token] again to
  // settle it, and this page didn't either. Settle it the same way the teacher's results page already
  // does for everyone else's entries, so an exam that has genuinely ended shows up that way here too.
  await Promise.all(unsettled.map((e) => settleEntry(e as unknown as EntryRow, e.exam as unknown as ExamInfo)));
  // Re-read after settling (rather than patching the rows above in place) so a just-marked score shows
  // up immediately too - settleEntry's own return value doesn't carry the mark, only the new status.
  const { data } = await admin.from("entries").select(cols).eq("account_id", student.id).order("created_at", { ascending: false });
  const entries = ((data ?? []) as unknown as E[]).map((e) => ({ ...e, exam: Array.isArray(e.exams) ? e.exams[0] : e.exams })).filter((e) => e.exam);

  return (
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Logo href="/dashboard" />
          <form action={logoutStudent}>
            <Button type="submit" variant="outline" size="sm">
              <LogOut /> Log out
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <p className="text-sm text-muted-foreground">Welcome</p>
        <h1 className="text-3xl font-bold tracking-tight">{student.full_name}</h1>

        <h2 className="mt-10 text-lg font-semibold">My exams</h2>
        {entries.length === 0 ? (
          <Card className="mt-3">
            <CardContent className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <ClipboardList className="h-9 w-9 text-primary" />
              <p className="font-semibold">No exams yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                When your teacher sends you an exam link, open it and log in. Every exam you take will be listed here, and your score will appear after your teacher releases the results.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="mt-3 space-y-3">
            {entries.map((e) => {
              const released = Boolean(e.exam?.results_released);
              const done = e.status === "submitted" || e.status === "closed";
              const pct = e.max_score ? Math.round((Number(e.score ?? 0) / Number(e.max_score)) * 100) : 0;
              return (
                <Card key={e.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <p className="font-semibold">{e.exam?.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {e.exam?.subject ? `${e.exam.subject} · ` : ""}
                        {new Date(e.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                    </div>
                    <div className="text-right">
                      {done && released ? (
                        <p className="text-xl font-bold tabular-nums">
                          {e.score ?? 0} / {e.max_score ?? 0} <span className="text-sm font-medium text-muted-foreground">{pct}%</span>
                        </p>
                      ) : done ? (
                        <Badge variant="secondary">Waiting for results</Badge>
                      ) : e.status === "started" ? (
                        <Badge variant="warning">In progress</Badge>
                      ) : (
                        <Badge variant="warning">Link expired. Ask your teacher</Badge>
                      )}
                      {e.status === "closed" && released && <p className="mt-1 text-xs text-destructive">Exam was closed early</p>}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
