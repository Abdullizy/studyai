import Link from "next/link";
import { Logo } from "@/components/logo";
import { EntryFlow } from "@/components/entry-flow";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent } from "@/components/ui/card";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function ExamLink({ params }: { params: { share: string } }) {
  const code = params.share.toUpperCase().slice(0, 12);
  const { data: exam } = await createAdminClient().from("exams").select("title, subject, status, closes_at").eq("share_code", code).maybeSingle();
  const closedByTime = Boolean(exam?.closes_at) && new Date(exam!.closes_at as string).getTime() <= Date.now();
  const open = exam?.status === "published" && !closedByTime;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10">
        <div className="w-full max-w-md">
          {!exam ? (
            <Card>
              <CardContent className="space-y-2 p-6 text-center">
                <p className="text-lg font-semibold">This link is not correct</p>
                <p className="text-sm text-muted-foreground">Ask your teacher to send the link again.</p>
              </CardContent>
            </Card>
          ) : !open ? (
            <Card>
              <CardContent className="space-y-2 p-6 text-center">
                <p className="text-lg font-semibold">{exam.title}</p>
                <p className="text-sm text-muted-foreground">{closedByTime ? "This exam has closed. The closing time set by your teacher has passed." : "This exam is not open right now. Wait for your teacher to open it, then try again."}</p>
                <Link href="/dashboard" className="text-sm font-semibold text-primary hover:underline">Go to my exams</Link>
              </CardContent>
            </Card>
          ) : (
            <EntryFlow share={code} title={exam.title as string} subject={(exam.subject as string | null) ?? null} />
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
