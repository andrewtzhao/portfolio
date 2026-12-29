"use client";

import { useEffect } from "react";

type Holder = { ownCode?: Record<string, AbortSignal> };

/**
 * Runs a script from /admin each time a page opens. The script can use `page` (the element around
 * everything), `signal` (stops listeners when the page closes) and `calm` (the visitor wants less motion).
 */
export function CustomCode({ js, name, id }: { js: string; name: string; id: string }) {
  useEffect(() => {
    const stop = new AbortController();
    const holder = window as unknown as Holder;
    (holder.ownCode ??= {})[id] = stop.signal;
    const failed = `(error) => { console.error(error); dispatchEvent(new CustomEvent("own-code-error", { detail: { name: ${JSON.stringify(name)}, message: String(error?.message ?? error) } })); }`;
    const script = document.createElement("script");
    // In a function, so names do not clash when the next page runs it again, and `await` works.
    script.textContent =
      `((signal, page, calm) => (async () => {\n${js}\n})().catch(${failed}))` +
      `(window.ownCode[${JSON.stringify(id)}], document.querySelector("[data-part=page]") ?? document.body, matchMedia("(prefers-reduced-motion: reduce)").matches);` +
      `\n//# sourceURL=${encodeURIComponent(name)}.js`;
    // A moment later, so a page that is drawn twice in a row still runs it once.
    const timer = setTimeout(() => document.body.append(script));
    return () => {
      clearTimeout(timer);
      stop.abort();
      script.remove();
    };
  }, [js, name, id]);
  return null;
}
