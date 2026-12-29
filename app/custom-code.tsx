"use client";

import { useEffect } from "react";

/** Runs the script from /admin each time a page opens. */
export function CustomCode({ js }: { js: string }) {
  useEffect(() => {
    const script = document.createElement("script");
    // In a function, so names do not clash when the next page runs it again, and `await` works.
    script.textContent = `(async () => {\n${js}\n})().catch(console.error);`;
    document.body.append(script);
    return () => script.remove();
  }, [js]);
  return null;
}
