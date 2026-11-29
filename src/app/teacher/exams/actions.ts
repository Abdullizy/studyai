"use server";
import { randomInt } from "crypto";
import { revalidatePath } from "next/cache";
import { askAIText, GeminiError, writeQuestions } from "@/lib/gemini";
import { cleanQuestion } from "@/lib/questions";
import { recomputeEntryScore } from "@/lib/marking";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { QuestionType } from "@/lib/mock-data";

type Result = { error?: string };

const SHARE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newShareCode() {
  let out = "";
  for (let i = 0; i < 8; i++) out += SHARE_ALPHABET[randomInt(SHARE_ALPHABET.length)];
  return out;
}

async function context() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

async function draftExam(c: NonNullable<Awaited<ReturnType<typeof context>>>, examId: string) {
  const { data } = await c.supabase.from("exams").select("id, status, source_text").eq("id", examId).maybeSingle();
  if (!data) return { error: "Exam not found." } as const;
  if (data.status !== "draft") return { error: "This exam has been opened, so its questions are locked." } as const;
  return { exam: data } as const;
}

function refresh(examId: string) {
  revalidatePath(`/teacher/exams/${examId}/review`);
  revalidatePath(`/teacher/exams/${examId}/share`);
  revalidatePath("/teacher");
}

// ---------------- questions ----------------
export async function updateQuestion(
  examId: string,
  questionId: string,
  patch: { text?: string; options?: string[] | null; correct_answer?: string | null; marking_guide?: string | null; marks?: number }
): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const d = await draftExam(c, examId);
  if ("error" in d) return { error: d.error };

  const update: Record<string, unknown> = {};
  if (patch.text !== undefined) {
    const t = patch.text.trim();
    if (!t) return { error: "The question cannot be empty." };
    update.text = t;
  }
  if (patch.options !== undefined) update.options = patch.options ? patch.options.map((o) => o.trim()).filter(Boolean) : null;
  if (patch.correct_answer !== undefined) update.correct_answer = patch.correct_answer?.trim() || null;
  if (patch.marking_guide !== undefined) update.marking_guide = patch.marking_guide?.trim() || null;
  if (patch.marks !== undefined) {
    if (!Number.isFinite(patch.marks)) return { error: "Marks must be a number." };
    update.marks = Math.max(0, Math.min(100, Math.round(patch.marks)));
  }

  const { error } = await c.supabase.from("questions").update(update).eq("id", questionId).eq("exam_id", examId);
  if (error) return { error: "Could not save that change." };
  refresh(examId);
  return {};
}

export async function deleteQuestion(examId: string, questionId: string): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const d = await draftExam(c, examId);
  if ("error" in d) return { error: d.error };
  const { error } = await c.supabase.from("questions").delete().eq("id", questionId).eq("exam_id", examId);
  if (error) return { error: "Could not delete the question." };
  refresh(examId);
  return {};
}

export async function regenerateQuestion(examId: string, questionId: string): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const d = await draftExam(c, examId);
  if ("error" in d) return { error: d.error };
  if (!d.exam.source_text) {
    return { error: "Regenerate needs your original notes, and this exam does not have them saved. Edit the question yourself instead." };
  }

  const { data: all } = await c.supabase.from("questions").select("id, type, text").eq("exam_id", examId);
  const current = (all ?? []).find((q) => q.id === questionId);
  if (!current) return { error: "Question not found." };

  try {
    const avoid = (all ?? []).map((q) => String(q.text).slice(0, 150)).slice(0, 80);
    const generated = await writeQuestions(d.exam.source_text, { [current.type as QuestionType]: 1 }, avoid);
    const row = generated.map(cleanQuestion).find((q) => q !== null);
    if (!row) return { error: "Gemini did not return a usable question. Try again." };

    const { error } = await c.supabase
      .from("questions")
      .update({ text: row.text, options: row.options, correct_answer: row.correct_answer, marking_guide: row.marking_guide })
      .eq("id", questionId)
      .eq("exam_id", examId);
    if (error) return { error: "Could not save the new question." };
  } catch (e) {
    if (e instanceof GeminiError) return { error: e.message };
    return { error: "Something went wrong while writing a new question." };
  }
  refresh(examId);
  return {};
}

// ---------------- exam settings ----------------
/** Title, subject and the time limit can only change while the exam is still a draft - changing the
 * time limit on a live exam would retroactively shift the deadline for anyone already mid-exam.
 * Questions per student is different: it only affects entries not yet created, so it's safe to change
 * at any time (including after opening, or when reopening for a new batch of students), and is always
 * allowed here regardless of status. */
