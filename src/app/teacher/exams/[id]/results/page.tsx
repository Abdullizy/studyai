import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Trophy, Users } from "lucide-react";
import { GiveRetryButton } from "@/components/give-retry-button";
import { PageHeading } from "@/components/page-heading";
import { ReleaseButton } from "@/components/release-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { settleExam } from "@/lib/entry";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  status: string;
  close_reason: string | null;
  score: number | null;
  max_score: number | null;
  leave_count: number;
  refresh_count: number;
  student_accounts: { full_name: string } | { full_name: string }[] | null;
};

const pct = (r: { score: number | null; max_score: number | null }) => (r.max_score ? (Number(r.score ?? 0) / Number(r.max_score)) * 100 : 0);

export default async function ResultsPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: exam } = await supabase.from("exams").select("id, title, results_released").eq("id", params.id).maybeSingle();
  if (!exam) notFound();

  await settleExam(params.id); // time-outs and unmarked entries
  const admin = createAdminClient();
  const { data } = await admin
    .from("entries")
    .select("id, status, close_reason, score, max_score, leave_count, refresh_count, student_accounts(full_name)")
    .eq("exam_id", params.id);
  const rows = ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, name: (Array.isArray(r.student_accounts) ? r.student_accounts[0] : r.student_accounts)?.full_name ?? "Unknown" }));

  const finished = rows.filter((r) => r.status === "submitted" || r.status === "closed").sort((a, b) => pct(b) - pct(a));
  const others = rows.filter((r) => r.status !== "submitted" && r.status !== "closed");
  const ranked = [...finished, ...others];
  const rankOf = new Map<string, number>();
  finished.forEach((r, i) => rankOf.set(r.id, i > 0 && pct(finished[i - 1]) === pct(r) ? rankOf.get(finished[i - 1].id)! : i + 1));

  const ids = rows.map((r) => r.id);
  const toCheck = new Map<string, number>();
  if (ids.length > 0) {
    const { data: flagged } = await admin.from("entry_questions").select("entry_id").in("entry_id", ids).eq("needs_review", true);
    for (const f of flagged ?? []) toCheck.set(f.entry_id as string, (toCheck.get(f.entry_id as string) ?? 0) + 1);
  }
  const avg = finished.length ? finished.reduce((a, r) => a + pct(r), 0) / finished.length : null;
  const waiting = [...toCheck.values()].reduce((a, b) => a + b, 0);
  const top = finished.slice(0, 3).filter((r) => r.max_score);

  return (
    <>
      <Link href="/teacher" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to my exams
      </Link>
      <PageHeading
        title={exam.title}
        description="Multiple choice, true/false, short and fill-in answers are marked for you. Theory answers wait for you (the AI can suggest marks). Students get different questions, so compare by percent."
        action={
          <Button asChild variant="outline">
            <Link href={`/teacher/exams/${exam.id}/share`}>Share link</Link>
          </Button>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        {rows.length === 0 ? (
          <Card className="overflow-hidden">
            <CardContent className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <Users className="h-9 w-9 text-primary" />
              <p className="font-semibold">Nobody has taken this exam yet</p>
              <Button asChild variant="outline">
                <Link href={`/teacher/exams/${exam.id}/share`}>Get the link to send</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div>
            <div className="space-y-3 md:hidden">
              {ranked.map((r) => {
                const done = r.status === "submitted" || r.status === "closed";
                const check = toCheck.get(r.id) ?? 0;
                return (
                  <Card key={r.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {done && <span className="mr-1.5 tabular-nums text-muted-foreground">#{rankOf.get(r.id)}</span>}
                          {r.name}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {r.status === "started" && <Badge variant="warning">Writing</Badge>}
                          {r.status === "pending" && <Badge variant="secondary">Has link, not started</Badge>}
                          {r.status === "failed" && <Badge variant="warning">Link expired</Badge>}
                          {r.status === "closed" && <Badge variant="destructive">Closed early</Badge>}
                          {r.leave_count > 0 && <Badge variant="destructive">Left page {r.leave_count}x</Badge>}
                          {r.refresh_count > 0 && <Badge variant="warning">Refreshed {r.refresh_count}x</Badge>}
                          {check > 0 && <Badge variant="warning">{check} to check</Badge>}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-bold tabular-nums">
                        {done ? (
                          <>
                            {r.score ?? 0} / {r.max_score ?? 0}
                            <p className="text-sm font-medium text-muted-foreground">{Math.round(pct(r))}%</p>
                          </>
                        ) : (
                          <span className="text-sm font-medium text-muted-foreground">None yet</span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <GiveRetryButton examId={exam.id} entryId={r.id} name={r.name} />
                      {done && (
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/teacher/exams/${exam.id}/results/${r.id}`}>View answers</Link>
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
            <Card className="hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead className="w-40" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {ranked.map((r) => {
                  const done = r.status === "submitted" || r.status === "closed";
                  const check = toCheck.get(r.id) ?? 0;
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-bold tabular-nums">{done ? rankOf.get(r.id) : "-"}</TableCell>
                      <TableCell>
                        <p className="font-semibold">{r.name}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {r.status === "started" && <Badge variant="warning">Writing</Badge>}
                          {r.status === "pending" && <Badge variant="secondary">Has link, not started</Badge>}
                          {r.status === "failed" && <Badge variant="warning">Link expired</Badge>}
                          {r.status === "closed" && <Badge variant="destructive">Closed early</Badge>}
                          {r.leave_count > 0 && <Badge variant="destructive">Left page {r.leave_count}x</Badge>}
                          {r.refresh_count > 0 && <Badge variant="warning">Refreshed {r.refresh_count}x</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="font-bold tabular-nums">
                        {done ? (
                          <>
                            {r.score ?? 0} / {r.max_score ?? 0}
                            <span className="ml-2 text-sm font-medium text-muted-foreground">{Math.round(pct(r))}%</span>
                            {check > 0 && <Badge variant="warning" className="ml-2">{check} to check</Badge>}
                          </>
                        ) : (
                          <span className="font-medium text-muted-foreground">None yet</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-2">
                          <GiveRetryButton examId={exam.id} entryId={r.id} name={r.name} />
                          {done && (
                            <Link href={`/teacher/exams/${exam.id}/results/${r.id}`} aria-label={`Open ${r.name}'s answers`} className="text-primary">
                              <ChevronRight className="h-5 w-5" />
                            </Link>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </Card>
          </div>
        )}

        <div className="space-y-6 lg:sticky lg:top-6">
          {top.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Trophy className="h-5 w-5 text-primary" /> Outstanding</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {top.map((r, i) => (
                  <p key={r.id} className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold">{i + 1}. {r.name}</span>
                    <span className="tabular-nums text-muted-foreground">{Math.round(pct(r))}%</span>
                  </p>
                ))}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="space-y-3 p-6">
              <div>
                <p className="text-sm font-semibold text-muted-foreground">Finished</p>
                <p className="text-2xl font-bold tabular-nums">{finished.length} of {rows.length} students</p>
              </div>
              {avg !== null && (
                <div>
                  <p className="text-sm font-semibold text-muted-foreground">Class average</p>
                  <p className="text-2xl font-bold tabular-nums">{avg.toFixed(0)}%</p>
                </div>
              )}
              {waiting > 0 && <p className="text-sm font-medium text-warning">{waiting} answer{waiting === 1 ? "" : "s"} waiting for you to check. Open a student to give marks.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Release to students</CardTitle>
              <CardDescription>Students cannot see their score until you release it. They see it in their exams list after logging in.</CardDescription>
            </CardHeader>
            <CardContent>
              <ReleaseButton examId={exam.id} released={exam.results_released as boolean} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
