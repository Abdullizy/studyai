"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { confirmSerial } from "@/app/student/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export function SerialReveal({ name, serial, next }: { name: string; serial: string; next?: string }) {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function done() {
    setBusy(true);
    setError(null);
    try {
      const res = await confirmSerial();
      if (res.error) {
        setBusy(false);
        return setError(res.error);
      }
      router.push(next ?? "/?registered=1");
    } catch {
      setBusy(false);
      setError("Could not reach the server. Try again.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-center">
        <p className="text-sm text-muted-foreground">Welcome, {name}</p>
        <h1 className="text-2xl font-bold">Your serial number</h1>
      </div>
      <div className="rounded-2xl border-2 border-primary/30 bg-accent/40 p-6 text-center">
        <p className="select-all break-all font-mono text-3xl font-bold tracking-widest sm:text-4xl">{serial.replace(/(.{4})(?=.)/g, "$1-")}</p>
      </div>
      <div className="flex gap-3 rounded-lg bg-warning/10 p-4 text-sm text-warning">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
        <p>
          <span className="font-semibold">You will not see this again.</span> This serial number is how you log in, together with your password. Memorize it now. If you forget it, you must meet your teacher.
        </p>
      </div>
      <label className="flex cursor-pointer items-start gap-3 text-sm font-medium">
        <Checkbox checked={ok} onCheckedChange={(v) => setOk(v === true)} className="mt-0.5" />I have memorized my serial number
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Button size="lg" className="w-full" disabled={!ok || busy} onClick={done}>
        {busy && <Loader2 className="animate-spin" />} Okay, continue to log in
      </Button>
    </div>
  );
}
