"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BatteryFull, Check, CheckCircle2, Copy, ExternalLink, Loader2, Wifi } from "lucide-react";
import { cancelExamPass, createLink, verifyForExam } from "@/app/e/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Brief = { title: string; subject: string | null; minutes: number; questions: number };
type Step = "login" | "confirm" | "link";

function formatSerial(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12).replace(/(.{4})(?=.)/g, "$1-");
}

export function EntryFlow({ share, title, subject }: { share: string; title: string; subject: string | null }) {
  const [step, setStep] = useState<Step>("login");
  const [serial, setSerial] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [checks, setChecks] = useState({ power: false, stay: false, network: false });
  const [link, setLink] = useState<{ url: string; code: string; expiresAt: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [copied, setCopied] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await verifyForExam(share, serial, password);
      if (r.error || !r.name || !r.exam) return setError(r.error ?? "Could not log in.");
      setName(r.name);
      setBrief(r.exam);
      setPassword("");
      setStep("confirm");
    } catch {
      setError("Could not reach the server. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function notMe() {
    await cancelExamPass(share).catch(() => {});
    setStep("login");
    setSerial("");
    setChecks({ power: false, stay: false, network: false });
  }

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await createLink(share);
      if (res.error || !res.token || !res.code) return setError(res.error ?? "Could not make the link.");
      setLink({ url: `${window.location.origin}/x/${res.token}`, code: res.code, expiresAt: Date.now() + (res.expiresInMs ?? 120000) });
      setStep("link");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!link) return;
    const tick = () => setLeft(Math.max(0, Math.ceil((link.expiresAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [link]);

  async function copyCode() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (older browser, permissions) - the code stays visible on screen to type by hand.
    }
  }

  const allChecked = checks.power && checks.stay && checks.network;

  if (step === "login") {
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {subject && <p className="mt-1 text-muted-foreground">{subject}</p>}
        <p className="mt-3 text-muted-foreground">Log in with your serial number and password.</p>
        <Card className="mt-6">
          <CardContent className="p-6">
            <form onSubmit={login} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="serial">Serial number</Label>
                <Input id="serial" value={serial} onChange={(e) => setSerial(formatSerial(e.target.value))} placeholder="XXXX-XXXX-XXXX" autoComplete="username" className="font-mono text-lg tracking-wider" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </div>
              {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">{error}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={busy || serial.replace(/-/g, "").length !== 12 || !password}>
                {busy && <Loader2 className="animate-spin" />} Continue
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              New here and have the exam link?{" "}
              <Link href={`/register?next=${encodeURIComponent(`/e/${share}`)}`} className="font-semibold text-primary hover:underline">
                Create your account
              </Link>
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  if (step === "confirm" && brief) {
    return (
      <>
        <p className="text-sm text-muted-foreground">Is this you?</p>
        <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
        <Card className="mt-5">
          <CardContent className="space-y-1 p-5">
            <p className="font-semibold">{brief.title}</p>
            {brief.subject && <p className="text-sm text-muted-foreground">{brief.subject}</p>}
            <p className="text-sm text-muted-foreground">{brief.questions} questions, {brief.minutes} minutes</p>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardContent className="space-y-4 p-5">
            <p className="font-semibold">Before you start</p>
            {[
              { k: "power" as const, icon: <BatteryFull className="h-4 w-4" />, text: "My phone or laptop is fully charged." },
              { k: "stay" as const, icon: <CheckCircle2 className="h-4 w-4" />, text: "I will stay on the exam page. Leaving it, switching apps or copy and paste is a warning the first time and closes the exam the second time. Refreshing too often also closes it." },
              { k: "network" as const, icon: <Wifi className="h-4 w-4" />, text: "I have checked my internet connection and it is working well." },
            ].map((c) => (
              <label key={c.k} className="flex cursor-pointer items-start gap-3 text-sm">
                <Checkbox checked={checks[c.k]} onCheckedChange={(v) => setChecks((s) => ({ ...s, [c.k]: v === true }))} className="mt-0.5" />
                <span className="flex gap-2">{c.icon}<span>{c.text}</span></span>
              </label>
            ))}
          </CardContent>
        </Card>

        {error && <p role="alert" className="mt-4 rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">{error}</p>}
        <div className="mt-4 grid gap-2">
          <Button size="lg" onClick={generate} disabled={busy || !allChecked}>
            {busy && <Loader2 className="animate-spin" />} Yes, that is me. Make my exam link
          </Button>
          <Button variant="outline" onClick={notMe} disabled={busy}>No, that is not me</Button>
        </div>
        <p className="mt-3 text-center text-xs text-muted-foreground">The link and code last 2 minutes after you press the button.</p>
      </>
    );
  }

  if (step === "link" && link) {
    const expired = left === 0;
    const mm = String(Math.floor(left / 60));
    const ss = String(left % 60).padStart(2, "0");
    return (
      <>
        <h1 className="text-3xl font-bold tracking-tight">{expired ? "Time is up" : "Your exam link is ready"}</h1>
        {expired ? (
          <p role="alert" className="mt-4 rounded-lg bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive">
            The 2 minutes ended, so this link has expired. Tell your teacher so you can get a retry.
          </p>
        ) : (
          <>
            <p className="mt-2 text-muted-foreground">Tap “Copy code”, then “Open my exam” and paste it in. It only works in this browser.</p>
            <Card className="mt-5">
              <CardContent className="space-y-4 p-5 text-center">
                <p className="text-4xl font-bold tabular-nums text-destructive" role="timer">{mm}:{ss}</p>
                <div>
                  <p className="text-sm font-semibold text-muted-foreground">Your code</p>
                  <p className="break-all font-mono text-3xl font-bold tracking-[0.25em] sm:text-4xl sm:tracking-[0.3em]">{link.code}</p>
                </div>
                <div className="grid gap-2">
                  <Button type="button" variant="outline" size="lg" className="w-full" onClick={copyCode}>
                    {copied ? <Check /> : <Copy />} {copied ? "Code copied" : "Copy code"}
                  </Button>
                  <Button asChild size="lg" className="w-full">
                    <a href={link.url} target="_blank" rel="noopener">
                      Open my exam <ExternalLink />
                    </a>
                  </Button>
                </div>
                <p className="break-all text-xs text-muted-foreground">{link.url}</p>
              </CardContent>
            </Card>
            <p className="mt-3 text-center text-sm text-muted-foreground">Keep this page open in case you need the code again.</p>
          </>
        )}
      </>
    );
  }
  return null;
}
