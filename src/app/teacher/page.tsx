import Link from "next/link";
import { FilePlus2, Plus } from "lucide-react";
import { DeleteExamButton } from "@/components/delete-exam-button";
import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type ExamRow = {
  id: string;
  title: string;
  subject: string | null;
  time_limit_minutes: number;
  status: "draft" | "published" | "closed";
  results_released: boolean;
  questions: { count: number }[];
  entries: { count: number }[];
};

function statusOf(e: ExamRow): { label: string; variant: "secondary" | "default" | "warning" | "success" } {
  if (e.status === "draft") return { label: "Draft", variant: "secondary" };
  if (e.results_released) return { label: "Results released", variant: "success" };
  if (e.status === "published") return { label: "Open to students", variant: "default" };
  return { label: "Closed, results hidden", variant: "warning" };
}

export default async function TeacherDashboard() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("exams")
    .select("id, title, subject, time_limit_minutes, status, results_released, questions(count)")
    .order("created_at", { ascending: false });
  const exams = ((data ?? []) as unknown as ExamRow[]).map((e) => ({ ...e, entries: [{ count: 0 }] }));
  if (exams.length > 0) {
    // Entries are private (server only), so they are counted with the server key. Only this teacher's own exams are asked about.
    const { data: en } = await createAdminClient().from("entries").select("exam_id").in("exam_id", exams.map((e) => e.id));
    const counts = new Map<string, number>();
    for (const r of en ?? []) counts.set(r.exam_id as string, (counts.get(r.exam_id as string) ?? 0) + 1);
    for (const e of exams) e.entries = [{ count: counts.get(e.id) ?? 0 }];
  }
  if (error) console.error("My exams query failed:", error.message);

  return (
    <>
      <PageHeading
        title="My exams"
        description="Create an exam, send the link to your students, then release results when you are ready."
        action={
          exams.length > 0 && (
            <Button asChild size="lg">
              <Link href="/teacher/exams/new">
                <Plus /> New exam
              </Link>
            </Button>
          )
        }
      />

      {error ? (
        <Card className="px-6 py-10 text-center">
          <p className="font-semibold">Could not load your exams</p>
          <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
        </Card>
      ) : exams.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <FilePlus2 className="h-10 w-10 text-primary" />
          <div>
            <p className="text-lg font-semibold">No exams yet</p>
            <p className="mt-1 text-muted-foreground">Upload your class notes and the AI will write the questions.</p>
          </div>
          <Button asChild size="lg">
            <Link href="/teacher/exams/new">Create your first exam</Link>
          </Button>
        </Card>
      ) : (
        <>
        <div className="space-y-3 md:hidden">
          {exams.map((e) => {
            const s = statusOf(e);
            return (
              <Card key={e.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/teacher/exams/${e.id}/review`} className="font-semibold hover:text-primary hover:underline">{e.title}</Link>
                    {e.subject && <p className="text-sm text-muted-foreground">{e.subject}</p>}
                  </div>
                  <Badge variant={s.variant} className="shrink-0">{s.label}</Badge>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Questions</dt>
                    <dd className="font-semibold tabular-nums">{e.questions[0]?.count ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Time limit</dt>
                    <dd className="font-semibold tabular-nums">{e.time_limit_minutes} min</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Taken by</dt>
                    <dd className="font-semibold tabular-nums">{e.entries[0]?.count ?? 0}</dd>
                  </div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/teacher/exams/${e.id}/share`}>Share</Link>
                  </Button>
                  {e.status !== "draft" && (
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/teacher/exams/${e.id}/review`}>Questions</Link>
                    </Button>
                  )}
                  <Button asChild variant="outline" size="sm">
                    <Link href={e.status === "draft" ? `/teacher/exams/${e.id}/review` : `/teacher/exams/${e.id}/results`}>
                      {e.status === "draft" ? "Continue editing" : "View results"}
                    </Link>
                  </Button>
                  <DeleteExamButton examId={e.id} title={e.title} hasStudents={(e.entries[0]?.count ?? 0) > 0} />
                </div>
              </Card>
            );
          })}
        </div>
        <Card className="hidden overflow-hidden md:block">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Exam</TableHead>
                <TableHead>Questions</TableHead>
                <TableHead>Time limit</TableHead>
                <TableHead>Taken by</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exams.map((e) => {
                const s = statusOf(e);
                return (
                  <TableRow key={e.id}>
                    <TableCell>
                      <Link href={`/teacher/exams/${e.id}/review`} className="font-semibold hover:text-primary hover:underline">{e.title}</Link>
                      {e.subject && <p className="text-sm text-muted-foreground">{e.subject}</p>}
                    </TableCell>
                    <TableCell className="tabular-nums">{e.questions[0]?.count ?? 0}</TableCell>
                    <TableCell className="tabular-nums">{e.time_limit_minutes} min</TableCell>
                    <TableCell className="tabular-nums">{e.entries[0]?.count ?? 0}</TableCell>
                    <TableCell>
                      <Badge variant={s.variant}>{s.label}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap items-start justify-end gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/teacher/exams/${e.id}/share`}>Share</Link>
                        </Button>
                        {e.status !== "draft" && (
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/teacher/exams/${e.id}/review`}>Questions</Link>
                          </Button>
                        )}
                        <Button asChild variant="outline" size="sm">
                          <Link href={e.status === "draft" ? `/teacher/exams/${e.id}/review` : `/teacher/exams/${e.id}/results`}>
                            {e.status === "draft" ? "Continue editing" : "View results"}
                          </Link>
                        </Button>
                        <DeleteExamButton examId={e.id} title={e.title} hasStudents={(e.entries[0]?.count ?? 0) > 0} />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
        </>
      )}
    </>
  );
}
