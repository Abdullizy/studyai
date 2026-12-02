"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { reportSuspicious, saveEntryAnswer, saveProgress, submitEntry, syncEntryAnswers } from "@/app/x/actions";
import { AnswerArea, type ExamQuestion } from "@/components/answer-area";
import { CountdownPill } from "@/components/countdown-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { questionTypeLabels } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

function formatTime(total: number) {
  const h = Math.floor(total / 3600);
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
}

export function ExamRunner({
  token,
  title,
  questions,
  initialAnswers,
  initialIndex,
  deadlineMs,
  serverNowMs,
  initialLeaves,
  refreshNotice,
  maxRefreshes,
}: {
  token: string;
  title: string;
  questions: ExamQuestion[];
  initialAnswers: Record<string, string>;
  initialIndex: number;
  deadlineMs: number;
  serverNowMs: number;
  initialLeaves: number;
  refreshNotice: { from: number; used: number } | null;
  /** Passed down from entry.ts's MAX_REFRESHES, rather than repeated as a separate hardcoded number
   * here, so the on-screen warning can never drift out of sync with what's actually enforced again. */
  maxRefreshes: number;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(initialIndex);
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [skew] = useState(() => serverNowMs - Date.now()); // fixes a wrong clock on the student's device
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.floor((deadlineMs - serverNowMs) / 1000)));
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const finished = useRef(false);
  const [leaves, setLeaves] = useState(initialLeaves);
  const [closedMsg, setClosedMsg] = useState(false);
  const unsynced = useRef<Set<string>>(new Set());

  // Counts one suspicious event. The first is a warning, the second closes the exam.
  async function suspicious(kind: string) {
    if (finished.current) return;
    setLeaves((n) => n + 1);
    try {
      const r = await reportSuspicious(token, kind);
      if (r.count !== undefined) setLeaves(r.count);
      if (r.closed) {
        finished.current = true;
        setClosedMsg(true);
        router.replace(`/x/${token}/done`);
      }
    } catch {
      // offline: the answers stay on the page; the server counts it when the exam is submitted or the next event arrives
    }
  }

  // Leaving the page (another tab or app, phone locked) counts only after 1.5 seconds away, so a reload is not counted as leaving.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let away = false;
    const gone = () => {
      if (timer || finished.current) return;
      timer = setTimeout(() => {
        timer = null;
        if (!away) {
          away = true;
          void suspicious("leave");
        }
      }, 1500);
    };
    const back = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      away = false;
    };
    const onVis = () => (document.visibilityState === "hidden" ? gone() : back());
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", gone);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", gone);
      window.removeEventListener("focus", back);
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Keep the screen awake while the exam runs (where the browser allows it).
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const get = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
        lock = (await nav.wakeLock?.request("screen")) ?? null;
      } catch {
        lock = null;
      }
    };
    void get();
    const onVis = () => document.visibilityState === "visible" && void get();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release().catch(() => {});
    };
  }, []);

  // When the internet comes back, send the answers that could not be saved.
  useEffect(() => {
    async function flush() {
      if (finished.current || unsynced.current.size === 0) return;
      const batch: Record<string, string> = {};
      unsynced.current.forEach((id) => (batch[id] = answersRef.current[id] ?? ""));
      try {
        const res = await syncEntryAnswers(token, batch);
        if (!res.error) {
          unsynced.current.clear();
          setSaveState("saved");
        }
      } catch {
        /* still offline */
      }
    }
    window.addEventListener("online", flush);
    const id = setInterval(flush, 10000);
    return () => {
      window.removeEventListener("online", flush);
      clearInterval(id);
    };
  }, [token]);

  async function finish() {
    if (finished.current) return;
    finished.current = true;
    setSubmitting(true);
    setSubmitError(null);
    Object.values(timers.current).forEach(clearTimeout);
    let res: { error?: string };
    try {
      res = await submitEntry(token, answersRef.current);
    } catch {
      res = { error: "Could not reach the server. Check your internet and press Submit again. Your answers are kept." };
    }
    if (res.error) {
      finished.current = false;
      setSubmitting(false);
      setSubmitError(res.error);
      return;
    }
    router.replace(`/x/${token}/done`);
  }

  useEffect(() => {
    const tick = setInterval(() => {
      const left = Math.max(0, Math.floor((deadlineMs - (Date.now() + skew)) / 1000));
      setRemaining(left);
      if (left === 0) void finish();
    }, 1000);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function change(questionId: string, value: string, immediate: boolean) {
    setAnswers((a) => ({ ...a, [questionId]: value }));
    setSaveState("saving");
    clearTimeout(timers.current[questionId]);
    timers.current[questionId] = setTimeout(
      async () => {
        try {
          const res = await saveEntryAnswer(token, questionId, value);
          if (res.error) throw new Error(res.error);
          unsynced.current.delete(questionId);
          setSaveState("saved");
        } catch {
          unsynced.current.add(questionId);
          setSaveState("error");
        }
      },
      immediate ? 0 : 800
    );
  }

  function go(i: number) {
    setIndex(i);
    void saveProgress(token, i).catch(() => {});
  }

  const q = questions[index];
  const answered = (id: string) => Boolean(answers[id]?.trim());
  const unanswered = questions.filter((x) => !answered(x.id)).length;

  return (
    <div
      className="min-h-screen select-none [&_input]:select-text [&_textarea]:select-text"
      onCopy={(e) => {
        e.preventDefault();
        void suspicious("copy");
      }}
      onCut={(e) => {
        e.preventDefault();
        void suspicious("cut");
      }}
      onPaste={(e) => {
        e.preventDefault();
        void suspicious("paste");
      }}
    >
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <p className="truncate text-lg font-bold">{title}</p>
          <CountdownPill time={formatTime(remaining)} />
        </div>
      </header>

      {refreshNotice && (
        <div role="status" className="border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-center text-sm font-semibold text-warning">
          You refreshed the page. Questions from number {refreshNotice.from} to the end were shuffled again and their answers cleared. You have used {refreshNotice.used} of {maxRefreshes} refreshes.
          {refreshNotice.used >= maxRefreshes ? " One more refresh closes the exam." : ` ${maxRefreshes - refreshNotice.used} left before it closes.`}
        </div>
      )}
      {leaves > 0 && !closedMsg && (
        <div role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-center text-sm font-semibold text-destructive">
          Warning: you left the exam page or used copy or paste. Your teacher can see this. Do it once more and your exam will close.
        </div>
      )}
      <main className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_300px]">
        <Card>
          <CardContent className="space-y-6 p-6 sm:p-8">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-muted-foreground">
                <span>
                  Question {index + 1} of {questions.length} · {questionTypeLabels[q.type]}
                </span>
                <span aria-live="polite" className={cn(saveState === "error" && "text-destructive")}>
                  {saveState === "saving" && "Saving..."}
                  {saveState === "saved" && "All answers saved"}
                  {saveState === "error" && "Could not save. Your answers stay on this page and are sent when you submit."}
                </span>
              </div>
              <Progress value={((index + 1) / questions.length) * 100} aria-label="Exam progress" />
            </div>

            <h1 className="text-xl font-semibold leading-snug sm:text-2xl">{q.text}</h1>

            <AnswerArea key={q.id} q={q} value={answers[q.id] ?? ""} onChange={(v, immediate) => change(q.id, v, immediate)} />

            <div className="flex justify-between border-t pt-6">
              {index > 0 ? (
                <Button variant="outline" onClick={() => go(index - 1)}>
                  Previous
                </Button>
              ) : (
                <span />
              )}
              {index < questions.length - 1 ? (
                <Button onClick={() => go(index + 1)}>Next</Button>
              ) : (
                <Button onClick={() => setConfirming(true)}>Finish</Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:sticky lg:top-6">
          <CardContent className="space-y-5 p-6">
            <h2 className="font-semibold">Questions</h2>
            <nav aria-label="Question navigator" className="grid grid-cols-5 gap-2">
              {questions.map((x, i) => {
                const isCurrent = i === index;
                const isAnswered = answered(x.id);
                return (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={`Go to question ${i + 1}${isAnswered ? ", answered" : ""}`}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(
                      "grid h-11 place-items-center rounded-lg border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isAnswered && "border-primary bg-primary text-primary-foreground",
                      !isAnswered && "bg-card hover:bg-accent",
                      isCurrent && "border-[3px] border-primary",
                      isCurrent && !isAnswered && "text-primary"
                    )}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </nav>

            {confirming ? (
              <div className="space-y-3 rounded-lg bg-muted p-4 text-sm">
                <p className="font-semibold">
                  {unanswered > 0 ? `${unanswered} question${unanswered === 1 ? " is" : "s are"} not answered. ` : ""}Submit your exam now?
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <Button size="sm" className="w-full" onClick={finish} disabled={submitting}>
                    {submitting && <Loader2 className="animate-spin" />} Yes, submit
                  </Button>
                  <Button size="sm" variant="outline" className="w-full" onClick={() => setConfirming(false)} disabled={submitting}>
                    Keep working
                  </Button>
                </div>
              </div>
            ) : (
              <Button size="lg" className="w-full" onClick={() => setConfirming(true)}>
                Submit exam
              </Button>
            )}
            {submitError && (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
                {submitError}
              </p>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
