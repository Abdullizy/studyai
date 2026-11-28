// SERVER ONLY. Counts AI tokens so the teacher can see how much is used and how much is left.
import { createAdminClient } from "@/lib/supabase/admin";

export type UsageEntry = {
  provider: "gemini" | "groq" | "openrouter";
  model?: string;
  prompt: number;
  completion: number;
  total: number;
  remainingTokens?: number | null; // what the provider says is left this minute (Groq tells us)
  remainingRequests?: number | null; // what the provider says is left today
};

/** Saves one AI call. Never throws: if the table is missing, the app just keeps working. */
export async function recordUsage(u: UsageEntry) {
  try {
    const admin = createAdminClient();
    await Promise.race([
      admin.from("ai_usage").insert({
        provider: u.provider,
        model: u.model ?? null,
        prompt_tokens: Math.max(0, Math.round(u.prompt)),
        completion_tokens: Math.max(0, Math.round(u.completion)),
        total_tokens: Math.max(0, Math.round(u.total)),
        remaining_tokens: u.remainingTokens ?? null,
        remaining_requests: u.remainingRequests ?? null,
      }),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
  } catch {
    /* ignore */
  }
}

// Your free limits. Set them in .env.local if your numbers are different (see .env.example).
// day = resets every day, month = resets every month. A provider without a number only shows what was used.
const num = (v: string | undefined, fallback: number | null) => {
  const n = Number(v);
  return v && Number.isFinite(n) && n > 0 ? n : fallback;
};
export function budgets() {
  return {
    gemini: { limit: num(process.env.GEMINI_TOKEN_BUDGET, null), period: "day" as const },
    groq: { limit: num(process.env.GROQ_TOKEN_BUDGET, 200_000), period: "day" as const },
    openrouter: { limit: num(process.env.OPENROUTER_TOKEN_BUDGET, null), period: "month" as const },
  };
}

// "Today" and "this month" follow Nigerian time (UTC+1).
const LAGOS_MS = 3_600_000;
function lagosStarts(now = Date.now()) {
  const d = new Date(now + LAGOS_MS);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - LAGOS_MS;
  const month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - LAGOS_MS;
  return { day, month };
}

type Row = {
  provider: string;
  model: string | null;
  total_tokens: number;
  remaining_tokens: number | null;
  remaining_requests: number | null;
  created_at: string;
};

export async function usageSummary() {
  const admin = createAdminClient();
  const { day, month } = lagosStarts();
  const rows: Row[] = [];
  for (let page = 0; page < 20; page++) {
    const { data, error } = await admin
      .from("ai_usage")
      .select("provider, model, total_tokens, remaining_tokens, remaining_requests, created_at")
      .gte("created_at", new Date(month).toISOString())
      .order("created_at", { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }

  const b = budgets();
  const providers = (["gemini", "groq", "openrouter"] as const).map((name) => {
    const mine = rows.filter((r) => r.provider === name);
    const today = mine.filter((r) => new Date(r.created_at).getTime() >= day);
    const usedToday = today.reduce((s, r) => s + r.total_tokens, 0);
    const usedMonth = mine.reduce((s, r) => s + r.total_tokens, 0);
    const budget = b[name];
    const used = budget.period === "day" ? usedToday : usedMonth;
    const last = mine[0];
    const lastRemaining = mine.find((r) => r.remaining_tokens !== null || r.remaining_requests !== null);
    return {
      name,
      model: last?.model ?? null,
      usedToday,
      usedMonth,
      callsToday: today.length,
      period: budget.period,
      limit: budget.limit,
      remaining: budget.limit === null ? null : Math.max(0, budget.limit - used),
      remainingTokensMinute: lastRemaining?.remaining_tokens ?? null,
      remainingRequestsDay: lastRemaining?.remaining_requests ?? null,
      lastAt: last?.created_at ?? null,
    };
  });

  return {
    totalToday: providers.reduce((s, p) => s + p.usedToday, 0),
    totalMonth: providers.reduce((s, p) => s + p.usedMonth, 0),
    providers,
    serverNow: Date.now(),
  };
}
