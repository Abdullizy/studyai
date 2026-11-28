import { redirect } from "next/navigation";
import { LogOut, ClipboardList } from "lucide-react";
import { logoutStudent } from "@/app/student/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentStudent } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const student = await currentStudent().catch(() => null);
  if (!student) redirect("/");

  type E = { id: string; status: string; score: number | null; max_score: number | null; created_at: string; exams: { title: string; subject: string | null; results_released: boolean } | { title: string; subject: string | null; results_released: boolean }[] | null };
  const { data } = await createAdminClient().from("entries").select("id, status, score, max_score, created_at, exams(title, subject, results_released)").eq("account_id", student.id).order("created_at", { ascending: false });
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
