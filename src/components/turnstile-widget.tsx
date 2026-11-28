"use client";
// Renders a Cloudflare Turnstile box and reports the token up. If NEXT_PUBLIC_TURNSTILE_SITE_KEY
// is not set, this renders nothing and reports no token - the form it's used in should treat an
// absent site key the same as "verification not required" (see turnstileConfigured on the server).
import { useEffect, useId, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (container: string | HTMLElement, options: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js";
let scriptPromise: Promise<void> | null = null;
function loadScript() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the verification box."));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** `resetSignal` - change this value (e.g. bump a counter on error) to force a fresh token. */
export function TurnstileWidget({ onToken, resetSignal }: { onToken: (token: string | null) => void; resetSignal?: number }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const elementId = `turnstile-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const widgetId = useRef<string | null>(null);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !window.turnstile) return;
        widgetId.current = window.turnstile.render(`#${elementId}`, {
          sitekey: siteKey,
          callback: (token: string) => onToken(token),
          "expired-callback": () => onToken(null),
          "error-callback": () => onToken(null),
        });
      })
      .catch(() => onToken(null));
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey]);

  useEffect(() => {
    if (resetSignal === undefined || !widgetId.current || !window.turnstile) return;
    onToken(null);
    window.turnstile.reset(widgetId.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  if (!siteKey) return null;
  return <div id={elementId} />;
}
