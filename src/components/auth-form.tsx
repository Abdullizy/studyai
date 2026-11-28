"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { createClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/utils";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const isSignup = mode === "signup";

  const [loading, setLoading] = useState(false);
  const urlError = params.get("error");
  const [error, setError] = useState<string | null>(
    urlError === "confirm"
      ? "That confirmation link did not work. Sign in, or create your account again."
      : urlError === "slow"
        ? "The server could not reach Supabase in time. Check your internet connection and try again."
        : urlError === "profile"
          ? "You are signed in, but this account has no teacher profile. Ask for help, or create a new teacher account."
          : null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaNeeded = isSignup && Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const supabase = createClient();
    const tooSlow = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 20000));
    const SLOW = "This is taking too long. Check your internet connection and try again.";

    if (isSignup) {
      if (captchaNeeded && !captchaToken) {
        setLoading(false);
        return setError("Please complete the verification box.");
      }
      const signUp = supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: String(form.get("name") ?? "").trim(),
            school: String(form.get("school") ?? "").trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next || "/teacher")}`,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });
      const done = await Promise.race([signUp, tooSlow]);
      setLoading(false);
      if (done === "timeout") return setError(SLOW);
      const { data, error } = done;
      if (error) {
        setCaptchaReset((n) => n + 1);
        return setError(error.message);
      }
      if (!data.session) return setNotice("Check your email and click the confirmation link, then come back to sign in.");
      router.push(next || "/teacher");
      router.refresh();
      return;
    }

    const done = await Promise.race([supabase.auth.signInWithPassword({ email, password }), tooSlow]);
    setLoading(false);
    if (done === "timeout") return setError(SLOW);
    if (done.error) return setError(done.error.message);
    router.push(next || "/teacher");
    router.refresh();
  }

  return (
    <div className="w-full max-w-md">
      <h1 className="text-3xl font-bold tracking-tight">{isSignup ? "Create a teacher account" : "Teacher sign in"}</h1>
      <p className="mt-2 text-muted-foreground">
        {isSignup ? "Build exams from your notes and see every student's score." : "Sign in to create exams and see your students' results."}
      </p>

      <form className="mt-8 space-y-5" onSubmit={onSubmit}>
        {isSignup && (
          <>
            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input id="name" name="name" autoComplete="name" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="school">School name (optional)</Label>
              <Input id="school" name="school" />
            </div>
          </>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            minLength={6}
            autoComplete={isSignup ? "new-password" : "current-password"}
            required
          />
          {isSignup && <p className="text-sm text-muted-foreground">At least 6 characters.</p>}
        </div>

        {isSignup && <TurnstileWidget onToken={setCaptchaToken} resetSignal={captchaReset} />}

        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg bg-success/10 px-3.5 py-2.5 text-sm font-medium text-success">
            {notice}
          </p>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={loading || (captchaNeeded && !captchaToken)}>
          {loading && <Loader2 className="animate-spin" />}
          {isSignup ? "Create account" : "Sign in"}
        </Button>
      </form>

      {isSignup && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="underline hover:text-foreground">Terms</Link> and{" "}
          <Link href="/privacy" className="underline hover:text-foreground">Privacy Policy</Link>.
        </p>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {isSignup ? "Already have an account? " : "New teacher? "}
        <Link href={isSignup ? "/login" : "/signup"} className="font-semibold text-primary hover:underline">
          {isSignup ? "Sign in" : "Create an account"}
        </Link>
      </p>
      <p className="mt-3 text-center text-sm text-muted-foreground">
        Student? You do not sign in here.{" "}
        <Link href="/" className="font-semibold text-primary hover:underline">
          Enter your exam code
        </Link>
      </p>
    </div>
  );
}
