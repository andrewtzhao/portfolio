"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cleanUrl } from "@/lib/clean";
import type { Experience, Project, Site, SiteImage, SiteLink } from "@/lib/types";
import { logout, saveSite, uploadFile } from "./actions";
import styles from "./admin.module.css";
import { shrink } from "./shrink";

type Kind = "projects" | "experience";
type Entry = Project | Experience;
type Deleted = { kind: Kind; entry: Entry; index: number };

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const nameOf = (e: Entry) => ("title" in e ? e.title : e.company || e.role).trim();
const dateOf = (e: Entry) => ("year" in e ? e.year : e.dates).trim();

const isBlank = (e: Entry) =>
  !Object.entries(e).some(([key, v]) => key !== "id" && (typeof v === "string" ? v.trim() : v.length));

const OUTLINE = [
  "## The problem",
  "## What I did",
  "## How it turned out",
  "## What I learned",
].join("\n\n\n");

type Problem = { message: string; field: string; entry?: string };

function findLinkProblem(links: SiteLink[], id: string): Problem | null {
  for (const [i, link] of links.entries()) {
    const label = link.label.trim();
    const url = link.url.trim();
    if (!label && !url) continue;
    if (!label) return { message: "Give this link a label.", field: `${id}-${i}-label` };
    if (!cleanUrl(url))
      return { message: `Check the address for "${label}".`, field: `${id}-${i}-url` };
  }
  return null;
}

/** The first thing the server would drop or replace, so it can be fixed before saving. */
function findProblem(site: Site): Problem | null {
  if (!site.name.trim()) return { message: "Add your name.", field: "name" };
  const link = findLinkProblem(site.links, "links");
  if (link) return link;

  for (const p of site.projects) {
    if (isBlank(p)) continue;
    if (!p.title.trim())
      return { message: "Give this project a title.", field: `${p.id}-title`, entry: p.id };
    const problem = findLinkProblem(p.links, `${p.id}-links`);
    if (problem) return { ...problem, entry: p.id };
  }
  for (const e of site.experience) {
    if (isBlank(e)) continue;
    if (!nameOf(e))
      return { message: "Add a company or a role.", field: `${e.id}-company`, entry: e.id };
    if (e.url.trim() && !cleanUrl(e.url))
      return { message: `Check the link for "${nameOf(e)}".`, field: `${e.id}-url`, entry: e.id };
  }
  return null;
}

