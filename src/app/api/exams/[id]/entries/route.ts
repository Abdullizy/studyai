import { NextResponse } from "next/server";
import { settleExam } from "@/lib/entry";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Live list of who has opened the exam (teacher only). */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: exam } = await supabase.from("exams").select("id").eq("id", params.id).maybeSingle(); // only the owner can see it
  if (!exam) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await settleExam(params.id);
  const { data } = await createAdminClient()
    .from("entries")
    .select("id, status, started_at, submitted_at, leave_count, refresh_count, created_at, student_accounts(full_name)")
    .eq("exam_id", params.id)
    .order("created_at", { ascending: false });
  type Row = { id: string; status: string; started_at: string | null; submitted_at: string | null; leave_count: number; refresh_count: number; created_at: string; student_accounts: { full_name: string } | { full_name: string }[] | null };
  const entries = ((data ?? []) as unknown as Row[]).map((r) => {
    const a = Array.isArray(r.student_accounts) ? r.student_accounts[0] : r.student_accounts;
    return { id: r.id, name: a?.full_name ?? "Unknown", status: r.status, leave_count: r.leave_count, refresh_count: r.refresh_count, started_at: r.started_at, submitted_at: r.submitted_at };
  });
  return NextResponse.json({ entries });
}
