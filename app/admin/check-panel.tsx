"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LinkResult } from "@/lib/link-check";
import type { Site } from "@/lib/types";
import { checkLinks } from "./actions";
import styles from "./admin.module.css";
import { checkSite, keyOf, type Address, type Issue } from "./check";
import { cx, Icon, IconButton } from "./ui";

/** Files are asked for by the browser, the same way a visitor gets them. */
async function checkFile(src: string): Promise<LinkResult> {
  try {
    const res = await fetch(src, { method: "HEAD", cache: "no-store" });
    if (res.status === 404) return { state: "broken", why: "This file is missing" };
    return res.ok ? { state: "ok", why: "" } : { state: "unsure", why: `Could not open this file (${res.status})` };
  } catch {
    return { state: "unsure", why: "Could not reach this file" };
  }
}

/** What is wrong with the site, next to the page. A row goes away once it is fixed. */
export function CheckPanel({ site, onOpen, onClose }: { site: Site; onOpen: (issue: Issue) => void; onClose: () => void }) {
  const [results, setResults] = useState<Record<string, LinkResult>>({});
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);
  const asked = useRef(new Set<string>());
  const { issues, addresses } = useMemo(() => checkSite(site, results, location.origin), [site, results]);
  const left = addresses.filter((a) => !results[keyOf(a)]).length;

  const current = useRef(round);
  current.current = round;
  const todo = addresses.filter((a) => !asked.current.has(keyOf(a)));
  const list = todo.map(keyOf).join("\n");
  useEffect(() => {
    if (!list) return;
    const run = async () => {
      const mine = round;
      const note = (all: Address[], found: LinkResult[]) => {
        if (current.current === mine) setResults((now) => ({ ...now, ...Object.fromEntries(all.map((a, i) => [keyOf(a), found[i]])) }));
      };
      for (const a of todo) asked.current.add(keyOf(a));
      const files = todo.filter((a) => a.kind === "file");
      const links = todo.filter((a) => a.kind !== "file") as Parameters<typeof checkLinks>[0];
      void Promise.all(files.map((a) => checkFile(a.url))).then((found) => note(files, found));
      for (let i = 0; i < links.length; i += 12) {
        const part = links.slice(i, i + 12);
        const answer = await checkLinks(part).catch(() => ({ ok: false as const, error: "Could not reach the server." }));
        if (answer.ok) note(part, answer.results);
        else {
          if (current.current === mine) setError(answer.error);
          break;
        }
      }
    };
    // Waits for a pause, so a half-typed address is not tried.
    const timer = setTimeout(() => void run(), asked.current.size ? 1200 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, round]);

  const again = () => {
    asked.current.clear();
    setResults({});
    setError("");
    setRound((n) => n + 1);
  };

  const group = (level: Issue["level"], name: string) => {
    const found = issues.filter((i) => i.level === level);
    if (!found.length) return null;
    return (
      <section className={styles.checkGroup}>
        <h2>
          {name} <span>{found.length}</span>
        </h2>
        <ul>
          {found.map((i) => (
            <li key={i.id}>
              <button type="button" className={styles.changeOpen} onClick={() => onOpen(i)}>
                <span className={styles.changeWhere}>
                  <strong>{i.what}</strong> {i.where}
                </span>
                <span className={level === "broken" ? styles.error : undefined}>{i.why}</span>
              </button>
              {i.url && (
                <a className={styles.iconButton} href={i.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the link for ${i.what}`} data-tip="Open link">
                  <Icon name="view" />
                </a>
              )}
            </li>
          ))}
        </ul>
      </section>
    );
  };

  const busy = left > 0 && !error;
  return (
    <aside id="check-panel" className={cx(styles.stylePanel, styles.check)} aria-label="Check site" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className={styles.styleHead}>
        <strong role="status">
          {busy ? `Checking ${left} ${left === 1 ? "link" : "links"}` : issues.length ? `${issues.length} to look at` : error ? "Not finished" : "No problems found"}
        </strong>
        <IconButton icon={busy ? "wait" : "redo"} label="Check again" disabled={busy} onClick={again} />
        <IconButton id="check-close" icon="close" label="Close" onClick={onClose} />
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {group("broken", "Broken")}
      {group("look", "Worth a look")}
    </aside>
  );
}
