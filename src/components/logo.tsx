import Link from "next/link";
import { GraduationCap } from "lucide-react";

export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
      <span
        className={
          light
            ? "grid h-8 w-8 place-items-center rounded-lg bg-white text-primary"
            : "grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground"
        }
      >
        <GraduationCap className="h-[18px] w-[18px]" />
      </span>
      StudyAI
    </Link>
  );
}
