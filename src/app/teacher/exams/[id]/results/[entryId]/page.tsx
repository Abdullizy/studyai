import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MarksInput } from "@/components/marks-input";
import { PageHeading } from "@/components/page-heading";
import { TheoryAI } from "@/components/theory-ai";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Q = { type: string; text: string; correct_answer: string | null; marking_guide: string | null; marks: number };
type Row = { question_id: string; position: number; answer_text: string | null; awarded_marks: number | null; needs_review: boolean; ai_marks: number | null; ai_feedback: string | null; questions: Q | Q[] | null };

export default async function EntryDetail({ params }: { params: { id: string; entryId: string } }) {
  const supabase = createClient();
  const { data: exam } = await supabase.from("exams").select("id, title").eq("id", params.id).maybeSingle();
  if (!exam) notFound();
  const admin = createAdminClient();
  const { data: entry } = await admin
    .from("entries")
    .select("id, status, close_reason, score, max_score, leave_count, refresh_count, leave_log, student_accounts(full_name)")
    .eq("id", params.entryId)
    .eq("exam_id", params.id)
    .maybeSingle();
  if (!entry) notFound();
  const acc = entry.student_accounts as unknown as { full_name: string } | { full_name: string }[] | null;
  const name = (Array.isArray(acc) ? acc[0] : acc)?.full_name ?? "Student";

  const { data } = await admin
    .from("entry_questions")
    .select("question_id, position, answer_text, awarded_marks, needs_review, ai_marks, ai_feedback, questions(type, text, correct_answer, marking_guide, marks)")
    .eq("entry_id", params.entryId)
    .order("position");
  const rows = (data ?? []) as unknown as Row[];

  return (
    <>
      <Link href={`/teacher/exams/${exam.id}/results`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to results
      </Link>
      <PageHeading title={name} description={`${exam.title}. Score ${entry.score ?? 0} / ${entry.max_score ?? 0}.`} />
      <div className="mb-6 flex flex-wrap gap-2">
        {entry.status === "closed" && <Badge variant="destructive">Closed early: {entry.close_reason}</Badge>}
        {entry.leave_count > 0 && <Badge variant="destructive">Left page / broke a rule {entry.leave_count}x</Badge>}
        {entry.refresh_count > 0 && <Badge variant="warning">Refreshed {entry.refresh_count}x</Badge>}
      </div>
      <div className="max-w-3xl space-y-4">
        {rows.map((r, i) => {
          const q = (Array.isArray(r.questions) ? r.questions[0] : r.questions) as Q;
          const theory = q.type === "theory";
          const answer = (r.answer_text ?? "").trim();
          return (
            <Card key={r.question_id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-muted-foreground">Question {i + 1} ({q.marks} marks)</p>
                  {r.needs_review && <Badge variant="warning">Needs your check</Badge>}
                </div>
                <p className="font-semibold">{q.text}</p>
                <p className="text-sm">
                  <span className="font-semibold">Student answer: </span>
                  {answer ? <span className="whitespace-pre-wrap">{answer}</span> : <span className="text-muted-foreground">No answer</span>}
                </p>
                {!theory && q.correct_answer && (
                  <p className="text-sm">
                    <span className="font-semibold">Correct answer: </span>
                    {q.correct_answer}
                  </p>
                )}
                {theory && q.marking_guide && (
                  <p className="text-sm">
                    <span className="font-semibold">Your marking guide: </span>
                    {q.marking_guide}
                  </p>
                )}
                {theory && answer && <TheoryAI examId={exam.id} entryId={params.entryId} questionId={r.question_id} max={q.marks} marks={r.ai_marks} feedback={r.ai_feedback} />}
                <MarksInput examId={exam.id} entryId={params.entryId} questionId={r.question_id} max={q.marks} value={r.awarded_marks} />
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
