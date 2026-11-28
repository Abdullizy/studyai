import Link from "next/link";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";

export const metadata = { title: "Privacy Policy - StudyAI" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center px-4 sm:px-6">
          <Logo />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: November 25, 2026</p>

        <div className="mt-6 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          This accurately describes what this codebase actually collects and sends, but it isn&apos;t finished legal
          advice - have someone who can give legal advice in Nigeria check it before relying on it for real,
          particularly because this app is normally used by students, some of whom may be minors, which can trigger
          extra rules under Nigeria&apos;s NDPA (and the EU/UK GDPR or US COPPA too, if students outside Nigeria ever
          use it).
        </div>

        <Section title="1. Who this is">
          <p>StudyAI is operated by Amodu Abdullahi (LASUED), contact abdullahiamodu819@gmail.com.</p>
        </Section>

        <Section title="2. What we collect">
          <p><strong className="text-foreground">Teachers:</strong> name, school (optional), email address, and a
            password (handled by Supabase Auth - we never see or store the plain password).</p>
          <p><strong className="text-foreground">Students:</strong> the full name you register with, a system-generated
            serial number, and a password (stored only as a salted hash, never in plain text).</p>
          <p><strong className="text-foreground">Exam activity:</strong> your answers, your score once released, how
            long each exam took, and your progress through it, so it can be saved, marked and shown to your teacher.</p>
          <p><strong className="text-foreground">Exam integrity signals:</strong> timestamped events when the exam
            page is left, switched away from, or when copy/paste is attempted, and how many times the page was
            refreshed. These are visible to your teacher and used to automatically warn about or close an exam.</p>
          <p><strong className="text-foreground">Exam material:</strong> the text content of notes a teacher uploads
            or pastes to generate questions (the original file itself is not stored - only the extracted text, kept
            so the teacher can regenerate questions later).</p>
          <p><strong className="text-foreground">Technical data:</strong> IP address and basic request information
            that any web server sees, and a short network-speed/latency check run in your browser immediately before
            you&apos;re given an exam link.</p>
        </Section>

        <Section title="3. Cookies">
          <p>
            We use cookies only to keep you signed in and to run the exam flow securely - never for advertising or
            third-party tracking:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>A teacher sign-in cookie (set by Supabase Auth).</li>
            <li>A student sign-in cookie, and a short-lived one used while you&apos;re creating your account.</li>
            <li>Two short-lived cookies that tie an exam&apos;s unique link and code to the browser that requested
              them, so the link can&apos;t be opened or forwarded from a different browser.</li>
            {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
              <li>A Cloudflare Turnstile cookie, set when you see the &quot;verify you&apos;re human&quot; box on the sign-up pages, used only to confirm you&apos;re not a bot.</li>
            )}
          </ul>
        </Section>

        <Section title="4. Who else sees this data">
          <p>
            <strong className="text-foreground">Supabase</strong> hosts our database and, for teachers, handles sign-in.{" "}
            <strong className="text-foreground">Google (Gemini), Groq and/or OpenRouter (and whichever model/provider
            it routes a request to)</strong> may receive the text of
            a teacher&apos;s uploaded notes in order to write exam questions from them - they do not receive student
            answers or any student personal data.{" "}
            {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
              <>
                <strong className="text-foreground">Cloudflare</strong> provides the bot-check box on our sign-up
                pages and sees the fact that you loaded it, per its own{" "}
                <a href="https://www.cloudflare.com/turnstileprivacypolicy/" target="_blank" rel="noopener" className="underline hover:text-foreground">
                  Turnstile Privacy Policy
                </a>
                .{" "}
              </>
            )}
            We do not sell personal data, and we do not show ads.
          </p>
        </Section>

        <Section title="5. Why we collect it">
          <p>
            To run the service: creating accounts, generating and delivering exams, saving and marking answers,
            showing results to teachers and students, and protecting exam integrity. Network/technical data is used
            only to make sure an exam link is only usable on a connection good enough to complete it, and to keep
            the service secure.
          </p>
        </Section>

        <Section title="6. How long we keep it">
          <p>
            Account and exam records are kept for as long as the account exists, so results remain available to
            students and teachers - we don&apos;t delete them on a schedule, only when the account itself is
            deleted. The one thing kept for a much shorter time is the original uploaded file: once a teacher&apos;s
            PDF or document has been read and turned into questions, the file itself is deleted - only the
            resulting questions (and the extracted text, so questions can be regenerated later) are kept.
          </p>
        </Section>

        <Section title="7. Your choices">
          <p>
            You can ask abdullahiamodu819@gmail.com to see, correct, or delete the personal data we hold about you, or to close
            your account. If you are a student under the age of majority in your location, a parent, guardian or
            your school may also make this request on your behalf, consistent with your school&apos;s own policy.
          </p>
        </Section>

        <Section title="8. Security">
          <p>
            Passwords are hashed (never stored in plain text), exam content is served to students without exposing
            correct answers, and unique exam links are tied to a single browser and expire quickly. No method of
            transmission or storage is perfectly secure, so we can&apos;t guarantee absolute security.
          </p>
        </Section>

        <Section title="9. Changes">
          <p>We may update this policy from time to time; the date at the top will change when we do.</p>
        </Section>

        <Section title="10. Contact">
          <p>Questions about this policy, or a request about your data: abdullahiamodu819@gmail.com.</p>
        </Section>

        <p className="mt-10 text-sm">
          See also our <Link href="/terms" className="font-semibold text-primary hover:underline">Terms of Service</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
