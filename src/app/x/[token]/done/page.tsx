import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { loadEntry, settleEntry } from "@/lib/entry";

export const dynamic = "force-dynamic";

export default async function Done({ params }: { params: { token: string } }) {
  const found = await loadEntry(params.token);
  const entry = found ? await settleEntry(found.entry, found.exam) : null;
  const closed = entry?.status === "closed" || entry?.status === "failed";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10">
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            {closed ? <XCircle className="h-10 w-10 text-destructive" /> : <CheckCircle2 className="h-10 w-10 text-success" />}
            <h1 className="text-2xl font-bold">{!entry ? "Exam not found" : closed ? "Your exam has closed" : "Your exam is submitted"}</h1>
            <p className="text-sm text-muted-foreground">
              {!entry
                ? "This link is not correct."
                : closed
                  ? `${entry.close_reason ?? "The exam was closed."} Your answers up to this point were saved and marked. Speak to your teacher if this was a mistake.`
                  : "Your answers are saved and marked. Your score will show in your exams list after your teacher releases the results."}
            </p>
            <Button asChild className="mt-2">
              <Link href="/dashboard">Go to my exams</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