export async function updateSettings(examId: string, input: { title: string; subject?: string; time_limit_minutes: number; questions_per_student: number | null }): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const { data: exam } = await c.supabase.from("exams").select("id, status").eq("id", examId).maybeSingle();
  if (!exam) return { error: "Exam not found." };
  const isDraft = exam.status === "draft";

  const title = input.title.trim();
  const minutes = Math.round(input.time_limit_minutes);
  if (isDraft) {
    if (!title) return { error: "The exam needs a title." };
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) return { error: "Time limit must be between 1 and 600 minutes." };
  }

  let per: number | null = null;
  if (input.questions_per_student !== null) {
    per = Math.round(input.questions_per_student);
    const { count } = await c.supabase.from("questions").select("id", { count: "exact", head: true }).eq("exam_id", examId);
    if (!Number.isFinite(per) || per < 1) return { error: "Questions per student must be 1 or more." };
    if (per > (count ?? 0)) return { error: `You only have ${count ?? 0} questions, so each student cannot get ${per}.` };
  }

  const update: Record<string, unknown> = { questions_per_student: per };
  if (isDraft) {
    update.title = title;
    update.subject = (input.subject ?? "").trim().slice(0, 80) || null;
    update.time_limit_minutes = minutes;
  }

  const { error } = await c.supabase.from("exams").update(update).eq("id", examId);
  if (error) return { error: "Could not save the settings. Run supabase/007_exam_entries.sql first." };
  refresh(examId);
  return {};
}

// ---------------- closing time ----------------
/** After this time nobody can start, and anyone still writing is submitted. null removes it. */
export async function setClosingTime(examId: string, iso: string | null): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  let value: string | null = null;
  if (iso) {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return { error: "That date and time is not valid." };
    if (t <= Date.now()) return { error: "Pick a time in the future." };
    value = new Date(t).toISOString();
  }
  const { data, error } = await c.supabase.from("exams").update({ closes_at: value }).eq("id", examId).select("id");
  if (error) return { error: "Could not save. Run supabase/008_exam_closes_at.sql first." };
  if (!data || data.length === 0) return { error: "Exam not found." };
  refresh(examId);
  return {};
}

// ---------------- open / close ----------------
export async function openExam(examId: string): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const [examRes, q] = await Promise.all([
    c.supabase.from("exams").select("id, status, questions_per_student, closes_at").eq("id", examId).maybeSingle(),
    c.supabase.from("questions").select("id", { count: "exact", head: true }).eq("exam_id", examId),
  ]);
  const exam = examRes.data;
  if (!exam) return { error: "Exam not found." };
  if (exam.closes_at && new Date(exam.closes_at as string).getTime() <= Date.now()) return { error: "The closing time has passed. Set a new closing time (or remove it) in the Closing time box, then open the exam again." };
  if (!q.count) return { error: "Add at least one question first." };
  if (exam.questions_per_student && (exam.questions_per_student as number) > q.count) return { error: `Each student is set to get ${exam.questions_per_student} questions but only ${q.count} exist. Change it in the review page.` };

  // The saved notes are no longer needed once the exam is open, so they are deleted.
  const update: Record<string, unknown> = { status: "published", source_text: null };
  // Reopening gives a brand new general link, so the old one stops working.
  if (exam.status === "closed") update.share_code = newShareCode();
  const { error } = await c.supabase.from("exams").update(update).eq("id", examId);
  if (error) return { error: "Could not open the exam." };
  refresh(examId);
  return {};
}

export async function closeExam(examId: string): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const { error } = await c.supabase.from("exams").update({ status: "closed" }).eq("id", examId).eq("status", "published");
  if (error) return { error: "Could not close the exam." };
  refresh(examId);
  return {};
}

// ---------------- marking ----------------
async function ownEntry(examId: string, entryId: string) {
  const c = await context();
  if (!c) return { error: "Please sign in again." } as const;
  const { data: exam } = await c.supabase.from("exams").select("id").eq("id", examId).maybeSingle(); // only the owner can see it
  if (!exam) return { error: "Exam not found." } as const;
  const admin = createAdminClient();
  const { data: entry } = await admin.from("entries").select("id").eq("id", entryId).eq("exam_id", examId).maybeSingle();
  if (!entry) return { error: "Entry not found." } as const;
  return { admin } as const;
}

