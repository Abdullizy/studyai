// Tells the token meter at the top that the AI is working, so it refreshes every second.
export function setAiBusy(busy: boolean) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ai-busy", { detail: busy }));
}
