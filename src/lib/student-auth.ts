// SERVER ONLY. Student accounts: real name + password, then a 12-character serial used to log in.
import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { checkPassword, hashPassword } from "@/lib/password";
import { createAdminClient } from "@/lib/supabase/admin";

export { checkPassword, hashPassword };

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ"; // no I, L, O
const DIGITS = "23456789"; // no 0, 1
export const MAX_LOGIN_TRIES = 5;
export const LOCK_MINUTES = 15;
const SESSION_DAYS = 30;
const SESSION_COOKIE = "st-session";
const PENDING_COOKIE = "st-pending";

/** 12 characters, always a mixture of letters and numbers. */
export function makeSerial() {
  const chars: string[] = [];
  for (let i = 0; i < 12; i++) chars.push(i % 2 === 0 ? LETTERS[randomInt(LETTERS.length)] : DIGITS[randomInt(DIGITS.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export const formatSerial = (s: string) => s.replace(/(.{4})(?=.)/g, "$1-");
export const cleanSerial = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || "dev-only-secret";
const sign = (text: string) => createHmac("sha256", secret()).update(text).digest("hex");

function pack(kind: string, id: string, passwordHash: string, ttlMs: number) {
  const exp = Date.now() + ttlMs;
  // The password hash is part of the signature, so changing the password logs the student out everywhere.
  return `${id}.${exp}.${sign(`${kind}.${id}.${passwordHash}.${exp}`)}`;
}

function unpack(kind: string, raw: string | undefined) {
  if (!raw) return null;
  const [id, expStr, sig] = raw.split(".");
  const exp = Number(expStr);
  if (!id || !sig || !Number.isFinite(exp) || exp < Date.now()) return null;
  return { id, exp, sig, kind };
}

const cookieBase = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export function startSession(id: string, passwordHash: string) {
  cookies().set(SESSION_COOKIE, pack("session", id, passwordHash, SESSION_DAYS * 86_400_000), { ...cookieBase, maxAge: SESSION_DAYS * 86400 });
}
export function endSession() {
  cookies().delete(SESSION_COOKIE);
}
/** Short-lived cookie that lets the new student see their serial (until they confirm they memorized it). */
export function startPending(id: string, passwordHash: string) {
  cookies().set(PENDING_COOKIE, pack("pending", id, passwordHash, 60 * 60_000), { ...cookieBase, maxAge: 3600 });
}
export function endPending() {
  cookies().delete(PENDING_COOKIE);
}

type Account = { id: string; full_name: string; serial: string; password_hash: string; serial_confirmed_at: string | null };

async function accountFrom(kind: "session" | "pending", cookieName: string): Promise<Account | null> {
  const parts = unpack(kind, cookies().get(cookieName)?.value);
  if (!parts) return null;
  const { data } = await createAdminClient()
    .from("student_accounts")
    .select("id, full_name, serial, password_hash, serial_confirmed_at")
    .eq("id", parts.id)
    .maybeSingle();
  if (!data) return null;
  const good = sign(`${kind}.${parts.id}.${data.password_hash}.${parts.exp}`);
  if (good.length !== parts.sig.length || !timingSafeEqual(Buffer.from(good), Buffer.from(parts.sig))) return null;
  return data as Account;
}

/** The logged-in student, or null. Only confirmed accounts can be logged in. */
export async function currentStudent() {
  const a = await accountFrom("session", SESSION_COOKIE);
  return a && a.serial_confirmed_at ? a : null;
}
export const pendingStudent = () => accountFrom("pending", PENDING_COOKIE);

export const BAD_LOGIN = "That serial number or password is not correct.";

/** Checks serial + password, counts wrong tries and locks the account after too many. Used by the login page and the exam link. */
export async function verifyCredentials(serialRaw: string, password: string): Promise<{ account?: { id: string; full_name: string; password_hash: string }; error?: string }> {
  const serial = cleanSerial(serialRaw);
  if (serial.length !== 12 || !password) return { error: BAD_LOGIN };
  const admin = createAdminClient();
  const { data: a } = await admin
    .from("student_accounts")
    .select("id, full_name, password_hash, failed_logins, locked_until, serial_confirmed_at")
    .eq("serial", serial)
    .maybeSingle();
  if (!a || !a.serial_confirmed_at) return { error: BAD_LOGIN };

  const lockedMsg = `Too many wrong tries. Wait ${LOCK_MINUTES} minutes, or meet your teacher.`;
  if (a.locked_until && new Date(a.locked_until as string).getTime() > Date.now()) return { error: lockedMsg };
  if (!checkPassword(password, a.password_hash as string)) {
    const failures = ((a.failed_logins as number) ?? 0) + 1;
    const lock = failures >= MAX_LOGIN_TRIES;
    await admin
      .from("student_accounts")
      .update({ failed_logins: lock ? 0 : failures, locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null })
      .eq("id", a.id);
    return { error: lock ? lockedMsg : BAD_LOGIN };
  }
  await admin.from("student_accounts").update({ failed_logins: 0, locked_until: null, last_login_at: new Date().toISOString() }).eq("id", a.id);
  return { account: { id: a.id as string, full_name: a.full_name as string, password_hash: a.password_hash as string } };
}

// ---- short-lived pass given after serial + password at an exam link ----
export function startExamPass(accountId: string, passwordHash: string, shareCode: string) {
  cookies().set(`ex-pass-${shareCode}`, pack("pass", accountId, passwordHash, 15 * 60_000), { ...cookieBase, maxAge: 900 });
}
export async function examPassAccount(shareCode: string) {
  const parts = unpack("pass", cookies().get(`ex-pass-${shareCode}`)?.value);
  if (!parts) return null;
  const { data } = await createAdminClient().from("student_accounts").select("id, full_name, password_hash").eq("id", parts.id).maybeSingle();
  if (!data) return null;
  const good = sign(`pass.${parts.id}.${data.password_hash}.${parts.exp}`);
  if (good.length !== parts.sig.length || !timingSafeEqual(Buffer.from(good), Buffer.from(parts.sig))) return null;
  return { id: data.id as string, full_name: data.full_name as string };
}
export const endExamPass = (shareCode: string) => cookies().delete(`ex-pass-${shareCode}`);
