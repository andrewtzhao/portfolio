"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./site.module.css";

/** Your own HTML and scripts, in a frame that cannot reach the rest of the site. */
export function Live({ html, color = "#33393f" }: { html: string; color?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(320);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const h = Number(e.data?.liveHeight);
      if (h > 0) setHeight(Math.min(Math.ceil(h), 4000));
    };
    window.addEventListener("message", onMessage);
    // The frame may have sent its height before this page was listening.
    frame.current?.contentWindow?.postMessage("height", "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const doc = useMemo(
    () => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<style>
:root{color-scheme:light dark;--ink:light-dark(#17191a,#eeefef);--muted:light-dark(#62676a,#a0a5a8);--line:light-dark(#e2e5e6,#2f3335);--accent:${color}}
*{box-sizing:border-box}body{margin:0;color:var(--ink);font:15px/1.5 system-ui,sans-serif}canvas,svg,img{display:block;max-width:100%}
</style>
<script>{const send=()=>parent.postMessage({liveHeight:document.documentElement.offsetHeight},"*");addEventListener("message",send);addEventListener("load",send);new ResizeObserver(send).observe(document.documentElement)}</script>
${html}`,
    [html, color],
  );

  return (
    <iframe
      ref={frame}
      className={styles.live}
      style={{ height }}
      srcDoc={doc}
      sandbox="allow-scripts"
      title="Interactive demo"
      loading="lazy"
    />
  );
}