export function Editor({ initial }: { initial: Site }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [everSaved, setEverSaved] = useState(false);
  const [uploads, setUploads] = useState(0);
  const running = useRef(0); // same count, readable after an await

  // Element ids to focus after the next render. The first usable one wins.
  const focusNext = useRef<string[]>([]);
  useEffect(() => {
    const ids = focusNext.current;
    focusNext.current = [];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el && !el.matches(":disabled")) return el.focus();
    }
  });

  const [, rerender] = useState(0);
  const focus = (...ids: string[]) => {
    focusNext.current = ids;
    rerender((n) => n + 1); // makes sure the effect runs, even if nothing else changed
  };

  const dirty = draft !== saved && JSON.stringify(draft) !== JSON.stringify(saved);

  const edit = (change: (site: Site) => Site) => {
    setError("");
    setDraft(change);
  };

  const editEntries = (kind: Kind, change: (entries: Entry[]) => Entry[]) =>
    edit((s) => ({ ...s, [kind]: change(s[kind]) }));

  const updateEntry = <T extends Entry>(kind: Kind, id: string, change: (entry: T) => T) =>
    editEntries(kind, (all) => all.map((e) => (e.id === id ? change(e as T) : e)));

  const onBusy = (on: boolean) => {
    running.current += on ? 1 : -1;
    setUploads(running.current);
    if (!on) setError(""); // drops "Wait for the upload to finish."
  };

  const show = (id: string) => setOpen((ids) => new Set(ids).add(id));

  const toggle = (id: string) =>
    setOpen((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const add = (kind: Kind) => {
    const id = newId();
    const entry: Entry =
      kind === "projects"
        ? { id, title: "", year: "", summary: "", role: "", tools: "", body: "", links: [], images: [] }
        : { id, role: "", company: "", dates: "", description: "", url: "" };
    editEntries(kind, (all) => [entry, ...all]);
    show(id);
    focus(`${id}-${kind === "projects" ? "title" : "company"}`);
  };

  const move = (kind: Kind, id: string, step: 1 | -1) => {
    editEntries(kind, (all) => {
      const from = all.findIndex((e) => e.id === id);
      const to = from + step;
      if (from < 0 || to < 0 || to >= all.length) return all;
      const next = [...all];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
    const buttons = [`${id}-up`, `${id}-down`];
    focus(...(step === 1 ? buttons.reverse() : buttons));
  };

  const remove = (kind: Kind, entry: Entry) => {
    const index = draft[kind].findIndex((e) => e.id === entry.id);
    editEntries(kind, (all) => all.filter((e) => e.id !== entry.id));
    if (isBlank(entry)) {
      focus(`add-${kind}`);
      return;
    }
    setDeleted({ kind, entry, index });
    focus(`undo-${kind}`);
  };

  const undo = ({ kind, entry, index }: Deleted) => {
    editEntries(kind, (all) => [...all.slice(0, index), entry, ...all.slice(index)]);
    setDeleted(null);
    focus(`${entry.id}-toggle`);
  };

  const busy = useRef(false);
  const save = async () => {
    if (busy.current || !dirty) return;
    if (uploads) return setError("Wait for the upload to finish.");

    const problem = findProblem(draft);
    if (problem) {
      if (problem.entry) show(problem.entry);
      setError(problem.message);
      focus(problem.field);
      return;
    }

    busy.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await saveSite(draft);
      if (result.ok) {
        // Anything typed while the save was running stays, and shows as unsaved.
        // An upload that just started also needs its row to stay where it is.
        if (!running.current) setDraft((now) => (now === draft ? result.site : now));
        setSaved(result.site);
        setDeleted((now) => (now === deleted ? null : now));
        setEverSaved(true);
      } else {
        setError(result.error);
      }
    } catch {
      setError("Could not reach the server. Your edits are still here, so try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const unsafeToLeave = dirty || uploads > 0 || saving;
  useEffect(() => {
    if (!unsafeToLeave) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsafeToLeave]);

  const status = saving
    ? "Saving"
    : error || (uploads ? "Uploading" : dirty ? "Unsaved changes" : everSaved ? "Saved" : "");

  const section = (kind: Kind, heading: string, one: string, fields: (entry: Entry) => ReactNode) => (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 className={styles.heading}>{heading}</h2>
        <button type="button" id={`add-${kind}`} className={styles.quiet} onClick={() => add(kind)}>
          Add {one}
        </button>
      </div>
      {deleted?.kind === kind && (
        <p className={styles.undo}>
          <span>Deleted {nameOf(deleted.entry) || "entry"}. It stays live until you save.</span>
          <button
            type="button"
            id={`undo-${kind}`}
            className={styles.quiet}
            onClick={() => undo(deleted)}
          >
            Undo
          </button>
        </p>
      )}
      {draft[kind].length === 0 && <p className={styles.note}>Nothing here yet.</p>}
      <ul className={styles.entries}>
        {draft[kind].map((entry, i) => {
          const isOpen = open.has(entry.id);
          const name = nameOf(entry) || `New ${one}`;
          return (
            <li key={entry.id} className={styles.entry}>
              <h3>
                <button
                  type="button"
                  id={`${entry.id}-toggle`}
                  className={styles.toggle}
                  aria-expanded={isOpen}
                  aria-controls={`${entry.id}-panel`}
                  onClick={() => toggle(entry.id)}
                >
                  {"images" in entry && entry.images[0] && (
                    <img className={styles.thumb} src={entry.images[0].src} alt="" />
                  )}
                  <span className={styles.entryName}>{name}</span>
                  <span className={styles.entryDate}>{dateOf(entry)}</span>
                </button>
              </h3>
              {/* Hidden, not removed, so a running upload keeps its state. */}
              <div id={`${entry.id}-panel`} className={styles.body} hidden={!isOpen}>
                {fields(entry)}
                <div className={styles.actions}>
                  <button
                    type="button"
                    id={`${entry.id}-up`}
                    className={styles.quiet}
                    aria-label={`Move ${name} up`}
                    disabled={i === 0}
                    onClick={() => move(kind, entry.id, -1)}
                  >
                    Move up
                  </button>
                  <button
                    type="button"
                    id={`${entry.id}-down`}
                    className={styles.quiet}
                    aria-label={`Move ${name} down`}
                    disabled={i === draft[kind].length - 1}
                    onClick={() => move(kind, entry.id, 1)}
                  >
                    Move down
                  </button>
                  <button
                    type="button"
                    className={`${styles.quiet} ${styles.danger}`}
                    aria-label={`Delete ${name}`}
                    onClick={() => remove(kind, entry)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <>
      <header className={styles.bar}>
        <div className={styles.barInner}>
          <a href="/" target="_blank" rel="noopener">
            View site
          </a>
          <p className={`${styles.status} ${error ? styles.error : ""}`} role="status">
            {status}
          </p>
          <form
            action={logout}
            onSubmit={(e) => {
              if (unsafeToLeave && !confirm("Sign out and lose your unsaved changes?"))
                e.preventDefault();
            }}
          >
            <button className={styles.quiet}>Sign out</button>
          </form>
          <button
            type="button"
            className={styles.primary}
            aria-disabled={!dirty || saving}
            onClick={save}
          >
            Save
          </button>
        </div>
      </header>

      <main className={styles.page}>
        <h1 className={styles.srOnly}>Edit site</h1>

        <section className={styles.fields}>
          <h2 className={styles.heading}>Profile</h2>
          <Field id="name" label="Name" value={draft.name} onChange={(name) => edit((s) => ({ ...s, name }))} />
          <Field
            id="intro"
            label="Intro"
            long
            value={draft.intro}
            onChange={(intro) => edit((s) => ({ ...s, intro }))}
          />
          <Links
            id="links"
            links={draft.links}
            hint="A resume works well here. Anyone can open an uploaded PDF, so leave out your home address and phone number."
            onChange={(change) => edit((s) => ({ ...s, links: change(s.links) }))}
            onFocus={focus}
            onBusy={onBusy}
          />
        </section>

        {section("projects", "Projects", "project", (entry) => {
          const p = entry as Project;
          const update = (change: (now: Project) => Project) => updateEntry("projects", p.id, change);
          const set = (patch: Partial<Project>) => update((now) => ({ ...now, ...patch }));
          return (
            <>
              <div className={styles.pair}>
                <Field id={`${p.id}-title`} label="Title" value={p.title} onChange={(title) => set({ title })} />
                <Field id={`${p.id}-year`} label="Year" value={p.year} onChange={(year) => set({ year })} />
              </div>
              <Photos
                id={`${p.id}-photos`}
                images={p.images}
                onChange={(change) => update((now) => ({ ...now, images: change(now.images) }))}
                onFocus={focus}
                onBusy={onBusy}
              />
              <Field
                id={`${p.id}-summary`}
                label="Summary"
                hint="One or two sentences, shown on the home page."
                long
                max={1000}
                value={p.summary}
                onChange={(summary) => set({ summary })}
              />

              <div className={styles.pageHead}>
                <h4>Project page</h4>
                <p className={styles.hint}>People see this when they click the project. All of it is optional.</p>
              </div>
              <Field id={`${p.id}-role`} label="Role" value={p.role} onChange={(role) => set({ role })} />
              <Field
                id={`${p.id}-tools`}
                label="Tools"
                max={500}
                value={p.tools}
                onChange={(tools) => set({ tools })}
              />
              <Links
                id={`${p.id}-links`}
                links={p.links}
                onChange={(change) => update((now) => ({ ...now, links: change(now.links) }))}
                onFocus={focus}
                onBusy={onBusy}
              />
              <Field
                id={`${p.id}-body`}
                label="Write-up"
                hint={'Leave a blank line for a new paragraph. Start a line with "## " for a heading or "- " for a bullet.'}
                long
                tall
                max={30000}
                value={p.body}
                onChange={(body) => set({ body })}
              />
              {!p.body.trim() && (
                <button
                  type="button"
                  className={`${styles.quiet} ${styles.outline}`}
                  onClick={() => {
                    set({ body: OUTLINE });
                    focus(`${p.id}-body`);
                  }}
                >
                  Start with an outline
                </button>
              )}
            </>
          );
        })}

        {section("experience", "Experience", "experience", (entry) => {
          const e = entry as Experience;
          const set = (patch: Partial<Experience>) =>
            updateEntry<Experience>("experience", e.id, (now) => ({ ...now, ...patch }));
          return (
            <>
              <div className={styles.pair}>
                <Field
                  id={`${e.id}-company`}
                  label="Company"
                  value={e.company}
                  onChange={(company) => set({ company })}
                />
                <Field id={`${e.id}-dates`} label="Dates" value={e.dates} onChange={(dates) => set({ dates })} />
              </div>
              <Field id={`${e.id}-role`} label="Role" value={e.role} onChange={(role) => set({ role })} />
              <Field
                id={`${e.id}-description`}
                label="Description"
                long
                value={e.description}
                onChange={(description) => set({ description })}
              />
              <Field id={`${e.id}-url`} label="Link (optional)" url value={e.url} onChange={(url) => set({ url })} />
            </>
          );
        })}
      </main>
    </>
  );
}

const urlInput = { inputMode: "url", autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

function Field(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  long?: boolean;
  tall?: boolean;
  url?: boolean;
  max?: number;
}) {
  const { id, label, value, onChange, hint, long, tall, url } = props;
  const shared = {
    id,
    value,
    maxLength: props.max ?? (long ? 3000 : url ? 1000 : 200),
    "aria-describedby": hint ? `${id}-hint` : undefined,
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {long ? (
        <textarea {...shared} rows={3} className={tall ? styles.tall : undefined} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...shared} {...(url && urlInput)} onChange={(e) => onChange(e.target.value)} />
      )}
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}

/** Runs uploads one at a time. `one` returns an error message, or "" if it worked. */
function useUploads(onBusy: (busy: boolean) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (files: File[], one: (file: File) => Promise<string>) => {
    setBusy(true);
    onBusy(true);
    setError("");
    const errors: string[] = [];
    for (const file of files) {
      const message = await one(file).catch(
        () => "Could not upload it. Check your connection and try again.",
      );
      if (message) errors.push(`${file.name}: ${message}`);
    }
    setError(errors.join("\n"));
    setBusy(false);
    onBusy(false);
  };

  return { busy, error, run };
}

function FileButton(props: {
  id?: string;
  label?: string;
  accept: string;
  multiple?: boolean;
  disabled: boolean;
  onPick: (files: File[]) => void;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        id={props.id}
        className={styles.quiet}
        aria-label={props.label}
        disabled={props.disabled}
        onClick={() => input.current?.click()}
      >
        {props.children}
      </button>
      <input
        ref={input}
        type="file"
        accept={props.accept}
        multiple={props.multiple}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // lets the same file be picked again
          if (files.length) props.onPick(files);
        }}
      />
    </>
  );
}

type ListProps<T> = {
  id: string;
  /** Gets the current list, so a late upload never overwrites newer edits. */
  onChange: (change: (now: T[]) => T[]) => void;
  /** Element ids to focus after the change shows up. The first usable one wins. */
  onFocus: (...ids: string[]) => void;
  onBusy: (busy: boolean) => void;
};

function Links(props: ListProps<SiteLink> & { links: SiteLink[]; hint?: string }) {
  const { id, links, hint, onChange, onFocus } = props;
  const { busy, error, run } = useUploads(props.onBusy);
  const [target, setTarget] = useState(-1);

  const uploadPdf = (index: number, file: File) => {
    setTarget(index);
    return run([file], async () => {
      if (file.size > 4_000_000) return "This is over 4 MB. Make it smaller, or paste a link instead.";
      const form = new FormData();
      form.set("file", file);
      const result = await uploadFile(form);
      if (!result.ok) return result.error;
      const name = file.name.replace(/\.pdf$/i, "").slice(0, 200);
      onChange((now) =>
        now.map((l, i) => (i === index ? { label: l.label.trim() ? l.label : name, url: result.src } : l)),
      );
      return "";
    });
  };

  return (
    <fieldset className={styles.group}>
      <legend>Links</legend>
      {links.map((link, i) => {
        const patch = (change: Partial<SiteLink>) =>
          onChange((now) => now.map((l, j) => (j === i ? { ...l, ...change } : l)));
        const name = link.label || `link ${i + 1}`;
        return (
          <div key={i} className={styles.linkRow}>
            <input
              id={`${id}-${i}-label`}
              aria-label={`Link ${i + 1} label`}
              placeholder="Label"
              maxLength={200}
              value={link.label}
              onChange={(e) => patch({ label: e.target.value })}
            />
            <input
              id={`${id}-${i}-url`}
              aria-label={`Link ${i + 1} address or email`}
              placeholder="Address or email"
              {...urlInput}
              maxLength={1000}
              value={link.url}
              onChange={(e) => patch({ url: e.target.value })}
            />
            <div className={styles.linkActions}>
              <FileButton
                accept="application/pdf"
                label={`Upload a PDF for ${name}`}
                disabled={busy}
                onPick={([file]) => uploadPdf(i, file)}
              >
                {busy && target === i ? "Uploading" : "Upload PDF"}
              </FileButton>
              {/* Off during an upload, so the PDF can't land on the wrong row. */}
              <button
                type="button"
                className={styles.quiet}
                aria-label={`Remove ${name}`}
                disabled={busy}
                onClick={() => {
                  onChange((now) => now.filter((_, j) => j !== i));
                  onFocus(`${id}-add`);
                }}
              >
                Remove
              </button>
            </div>
          </div>
        );
      })}
      <p className={styles.error} role="alert">
        {error}
      </p>
      <button
        type="button"
        id={`${id}-add`}
        className={styles.quiet}
        onClick={() => {
          onChange((now) => [...now, { label: "", url: "" }]);
          onFocus(`${id}-${links.length}-label`);
        }}
      >
        Add link
      </button>
      {hint && <p className={styles.hint}>{hint}</p>}
    </fieldset>
  );
}

function Photos(props: ListProps<SiteImage> & { images: SiteImage[] }) {
  const { id, images, onChange, onFocus } = props;
  const { busy, error, run } = useUploads(props.onBusy);

  const uploadPhoto = async (file: File) => {
    const photo = await shrink(file).catch(() => null);
    if (!photo) return "This browser can't open it. If it's an iPhone HEIC photo, export it as a JPEG first.";
    const form = new FormData();
    form.set("file", photo.blob, "photo");
    const result = await uploadFile(form);
    if (!result.ok) return result.error;
    const { width, height } = photo;
    onChange((now) => [...now, { src: result.src, width, height, caption: "" }]);
    return "";
  };

  /** Puts a photo at a new place in the list. */
  const place = (src: string, where: (from: number) => number) =>
    onChange((now) => {
      const from = now.findIndex((x) => x.src === src);
      const to = where(from);
      if (from < 0 || to < 0 || to >= now.length) return now;
      const next = now.filter((x) => x.src !== src);
      next.splice(to, 0, now[from]);
      return next;
    });

  return (
    <fieldset className={styles.group}>
      <legend>Photos</legend>
      {images.length > 0 && (
        <ul className={styles.photos}>
          {images.map((image, i) => {
            const key = `${id}-${image.src}`;
            return (
              <li key={image.src} className={styles.photo}>
                <div className={styles.frame}>
                  <img src={image.src} width={image.width} height={image.height} alt="" />
                  {i === 0 && <span className={styles.cover}>Cover</span>}
                </div>
                <Field
                  id={`${key}-caption`}
                  label={`Photo ${i + 1} caption`}
                  value={image.caption}
                  onChange={(caption) =>
                    onChange((now) => now.map((x) => (x.src === image.src ? { ...x, caption } : x)))
                  }
                />
                <div className={styles.actions}>
                  <button
                    type="button"
                    id={`${key}-earlier`}
                    className={styles.quiet}
                    aria-label={`Move photo ${i + 1} earlier`}
                    disabled={i === 0}
                    onClick={() => {
                      place(image.src, (from) => from - 1);
                      onFocus(`${key}-earlier`, `${key}-later`);
                    }}
                  >
                    Earlier
                  </button>
                  <button
                    type="button"
                    id={`${key}-later`}
                    className={styles.quiet}
                    aria-label={`Move photo ${i + 1} later`}
                    disabled={i === images.length - 1}
                    onClick={() => {
                      place(image.src, (from) => from + 1);
                      onFocus(`${key}-later`, `${key}-earlier`);
                    }}
                  >
                    Later
                  </button>
                  {i > 0 && (
                    <button
                      type="button"
                      className={styles.quiet}
                      aria-label={`Make photo ${i + 1} the cover`}
                      onClick={() => {
                        place(image.src, () => 0);
                        onFocus(`${key}-later`);
                      }}
                    >
                      Make cover
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.quiet}
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => {
                      onChange((now) => now.filter((x) => x.src !== image.src));
                      onFocus(`${id}-add`);
                    }}
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.error} role="alert">
        {error}
      </p>
      <FileButton
        id={`${id}-add`}
        accept="image/*"
        multiple
        disabled={busy}
        onPick={(files) => run(files, uploadPhoto)}
      >
        {busy ? "Uploading" : "Add photos"}
      </FileButton>
    </fieldset>
  );
}
