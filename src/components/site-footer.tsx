import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t py-6">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 text-xs text-muted-foreground sm:px-6">
        <span>&copy; {new Date().getFullYear()} StudyAI</span>
        <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
        <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
      </div>
    </footer>
  );
}
