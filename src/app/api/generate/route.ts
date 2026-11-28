import { NextResponse } from "next/server";
import { GeminiError, writeQuestions } from "@/lib/gemini";
import { cleanQuestion, QUESTION_TYPES } from "@/lib/questions";
import { createClient } from "@/lib/supabase/server";
import type { QuestionType } from "@/lib/mock-data";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_CHARS = 400_000;
const SEND_CHARS = 60_000; // enough for a good exam, and fast
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

// For long documents, take evenly spaced pieces so questions cover the whole thing.
function sampleNotes(text: string) {
  if (text.length <= SEND_CHARS) return text;
  const parts = 8;
  const size = Math.floor(SEND_CHARS / parts);
  const step = Math.floor((text.length - size) / (parts - 1));
  return Array.from({ length: parts }, (_, i) => text.slice(i * step, i * step + size)).join("\n\n[...]\n\n");
}

export async function POST(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Please sign in again.", 401);

  let body: { title?: string; subject?: string; notes?: string; counts?: Record<string, number> };
  try {
    body = await req.json();
  } catch {
    return fail("Bad request.");
  }

  const title = (body.title ?? "").trim();
  const notes = sampleNotes((body.notes ?? "").trim().slice(0, MAX_CHARS));
  if (!title) return fail("Give your exam a title.");
  if (notes.length < 50) return fail("Upload a file or paste some notes first.");

  const counts: Partial<Record<QuestionType, number>> = {};
  let total = 0;
  for (const t of QUESTION_TYPES) {
    const n = Math.max(0, Math.min(50, Math.floor(Number(body.counts?.[t] ?? 0))));
    if (n > 0) {
      counts[t] = n;
      total += n;
    }
  }
  if (total === 0) return fail("Turn on at least one question type.");
  if (total > 100) return fail("Ask for 100 questions or fewer at a time.");

  try {
    const generated = await writeQuestions(notes, counts);
    const rows = generated.map(cleanQuestion).filter((q): q is NonNullable<ReturnType<typeof cleanQuestion>> => q !== null);
    if (rows.length === 0) return fail("Gemini did not return any usable questions. Try again.", 502);

    rows.sort((a, b) => QUESTION_TYPES.indexOf(a.type) - QUESTION_TYPES.indexOf(b.type));

    // The notes (text only, never the file) are kept until the exam is opened, so Regenerate works.
    const { data: exam, error: examError } = await supabase
      .from("exams")
      .insert({ teacher_id: user.id, title, subject: (body.subject ?? "").trim().slice(0, 80) || null, source_text: notes })
      .select("id")
      .single();
    if (examError || !exam) {
      console.error("exam insert failed", examError);
      return fail("Could not save the exam. Check that the database setup was run.", 500);
    }

    const { error: qError } = await supabase
      .from("questions")
      .insert(rows.map((q, i) => ({ exam_id: exam.id, position: i + 1, ...q })));
    if (qError) {
      console.error("question insert failed", qError);
      await supabase.from("exams").delete().eq("id", exam.id);
      return fail("Could not save the questions.", 500);
    }

    return NextResponse.json({ examId: exam.id, count: rows.length });
  } catch (e) {
    if (e instanceof GeminiError) return fail(e.message, e.status >= 400 && e.status < 600 ? e.status : 500);
    console.error("generate failed", e);
    return fail("Something went wrong while writing the questions.", 500);
  }
}
