"use client";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const questionTypes = [
  { id: "mcq", label: "Quiz", description: "Multiple choice, options A to D" },
  { id: "truefalse", label: "True / False", description: "Simple statements" },
  { id: "short", label: "Short answer", description: "One-line answers" },
  { id: "theory", label: "Theory", description: "Long written answers" },
  { id: "fill", label: "Fill in the blank", description: "A sentence with a missing word" },
];

export type PickerState = Record<string, { on: boolean; count: number }>;

export const initialPicker: PickerState = {
  mcq: { on: true, count: 20 },
  truefalse: { on: false, count: 0 },
  short: { on: false, count: 0 },
  theory: { on: true, count: 5 },
  fill: { on: false, count: 0 },
};

export const pickerTotal = (s: PickerState) =>
  questionTypes.reduce((sum, t) => sum + (s[t.id].on ? s[t.id].count : 0), 0);

const MAX = 50;
const clamp = (n: number) => Math.max(0, Math.min(MAX, Number.isNaN(n) ? 0 : n));

export function QuestionTypePicker({ value, onChange }: { value: PickerState; onChange: (v: PickerState) => void }) {
  const update = (id: string, patch: Partial<{ on: boolean; count: number }>) =>
    onChange({ ...value, [id]: { ...value[id], ...patch } });

  return (
    <ul className="divide-y">
      {questionTypes.map((t) => {
        const s = value[t.id];
        return (
          <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
            <div className="min-w-[160px] flex-1">
              <p className="font-semibold">{t.label}</p>
              <p className="text-sm text-muted-foreground">{t.description}</p>
            </div>
            <Button
              type="button"
              variant={s.on ? "default" : "outline"}
              className={cn("w-[72px] px-0", !s.on && "border-input text-muted-foreground")}
              aria-pressed={s.on}
              onClick={() => update(t.id, { on: !s.on, count: !s.on && s.count === 0 ? 5 : s.count })}
            >
              {s.on ? "On" : "Off"}
            </Button>
            <div className={cn("flex items-center gap-1.5", !s.on && "opacity-50")}>
              <Button type="button" variant="outline" size="icon" disabled={!s.on} aria-label={`Decrease ${t.label} questions`} onClick={() => update(t.id, { count: clamp(s.count - 1) })}>
                <Minus />
              </Button>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX}
                value={s.count}
                disabled={!s.on}
                aria-label={`Number of ${t.label} questions`}
                className="w-16 text-center"
                onChange={(e) => update(t.id, { count: clamp(parseInt(e.target.value, 10)) })}
              />
              <Button type="button" variant="outline" size="icon" disabled={!s.on} aria-label={`Increase ${t.label} questions`} onClick={() => update(t.id, { count: clamp(s.count + 1) })}>
                <Plus />
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
