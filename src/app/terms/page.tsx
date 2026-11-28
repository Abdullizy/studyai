import Link from "next/link";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Terms of Service - StudyAI" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: November 25, 2026</p>

        <div className="mt-6 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          This is a plain-language starting point, not finished legal advice. It accurately describes what this
          service actually does, but it hasn&apos;t been reviewed by a lawyer - have someone who can give legal
          advice in Nigeria check it (especially since this app is normally used by students, some of whom may be
          minors) before relying on it for real.
        </div>

        <Section title="1. Who this is">
          <p>
            StudyAI is operated by Amodu Abdullahi (LASUED), contact abdullahiamodu819@gmail.com. These Terms apply
            to anyone who uses it: teachers who create exams and students who take them.
          </p>
        </Section>

        <Section title="2. Accounts">
          <p>
            Teachers sign in with an email and password. Students create an account with their real name and a
            password and are given a serial number used to log in from then on. You are responsible for keeping
            your password and serial number private and for everything done from your account. Tell abdullahiamodu819@gmail.com
            if you think your account has been used by someone else.
          </p>
        </Section>

        <Section title="3. Taking an exam">
          <p>
            Exams are timed and, once started, run against a server-side clock that does not stop if you close the
            page. To discourage cheating, the exam page records when you leave the tab or switch apps, and blocks
            copy and paste; repeating this after a warning, or refreshing the page too many times, closes the exam
            automatically. By starting an exam you agree to this monitoring and to not attempt to get around it
            (for example, by using a second device, getting answers from someone else, or sharing your serial
            number or exam code with another person).
          </p>
          <p>
            If something goes wrong on our end (a bug, an outage, a wrongly closed exam), your teacher can give you
            a retry. We don&apos;t promise a retry for problems on your end, like your own internet connection or
            device.
          </p>
        </Section>

        <Section title="4. AI-generated questions">
          <p>
            Question text may be written by an AI model from notes the teacher uploads. AI-written questions can
            contain mistakes. Teachers are expected to review questions, marking guides and correct answers before
            opening an exam to students; Amodu Abdullahi does not guarantee that AI-generated content is
            accurate or fit for grading purposes.
          </p>
        </Section>

        <Section title="5. Acceptable use">
          <p>
            Don&apos;t use this service to harass anyone, to impersonate another person, to try to access another
            account, to interfere with the service (for example, by overloading it or probing it for
            vulnerabilities), or for anything unlawful. Teachers are responsible for the accuracy of the exam
            content they upload and for having the right to use it.
          </p>
        </Section>

        <Section title="6. Availability and &quot;as is&quot; service">
          <p>
            This service is provided as is and as available, without warranties of any kind. It depends on
            third-party services (including Supabase and one or more AI providers) that can be slow, unavailable or
            changed without notice, which can affect exam creation, marking or timing. To the fullest extent the law
            allows, Amodu Abdullahi is not liable for indirect, incidental or consequential damages, or for
            lost grades, lost data or lost time, arising from use of the service.
          </p>
        </Section>

        <Section title="7. Ending access">
          <p>
            An account can be locked or removed if these Terms are broken, including attempts to cheat or to
            interfere with the service. A student or teacher can ask abdullahiamodu819@gmail.com to close their account at any
            time.
          </p>
        </Section>

        <Section title="8. Changes">
          <p>We may update these Terms from time to time. Continuing to use the service after a change means you accept the update.</p>
        </Section>

        <Section title="9. Governing law">
          <p>These Terms are governed by the laws of Nigeria, without regard to conflict-of-law rules.</p>
        </Section>

        <Section title="10. Contact">
          <p>Questions about these Terms: abdullahiamodu819@gmail.com.</p>
        </Section>

        <p className="mt-10 text-sm">
          See also our <Link href="/privacy" className="font-semibold text-primary hover:underline">Privacy Policy</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
