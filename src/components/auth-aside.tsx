"use client";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";

const steps = [
  { title: "Upload your notes", body: "A PDF, a Word file or a photo of a textbook page." },
  { title: "Pick your questions", body: "Review what the AI wrote, then keep, edit or replace each one." },
  { title: "Give each student a code", body: "They enter it, sit the timed exam and get marked automatically." },
];

export function AuthAside() {
  const isSignup = usePathname() === "/signup";
  return (
    <aside className="hidden flex-col bg-primary p-12 text-primary-foreground lg:flex">
      <Logo light />
      <div className="mt-14 max-w-md">
        <h2 className="text-4xl font-bold leading-tight tracking-tight">
          {isSignup ? "From class notes to a marked exam in minutes." : "Welcome back to StudyAI."}
        </h2>
        {isSignup && (
          <ol className="mt-8 space-y-5">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-sm font-bold">{i + 1}</span>
                <div>
                  <p className="font-semibold">{s.title}</p>
                  <p className="text-sm text-primary-foreground/80">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="mt-auto pt-10 text-sm text-primary-foreground/70">Built for teachers.</p>
    </aside>
  );
}
