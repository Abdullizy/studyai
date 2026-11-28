import { Clock } from "lucide-react";

// Static preview. A real countdown will be wired up later.
export function CountdownPill({ time = "42:15" }: { time?: string }) {
  return (
    <div
      className="flex items-center gap-2 rounded-full bg-destructive/10 px-4 py-2 text-lg font-bold tabular-nums text-destructive"
      role="timer"
      aria-label={`${time} left`}
    >
      <Clock className="h-5 w-5" />
      {time} left
    </div>
  );
}
