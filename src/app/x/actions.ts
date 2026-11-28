"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkPassword } from "@/lib/password";
import { assignQuestions, cleanCode, examClosed, CODE_TRIES, deadlineMs, finishEntry, GRACE_MS, hasAccess, isBound, loadEntry, markCodeOk, MAX_LEAVES, settleEntry } from "@/lib/entry";

type Result = { error?: string };

/** The student types the code. If everything fits, the exam starts and the question set is fixed. */
export async function enterCode(token: string, rawCode: string): Promise<Result & { done?: boolean }> {
  const found = await loadEntry(token);
  if (!found) return { error: "This link is not correct." };
  if (!isBound(token)) return { error: "This link was made in another browser, so it only works there. It cannot be opened here." };
  const entry = await settleEntry(found.entry, found.exam);
  if (entry.status === "failed") return { error: "This link has expired. Ask your teacher to give you a retry.", done: true };
  if (entry.status !== "pending") return { done: true };
  if (examClosed(found.exam)) return { error: "This exam has closed. The closing time set by your teacher has passed.", done: true };

  const admin = createAdminClient();
  const code = cleanCode(rawCode);
  if (code.length !== 6) return { error: "The code has 6 letters and numbers." };
  if (entry.code_tries >= CODE_TRIES) return { error: "Too many wrong tries.", done: true };
  if (!checkPassword(code, entry.code_hash)) {
    // Atomic (see register_code_try in 009_atomic_counters.sql) - two wrong guesses arriving at the
    // same instant can't both slip through as "try 4 of 5" and quietly grant an extra attempt.
    const { data } = await admin.rpc("register_code_try", { p_entry_id: entry.id }).single();
    const result = data as { tries: number } | null;
    if (!result) return { error: "Too many wrong tries.", done: true }; // entry was no longer pending
    if (result.tries >= CODE_TRIES) {
      await admin.from("entries").update({ status: "failed", close_reason: "Too many wrong codes." }).eq("id", entry.id).eq("status", "pending");
      return { error: "Too many wrong tries. This link is closed.", done: true };
    }
    return { error: `That code is not correct. ${CODE_TRIES - result.tries} ${CODE_TRIES - result.tries === 1 ? "try" : "tries"} left.` };
  }

  const made = await assignQuestions(entry.id, found.exam);
  if (made.error) return { error: made.error };
  const { data } = await admin.from("entries").update({ status: "started", started_at: new Date().toISOString() }).eq("id", entry.id).eq("status", "pending").select("id");
  if (!data || data.length === 0) return { error: "Could not start. Try again." };
  markCodeOk(token);
  return {};
}

async function running(token: string) {
  if (!hasAccess(token)) return null;
  const found = await loadEntry(token);
  if (!found) return null;
  const entry = await settleEntry(found.entry, found.exam);
  return { entry, exam: found.exam };
}

const clip = (v: string) => v.slice(0, 6000);

export async function saveEntryAnswer(token: string, questionId: string, value: string): Promise<Result> {
  const r = await running(token);
  if (!r || r.entry.status !== "started") return { error: "closed" };
  const { error } = await createAdminClient().from("entry_questions").update({ answer_text: clip(value) }).eq("entry_id", r.entry.id).eq("question_id", questionId);
  return error ? { error: "Could not save." } : {};
}

/** Sends several answers at once (used when the internet comes back). */
export async function syncEntryAnswers(token: string, answers: Record<string, string>): Promise<Result> {
  const r = await running(token);
  if (!r || r.entry.status !== "started") return { error: "closed" };
  const admin = createAdminClient();
  const results = await Promise.all(
    Object.entries(answers)
      .slice(0, 300)
      .map(([qid, v]) => admin.from("entry_questions").update({ answer_text: clip(String(v)) }).eq("entry_id", r.entry.id).eq("question_id", qid))
  );
  return results.some((x) => x.error) ? { error: "Could not save." } : {};
}

export async function saveProgress(token: string, index: number): Promise<Result> {
  const r = await running(token);
  if (!r || r.entry.status !== "started" || !Number.isInteger(index) || index < 0) return {};
  await createAdminClient().from("entries").update({ current_index: index }).eq("id", r.entry.id);
  return {};
}

/** Saves the last answers and ends the exam. Safe to press twice. */
export async function submitEntry(token: string, answers: Record<string, string>): Promise<Result> {
  if (!hasAccess(token)) return { error: "This exam can only be submitted from the browser it was opened in." };
  const found = await loadEntry(token);
  if (!found) return { error: "Exam not found." };
  const { entry, exam } = found;
  if (entry.status !== "started") return {};
  // Answers sent after the time (plus a small allowance) are not accepted.
  const late = Date.now() > deadlineMs(entry, exam) + GRACE_MS;
  const admin = createAdminClient();
  if (!late) {
    await Promise.all(
      Object.entries(answers)
        .slice(0, 300)
        .map(([qid, v]) => admin.from("entry_questions").update({ answer_text: clip(String(v)) }).eq("entry_id", entry.id).eq("question_id", qid))
    );
  }
  await finishEntry(entry.id, "submitted", late ? "Time ran out." : null);
  return {};
}

/** Leaving the page, switching app, copy or paste. First time = warning, second time = the exam closes.
 * Atomic (see report_entry_leave in 009_atomic_counters.sql) - a leave event and a copy/paste event
 * arriving within the same instant can't both land as "count 1" and let a second violation through free. */
export async function reportSuspicious(token: string, kind: string): Promise<{ closed?: boolean; count?: number }> {
  const r = await running(token);
  if (!r) return { closed: true };
  if (r.entry.status !== "started") return { closed: true };
  const { data } = await createAdminClient().rpc("report_entry_leave", { p_entry_id: r.entry.id, p_kind: String(kind) }).single();
  const result = data as { leave_count: number } | null;
  if (!result) return { closed: true }; // not running any more
  if (result.leave_count >= MAX_LEAVES) {
    await finishEntry(r.entry.id, "closed", "Left the exam or broke a rule twice, so the exam was closed.");
    return { closed: true, count: result.leave_count };
  }
  return { count: result.leave_count };
}
