import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Only allow redirects to paths inside this site. */
export function safeNext(next: string | null | undefined, fallback = "") {
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return fallback;
}
