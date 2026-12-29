"use client";

import { LinkIcon } from "@/app/parts";
import site from "@/app/site.module.css";
import type { SiteLink } from "@/lib/types";
import { uploadFile } from "./actions";
import styles from "./admin.module.css";
import { cx, DoneButton, Field, FileButton, Icon, IconButton, useUi, useUploads } from "./ui";

/** Links look like they do on the site. Clicking one opens its settings below. */
export function EditLinks({
  id,
  links,
  hint,
  onChange,
}: {
  id: string;
  links: SiteLink[];
  hint?: string;
  /** Gets the current list, so a late upload never overwrites newer edits. */
  onChange: (change: (now: SiteLink[]) => SiteLink[]) => void;
}) {
  const { panel, setPanel, focus } = useUi();
  const { busy, error, run } = useUploads();
  const open = links.findIndex((_, i) => panel === `${id}-${i}`);
  const link = links[open];

  const patch = (change: Partial<SiteLink>) =>
    onChange((now) => now.map((l, i) => (i === open ? { ...l, ...change } : l)));

  const close = () => {
    onChange((now) => now.filter((l) => l.label.trim() || l.url.trim()));
    setPanel("");
    focus(`${id}-${open}`, `${id}-add`);
  };

  const move = (step: 1 | -1) => {
    onChange((now) => {
      const next = [...now];
      [next[open], next[open + step]] = [next[open + step], next[open]];
      return next;
    });
    setPanel(`${id}-${open + step}`);
  };

  const uploadPdf = (file: File) =>
    run([file], async () => {
      if (file.size > 4_000_000) return "This is over 4 MB. Make it smaller, or paste a link instead.";
      const form = new FormData();
      form.set("file", file);
      const result = await uploadFile(form);
      if (!result.ok) return result.error;
      const name = file.name.replace(/\.pdf$/i, "").slice(0, 200);
      onChange((now) =>
        now.map((l, i) => (i === open ? { label: l.label.trim() ? l.label : name, url: result.src } : l)),
      );
      return "";
    });

  return (
    <>
      <ul className={site.links}>
        {links.map((l, i) => (
          <li key={i}>
            <button
              type="button"
              id={`${id}-${i}`}
              className={cx(site.link, styles.asButton)}
              aria-expanded={i === open}
              aria-label={`Edit link: ${l.label || "new link"}`}
              disabled={busy}
              onClick={() => {
                if (i === open) return close();
                setPanel(`${id}-${i}`);
                focus(`${id}-${i}-label`);
              }}
            >
              <LinkIcon url={l.url} />
              <span className={site.linkLabel}>{l.label || "New link"}</span>
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            id={`${id}-add`}
            aria-label="Add a link"
            data-tip="Add a link"
            className={cx(site.link, styles.adder)}
            disabled={busy}
            onClick={() => {
              onChange((now) => [...now, { label: "", url: "" }]);
              setPanel(`${id}-${links.length}`);
              focus(`${id}-${links.length}-label`);
            }}
          >
            <Icon name="plus" />
          </button>
        </li>
      </ul>

      {link && (
        <form
          className={styles.panel}
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) close();
          }}
        >
          <div className={styles.pair}>
            <Field
              id={`${id}-${open}-label`}
              label="Label"
              placeholder="GitHub"
              value={link.label}
              onChange={(label) => patch({ label })}
            />
            <Field
              id={`${id}-${open}-url`}
              label="Web address or email"
              placeholder="github.com/you"
              url
              value={link.url}
              onChange={(url) => patch({ url })}
            />
          </div>
          {hint && <p className={styles.hint}>{hint}</p>}
          <p className={styles.error} role="alert">
            {error}
          </p>
          <div className={styles.panelActions}>
            <DoneButton disabled={busy} />
            <FileButton
              label="Upload a PDF instead"
              className={styles.iconButton}
              accept="application/pdf"
              disabled={busy}
              onPick={([file]) => uploadPdf(file)}
            >
              <Icon name={busy ? "wait" : "file"} />
            </FileButton>
            <span className={styles.push} />
            <IconButton icon="back" label="Move link left" disabled={busy || open === 0} onClick={() => move(-1)} />
            <IconButton
              icon="forward"
              label="Move link right"
              disabled={busy || open === links.length - 1}
              onClick={() => move(1)}
            />
            <IconButton
              icon="trash"
              label="Remove link"
              disabled={busy}
              onClick={() => {
                onChange((now) => now.filter((_, i) => i !== open));
                setPanel("");
                focus(`${id}-add`);
              }}
            />
          </div>
        </form>
      )}
    </>
  );
}
