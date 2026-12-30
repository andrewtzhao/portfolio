"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { OldSite } from "@/lib/store";
import type { Site } from "@/lib/types";
import { getVersions, removeVersions } from "./actions";
import styles from "./admin.module.css";
import { findChanges, sayChanges, type Change } from "./changes";
import { PreviewFrame, PreviewTools, type Size, type Theme } from "./preview-frame";
import { cx, Icon, IconButton, InBar } from "./ui";

type Side = "before" | "after" | "both";
type Entry = { id: string; time: number; before: Site | null; after: Site; changes: Change[] };

const clock = (time: number) => new Date(time).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
function day(time: number) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 864e5);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return new Date(time).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** Everything that changed, on the actual page: what is not live yet, then each save. */
export function HistoryView({
  saved,
  draft,
  changes,
  savedCount,
  onJump,
  onUndo,
  onUndoAll,
  onRestore,
}: {
  saved: Site;
  draft: Site;
  changes: Change[];
  /** Goes up with each save, so the list loads again. */
  savedCount: number;
  onJump: (change: Change) => void;
  onUndo: (change: Change) => void;
  onUndoAll: () => void;
  onRestore: (site: Site) => void;
}) {
  const [versions, setVersions] = useState<OldSite[] | null>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [picked, setPicked] = useState("");
  const [focus, setFocus] = useState(-1); // the change being pointed at
  const [side, setSide] = useState<Side>("after");
  const [size, setSize] = useState<Size>("full");
  const [theme, setTheme] = useState<Theme>("");
  const [view, setView] = useState("");
  const left = useRef<HTMLIFrameElement>(null);
  const right = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let gone = false;
    getVersions()
      .then((r) => {
        if (gone) return;
        if (r.ok) setVersions(r.versions);
        else setError(r.error);
      })
      .catch(() => !gone && setError("Could not load the earlier versions."));
    return () => {
      gone = true;
    };
  }, [savedCount]);

  const entries = useMemo<Entry[]>(() => {
    const old = (versions ?? []).map((v, i, all): Entry => {
      const before = all[i + 1]?.site ?? null;
      return { id: v.id, time: v.time, before, after: v.site, changes: before ? findChanges(before, v.site) : [] };
    });
    return changes.length ? [{ id: "draft", time: 0, before: saved, after: draft, changes }, ...old] : old;
  }, [versions, changes, saved, draft]);

  const entry = entries.find((e) => e.id === picked) ?? entries[0];
  const at = focus >= 0 ? entry?.changes[focus] : undefined;
  const known = (site: Site, v: string) => (v === "resume" || site.projects.some((p) => p.id === v) ? v : "");
  // Something that was added or deleted has a page on only one side.
  const marks = at ? [at.mark ?? (at.view && !known(entry.after, at.view) ? "" : at.what.startsWith("New project") ? '[data-part="name"]' : "")].filter(Boolean) : [];

  const old = versions?.slice(1) ?? [];
  const removeOld = async () => {
    if (!confirm(`Delete ${old.length} old ${old.length === 1 ? "version" : "versions"} for good? Your live site stays the same.`)) return;
    setDeleting(true);
    setError("");
    const answer = await removeVersions(old.map((v) => v.id)).catch(() => ({ ok: false as const, error: "Could not reach the server." }));
    setDeleting(false);
    if (!answer.ok) return setError(answer.error);
    setVersions((now) => now && now.filter((v) => !old.includes(v)));
    open("");
  };

  const open = (id: string) => {
    setPicked(id);
    setFocus(-1);
    setView("");
  };
  const point = (i: number) => {
    setFocus(focus === i ? -1 : i);
    const c = entry.changes[i];
    setView(["code"].includes(c.view) ? "" : c.view);
  };

  const days = Object.entries(Object.groupBy(entries.filter((e) => e.id !== "draft"), (e) => day(e.time)));
  const button = (e: Entry, live: boolean) => (
    <button key={e.id} type="button" aria-current={entry?.id === e.id || undefined} onClick={() => open(e.id)}>
      <span className={cx(styles.dot, e.id === "draft" ? styles.dotEdited : live ? styles.dotLive : styles.dotOld)} />
      <span className={styles.entryText}>
        <strong>{e.id === "draft" ? "Not live yet" : clock(e.time)}</strong>
        <span>{e.changes.length ? sayChanges(e.changes) : e.before ? "No changes" : "First version kept"}</span>
      </span>
      {live && <small>Live</small>}
    </button>
  );
  const frame = (which: "before" | "after") => {
    const site = which === "before" ? entry.before : entry.after;
    if (!site) return null;
    return (
      <div key={which} className={styles.shot} hidden={side !== "both" && side !== which}>
        {side === "both" && <span className={styles.shotName}>{which === "before" ? "Before" : "After"}</span>}
        <PreviewFrame
          frame={which === "before" ? left : right}
          site={site}
          view={known(site, view)}
          theme={theme}
          size={size}
          marks={marks}
          title={which === "before" ? "Before" : "After"}
          onView={setView}
          onScroll={(top) => (which === "before" ? right : left).current?.contentWindow?.postMessage({ scrollTo: top }, location.origin)}
        />
      </div>
    );
  };

  return (
    <div className={styles.history}>
      <aside className={styles.timeline} aria-label="Versions">
        <p className={styles.error} role="alert">
          {error}
        </p>
        {entries[0]?.id === "draft" && button(entries[0], false)}
        {days.map(([name, list]) => (
          <section key={name}>
            <h2>{name}</h2>
            {list!.map((e) => button(e, e.id === versions?.[0]?.id))}
          </section>
        ))}
        {!versions && !error && (
          <p className={styles.nothing}>
            <Icon name="wait" />
          </p>
        )}
        {versions?.length === 0 && !changes.length && <p className={styles.nothing}>Nothing published yet</p>}
      </aside>

      {entry && (
        <div className={styles.compareView}>
          <InBar>
            <div className={cx(styles.scope, styles.sides)} role="group" aria-label="What to show">
              {(["before", "after", "both"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={side === s} disabled={s !== "after" && !entry.before} onClick={() => setSide(s)}>
                  {{ before: "Before", after: "After", both: "Side by side" }[s]}
                </button>
              ))}
            </div>
            <PreviewTools size={size} theme={theme} onSize={setSize} onTheme={setTheme} />
            {entry.id === "draft" ? (
              <button type="button" className={styles.button} onClick={onUndoAll}>
                <Icon name="undo" />
                Undo all
              </button>
            ) : (
              entry.id !== versions?.[0]?.id && (
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => {
                    if (changes.length && !confirm("Bring back this version? It replaces your current changes. Undo steps back.")) return;
                    onRestore(entry.after);
                    open("draft");
                  }}
                >
                  <Icon name="undo" />
                  Restore
                </button>
              )
            )}
            {old.length > 0 && <IconButton icon={deleting ? "wait" : "trash"} label="Delete old versions" disabled={deleting} onClick={() => void removeOld()} />}
          </InBar>
          <div className={styles.compareBody}>
            {entry.changes.length > 0 && (
              <ul className={styles.changes} aria-label="What changed">
                {entry.changes.map((c, i) => (
                  <li key={c.id} data-on={focus === i || undefined}>
                    <button type="button" className={styles.changeOpen} aria-pressed={focus === i} onClick={() => point(i)}>
                      <span className={styles.changeWhere}>
                        <strong>{c.what}</strong> {c.where}
                      </span>
                      {c.before && <del>{c.before}</del>}
                      {c.after && <ins>{c.after}</ins>}
                    </button>
                    {entry.id === "draft" && (
                      <>
                        <IconButton icon="edit" label={`Edit ${c.what}, ${c.where}`} data-tip="Edit" onClick={() => onJump(c)} />
                        <IconButton icon="undo" label={`Undo: ${c.what}, ${c.where}`} data-tip="Undo this" onClick={() => onUndo(c)} />
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className={styles.shots} data-side={side}>
              {frame("before")}
              {frame("after")}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
