import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { SerialReveal } from "@/components/serial-reveal";
import { SiteFooter } from "@/components/site-footer";
import { Card, CardContent } from "@/components/ui/card";
import { pendingStudent } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function SerialPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = searchParams.next && /^\/e\/[A-Za-z0-9]{4,12}$/.test(searchParams.next) ? searchParams.next : undefined;
  const a = await pendingStudent().catch(() => null);
  if (!a || a.serial_confirmed_at) redirect("/register");
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 sm:p-8">
            <SerialReveal name={a.full_name} serial={a.serial} next={next} />
          </CardContent>
        </Card>
      </main>
      <SiteFooter />
    </div>
  );
}
