"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { QuestionType } from "@/lib/mock-data";

export type ExamQuestion = { id: string; type: QuestionType; text: string; options: string[] | null; marks: number };

const letters = ["A", "B", "C", "D", "E"];

export function AnswerArea({
  q,
  value,
  onChange,
}: {
  q: ExamQuestion;
  value: string;
  onChange: (value: string, immediate: boolean) => void;
}) {
  if (q.type === "mcq" || q.type === "truefalse") {
    return (
      <RadioGroup className="gap-3" aria-label="Choose one answer" value={value} onValueChange={(v) => onChange(v, true)}>
        {(q.options ?? []).map((o, i) => (
          <Label
            key={o + i}
            htmlFor={`opt-${q.id}-${i}`}
            className="flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-4 text-base font-normal transition-colors hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent"
          >
            <RadioGroupItem value={o} id={`opt-${q.id}-${i}`} />
            {q.type === "mcq" && <span className="font-semibold text-muted-foreground">{letters[i]}.</span>}
            <span>{o}</span>
          </Label>
        ))}
      </RadioGroup>
    );
  }

  if (q.type === "theory") {
    const words = value.trim() ? value.trim().split(/\s+/).length : 0;
    return (
      <div className="space-y-2">
        <Label htmlFor={`ans-${q.id}`}>Your answer</Label>
        <Textarea id={`ans-${q.id}`} rows={10} placeholder="Write your answer here" value={value} onChange={(e) => onChange(e.target.value, false)} />
        <p className="text-sm text-muted-foreground">
          {words} words. Write in full sentences. This question is worth {q.marks} marks.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={`ans-${q.id}`}>Your answer</Label>
      <Input id={`ans-${q.id}`} placeholder="Type your answer" className="max-w-md" value={value} onChange={(e) => onChange(e.target.value, false)} autoComplete="off" />
    </div>
  );
}
