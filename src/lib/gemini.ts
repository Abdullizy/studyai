// SERVER ONLY. Reads GEMINI_API_KEY from .env.local. Never import from a "use client" file.
import { askBackup, hasBackupKeys } from "@/lib/backup-ai";
import { recordUsage } from "@/lib/usage";
import type { QuestionType } from "@/lib/mock-data";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function friendly(status: number, raw: string) {
  if (status === 500 || status === 502 || status === 503 || status === 504) return "Gemini is busy right now. Wait a minute and try again.";
  if (status === 429) return "Gemini's free limit was reached. Wait a minute and try again.";
  if (status === 404) return "Gemini could not find that model. Set GEMINI_MODEL in .env.local to a model listed in Google AI Studio.";
  if (status === 400 && /API key/i.test(raw)) return "The Gemini API key is not valid. Check GEMINI_API_KEY in .env.local.";
  if (status === 401 || status === 403) return "Gemini rejected the API key. Check GEMINI_API_KEY in .env.local.";
  return `Gemini returned an error (${status}). Try again in a moment.`;
}

let working: string | null = null; // remembers the model that worked

// Ask Google which models this key can use, best (newest stable flash) first.
async function listModels(key: string): Promise<string[]> {
  try {
    const res = await fetch(`${BASE}?pageSize=200`, { headers: { "x-goog-api-key": key }, cache: "no-store" });
    if (!res.ok) return [];
    const json = await res.json();
    const names: string[] = (json.models ?? [])
      .filter((m: { supportedGenerationMethods?: string[] }) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
      .map((m: { name: string }) => String(m.name).replace(/^models\//, ""));
    const bad = /(lite|image|tts|live|audio|embed|exp|preview|robotics|computer|learnlm|gemma|aqa|imagen|veo)/;
    const version = (n: string) => parseFloat(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? "0");
    return names
      .filter((n) => n.startsWith("gemini-") && n.includes("flash") && !bad.test(n))
      .sort((x, y) => version(y) - version(x));
  } catch {
    return [];
  }
}

// Gemini can be slow, so it gets a long time. (The backups are tried first when a Groq key exists, see AI_ORDER.)
const timeoutMs = () => (90_000);

// Ask the model to skip long "thinking". Faster and cheaper for writing questions.
// Gemini 3 and newer use "thinkingLevel". Gemini 2.5 uses "thinkingBudget".
// step 0 = least thinking. If the model rejects a step (400 mentioning "think"), the next step is tried before giving up on it.
function withNoThinking(body: unknown, model: string, step: number) {
  const b = body as { generationConfig?: Record<string, unknown> };
  const major = parseFloat(model.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? "0");
  const configs = major >= 3 ? [{ thinkingLevel: "minimal" }, { thinkingLevel: "low" }] : [{ thinkingBudget: 0 }];
  const thinkingConfig = configs[step];
  if (!thinkingConfig) return body;
  return { ...b, generationConfig: { ...(b.generationConfig ?? {}), thinkingConfig } };
}

async function callGemini(body: unknown): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is missing. Add it to .env.local and restart the dev server.", 500);

  const queue: string[] = [working ?? process.env.GEMINI_MODEL ?? "gemini-2.5-flash"];
  const tried = new Set<string>();
  let discovered = false;
  let thinkStep = 0;
  const retries = new Map<string, number>();
  const timeouts = new Map<string, number>();
  let busyStatus = 0;

  while (queue.length > 0) {
    const model = queue.shift()!;
    if (tried.has(model)) continue;
    tried.add(model);

    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs());
    let res: Response;
    let raw: string;
    try {
      res = await fetch(`${BASE}/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(withNoThinking(body, model, thinkStep)),
        cache: "no-store",
        signal: controller.signal,
      });
      raw = await res.text();
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        const n = timeouts.get(model) ?? 0;
        if (n < 1 && !hasBackupKeys()) {
          // One slow answer is common. Try the same model once more before giving up.
          timeouts.set(model, n + 1);
          console.warn(`[gemini] ${model} was slow (${timeoutMs() / 1000}s), trying again`);
          tried.delete(model);
          queue.unshift(model);
          continue;
        }
        throw new GeminiError(`Gemini (${model}) took too long to answer. Try again, or ask for fewer questions.`, 504);
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }

    if (res.ok) {
      const json = JSON.parse(raw);
      const parts: { text?: string }[] = json.candidates?.[0]?.content?.parts ?? [];
      const text = parts.map((p) => p.text ?? "").join("");
      if (!text.trim()) throw new GeminiError("Gemini returned an empty answer. Try again.", 502);
      const um = json.usageMetadata as { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; totalTokenCount?: number } | undefined;
      if (um) {
        const prompt = um.promptTokenCount ?? 0;
        const completion = (um.candidatesTokenCount ?? 0) + (um.thoughtsTokenCount ?? 0); // "thinking" tokens count too
        await recordUsage({ provider: "gemini", model, prompt, completion, total: um.totalTokenCount ?? prompt + completion });
      }
      console.log(`[gemini] ${model} answered in ${((Date.now() - started) / 1000).toFixed(1)}s`);
      working = model;
      return text;
    }

    // This model does not accept the "no thinking" setting. Try again without it.
    if (res.status === 400 && thinkStep < 2 && /think/i.test(raw)) {
      thinkStep += 1;
      tried.delete(model);
      queue.unshift(model);
      continue;
    }

    // Google is overloaded: wait a moment and retry, then try other models.
    if ([500, 502, 503, 504].includes(res.status)) {
      busyStatus = res.status;
      const n = retries.get(model) ?? 0;
      if (n < 2) {
        retries.set(model, n + 1);
        await new Promise((r) => setTimeout(r, 2000 * (n + 1)));
        tried.delete(model);
        queue.unshift(model);
      } else if (!discovered) {
        discovered = true;
        queue.push(...(await listModels(key)).slice(0, 4));
      }
      continue;
    }

    if (res.status === 404) {
      if (!discovered) {
        discovered = true;
        queue.push(...(await listModels(key)).slice(0, 4));
      }
      continue;
    }

    console.error("Gemini error", model, res.status, raw.slice(0, 600));
    throw new GeminiError(friendly(res.status, raw), res.status);
  }

  if (busyStatus) throw new GeminiError("Gemini is busy right now. Wait a minute and try again.", 503);
  throw new GeminiError("None of Gemini's models were available to your key. Check the key in Google AI Studio.", 404);
}

/** Read the text out of a scanned PDF or a photo. */
export async function transcribeFile(buffer: Buffer, mimeType: string) {
  return callGemini({
    contents: [
      {
        parts: [
          { inline_data: { mime_type: mimeType, data: buffer.toString("base64") } },
          { text: "Extract all the readable text from this document exactly as written. Return only the text, no commentary." },
        ],
      },
    ],
  });
}

export type GeneratedQuestion = {
  type: QuestionType;
  text: string;
  options?: string[];
  correct_answer?: string;
  marking_guide?: string;
  marks?: number;
};

const typeHelp: Record<QuestionType, string> = {
  mcq: 'multiple choice (type "mcq")',
  truefalse: 'true or false (type "truefalse")',
  short: 'short answer (type "short")',
  fill: 'fill in the blank (type "fill")',
  theory: 'theory / essay (type "theory")',
};

async function writeBatch(notes: string, counts: Partial<Record<QuestionType, number>>, avoid: string[] = []) {
  const wanted = (Object.entries(counts) as [QuestionType, number][])
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `- ${n} x ${typeHelp[t]}`)
    .join("\n");

  const system = [
    "You are an exam writer helping a teacher.",
    "Write questions ONLY from the notes provided. Never use facts that are not in the notes.",
    "Write exactly the number of each question type requested, no more and no fewer.",
    "mcq: exactly 4 options, exactly one correct. correct_answer must be identical to one of the options.",
    'truefalse: options must be ["True","False"]. correct_answer is "True" or "False".',
    "short: a question with a brief correct_answer (one to five words).",
    'fill: the text contains a blank written as "______". correct_answer is the missing word or words.',
    "theory: an open question. Put the key points a good answer should cover in marking_guide. correct_answer is an empty string.",
    "marks: mcq 1, truefalse 1, fill 1, short 2, theory between 5 and 10.",
    "Write in the same language as the notes. Keep wording clear and suitable for students.",
  ].join("\n");

  const schema = {
    type: "ARRAY",
    items: {
      type: "OBJECT",
      properties: {
        type: { type: "STRING", enum: ["mcq", "truefalse", "short", "fill", "theory"] },
        text: { type: "STRING" },
        options: { type: "ARRAY", items: { type: "STRING" } },
        correct_answer: { type: "STRING" },
        marking_guide: { type: "STRING" },
        marks: { type: "INTEGER" },
      },
      required: ["type", "text", "correct_answer", "marks"],
    },
  };

  const userText = `Question types and amounts:\n${wanted}\n\n${avoid.length ? `Do not repeat or closely copy these existing questions:\n${avoid.map((a) => `- ${a}`).join("\n")}\n\n` : ""}NOTES:\n${notes}`;

  const geminiKey = process.env.GEMINI_API_KEY;
  const geminiReady = Boolean(geminiKey && !geminiKey.startsWith("YOUR-"));
  const backupShape =
    '\n\nReturn ONLY a JSON object of this shape: {"questions":[{"type":"mcq|truefalse|short|fill|theory","text":"...","options":["..."],"correct_answer":"...","marking_guide":"...","marks":1}]}. options is only for mcq and truefalse.';

  // Order can be changed in .env.local, for example AI_ORDER=groq,gemini,openrouter
  const groqReady = Boolean(process.env.GROQ_API_KEY && !process.env.GROQ_API_KEY.startsWith("YOUR-"));
  const order = (process.env.AI_ORDER || (groqReady ? "groq,gemini,openrouter" : "gemini,groq,openrouter")).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  // Free backup plans have small per-minute limits, so they get a shorter sample of the notes.
  const sample = (t: string) => {
    const MAX = 12_000;
    if (t.length <= MAX) return t;
    const parts = 4, size = MAX / parts, step = Math.floor((t.length - size) / (parts - 1));
    return Array.from({ length: parts }, (_, i) => t.slice(i * step, i * step + size)).join("\n\n[...]\n\n");
  };
  const userTextShort = userText.replace(notes, sample(notes));
  let raw: string | null = null;
  let firstError: unknown = null;
  const why: string[] = [];
  for (const name of order) {
    if (name === "gemini") {
      if (!geminiReady) {
        why.push("gemini: no key in .env.local");
        continue;
      }
      try {
        raw = await callGemini({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ parts: [{ text: userText }] }],
          generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.4 },
        });
        break;
      } catch (e) {
        firstError ??= e;
        why.push(`gemini: ${e instanceof Error ? e.message : "failed"}`);
      }
    } else {
      const r = await askBackup(system + backupShape, userTextShort + backupShape, name);
      why.push(...r.notes);
      if (r.text) {
        raw = r.text;
        break;
      }
    }
  }
  if (raw === null) {
    // Only Gemini was available: keep its own clear message. Otherwise explain what each AI said.
    if (why.length === 1 && firstError) throw firstError;
    throw new GeminiError(`No AI could write the questions. ${why.join(" | ")}`, 502);
  }

  const cleaned = raw.replace(/^```json\s*|```\s*$/g, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : [];
    return list as GeneratedQuestion[];
  } catch {
    throw new GeminiError("Gemini's answer could not be read. Try generating again.", 502);
  }
}


// ---------------------------------------------------------------------------
// Big exams are written in several small requests that run side by side.
// Each request gets its own part of the notes, so questions do not repeat and
// every request finishes quickly.
// ---------------------------------------------------------------------------
const BATCH_SIZE = 5; // questions per request (small = each one finishes fast)
const MAX_PARALLEL = 3; // requests at the same time (keeps the free tier happy)
const MIN_NOTES_PER_BATCH = 1000; // characters

export async function writeQuestions(notes: string, counts: Partial<Record<QuestionType, number>>, avoid: string[] = []) {
  const flat: QuestionType[] = [];
  for (const [type, n] of Object.entries(counts) as [QuestionType, number][]) {
    for (let i = 0; i < n; i++) flat.push(type);
  }
  if (flat.length <= BATCH_SIZE) return writeBatch(notes, counts, avoid);

  const wanted = Math.ceil(flat.length / BATCH_SIZE);
  const batches = Math.max(1, Math.min(wanted, Math.floor(notes.length / MIN_NOTES_PER_BATCH)));
  if (batches === 1) return writeBatch(notes, counts, avoid);

  // Deal the question types out like cards so every batch gets a mix.
  const groups: QuestionType[][] = Array.from({ length: batches }, () => []);
  flat.forEach((type, i) => groups[i % batches].push(type));

  const sliceLength = Math.ceil(notes.length / batches);
  const results: GeneratedQuestion[][] = new Array(batches);
  let next = 0;

  async function worker() {
    while (true) {
      const i = next++;
      if (i >= batches) return;
      const batchCounts: Partial<Record<QuestionType, number>> = {};
      for (const type of groups[i]) batchCounts[type] = (batchCounts[type] ?? 0) + 1;
      results[i] = await writeBatch(notes.slice(i * sliceLength, (i + 1) * sliceLength), batchCounts, avoid);
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, batches) }, worker));
  return results.flat();
}

/** Asks the AI chain (same order as question writing) one plain question and returns its text answer. */
export async function askAIText(system: string, user: string): Promise<string> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const geminiReady = Boolean(geminiKey && !geminiKey.startsWith("YOUR-"));
  const groqReady = Boolean(process.env.GROQ_API_KEY && !process.env.GROQ_API_KEY.startsWith("YOUR-"));
  const order = (process.env.AI_ORDER || (groqReady ? "groq,gemini,openrouter" : "gemini,groq,openrouter")).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  const why: string[] = [];
  for (const name of order) {
    if (name === "gemini") {
      if (!geminiReady) continue;
      try {
        return await callGemini({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ parts: [{ text: user }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        });
      } catch (e) {
        why.push(`gemini: ${e instanceof Error ? e.message : "failed"}`);
      }
    } else {
      const r = await askBackup(system, user, name);
      why.push(...r.notes);
      if (r.text) return r.text;
    }
  }
  throw new GeminiError(`No AI could answer. ${why.join(" | ")}`, 502);
}
