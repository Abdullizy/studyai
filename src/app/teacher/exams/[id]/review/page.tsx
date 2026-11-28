import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ExamSettings } from "@/components/exam-settings";
import { PageHeading } from "@/components/page-heading";
import { QuestionReviewCard } from "@/components/question-review-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Question, QuestionType } from "@/lib/mock-data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  type: QuestionType;
  text: string;
  options: string[] | null;
  correct_answer: string | null;
  marking_guide: string | null;
  marks: number;
};

export default async function ReviewPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: exam } = await supabase.from("exams").select("id, title, subject, time_limit_minutes, status, questions_per_student").eq("id", params.id).maybeSingle();
  if (!exam) notFound();

  const { data } = await supabase
    .from("questions")
    .select("id, type, text, options, correct_answer, marking_guide, marks")
    .eq("exam_id", params.id)
    .order("position");

  const questions: Question[] = ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    type: r.type,
    text: r.text,
    options: r.options ?? undefined,
    answer: r.correct_answer ?? "",
    guide: r.marking_guide ?? undefined,
    marks: r.marks,
  }));
  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  const locked = exam.status !== "draft";

  return (
    <>
      <Link href="/teacher" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to my exams
      </Link>
      <PageHeading title={exam.title} description="Check the questions the AI wrote from your notes. Edit, replace or delete any of them." />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {questions.length === 0 && (
            <Card>
              <CardContent className="p-6 text-muted-foreground">This exam has no questions left. Create a new exam to generate more.</CardContent>
            </Card>
          )}
          {questions.map((q, i) => (
            <QuestionReviewCard
              key={`${q.id}:${q.text}:${q.answer}:${q.marks}`}
              examId={exam.id}
              q={q}
              index={i}
              locked={locked}
            />
          ))}
        </div>
        <Card className="lg:sticky lg:top-6">
          <CardHeader>
            <CardTitle>Exam summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm">
              <span className="font-semibold">{questions.length}</span> questions, <span className="font-semibold">{totalMarks}</span> marks in total
            </p>
            <ExamSettings key={`${exam.title}:${exam.subject ?? ""}:${exam.time_limit_minutes}:${exam.questions_per_student ?? ""}:${questions.length}`} examId={exam.id} title={exam.title} subject={exam.subject ?? ""} minutes={exam.time_limit_minutes} perStudent={exam.questions_per_student ?? null} pool={questions.length} locked={locked} />
            <Button asChild size="lg" className="w-full">
              <Link href={`/teacher/exams/${exam.id}/share`}>
                Next: share the exam <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
