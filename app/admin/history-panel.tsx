"use client";

import { useEffect, useState } from "react";
import type { Version } from "@/lib/store";
import type { Site } from "@/lib/types";
import { getVersion, getVersions } from "./actions";
import styles from "./admin.module.css";
import type { Change } from "./changes";
import { cx, IconButton } from "./ui";

function when(time: number) {
  const date = new Date(time);
  const today = new Date().toDateString() === date.toDateString();
  return date.toLocaleString(undefined, {
    ...(!today && { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

/** What is not live yet, and the earlier saves to go back to. */
export function HistoryPanel({
  changes,
  savedCount,
  onJump,
  onUndo,
  onUndoAll,
  onOpen,
  onClose,
}: {
  changes: Change[];
  /** Goes up with each save, so the list loads again. */
  savedCount: number;
  onJump: (change: Change) => void;
  onUndo: (change: Change) => void;
  onUndoAll: () => void;
  onOpen: (site: Site) => void;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState("");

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

  const open = async (v: Version) => {
    if (changes.length && !confirm("Open this version? Your unsaved changes will be replaced. You can step back with undo.")) return;
    setLoading(v.id);
    setError("");
    const result = await getVersion(v.id).catch(() => ({ ok: false as const, error: "Could not reach the server." }));
    setLoading("");
    if (result.ok) onOpen(result.site);
    else setError(result.error);
  };

  return (
    <aside
      id="side-panel"
      className={styles.stylePanel}
      aria-label="Changes and versions"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={styles.styleHead}>
        <h2 className={styles.panelTitle}>{changes.length ? "Not live yet" : "All changes are live"}</h2>
        <div className={styles.tabs}>
          {changes.length > 0 && <IconButton icon="undo" label="Undo every change" onClick={onUndoAll} />}
          <IconButton id="side-close" icon="close" label="Close changes" onClick={onClose} />
        </div>
      </div>

      {changes.length > 0 && (
        <ul className={styles.changes}>
          {changes.map((c) => (
            <li key={c.id}>
              <button type="button" className={styles.changeOpen} onClick={() => onJump(c)}>
                <span className={styles.changeWhere}>
                  <strong>{c.what}</strong> {c.where}
                </span>
                {c.before && <del>{c.before}</del>}
                {c.after && <ins>{c.after}</ins>}
              </button>
              <IconButton icon="undo" label={`Undo: ${c.what}, ${c.where}`} data-tip="Undo this" onClick={() => onUndo(c)} />
            </li>
          ))}
        </ul>
      )}

      <div className={styles.versions}>
        <h2 className={styles.panelTitle}>Versions</h2>
        <p className={styles.error} role="alert">
          {error}
        </p>
        {versions?.length === 0 && <p className={styles.hint}>None yet. Each save on the live site is kept here.</p>}
        <ol>
          {versions?.map((v, i) => (
            <li key={v.id}>
              <button type="button" disabled={loading !== "" || (i === 0 && !changes.length)} onClick={() => open(v)}>
                <span className={cx(styles.dot, i === 0 ? styles.dotLive : styles.dotOld)} />
                {when(v.time)}
                <span className={styles.versionNote}>{loading === v.id ? "Opening" : i === 0 ? "Live" : ""}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
