import { redirect } from "next/navigation";
import { ExamRunner } from "@/components/exam-runner";
import type { ExamQuestion } from "@/components/answer-area";
import { deadlineMs, hasAccess, loadEntry, MAX_REFRESHES, registerLoad, settleEntry } from "@/lib/entry";
import { createAdminClient } from "@/lib/supabase/admin";
import type { QuestionType } from "@/lib/mock-data";

export const dynamic = "force-dynamic";

type Q = { type: QuestionType; text: string; options: string[] | null; marks: number };
type Row = { question_id: string; position: number; option_order: number[] | null; answer_text: string | null; questions: Q | Q[] | null };

export default async function ExamPage({ params }: { params: { token: string } }) {
  const token = params.token;
  if (!hasAccess(token)) redirect(`/x/${token}`);
  const found = await loadEntry(token);
  if (!found) redirect(`/x/${token}`);
  const entry = await settleEntry(found.entry, found.exam);
  if (entry.status !== "started") redirect(`/x/${token}/done`);

  const notice = await registerLoad(entry);
  if (notice.closed) redirect(`/x/${token}/done`);

  const admin = createAdminClient();
  const { data } = await admin.from("entry_questions").select("question_id, position, option_order, answer_text, questions(type, text, options, marks)").eq("entry_id", entry.id).order("position");
  const rows = (data ?? []) as unknown as Row[];
  const questions: ExamQuestion[] = rows.map((r) => {
    const q = (Array.isArray(r.questions) ? r.questions[0] : r.questions) as Q;
    const opts = q.options ?? null;
    const order = r.option_order;
    const options = opts && order && order.length === opts.length ? order.map((i) => opts[i]) : opts;
    return { id: r.question_id, type: q.type, text: q.text, options, marks: q.marks };
  });
  const initialAnswers: Record<string, string> = {};
  for (const r of rows) if (r.answer_text) initialAnswers[r.question_id] = r.answer_text;

  const startIndex = notice.refreshed ? Math.max(0, (notice.from ?? 1) - 1) : Math.min(entry.current_index, Math.max(0, questions.length - 1));

  return (
    <ExamRunner
      token={token}
      title={found.exam.title}
      questions={questions}
      initialAnswers={initialAnswers}
      initialIndex={startIndex}
      deadlineMs={deadlineMs(entry, found.exam)}
      serverNowMs={Date.now()}
      initialLeaves={entry.leave_count}
      refreshNotice={notice.refreshed ? { from: notice.from ?? 1, used: notice.refreshes } : null}
      maxRefreshes={MAX_REFRESHES}
    />
  );
}
