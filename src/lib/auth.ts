import { createClient } from "@/lib/supabase/server";

// Reads the name from the saved sign-in token, so it needs no extra trip to Supabase.
// Used only to show the name in the header. Real access is enforced by the database.
export async function getCurrentProfile() {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) return null;
  try {
    const payload = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString("utf8"));
    return {
      id: String(payload.sub ?? ""),
      full_name: String(payload.user_metadata?.full_name ?? ""),
      role: "teacher" as const,
    };
  } catch {
    return null;
  }
}
