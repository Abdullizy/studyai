// CLIENT. Measures delay and download speed before a student is given their link.
//
// Ping is measured and shown, but no longer used to fail the check (see below) - only bandwidth and
// actual reachability do. Round-trip time to a server depends heavily on which region it's hosted in
// versus the student, and routinely runs 300-800ms+ on perfectly fine mobile connections even to a
// nearby server, let alone a Vercel deployment's default region if that's far from where students
// actually are. More importantly, it doesn't matter much for what this app actually does: the exam
// only ever sends small JSON answers, so even a slow round trip just means a save takes an extra
// second or two in the background - it was never going to break anything. Bandwidth (loading the page
// itself) is the thing worth gating on.
//
// Set as low as a number can be while still meaning something: 0.3 Mbps is roughly the floor at
// which a browser can reliably load this app's page at all (a few hundred KB of HTML/JS) inside a
// couple of minutes. Below that, a connection isn't "slow" so much as not really working - the kind
// of thing that would otherwise burn the student's one exam attempt partway through instead of
// being caught before the clock even starts. Above it, any ordinary connection passes without issue.
export const MIN_MBPS = 0.3;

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

  // Ping and the speed test are measured separately (and the reason, if either fails, says which one
  // and why) rather than one try/catch around both, so "the speed test server was briefly slow" can
  // never get reported as "you have no internet" - a confusing and inaccurate message for someone
  // whose connection is actually fine.
  let pingMs = 0;
  try {
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      const r = await get(`/api/ping?t=${Date.now()}${i}`, 4000);
      if (!r.ok) throw new Error("ping");
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    pingMs = Math.round(times[1]); // median of 3, for display only - not used to fail the check
  } catch {
    return { ok: false, mbps: 0, pingMs: 0, reason: "Could not reach the server. Check your connection and try again." };
  }

  try {
    const t0 = performance.now();
    const res = await get(`/api/speedtest?t=${Date.now()}`, 10000);
    if (!res.ok) throw new Error("speedtest");
    const buf = await res.arrayBuffer();
    const secs = Math.max(0.05, (performance.now() - t0) / 1000);
    const mbps = Math.round(((buf.byteLength * 8) / secs / 1_000_000) * 10) / 10;

    if (mbps < MIN_MBPS) return { ok: false, mbps, pingMs, reason: `Your internet speed is too low (measured ${mbps} Mbps, need at least ${MIN_MBPS}).` };
    return { ok: true, mbps, pingMs };
  } catch {
    return { ok: false, mbps: 0, pingMs, reason: "Could not finish the speed test. Check your connection and try again." };
  }
}
