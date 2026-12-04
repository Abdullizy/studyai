// SERVER ONLY. One "entry" = one student taking one exam through the general link.
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { markEntry } from "@/lib/marking";
import { optionOrder, pickIds, reshuffleTail } from "@/lib/pick";
import { createAdminClient } from "@/lib/supabase/admin";

export const LINK_TTL_MS = 120_000; // the unique link and code work for 2 minutes
export const GRACE_MS = 20_000; // small allowance for slow networks at the end of the exam timer
export const LINK_GRACE_MS = 8_000; // same idea, for the 2-minute code window: the student's on-screen
// countdown starts only once the page has loaded, so on a slow connection a few seconds can pass
// between the server setting the deadline and the clock actually starting. Without this, a student
// could press submit while their screen still shows time left and be told the link already expired.
// Back to 3. Worth knowing: a mobile browser can silently reload a backgrounded tab on its own (low
// memory, the phone locking, switching apps), and the server has no way to tell that apart from the
// student actually pressing refresh - there's no signal a browser sends that reliably distinguishes
// the two. At 3, that kind of one-off accidental reload uses up a real chunk of the budget. See
// LOAD_GRACE_MS below for the one case of this we can actually rule out.
export const MAX_REFRESHES = 3;
// The single most common moment for that silent background-tab reload is right at the very start:
// the student has their code in one tab and the exam in another, and switching back to paste it in
// is exactly the kind of brief backgrounding that makes a phone throw the new tab away. A reload
// inside this window after entries.started_at is treated as part of arriving, not as a refresh - see
// register_entry_load in 010_load_grace_period.sql. A reload once the student is genuinely into the
// exam is unaffected and still counts.
export const LOAD_GRACE_MS = 20_000;
export const MAX_LEAVES = 2; // first time is a warning, second time closes the exam
export const REFRESH_WIPE = 5;
export const CODE_TRIES = 5;

const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-secret";
const sign = (t: string) => createHmac("sha256", secret()).update(t).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const base = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export const makeToken = () => randomBytes(24).toString("base64url");
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function makeCode() {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}
export const cleanCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

// The link is tied to the browser that created it (cookie), and the code step is a second cookie.
const tag = (token: string) => token.slice(0, 12);
export function bindBrowser(token: string) {
  cookies().set(`xb-${tag(token)}`, sign(`bind.${token}`), { ...base, maxAge: 6 * 3600 });
}
export function isBound(token: string) {
  const v = cookies().get(`xb-${tag(token)}`)?.value;
  return Boolean(v) && same(v as string, sign(`bind.${token}`));
}
export function markCodeOk(token: string) {
  cookies().set(`xo-${tag(token)}`, sign(`ok.${token}`), { ...base, maxAge: 6 * 3600 });
}
export function isCodeOk(token: string) {
  const v = cookies().get(`xo-${tag(token)}`)?.value;
  return Boolean(v) && same(v as string, sign(`ok.${token}`));
}
export const hasAccess = (token: string) => isBound(token) && isCodeOk(token);

export type ExamInfo = { id: string; title: string; subject: string | null; time_limit_minutes: number; status: string; questions_per_student: number | null; closes_at: string | null };
export type EntryRow = {
  id: string;
  exam_id: string;
  account_id: string;
  status: "pending" | "started" | "submitted" | "closed" | "failed";
  close_reason: string | null;
  link_token: string;
  code_hash: string;
  code_tries: number;
  link_expires_at: string;
  started_at: string | null;
  submitted_at: string | null;
  current_index: number;
  exam_loads: number;
  refresh_count: number;
  leave_count: number;
  leave_log: unknown[];
  score: number | null;
  max_score: number | null;
  exams: ExamInfo | ExamInfo[] | null;
};

const EXAM_COLS = "id, title, subject, time_limit_minutes, status, questions_per_student, closes_at";

export async function loadEntry(token: string): Promise<{ entry: EntryRow; exam: ExamInfo } | null> {
  if (!token || token.length > 80) return null;
  const { data } = await createAdminClient().from("entries").select(`*, exams(${EXAM_COLS})`).eq("link_token", token).maybeSingle();
  if (!data) return null;
  const entry = data as unknown as EntryRow;
  const exam = Array.isArray(entry.exams) ? entry.exams[0] : entry.exams;
  return exam ? { entry, exam } : null;
}

/** When this student must stop: their own time limit, or the exam's closing time if that comes first. */
export const deadlineMs = (entry: EntryRow, exam: ExamInfo) => {
  const own = new Date(entry.started_at ?? Date.now()).getTime() + exam.time_limit_minutes * 60_000;
  const close = exam.closes_at ? new Date(exam.closes_at).getTime() : Infinity;
  return Math.min(own, close);
};
export const examClosed = (exam: Pick<ExamInfo, "closes_at">) => Boolean(exam.closes_at) && new Date(exam.closes_at as string).getTime() <= Date.now();

