import Link from "next/link";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { StudentRegisterForm } from "@/components/student-register-form";
import { Card, CardContent } from "@/components/ui/card";

export default function RegisterPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = searchParams.next && /^\/e\/[A-Za-z0-9]{4,12}$/.test(searchParams.next) ? searchParams.next : undefined;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <h1 className="text-3xl font-bold tracking-tight">Create your student account</h1>
          <p className="mt-2 text-muted-foreground">You do this once. Next you will get a serial number to memorize. You log in with it from then on.</p>
          <Card className="mt-6">
            <CardContent className="p-6">
              <StudentRegisterForm next={next} />
            </CardContent>
          </Card>
          <p className="mt-6 text-center text-sm">
            <Link href={next ?? "/"} className="font-semibold text-primary hover:underline">
              Back to log in
            </Link>
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
