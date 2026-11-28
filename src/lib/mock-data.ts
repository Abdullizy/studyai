// Shared question types and labels. (Sample data has been removed.)

export type QuestionType = "mcq" | "truefalse" | "short" | "fill" | "theory";

export const questionTypeLabels: Record<QuestionType, string> = {
  mcq: "Quiz",
  truefalse: "True / False",
  short: "Short answer",
  fill: "Fill in the blank",
  theory: "Theory",
};

export type Question = {
  id: string | number;
  type: QuestionType;
  text: string;
  options?: string[];
  answer: string;
  guide?: string;
  marks: number;
};
