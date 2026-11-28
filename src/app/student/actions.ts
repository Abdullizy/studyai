"use server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkPassword, endPending, endSession, hashPassword, makeSerial, pendingStudent, startPending, startSession, verifyCredentials } from "@/lib/student-auth";
import { requestIp, verifyTurnstile } from "@/lib/turnstile";

type Result = { error?: string };

/** Step 1: real name + password. The serial is shown on the next page. */
export async function registerStudent(fullName: string, password: string, again: string, turnstileToken?: string | null): Promise<Result> {
  if (!(await verifyTurnstile(turnstileToken, requestIp()))) return { error: "Please complete the verification box and try again." };
  const name = fullName.replace(/\s+/g, " ").trim();
  if (name.length < 3 || !name.includes(" ")) return { error: "Type your full real name (first and last name)." };
  if (name.length > 80) return { error: "That name is too long." };
  if (password.length < 8) return { error: "Your password must have at least 8 characters." };
  if (password !== again) return { error: "The two passwords are not the same." };

  const admin = createAdminClient();

  // Closed the page before confirming the serial? The same name + password shows it again.
  const { data: open } = await admin
    .from("student_accounts")
    .select("id, password_hash")
    .ilike("full_name", name.replace(/[%_\\]/g, "\\$&"))
    .is("serial_confirmed_at", null);
  for (const o of open ?? []) {
    if (checkPassword(password, o.password_hash as string)) {
      startPending(o.id as string, o.password_hash as string);
      return {};
    }
  }

  const hash = hashPassword(password);
  for (let i = 0; i < 5; i++) {
    const { data, error } = await admin.from("student_accounts").insert({ full_name: name, serial: makeSerial(), password_hash: hash }).select("id").single();
    if (!error && data) {
      startPending(data.id as string, hash);
      return {};
    }
    if (error?.code !== "23505") {
      console.error("register failed", error);
      return { error: "Could not create your account. Check that the database setup (005_student_accounts.sql) was run." };
    }
  }
  return { error: "Could not create your account. Try again." };
}

/** Step 2: "I have memorized it". The student is logged out and must log in with serial + password. */
export async function confirmSerial(): Promise<Result> {
  const a = await pendingStudent();
  if (!a) return { error: "This page expired. Create your account again with the same name and password to see your serial." };
  const { error } = await createAdminClient().from("student_accounts").update({ serial_confirmed_at: new Date().toISOString() }).eq("id", a.id);
  if (error) return { error: "Could not save. Try again." };
  endPending();
  endSession();
  return {};
}

export async function loginStudent(serialRaw: string, password: string): Promise<Result> {
  const r = await verifyCredentials(serialRaw, password);
  if (!r.account) return { error: r.error };
  startSession(r.account.id, r.account.password_hash);
  return {};
}

export async function logoutStudent() {
  endSession();
  redirect("/");
}
