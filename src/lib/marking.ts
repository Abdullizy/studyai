// SERVER ONLY. Marks a submitted attempt by comparing answers with the teacher's correct answers.
// Each question is worth the marks the teacher set. Right = full marks, wrong = 0.
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

/** Lower case, no punctuation, no a/an/the, single spaces. */
export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9.\s-]/g, " ")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ") // keep decimal points only
    .replace(/\b(a|an|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sameNumber(a: string, b: string) {
  const x = Number(a.replace(/,/g, ""));
  const y = Number(b.replace(/,/g, ""));
  return a.trim() !== "" && b.trim() !== "" && Number.isFinite(x) && Number.isFinite(y) && x === y;
}

/** The teacher can write alternatives in the correct answer: "colour / color" or "Lagos; Abuja". */
export function isCorrect(student: string, correct: string) {
  const s = normalize(student);
  if (!s) return false;
  const options = correct.split(/\s*(?:\/|;|\bor\b)\s*/i).filter(Boolean);
  if (!options.includes(correct)) options.push(correct);
  return options.some((o) => {
    const n = normalize(o);
    return n !== "" && (n === s || sameNumber(n, s));
  });
}

type Joined = { type: string; correct_answer: string | null; marks: number };
type EQ = { question_id: string; answer_text: string | null; awarded_marks: number | null; questions: Joined | Joined[] | null };

export type MarkInput = { question_id: string; type: string; correct_answer: string | null; marks: number; answer_text: string | null };

/** Pure marking. Right = full marks, wrong = 0. Theory waits for the teacher. */
export function markRows(rows: MarkInput[]) {
  let score = 0;
  let max = 0;
  const out = rows.map((r) => {
    max += r.marks;
    const text = (r.answer_text ?? "").trim();
    if (r.type === "theory") return { question_id: r.question_id, awarded_marks: null as number | null, needs_review: text !== "" };
    const right = Boolean(r.correct_answer) && isCorrect(text, r.correct_answer as string);
    if (right) score += r.marks;
    // A wrong short/fill answer might be a spelling variant: flag it so the teacher can give the marks.
    const flag = !right && text !== "" && (r.type === "short" || r.type === "fill");
    return { question_id: r.question_id, awarded_marks: right ? r.marks : 0, needs_review: flag };
  });
  return { rows: out, score, max };
}

/** Marks one finished entry: saves marks per question and the totals on the entry. */
export async function markEntry(admin: Admin, entryId: string) {
  const { data } = await admin.from("entry_questions").select("question_id, answer_text, awarded_marks, questions(type, correct_answer, marks)").eq("entry_id", entryId);
  const inputs: MarkInput[] = ((data ?? []) as unknown as EQ[]).map((r) => {
    const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
    return { question_id: r.question_id, type: q?.type ?? "short", correct_answer: q?.correct_answer ?? null, marks: Number(q?.marks ?? 0), answer_text: r.answer_text };
  });
  const res = markRows(inputs);
  const failed = await Promise.all(
    res.rows.map(async (r) => {
      const { error } = await admin.from("entry_questions").update({ awarded_marks: r.awarded_marks, needs_review: r.needs_review }).eq("entry_id", entryId).eq("question_id", r.question_id);
      return Boolean(error);
    })
  );
  if (failed.some(Boolean)) return { error: "Could not save marks." };
  await admin.from("entries").update({ score: res.score, max_score: res.max }).eq("id", entryId);
  return { score: res.score, max: res.max };
}

/** Adds up the awarded marks again (after the teacher changes one). */
export async function recomputeEntryScore(admin: Admin, entryId: string) {
  const { data } = await admin.from("entry_questions").select("awarded_marks").eq("entry_id", entryId);
  const score = (data ?? []).reduce((sum, r) => sum + (Number(r.awarded_marks) || 0), 0);
  await admin.from("entries").update({ score }).eq("id", entryId);
  return score;
}