/** Ends a running entry once (submit, time out or closed for cheating) and marks it. Returns false if it was already finished. */
export async function finishEntry(entryId: string, status: "submitted" | "closed", reason: string | null) {
  const admin = createAdminClient();
  const { data } = await admin.from("entries").update({ status, close_reason: reason, submitted_at: new Date().toISOString() }).eq("id", entryId).eq("status", "started").select("id");
  if (!data || data.length === 0) return false;
  await markEntry(admin, entryId);
  return true;
}

/** Applies the clock: an unopened link that is older than 2 minutes fails, a running exam past its time is submitted. */
export async function settleEntry(entry: EntryRow, exam: ExamInfo): Promise<EntryRow> {
  const admin = createAdminClient();
  if (entry.status === "pending" && new Date(entry.link_expires_at).getTime() + LINK_GRACE_MS < Date.now()) {
    const reason = "The link was not opened with its code within 2 minutes.";
    await admin.from("entries").update({ status: "failed", close_reason: reason }).eq("id", entry.id).eq("status", "pending");
    return { ...entry, status: "failed", close_reason: reason };
  }
  if (entry.status === "started" && Date.now() > deadlineMs(entry, exam) + GRACE_MS) {
    await finishEntry(entry.id, "submitted", "Time ran out.");
    return { ...entry, status: "submitted", close_reason: "Time ran out." };
  }
  return entry;
}

/** Settles every unfinished entry of an exam (used by the teacher pages so nobody is left "in progress" forever). */
export async function settleExam(examId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("entries").select(`*, exams(${EXAM_COLS})`).eq("exam_id", examId).in("status", ["pending", "started"]);
  for (const row of (data ?? []) as unknown as EntryRow[]) {
    const exam = Array.isArray(row.exams) ? row.exams[0] : row.exams;
    if (exam) await settleEntry(row, exam);
  }
  // Anything finished but not marked yet (a mark that failed earlier).
  const { data: unmarked } = await admin.from("entries").select("id").eq("exam_id", examId).in("status", ["submitted", "closed"]).is("score", null);
  for (const u of unmarked ?? []) await markEntry(admin, u.id as string);
}

/** Gives the student their fixed set of questions (random from the pool, random order, shuffled options). */
export async function assignQuestions(entryId: string, exam: ExamInfo) {
  const admin = createAdminClient();
  const { data: pool } = await admin.from("questions").select("id, type, options").eq("exam_id", exam.id);
  const list = (pool ?? []) as { id: string; type: string; options: string[] | null }[];
  if (list.length === 0) return { error: "This exam has no questions." };
  const ids = pickIds(list, exam.questions_per_student);
  const byId = new Map(list.map((q) => [q.id, q]));
  const rows = ids.map((id, position) => {
    const q = byId.get(id)!;
    const n = q.type === "mcq" ? (q.options ?? []).length : 0;
    return { entry_id: entryId, question_id: id, position, option_order: n > 1 ? optionOrder(n) : null };
  });
  const { error } = await admin.from("entry_questions").insert(rows);
  return error ? { error: "Could not prepare your questions." } : {};
}

export type LoadNotice = { closed?: boolean; refreshed?: boolean; refreshes: number; from?: number };

/** Called each time the exam page is opened. The first time is normal; after that it is a refresh and
 * the end of the exam is reshuffled. The counter itself is incremented atomically in the database
 * first (register_entry_load, see 009_atomic_counters.sql), so two page loads landing at the same
 * instant can't lose an increment; the close-or-not decision and the reshuffle are unchanged (still
 * here in TypeScript), just now acting on that race-free count and a fresh current_index instead of
 * a possibly-stale one. */
export async function registerLoad(entry: EntryRow): Promise<LoadNotice> {
  const admin = createAdminClient();
  const { data } = await admin.rpc("register_entry_load", { p_entry_id: entry.id, p_max_refreshes: MAX_REFRESHES, p_grace_ms: LOAD_GRACE_MS }).single();
  const result = data as { is_first: boolean; refreshes: number; current_index: number } | null;
  if (!result || result.is_first) return { refreshes: result?.refreshes ?? 0 };
  if (result.refreshes > MAX_REFRESHES) {
    await finishEntry(entry.id, "closed", `Refreshed the page more than ${MAX_REFRESHES} times.`);
    return { closed: true, refreshes: result.refreshes };
  }

  const { data: rows } = await admin.from("entry_questions").select("question_id, position, questions(type, options)").eq("entry_id", entry.id).order("position");
  type J = { type: string; options: string[] | null };
  const list = ((rows ?? []) as unknown as { question_id: string; questions: J | J[] | null }[]).map((r) => {
    const q = Array.isArray(r.questions) ? r.questions[0] : r.questions;
    return { question_id: r.question_id, type: q?.type ?? "short", optionCount: (q?.options ?? []).length };
  });
  const { start, rows: next } = reshuffleTail(list, result.current_index, REFRESH_WIPE);
  await Promise.all(
    next.map((r) =>
      admin
        .from("entry_questions")
        .update({ position: r.position, option_order: r.option_order, answer_text: null, awarded_marks: null, needs_review: false })
        .eq("entry_id", entry.id)
        .eq("question_id", r.question_id)
    )
  );
  await admin.from("entries").update({ current_index: start }).eq("id", entry.id);
  return { refreshed: true, refreshes: result.refreshes, from: start + 1 };
}
