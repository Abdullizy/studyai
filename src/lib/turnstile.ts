// SERVER ONLY. Verifies a Cloudflare Turnstile token (see TurnstileWidget for the client half).
// If TURNSTILE_SECRET_KEY is not set, verification is skipped so the app keeps working without
// it configured, the same way the Groq/OpenRouter backup AI keys are optional.
import { headers } from "next/headers";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Best-effort visitor IP from standard proxy headers (Vercel sets x-forwarded-for). Optional context for Cloudflare. */
export function requestIp(): string | null {
  try {
    return headers().get("x-forwarded-for")?.split(",")[0]?.trim() || headers().get("x-real-ip") || null;
  } catch {
    return null;
  }
}

export const turnstileConfigured = () => Boolean(process.env.TURNSTILE_SECRET_KEY);

type SiteVerifyResponse = { success: boolean; "error-codes"?: string[] };

/** true = allowed to continue. Always true when no secret key is set in .env.local. */
export async function verifyTurnstile(token: string | null | undefined, remoteip?: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (remoteip) body.set("remoteip", remoteip);
    const res = await fetch(VERIFY_URL, { method: "POST", body, cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as SiteVerifyResponse;
    return data.success === true;
  } catch {
    // Cloudflare unreachable: fail closed (treat as not verified) rather than silently letting bots through.
    return false;
  }
}
