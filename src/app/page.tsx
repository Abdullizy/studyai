import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { StudentLoginForm } from "@/components/student-login-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { currentStudent } from "@/lib/student-auth";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: { registered?: string; next?: string } }) {
  const student = await currentStudent().catch(() => null);
  if (student) redirect("/dashboard");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <Button asChild variant="outline" size="sm">
            <Link href="/teacher">Teacher / Lecturer</Link>
          </Button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <h1 className="text-3xl font-bold tracking-tight">Student log in</h1>
          <p className="mt-2 text-muted-foreground">Use your serial number and password.</p>
          {searchParams.registered && (
            <p role="status" className="mt-4 rounded-lg bg-success/10 px-3.5 py-2.5 text-sm font-medium text-success">
              Your account is ready. Log in with the serial number you just memorized.
            </p>
          )}
          <Card className="mt-6">
            <CardContent className="p-6">
              <StudentLoginForm next={searchParams.next} />
            </CardContent>
          </Card>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
