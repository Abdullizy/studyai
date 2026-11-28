"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { bindBrowser, LINK_TTL_MS, makeCode, makeToken } from "@/lib/entry";
import { hashPassword } from "@/lib/password";
import { endExamPass, examPassAccount, startExamPass, verifyCredentials } from "@/lib/student-auth";

type ExamBrief = { title: string; subject: string | null; minutes: number; questions: number };

async function openExam(shareCode: string) {
  const code = shareCode.toUpperCase().slice(0, 12);
  const admin = createAdminClient();
  const { data: exam } = await admin.from("exams").select("id, title, subject, time_limit_minutes, status, questions_per_student, closes_at").eq("share_code", code).maybeSingle();
  if (!exam) return { error: "This exam link is not correct." } as const;
  if (exam.status !== "published") return { error: "This exam is not open right now. Ask your teacher." } as const;
  if (exam.closes_at && new Date(exam.closes_at as string).getTime() <= Date.now()) return { error: "This exam has closed. The closing time set by your teacher has passed." } as const;
  const { count } = await admin.from("questions").select("id", { count: "exact", head: true }).eq("exam_id", exam.id);
  const total = count ?? 0;
  const per = exam.questions_per_student ? Math.min(exam.questions_per_student as number, total) : total;
  return { code, exam, brief: { title: exam.title as string, subject: (exam.subject as string | null) ?? null, minutes: Math.max(1, Math.min(exam.time_limit_minutes as number, exam.closes_at ? Math.floor((new Date(exam.closes_at as string).getTime() - Date.now() - LINK_TTL_MS) / 60000) : Infinity)), questions: per } as ExamBrief } as const;
}

async function alreadyUsed(examId: string, accountId: string) {
  const { data } = await createAdminClient().from("entries").select("id, status").eq("exam_id", examId).eq("account_id", accountId).maybeSingle();
  return data;
}

const USED = "This serial number has already been used for this exam. If something went wrong, ask your teacher to give you a retry.";

/** Step 1 at the general link: serial + password. Returns the name so the student can confirm it is really them. */
export async function verifyForExam(shareCode: string, serial: string, password: string): Promise<{ error?: string; name?: string; exam?: ExamBrief }> {
  const e = await openExam(shareCode);
  if ("error" in e) return { error: e.error };
  const v = await verifyCredentials(serial, password);
  if (!v.account) return { error: v.error };
  if (await alreadyUsed(e.exam.id as string, v.account.id)) return { error: USED };
  startExamPass(v.account.id, v.account.password_hash, e.code);
  return { name: v.account.full_name, exam: e.brief };
}

/** "No, that is not me": throws away the short pass so someone else can log in on this device. */
export async function cancelExamPass(shareCode: string) {
  endExamPass(shareCode.toUpperCase().slice(0, 12));
}

/** Creates the unique link and its code. The browser is locked to it and a 2 minute timer starts. */
export async function createLink(shareCode: string): Promise<{ error?: string; token?: string; code?: string; expiresInMs?: number }> {
  const e = await openExam(shareCode);
  if ("error" in e) return { error: e.error };
  const account = await examPassAccount(e.code);
  if (!account) return { error: "Please log in again." };
  if (await alreadyUsed(e.exam.id as string, account.id)) return { error: USED };

  const token = makeToken();
  const code = makeCode();
  const { error } = await createAdminClient().from("entries").insert({
    exam_id: e.exam.id,
    account_id: account.id,
    link_token: token,
    code_hash: hashPassword(code),
    link_expires_at: new Date(Date.now() + LINK_TTL_MS).toISOString(),
  });
  if (error) return { error: error.code === "23505" ? USED : "Could not create your link. Try again." };
  bindBrowser(token);
  endExamPass(e.code);
  return { token, code, expiresInMs: LINK_TTL_MS };
}
