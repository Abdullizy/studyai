import { redirect } from "next/navigation";
import { CodeEntryForm } from "@/components/code-entry-form";
import { Logo } from "@/components/logo";
import { Card, CardContent } from "@/components/ui/card";
import { hasAccess, isBound, loadEntry, settleEntry } from "@/lib/entry";

export const dynamic = "force-dynamic";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <Shell>
      <Card>
        <CardContent className="space-y-2 p-6 text-center">
          <p className="text-lg font-semibold">{title}</p>
          <p className="text-sm text-muted-foreground">{text}</p>
        </CardContent>
      </Card>
    </Shell>
  );
}

export default async function EnterCode({ params }: { params: { token: string } }) {
  const found = await loadEntry(params.token);
  if (!found) return <Message title="This link is not correct" text="Go back to the exam link your teacher sent and make a new one." />;
  if (!isBound(params.token)) {
    return <Message title="This link belongs to another browser" text="The exam link only works in the browser where it was made. It cannot be opened here." />;
  }
  const entry = await settleEntry(found.entry, found.exam);
  if (entry.status === "started" && hasAccess(params.token)) redirect(`/x/${params.token}/exam`);
  if (entry.status === "submitted" || entry.status === "closed" || entry.status === "started") redirect(`/x/${params.token}/done`);
  if (entry.status === "failed") return <Message title="This link has expired" text={`${entry.close_reason ?? "The link ran out of time."} Tell your teacher so you can get a retry.`} />;

  const ms = Math.max(0, new Date(entry.link_expires_at).getTime() - Date.now());
  return (
    <Shell>
      <h1 className="text-3xl font-bold tracking-tight">{found.exam.title}</h1>
      <p className="mt-2 text-muted-foreground">Type the code shown on the page where you made this link.</p>
      <Card className="mt-6">
        <CardContent className="p-6">
          <CodeEntryForm token={params.token} expiresInMs={ms} />
        </CardContent>
      </Card>
    </Shell>
  );
}
