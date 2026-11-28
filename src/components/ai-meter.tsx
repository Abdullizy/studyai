"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Flame, Gauge } from "lucide-react";
import { cn } from "@/lib/utils";

type Provider = {
  name: "gemini" | "groq" | "openrouter";
  model: string | null;
  usedToday: number;
  usedMonth: number;
  callsToday: number;
  period: "day" | "month";
  limit: number | null;
  remaining: number | null;
  remainingTokensMinute: number | null;
  remainingRequestsDay: number | null;
  lastAt: string | null;
};
type Summary = { totalToday: number; totalMonth: number; providers: Provider[]; error?: string };

const label = { gemini: "Gemini", groq: "Groq", openrouter: "OpenRouter" } as const;
const n = (v: number) => v.toLocaleString("en-US");
const short = (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 10_000 ? `${Math.round(v / 1000)}K` : n(v));

export function AiMeter() {
  const [data, setData] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [burn, setBurn] = useState(0); // tokens used since the AI started working
  const [flash, setFlash] = useState(false);
  const baseline = useRef<number | null>(null);
  const last = useRef<number | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/usage", { cache: "no-store" });
      if (!res.ok) return;
      const json: Summary = await res.json();
      setData(json);
      if (json.error) return;
      if (last.current !== null && json.totalToday > last.current) {
        setFlash(true);
        setTimeout(() => setFlash(false), 900);
      }
      last.current = json.totalToday;
      if (busyRef.current) {
        if (baseline.current === null) baseline.current = json.totalToday;
        setBurn(json.totalToday - baseline.current);
      }
    } catch {
      /* ignore: the meter must never break the page */
    }
  }, []);

  useEffect(() => {
    void load();
    const slow = setInterval(() => !busyRef.current && void load(), 20_000);
    const fast = setInterval(() => busyRef.current && void load(), 1_000);
    function onBusy(e: Event) {
      const b = Boolean((e as CustomEvent).detail);
      busyRef.current = b;
      setBusy(b);
      if (b) {
        baseline.current = last.current; // count the burn from this moment
        setBurn(0);
      }
      void load();
    }
    window.addEventListener("ai-busy", onBusy);
    return () => {
      clearInterval(slow);
      clearInterval(fast);
      window.removeEventListener("ai-busy", onBusy);
    };
  }, [load]);

  if (!data) return null;
  if (data.error) {
    return <div className="border-b bg-muted/50 px-4 py-1.5 text-center text-xs text-muted-foreground">{data.error}</div>;
  }
  const active = data.providers.filter((p) => p.usedMonth > 0 || p.limit !== null);

  return (
    <div className="border-b bg-muted/40" aria-label="AI tokens">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 text-xs sm:px-6">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-primary" />
          <span className="font-semibold text-muted-foreground">AI tokens today</span>
          <span className={cn("font-mono text-sm font-bold tabular-nums transition-colors", flash && "text-warning")}>{n(data.totalToday)}</span>
          {busy && (
            <span className="flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 font-semibold text-warning">
              <Flame className="h-3.5 w-3.5 animate-pulse" /> AI is working{burn > 0 ? ` · +${n(burn)} used` : ""}
            </span>
          )}
        </div>
        {active.map((p) => {
          const used = p.period === "day" ? p.usedToday : p.usedMonth;
          const pct = p.limit ? Math.min(100, (used / p.limit) * 100) : 0;
          const low = p.limit !== null && p.remaining !== null && p.remaining < p.limit * 0.15;
          return (
            <div key={p.name} className="flex items-center gap-2" title={`${label[p.name]}${p.model ? ` (${p.model})` : ""}: ${n(p.usedToday)} used today, ${n(p.usedMonth)} this month, ${p.callsToday} requests today`}>
              <span className="font-semibold">{label[p.name]}</span>
              {p.limit !== null ? (
                <>
                  <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-border sm:inline-block">
                    <span className={cn("block h-full rounded-full transition-all", low ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
                  </span>
                  <span className={cn("tabular-nums", low ? "font-semibold text-destructive" : "text-muted-foreground")}>
                    {short(p.remaining ?? 0)} left of {short(p.limit)}/{p.period}
                  </span>
                </>
              ) : (
                <span className="tabular-nums text-muted-foreground">{short(used)} used {p.period === "day" ? "today" : "this month"}</span>
              )}
              {p.name === "groq" && p.remainingRequestsDay !== null && <span className="hidden text-muted-foreground md:inline">· {n(p.remainingRequestsDay)} requests left today</span>}
            </div>
          );
        })}
        {active.length === 0 && <span className="text-muted-foreground">No AI used yet. Numbers appear after you generate questions.</span>}
      </div>
    </div>
  );
}
