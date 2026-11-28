// SERVER ONLY. Backup AI providers (Groq, OpenRouter). Used when Gemini is slow, busy or out of free quota.
// Both speak the same "chat completions" format, so one small function serves both.

import { recordUsage } from "@/lib/usage";

// Remembers a model that was found by asking the provider what this key can use.
const resolved: Record<string, string | undefined> = {};
const PREFERRED = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];

type Provider = { name: string; url: string; key: string | undefined; model: string; extraHeaders?: Record<string, string> };

function providers(): Provider[] {
  return [
    {
      name: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    },
    {
      name: "openrouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || resolved.openrouter || "openai/gpt-4o-mini",
      // Optional attribution headers OpenRouter uses for its own rankings page; harmless to omit a real site URL.
      extraHeaders: { "X-Title": "StudyAI" },
    },
  ];
}

export const hasBackupKeys = () => providers().some((p) => Boolean(p.key && !p.key.startsWith("YOUR-")));

const TIMEOUT_MS = 40_000;

const missing = (key: string | undefined) => !key || key.startsWith("YOUR-");

/** Tries one backup by name ("groq" or "openrouter"). Returns the text (or null) and notes that explain what happened. */
async function findModel(p: Provider): Promise<string | null> {
  try {
    const res = await fetch(p.url.replace("/chat/completions", "/models"), { headers: { Authorization: `Bearer ${p.key}`, ...p.extraHeaders }, cache: "no-store" });
    if (!res.ok) return null;
    const ids: string[] = ((await res.json()).data ?? []).map((m: { id: string }) => m.id);
    const bad = /(whisper|guard|tts|playai|embed|moderation|ocr|transcribe|vision-preview|safeguard)/i;
    return PREFERRED.find((m) => ids.includes(m)) ?? ids.find((id) => !bad.test(id)) ?? null;
  } catch {
    return null;
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Tries one backup by name ("groq" or "openrouter"). Returns the text (or null) and notes that explain what happened. */
export async function askBackup(system: string, user: string, only: string): Promise<{ text: string | null; notes: string[] }> {
  const p = providers().find((x) => x.name === only);
  if (!p) return { text: null, notes: [`${only}: unknown provider`] };
  if (missing(p.key)) return { text: null, notes: [`${p.name}: no key in .env.local (or the server was not restarted)`] };

  const started = Date.now();
  let model = p.model;
  let useJsonMode = true;
  let waited = false;
  let lookedUp = false;
  let last = "";

  for (let attempt = 0; attempt < 5; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(p.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}`, ...p.extraHeaders },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        cache: "no-store",
        signal: controller.signal,
      });
      const raw = await res.text();
      if (res.ok) {
        const text: string = JSON.parse(raw).choices?.[0]?.message?.content ?? "";
        if (!text.trim()) return { text: null, notes: [`${p.name}: empty answer`] };
        resolved[p.name] = model;
        const usage = JSON.parse(raw).usage as { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined;
        if (usage) {
          const header = (n: string) => {
            const v = Number(res.headers.get(n));
            return res.headers.get(n) !== null && Number.isFinite(v) ? v : null;
          };
          const prompt = usage.prompt_tokens ?? 0;
          const completion = usage.completion_tokens ?? 0;
          await recordUsage({
            provider: p.name as "groq" | "openrouter",
            model,
            prompt,
            completion,
            total: usage.total_tokens ?? prompt + completion,
            remainingTokens: header("x-ratelimit-remaining-tokens"), // Groq: tokens left this minute
            remainingRequests: header("x-ratelimit-remaining-requests"), // Groq: requests left today
          });
        }
        console.log(`[backup-ai] ${p.name} (${model}) answered in ${((Date.now() - started) / 1000).toFixed(1)}s`);
        return { text, notes: [] };
      }
      console.error(`[backup-ai] ${p.name} error ${res.status}`, raw.slice(0, 400));
      if (res.status === 401) return { text: null, notes: [`${p.name}: key rejected (wrong or deleted key)`] };
      if (res.status === 429 && !waited) {
        waited = true; // a short wait usually clears a per-minute limit
        await wait(4000);
        continue;
      }
      if (res.status === 429) return { text: null, notes: [`${p.name}: limit reached, wait a minute`] };
      if (/response_format|json_object|json mode/i.test(raw) && useJsonMode) {
        useJsonMode = false;
        continue;
      }
      if ((res.status === 400 || res.status === 404) && /model/i.test(raw) && !lookedUp) {
        lookedUp = true; // the model name is not available to this key: ask which ones are
        const found = await findModel(p);
        if (found && found !== model) {
          model = found;
          continue;
        }
      }
      last = `error ${res.status}: ${raw.slice(0, 140)}`;
      break;
    } catch (e) {
      const timedOut = e instanceof Error && e.name === "AbortError";
      console.error(`[backup-ai] ${p.name} failed`, e instanceof Error ? e.message : e);
      last = timedOut ? "took too long" : "could not connect";
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  return { text: null, notes: [`${p.name}: ${last || "failed"}`] };
}
