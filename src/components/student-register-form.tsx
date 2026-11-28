"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { registerStudent } from "@/app/student/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/turnstile-widget";

export function StudentRegisterForm({ next }: { next?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaNeeded = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await registerStudent(name, password, again, captchaToken);
      if (res.error) {
        setBusy(false);
        setCaptchaReset((n) => n + 1);
        return setError(res.error);
      }
      router.push(next ? `/register/serial?next=${encodeURIComponent(next)}` : "/register/serial");
    } catch {
      setBusy(false);
      setCaptchaReset((n) => n + 1);
      setError("Could not reach the server. Check your internet and try again.");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Your full real name</Label>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Abdullahi Musa" autoComplete="name" />
        <p className="text-xs text-muted-foreground">Use the name your teacher knows you by. Your results will show this name.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Choose a password</Label>
        <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        <p className="text-xs text-muted-foreground">At least 8 characters. This one password is for all your exams.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="again">Type the password again</Label>
        <Input id="again" type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
      </div>
      <TurnstileWidget onToken={setCaptchaToken} resetSignal={captchaReset} />
      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim() || !password || !again || (captchaNeeded && !captchaToken)}>
        {busy && <Loader2 className="animate-spin" />} Continue
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        By continuing you agree to the{" "}
        <Link href="/terms" className="underline hover:text-foreground">Terms</Link> and{" "}
        <Link href="/privacy" className="underline hover:text-foreground">Privacy Policy</Link>.
      </p>
      <p className="text-center text-sm text-muted-foreground">
        Already have a serial number?{" "}
        <Link href="/" className="font-semibold text-primary hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
