import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { usageSummary } from "@/lib/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only a signed-in teacher can read the token numbers.
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  try {
    return NextResponse.json(await usageSummary(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Token log not set up. Run supabase/006_ai_usage.sql." }, { status: 200 });
  }
}
