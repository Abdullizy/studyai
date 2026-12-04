"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { enterCode } from "@/app/x/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CodeEntryForm({ token, expiresInMs }: { token: string; expiresInMs: number }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [end] = useState(() => Date.now() + expiresInMs);
  const [left, setLeft] = useState(Math.ceil(expiresInMs / 1000));

  useEffect(() => {
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) router.refresh();
    }, 500);
    return () => clearInterval(id);
  }, [end, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await enterCode(token, code);
      if (r.error) {
        setBusy(false);
        setError(r.error);
        if (r.done) router.refresh();
        return;
      }
      router.replace(r.done ? `/x/${token}/done` : `/x/${token}/exam`);
    } catch {
      setBusy(false);
      setError("Could not reach the server. Check your internet and try again.");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-center text-3xl font-bold tabular-nums text-destructive" role="timer">
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </p>
      <div className="space-y-2">
        <Label htmlFor="code">Your code</Label>
        <Input
          id="code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
          className="text-center font-mono text-2xl tracking-[0.3em]"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          autoFocus
        />
      </div>
      {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={busy || code.length !== 6}>
        {busy && <Loader2 className="animate-spin" />} Start the exam
      </Button>
      <p className="text-center text-xs text-muted-foreground">The timer starts when you press the button.</p>
    </form>
  );
}
