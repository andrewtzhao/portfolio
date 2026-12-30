"use client";

import { useRef, useState, type ReactNode } from "react";
import styles from "./site.module.css";
import { useFullScreen } from "./use-full";
import { ViewIcon } from "./view-icon";

/** Pages or photos to click through, one at a time. */
export function Deck({ label, unit, count, ratio, name, children }: {
  label: string;
  /** What one of them is called, such as "Page". */
  unit: string;
  count: number;
  ratio: number;
  /** Shown under it on the left. */
  name?: ReactNode;
  children: (at: number) => ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [picked, setPicked] = useState(0);
  const [full, setFull] = useState(false);
  useFullScreen(stage, full);

  const at = Math.min(picked, Math.max(0, count - 1));
  const go = (to: number) => setPicked(Math.max(0, Math.min(count - 1, to)));
  const arrow = (step: 1 | -1, className: string) => (
    <button type="button" className={className} aria-label={`${step < 0 ? "Previous" : "Next"} ${unit.toLowerCase()}`} disabled={step < 0 ? at === 0 : at >= count - 1} onClick={() => go(at + step)}>
      <ViewIcon name={step < 0 ? "left" : "right"} />
    </button>
  );

  return (
    <div className={styles.deck} data-part="slides">
      <div className={styles.deckBox} style={{ aspectRatio: ratio }}>
        <div
          ref={stage}
          className={styles.deckStage}
          data-full={full || undefined}
          data-many={count > 1 || undefined}
          tabIndex={0}
          role={full ? "dialog" : "group"}
          aria-modal={full || undefined}
          aria-label={label}
          onClick={(e) => {
            const target = e.target as Element;
            if (!e.currentTarget.contains(target) || target.closest("button, [draggable=true]")) return;
            if (swiped.current) return void (swiped.current = false);
            const { left, width } = e.currentTarget.getBoundingClientRect();
            go(at + (e.clientX - left < width / 3 ? -1 : 1));
          }}
          onPointerDown={(e) => {
            swiped.current = false;
            start.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            const from = start.current;
            start.current = null;
            if (!from) return;
            const x = e.clientX - from.x;
            if (Math.abs(x) < 40 || Math.abs(x) < Math.abs(e.clientY - from.y)) return;
            swiped.current = true;
            go(at + (x < 0 ? 1 : -1));
          }}
          onKeyDown={(e) => {
            if (full && e.key === "Escape") return setFull(false);
            const to = { ArrowLeft: at - 1, ArrowRight: at + 1, PageUp: at - 1, PageDown: at + 1, Home: 0, End: count - 1 }[e.key];
            if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            go(to);
          }}
        >
          <div className={styles.deckPage}>{count > 0 && children(at)}</div>
          {full && (
            <>
              <button type="button" className={`${styles.viewButton} ${styles.viewClose}`} aria-label="Close" onClick={() => setFull(false)}>
                <ViewIcon name="close" />
              </button>
              {count > 1 && arrow(-1, `${styles.viewButton} ${styles.viewLeft}`)}
              {count > 1 && arrow(1, `${styles.viewButton} ${styles.viewRight}`)}
              {count > 1 && <span className={styles.deckCount}>{at + 1} / {count}</span>}
            </>
          )}
        </div>
      </div>
      <div className={styles.deckBar} data-ready={count > 0 || undefined}>
        <span className={styles.deckName}>{name}</span>
        {count > 1 && (
          <>
            {arrow(-1, styles.deckButton)}
            <span aria-live="polite">
              <span className={styles.unseen}>{unit} </span>
              {at + 1} / {count}
            </span>
            {arrow(1, styles.deckButton)}
          </>
        )}
        <button type="button" className={styles.deckButton} aria-label="Full screen" title="Full screen" disabled={!count} onClick={() => setFull(true)}>
          <ViewIcon name="expand" />
        </button>
      </div>
    </div>
  );
}
