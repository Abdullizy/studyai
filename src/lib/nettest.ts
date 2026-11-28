// CLIENT. Measures delay and download speed before a student is given their link.
// These were tightened from the original 3 Mbps / 500 ms: ordinary mobile data networks
// often sit above 500 ms ping even when perfectly fine for a text-based exam, so the old
// number rejected a lot of students who would have had no trouble. The exam itself only
// ever sends small text answers, so this still comfortably covers it.
export const MIN_MBPS = 2;
export const MAX_PING_MS = 1200;

export type NetResult = { ok: boolean; mbps: number; pingMs: number; reason?: string };

async function get(url: string, ms: number) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { cache: "no-store", signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function testNetwork(): Promise<NetResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { ok: false, mbps: 0, pingMs: 0, reason: "No internet connection." };
  try {
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      const r = await get(`/api/ping?t=${Date.now()}${i}`, 4000);
      if (!r.ok) throw new Error("ping");
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    const pingMs = Math.round(times[1]); // median of 3

    const t0 = performance.now();
    const res = await get(`/api/speedtest?t=${Date.now()}`, 10000);
    const buf = await res.arrayBuffer();
    const secs = Math.max(0.05, (performance.now() - t0) / 1000);
    const mbps = Math.round(((buf.byteLength * 8) / secs / 1_000_000) * 10) / 10;

    if (pingMs > MAX_PING_MS) return { ok: false, mbps, pingMs, reason: "Your network is too slow to respond." };
    if (mbps < MIN_MBPS) return { ok: false, mbps, pingMs, reason: "Your internet speed is too low." };
    return { ok: true, mbps, pingMs };
  } catch {
    return { ok: false, mbps: 0, pingMs: 0, reason: "No internet connection." };
  }
}
