"use client";

import { useState } from "react";
import styles from "./site.module.css";

/** Two pictures on top of each other, with a handle to slide between them. */
export function Compare({ before, after }: { before: string; after: string }) {
  const [at, setAt] = useState(50);
  return (
    <div className={styles.compare} style={{ "--at": `${at}%` } as React.CSSProperties}>
      <img src={after} alt="After" loading="lazy" />
      <img src={before} alt="Before" loading="lazy" />
      <span />
      <input type="range" min={0} max={100} step={0.5} value={at} aria-label="Slide between before and after" onChange={(e) => setAt(Number(e.target.value))} />
    </div>
  );
}
