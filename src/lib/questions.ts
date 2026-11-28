import type { GeneratedQuestion } from "@/lib/gemini";
import type { QuestionType } from "@/lib/mock-data";

export const QUESTION_TYPES: QuestionType[] = ["mcq", "truefalse", "short", "fill", "theory"];

/** Checks one question from Gemini and turns it into a database row. Returns null if unusable. */
export function cleanQuestion(q: GeneratedQuestion) {
  if (!QUESTION_TYPES.includes(q.type) || typeof q.text !== "string" || !q.text.trim()) return null;
  let options: string[] | null = null;
  if (q.type === "mcq") {
    options = (q.options ?? []).map(String).filter(Boolean).slice(0, 5);
    if (options.length < 2) return null;
  }
  if (q.type === "truefalse") options = ["True", "False"];
  return {
    type: q.type,
    text: q.text.trim(),
    options,
    correct_answer: q.type === "theory" ? null : String(q.correct_answer ?? "").trim() || null,
    marking_guide: q.type === "theory" ? String(q.marking_guide ?? "").trim() || null : null,
    marks: Number.isFinite(q.marks) && (q.marks as number) >= 0 ? Math.round(q.marks as number) : 1,
  };
}
