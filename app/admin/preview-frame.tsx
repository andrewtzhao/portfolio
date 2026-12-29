"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { Site } from "@/lib/types";
import styles from "./admin.module.css";
import type { FromPreview, ToPreview } from "./preview/preview";
import { IconButton, type IconName } from "./ui";

export type Size = "full" | "tablet" | "phone";
export type Theme = ToPreview["theme"];
const WIDTHS: Record<Size, number | undefined> = { full: undefined, tablet: 820, phone: 390 };

/** The real page, filled with any version of the site, even one that was never saved. */
export function PreviewFrame({
  site,
  view,
  run = 0,
  theme = "",
  marks = [],
  size = "full",
  title,
  frame,
  onView,
  onScroll,
  onError,
}: {
  site: Site;
  view: string;
  run?: number;
  theme?: Theme;
  marks?: string[];
  size?: Size;
  title: string;
  frame?: RefObject<HTMLIFrameElement | null>;
  onView?: (view: string) => void;
  onScroll?: (top: number) => void;
  onError?: (message: string) => void;
}) {
  const own = useRef<HTMLIFrameElement>(null);
  const box = frame ?? own;
  const [ready, setReady] = useState(0);
  const latest = useRef({ onView, onScroll, onError });
  useEffect(() => void (latest.current = { onView, onScroll, onError }));

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== box.current?.contentWindow || e.origin !== location.origin) return;
      const m = e.data?.preview as FromPreview | undefined;
      if (m?.ready) setReady((n) => n + 1);
      if (m?.view !== undefined) latest.current.onView?.(m.view);
      if (m?.scroll !== undefined) latest.current.onScroll?.(m.scroll);
      if (m?.error) latest.current.onError?.(m.error);
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  }, [box]);

  const marked = marks.join("|");
  useEffect(() => {
    if (!ready) return;
    const show: ToPreview = { site, view, run, theme, marks: marked ? marked.split("|") : [] };
    box.current?.contentWindow?.postMessage({ show }, location.origin);
  }, [ready, site, view, run, theme, marked, box]);

  return <iframe ref={box} className={styles.previewFrame} src="/admin/preview" title={title} style={{ maxWidth: WIDTHS[size] }} data-size={size} />;
}

const SIZES: [Size, string, IconName][] = [["full", "Computer", "desktop"], ["tablet", "Tablet", "tablet"], ["phone", "Phone", "phone"]];
const THEMES: [Theme, string, IconName][] = [["", "Match my device", "auto"], ["light", "Light", "sun"], ["dark", "Dark", "moon"]];

export function PreviewTools({ size, theme, onSize, onTheme }: { size: Size; theme: Theme; onSize: (size: Size) => void; onTheme: (theme: Theme) => void }) {
  const next = THEMES[(THEMES.findIndex(([t]) => t === theme) + 1) % THEMES.length];
  const now = THEMES.find(([t]) => t === theme)!;
  return (
    <div className={styles.previewTools} role="group" aria-label="Preview">
      {SIZES.map(([id, name, icon]) => (
        <IconButton key={id} icon={icon} label={name} aria-pressed={size === id} onClick={() => onSize(id)} />
      ))}
      <IconButton icon={now[2]} label={`Colors: ${now[1].toLowerCase()}`} onClick={() => onTheme(next[0])} />
    </div>
  );
}

/** The whole window as a visitor sees it, with what is not saved yet. */
export function PreviewView({ site, view, onView }: { site: Site; view: string; onView: (view: string) => void }) {
  const [size, setSize] = useState<Size>("full");
  const [theme, setTheme] = useState<Theme>("");
  const [run, setRun] = useState(0);
  const [error, setError] = useState("");
  const hasCode = site.code.some((c) => c.on && c.kind === "js" && c.code.trim());
  return (
    <div className={styles.previewView}>
      <div className={styles.previewBar}>
        <PreviewTools size={size} theme={theme} onSize={setSize} onTheme={setTheme} />
        {hasCode && (
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              setError("");
              setRun((n) => n + 1);
            }}
          >
            <IconPlay again={run > 0} />
          </button>
        )}
        <p className={styles.error} role="alert">
          {error}
        </p>
      </div>
      <PreviewFrame site={site} view={view} run={run} theme={theme} size={size} title="Preview" onView={onView} onError={setError} />
    </div>
  );
}

const IconPlay = ({ again }: { again: boolean }) => <>{again ? "Run my scripts again" : "Run my scripts"}</>;
