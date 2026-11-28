// Pure helpers (no database): choosing each student's fixed question set and reshuffling.
import { randomInt } from "crypto";

export function shuffled<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** How many questions to take from each type so the student's set keeps the same mix as the full pool. */
export function allocate(sizes: Record<string, number>, k: number): Record<string, number> {
  const total = Object.values(sizes).reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  if (total === 0) return out;
  const want = Math.min(k, total);
  let used = 0;
  const rest: { t: string; frac: number }[] = [];
  for (const [t, n] of Object.entries(sizes)) {
    const exact = (want * n) / total;
    out[t] = Math.min(n, Math.floor(exact));
    used += out[t];
    rest.push({ t, frac: exact - Math.floor(exact) + Math.random() * 1e-6 });
  }
  rest.sort((a, b) => b.frac - a.frac);
  let guard = 0;
  while (used < want && guard++ < 1000) {
    for (const r of rest) {
      if (used >= want) break;
      if (out[r.t] < sizes[r.t]) {
        out[r.t]++;
        used++;
      }
    }
  }
  return out;
}

/** Random questions for one student (fair mix by type), in random order. k = null means everything. */
export function pickIds(pool: { id: string; type: string }[], k: number | null): string[] {
  if (!k || k >= pool.length) return shuffled(pool.map((q) => q.id));
  const byType: Record<string, string[]> = {};
  for (const q of pool) (byType[q.type] ??= []).push(q.id);
  const sizes = Object.fromEntries(Object.entries(byType).map(([t, ids]) => [t, ids.length]));
  const quota = allocate(sizes, k);
  const chosen: string[] = [];
  for (const [t, n] of Object.entries(quota)) chosen.push(...shuffled(byType[t]).slice(0, n));
  return shuffled(chosen);
}

/** A random order of option positions, for example [2,0,3,1]. */
export const optionOrder = (n: number) => shuffled(Array.from({ length: n }, (_, i) => i));

export type PlanRow = { question_id: string; type: string; optionCount: number; position: number; option_order: number[] | null };

/**
 * A student refreshed. From (current position - wipe) to the end, the same questions are moved around
 * and their options reshuffled. The first part is not touched. Returns the new rows and the first position that changed.
 */
export function reshuffleTail<T extends { question_id: string; type: string; optionCount: number }>(rows: T[], currentIndex: number, wipe: number) {
  const start = Math.max(0, Math.min(rows.length, currentIndex) - wipe);
  const tail = shuffled(rows.slice(start));
  const out = tail.map((r, i) => ({
    question_id: r.question_id,
    position: start + i,
    option_order: r.type === "mcq" && r.optionCount > 1 ? optionOrder(r.optionCount) : null,
  }));
  return { start, rows: out };
}