/** Teacher gives (or changes) the marks for one answer. Marks cannot be more than the question is worth. */
export async function setEntryMarks(examId: string, entryId: string, questionId: string, marks: number): Promise<Result & { score?: number }> {
  const o = await ownEntry(examId, entryId);
  if ("error" in o) return { error: o.error };
  const { data: q } = await o.admin.from("questions").select("marks").eq("id", questionId).eq("exam_id", examId).maybeSingle();
  if (!q) return { error: "Question not found." };
  if (!Number.isFinite(marks) || marks < 0 || marks > (q.marks as number)) return { error: `Marks must be between 0 and ${q.marks}.` };
  const { data, error } = await o.admin.from("entry_questions").update({ awarded_marks: marks, needs_review: false }).eq("entry_id", entryId).eq("question_id", questionId).select("question_id");
  if (error || !data || data.length === 0) return { error: "Could not save the marks." };
  const score = await recomputeEntryScore(o.admin, entryId);
  revalidatePath(`/teacher/exams/${examId}/results`);
  return { score };
}

/** The AI reads a theory answer against your marking guide and suggests marks. You still decide. */
export async function suggestTheoryMarks(examId: string, entryId: string, questionId: string): Promise<Result & { marks?: number; feedback?: string }> {
  const o = await ownEntry(examId, entryId);
  if ("error" in o) return { error: o.error };
  const { data: q } = await o.admin.from("questions").select("text, marking_guide, marks, type").eq("id", questionId).eq("exam_id", examId).maybeSingle();
  const { data: a } = await o.admin.from("entry_questions").select("answer_text").eq("entry_id", entryId).eq("question_id", questionId).maybeSingle();
  if (!q || !a) return { error: "Answer not found." };
  const answer = ((a.answer_text as string | null) ?? "").trim();
  if (!answer) return { marks: 0, feedback: "No answer was written." };

  const max = q.marks as number;
  const system = `You help a teacher mark an open answer. Compare the student's answer with the marking guide. Give whole or half marks from 0 to ${max}. Be fair and not too generous. Reply ONLY with JSON: {"marks": number, "feedback": "one or two short sentences"}.`;
  const user = `QUESTION: ${q.text}
MARKING GUIDE: ${q.marking_guide ?? "(none given)"}
MAXIMUM MARKS: ${max}
STUDENT ANSWER: ${answer.slice(0, 4000)}`;
  try {
    const raw = await askAIText(system, user);
    const parsed = JSON.parse(raw.replace(/^```json\s*|```\s*$/g, "").trim());
    let marks = Number(parsed.marks);
    if (!Number.isFinite(marks)) return { error: "The AI gave an answer that could not be read. Try again." };
    marks = Math.max(0, Math.min(max, Math.round(marks * 2) / 2));
    const feedback = String(parsed.feedback ?? "").slice(0, 400);
    await o.admin.from("entry_questions").update({ ai_marks: marks, ai_feedback: feedback }).eq("entry_id", entryId).eq("question_id", questionId);
    return { marks, feedback };
  } catch (e) {
    if (e instanceof GeminiError) return { error: e.message };
    return { error: "The AI gave an answer that could not be read. Try again." };
  }
}

/** Student had a problem: removes their entry so the same serial number can take the exam again. */
export async function giveRetry(examId: string, entryId: string): Promise<Result> {
  const o = await ownEntry(examId, entryId);
  if ("error" in o) return { error: o.error };
  const { error } = await o.admin.from("entries").delete().eq("id", entryId).eq("exam_id", examId);
  if (error) return { error: "Could not give a retry." };
  revalidatePath(`/teacher/exams/${examId}/results`);
  refresh(examId);
  return {};
}

export async function setResultsReleased(examId: string, released: boolean): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const { error } = await c.supabase.from("exams").update({ results_released: released }).eq("id", examId);
  if (error) return { error: "Could not change that." };
  revalidatePath(`/teacher/exams/${examId}/results`);
  return {};
}

// ---------------- delete an exam ----------------
/** Deletes the exam with its questions, entries and answers. Cannot be undone. */
export async function deleteExam(examId: string): Promise<Result> {
  const c = await context();
  if (!c) return { error: "Please sign in again." };
  const { data, error } = await c.supabase.from("exams").delete().eq("id", examId).select("id");
  if (error) return { error: "Could not delete the exam." };
  if (!data || data.length === 0) return { error: "Exam not found." };
  revalidatePath("/teacher");
  return {};
}
