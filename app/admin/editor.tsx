"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Logo, Tools } from "@/app/parts";
import site from "@/app/site.module.css";
import { cleanUrl } from "@/lib/clean";
import { styleProps } from "@/lib/style";
import type { Experience, Project, Site, SiteLink } from "@/lib/types";
import { findLogo, logout, saveSite } from "./actions";
import styles from "./admin.module.css";
import { EditLinks } from "./links";
import { EditPhotos } from "./photos";
import { StylePanel } from "./style-panel";
import {
  cx,
  Edit,
  Field,
  FileButton,
  Icon,
  IconButton,
  moveTo,
  UiProvider,
  uploadPhoto,
  useFileDrop,
  useReorder,
  useUi,
  useUploads,
} from "./ui";
import { EditWriteup } from "./write";

type Kind = "projects" | "experience";
type Entry = Project | Experience;
type Deleted = { kind: Kind; entry: Entry; index: number };
type Change<T> = (change: (now: T) => T) => void;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const nameOf = (e: Entry) => ("title" in e ? e.title : e.company || e.role).trim();
const idOf = (e: Entry) => e.id;

const isBlank = (e: Entry) =>
  !Object.entries(e).some(([key, v]) => key !== "id" && (typeof v === "string" ? v.trim() : v.length));

/** `project` is the page it is on, `panel` the settings it is inside. */
type Problem = { message: string; field: string; project?: string; panel?: string };

function findLinkProblem(links: SiteLink[], id: string): Problem | null {
  for (const [i, link] of links.entries()) {
    const label = link.label.trim();
    const url = link.url.trim();
    const panel = `${id}-${i}`;
    if (!label && !url) continue;
    if (!label) return { message: "Give this link a label.", field: `${panel}-label`, panel };
    if (!cleanUrl(url)) return { message: `Check the address for "${label}".`, field: `${panel}-url`, panel };
  }
  return null;
}

/** The first thing the server would drop or replace, so it can be fixed before saving. */
function findProblem(s: Site): Problem | null {
  if (!s.name.trim()) return { message: "Add your name.", field: "name" };
  const link = findLinkProblem(s.links, "links");
  if (link) return link;
  for (const p of s.projects) {
    if (isBlank(p)) continue;
    if (!p.title.trim()) return { message: "Give this project a title.", field: `${p.id}-title`, project: p.id };
    const problem = findLinkProblem(p.links, `${p.id}-links`);
    if (problem) return { ...problem, project: p.id };
  }
  for (const e of s.experience) {
    if (isBlank(e)) continue;
    if (!nameOf(e)) return { message: "Add a company or a role.", field: `${e.id}-company` };
    if (e.url.trim() && !cleanUrl(e.url))
      return { message: `Check the website for "${nameOf(e)}".`, field: `${e.id}-url`, panel: `job-${e.id}` };
  }
  return null;
}

export function Editor({ initial }: { initial: Site }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [view, setView] = useState(""); // the id of the open project, or "" for the home page
  const [panel, setPanel] = useState("");
  const [styling, setStyling] = useState(false);
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [everSaved, setEverSaved] = useState(false);
  const [resets, setResets] = useState(0); // makes the write-up start over after a discard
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

  const ui = useMemo(
    () => ({
      panel,
      setPanel,
      focus: (...ids: string[]) => {
        focusNext.current = ids;
        rerender((n) => n + 1); // makes sure the effect runs, even if nothing else changed
      },
      onBusy: (on: boolean) => {
        running.current += on ? 1 : -1;
        setUploads(running.current);
        if (!on) setError(""); // drops "Wait for the upload to finish."
      },
    }),
    [panel],
  );
  const { focus } = ui;

  /* The open project is in the address, so the browser's Back button works. */

  const go = (id: string) => {
    if (id === view) return;
    history.pushState(null, "", id ? `#${id}` : location.pathname);
    setView(id);
    setPanel("");
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const read = () => {
      setView(location.hash.slice(1));
      setPanel("");
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const project = draft.projects.find((p) => p.id === view);
  const dirty = draft !== saved && JSON.stringify(draft) !== JSON.stringify(saved);

  const edit: Change<Site> = (change) => {
    setError("");
    setDraft(change);
  };
  const editList = (kind: Kind, change: (entries: Entry[]) => Entry[]) =>
    edit((s) => ({ ...s, [kind]: change(s[kind]) }));
  const editEntry =
    <T extends Entry>(kind: Kind, id: string): Change<T> =>
    (change) =>
      editList(kind, (all) => all.map((e) => (e.id === id ? change(e as T) : e)));

  const move = (kind: Kind, id: string, step: 1 | -1) => {
    const all = draft[kind];
    const other = all[all.findIndex((e) => e.id === id) + step];
    if (!other) return;
    editList(kind, (now) => moveTo(now, idOf, id, other.id));
    const buttons = [`${id}-earlier`, `${id}-later`];
    focus(...(step === 1 ? buttons.reverse() : buttons));
  };

  const remove = (kind: Kind, entry: Entry) => {
    const index = draft[kind].findIndex((e) => e.id === entry.id);
    editList(kind, (all) => all.filter((e) => e.id !== entry.id));
    setPanel("");
    if (view === entry.id) go("");
    if (isBlank(entry)) return focus(`add-${kind}`);
    setDeleted({ kind, entry, index });
    focus("undo");
  };

  const undo = ({ kind, entry, index }: Deleted) => {
    editList(kind, (all) => [...all.slice(0, index), entry, ...all.slice(index)]);
    setDeleted(null);
    if (view) go("");
    focus(`${entry.id}-${kind === "projects" ? "title" : "company"}`);
  };

  const addProject = () => {
    const id = newId();
    const entry: Project = { id, title: "", year: "", summary: "", role: "", tools: "", body: "", links: [], images: [] };
    editList("projects", (all) => [...all, entry]);
    go(id);
    focus(`${id}-title`);
  };

  const addJob = () => {
    const id = newId();
    const entry: Experience = { id, role: "", company: "", dates: "", description: "", url: "", logo: "" };
    editList("experience", (all) => [entry, ...all]); // newest first
    focus(`${id}-company`);
  };

  const busy = useRef(false);
  const save = async () => {
    if (busy.current || !dirty) return;
    if (uploads) return setError("Wait for the upload to finish.");
    const problem = findProblem(draft);
    if (problem) {
      go(problem.project ?? "");
      setPanel(problem.panel ?? "");
      setError(problem.message);
      return focus(problem.field);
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

  const discard = () => {
    if (!confirm("Go back to the last saved version? Your unsaved changes will be lost.")) return;
    setDraft(saved);
    setDeleted(null);
    setPanel("");
    setError("");
    setResets((n) => n + 1);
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
    : error ||
      (uploads ? "Uploading" : dirty ? "Not saved yet" : everSaved ? "Saved. It's live." : "Click anything to change it");

  return (
    <UiProvider value={ui}>
      <header className={styles.bar}>
        <button
          type="button"
          id="style-open"
          className={styles.button}
          aria-expanded={styling}
          aria-controls="style-panel"
          onClick={() => {
            setStyling(!styling);
            if (!styling) focus("style-close");
          }}
        >
          <Icon name="style" />
          Style
        </button>
        <p className={cx(styles.status, Boolean(error) && styles.error)} role="status">
          {status}
        </p>
        <a href="/" target="_blank" rel="noopener" className={styles.button}>
          View site
        </a>
        <form
          action={logout}
          onSubmit={(e) => {
            if (unsafeToLeave && !confirm("Sign out and lose your unsaved changes?")) e.preventDefault();
          }}
        >
          <button className={styles.button}>Sign out</button>
        </form>
        {dirty && !uploads && !saving && (
          <button type="button" className={cx(styles.button, styles.discard)} onClick={discard}>
            Discard
          </button>
        )}
        <button type="button" className={styles.primary} aria-disabled={!dirty || saving} onClick={save}>
          Save
        </button>
      </header>

      <div className={styles.workspace}>
        <div className={cx(site.frame, styles.canvas)} {...styleProps(draft.style, draft.banner)}>
          {project ? (
            <ProjectView
              key={`${project.id}-${resets}`}
              project={project}
              siteName={draft.name}
              onChange={editEntry<Project>("projects", project.id)}
              onBack={() => {
                go("");
                focus(`${project.id}-open`);
              }}
              onRemove={() => remove("projects", project)}
            />
          ) : (
            <HomeView
              draft={draft}
              edit={edit}
              editEntry={editEntry}
              open={go}
              move={move}
              reorder={(kind, from, to) => editList(kind, (all) => moveTo(all, idOf, from, to))}
              remove={remove}
              addProject={addProject}
              addJob={addJob}
            />
          )}
        </div>
        {styling && (
          <StylePanel
            value={draft.style}
            banner={draft.banner}
            onChange={(change) => edit((s) => ({ ...s, style: { ...s.style, ...change } }))}
            onBanner={(banner) => edit((s) => ({ ...s, banner }))}
            onClose={() => {
              setStyling(false);
              focus("style-open");
            }}
          />
        )}
      </div>

      {deleted && (
        <div className={styles.toast}>
          <span>Deleted {nameOf(deleted.entry) || "entry"}. It stays live until you save.</span>
          <button type="button" id="undo" className={styles.button} onClick={() => undo(deleted)}>
            Undo
          </button>
          <IconButton icon="close" label="Dismiss" onClick={() => setDeleted(null)} />
        </div>
      )}
    </UiProvider>
  );
}

/* The home page */

function HomeView(props: {
  draft: Site;
  edit: Change<Site>;
  editEntry: <T extends Entry>(kind: Kind, id: string) => Change<T>;
  open: (id: string) => void;
  move: (kind: Kind, id: string, step: 1 | -1) => void;
  reorder: (kind: Kind, from: string, to: string) => void;
  remove: (kind: Kind, entry: Entry) => void;
  addProject: () => void;
  addJob: () => void;
}) {
  const { draft, edit, editEntry } = props;
  const set = (patch: Partial<Site>) => edit((s) => ({ ...s, ...patch }));
  const portrait = useUploads();
  const projects = useReorder((from, to) => props.reorder("projects", from, to));
  const jobs = useReorder((from, to) => props.reorder("experience", from, to));

  const pickPortrait = (files: File[]) =>
    portrait.run(files.slice(0, 1), async (file) => {
      const photo = await uploadPhoto(file, 800);
      if (!photo.ok) return photo.error;
      set({ photo: { src: photo.src, width: photo.width, height: photo.height, caption: "" } });
      return "";
    });

  const work = (
    <section key="projects" aria-label="Projects">
      <h2 className={site.heading}>
        <Edit
          id="projects-title"
          label="Projects section title"
          placeholder="Add a section title (optional)"
          value={draft.projectsTitle}
          onChange={(projectsTitle) => set({ projectsTitle })}
        />
      </h2>
      <div className={site.projects}>
        {draft.projects.map((p, i) => (
          <ProjectCard
            key={p.id}
            project={p}
            showTools={draft.style.tools === "show"}
            onChange={editEntry<Project>("projects", p.id)}
            onOpen={() => props.open(p.id)}
            onMove={(step) => props.move("projects", p.id, step)}
            onRemove={() => props.remove("projects", p)}
            first={i === 0}
            last={i === draft.projects.length - 1}
            itemProps={projects.itemProps(p.id)}
            handleProps={projects.handleProps(p.id)}
          />
        ))}
        <button type="button" id="add-projects" className={cx(styles.addTile, styles.addProject)} onClick={props.addProject}>
          <Icon name="plus" />
          Add a project
        </button>
      </div>
    </section>
  );

  const experience = (
    <section key="experience" aria-label="Experience">
      <h2 className={site.heading}>
        <Edit
          id="experience-title"
          label="Experience section title"
          placeholder="Add a section title (optional)"
          value={draft.experienceTitle}
          onChange={(experienceTitle) => set({ experienceTitle })}
        />
      </h2>
      <button type="button" id="add-experience" className={cx(styles.addTile, styles.addJob)} onClick={props.addJob}>
        <Icon name="plus" />
        Add experience
      </button>
      <div className={site.jobs}>
        {draft.experience.map((e, i) => (
          <Job
            key={e.id}
            job={e}
            onChange={editEntry<Experience>("experience", e.id)}
            onMove={(step) => props.move("experience", e.id, step)}
            onRemove={() => props.remove("experience", e)}
            first={i === 0}
            last={i === draft.experience.length - 1}
            itemProps={jobs.itemProps(e.id)}
            handleProps={jobs.handleProps(e.id)}
          />
        ))}
      </div>
    </section>
  );

  return (
    <>
      <header className={site.band}>
        <div className={`${site.inner} ${site.hero}`}>
          <div className={site.heroText}>
            <h1 className={site.name}>
              <Edit id="name" label="Your name" placeholder="Your name" value={draft.name} onChange={(name) => set({ name })} />
            </h1>
            <div className={site.intro}>
              <Edit
                id="intro"
                label="Intro"
                placeholder="Say who you are in a sentence or two"
                multiline
                value={draft.intro}
                onChange={(intro) => set({ intro })}
              />
            </div>
            <EditLinks
              id="links"
              links={draft.links}
              hint="A resume works well here. Anyone can open an uploaded PDF, so leave out your home address and phone number."
              onChange={(change) => edit((s) => ({ ...s, links: change(s.links) }))}
            />
          </div>
          <div className={styles.portraitEdit}>
            <FileButton
              id="portrait"
              label={draft.photo ? "Change your photo" : "Add a photo of you"}
              className={cx(site.portrait, styles.portraitButton, !draft.photo && styles.portraitEmpty)}
              accept="image/*"
              disabled={portrait.busy}
              onPick={pickPortrait}
            >
              {draft.photo ? (
                <img src={draft.photo.src} alt="" />
              ) : (
                <>
                  <Icon name="photo" />
                  {portrait.busy ? "Uploading" : "Add your photo"}
                </>
              )}
            </FileButton>
            {draft.photo && (
              <div className={styles.tools}>
                <IconButton icon="trash" label="Remove your photo" onClick={() => set({ photo: null })} />
              </div>
            )}
            <p className={styles.error} role="alert">
              {portrait.error}
            </p>
          </div>
        </div>
      </header>
      <main className={`${site.inner} ${site.main} ${site.sections}`}>
        {draft.style.order === "experience" ? [experience, work] : [work, experience]}
        <footer className={site.footer}>
          <Edit
            id="footer"
            label="Footer"
            placeholder="Add a line at the bottom (optional)"
            multiline
            max={500}
            value={draft.footer}
            onChange={(footer) => set({ footer })}
          />
        </footer>
      </main>
    </>
  );
}

type ItemProps = {
  first: boolean;
  last: boolean;
  onMove: (step: 1 | -1) => void;
  onRemove: () => void;
  itemProps: ReturnType<ReturnType<typeof useReorder>["itemProps"]>;
  handleProps: ReturnType<ReturnType<typeof useReorder>["handleProps"]>;
};

function MoveTools({ id, name, first, last, onMove, onRemove, handleProps, vertical }: Omit<ItemProps, "itemProps"> & { id: string; name: string; vertical?: boolean }) {
  return (
    <>
      {!(first && last) && (
        <>
          <span className={styles.grip} title="Drag to reorder" {...handleProps}>
            <Icon name="grip" />
          </span>
          <IconButton
            id={`${id}-earlier`}
            icon={vertical ? "up" : "back"}
            label={`Move ${name} earlier`}
            disabled={first}
            onClick={() => onMove(-1)}
          />
          <IconButton
            id={`${id}-later`}
            icon={vertical ? "down" : "forward"}
            label={`Move ${name} later`}
            disabled={last}
            onClick={() => onMove(1)}
          />
        </>
      )}
      <IconButton icon="trash" label={`Delete ${name}`} onClick={onRemove} />
    </>
  );
}

function ProjectCard({
  project: p,
  showTools,
  onChange,
  onOpen,
  itemProps,
  ...item
}: ItemProps & { project: Project; showTools: boolean; onChange: Change<Project>; onOpen: () => void }) {
  const set = (patch: Partial<Project>) => onChange((now) => ({ ...now, ...patch }));
  const { busy, error, run } = useUploads();
  const add = (files: File[]) => {
    if (busy) return;
    run(files, async (file) => {
      const photo = await uploadPhoto(file);
      if (!photo.ok) return photo.error;
      const { src, width, height } = photo;
      onChange((now) => ({ ...now, images: [...now.images, { src, width, height, caption: "" }] }));
      return "";
    });
  };
  const drop = useFileDrop(add);
  const cover = p.images[0];
  const name = p.title || "New project";

  return (
    <div
      data-item
      {...itemProps}
      onDragLeave={drop.dropProps.onDragLeave}
      onDragOver={(e) => {
        itemProps.onDragOver(e);
        drop.dropProps.onDragOver(e);
      }}
      onDrop={(e) => {
        itemProps.onDrop(e);
        drop.dropProps.onDrop(e);
      }}
      className={cx(site.project, styles.item, drop.over && styles.dropOver)}
    >
      <div className={cx(site.cover, styles.coverEdit)}>
        {cover ? (
          <button type="button" className={styles.coverOpen} tabIndex={-1} aria-hidden="true" onClick={onOpen}>
            <img src={cover.src} alt="" />
          </button>
        ) : (
          <FileButton className={styles.addTile} accept="image/*" multiple disabled={busy} onPick={add}>
            <Icon name="photo" />
            {busy ? "Uploading" : "Add a photo"}
          </FileButton>
        )}
        <div className={styles.tools}>
          <MoveTools id={p.id} name={name} {...item} />
        </div>
        <button type="button" id={`${p.id}-open`} className={styles.openPage} aria-label={`Edit photos and page for ${name}`} onClick={onOpen}>
          <Icon name="edit" />
          Edit photos and page
        </button>
      </div>
      <div className={site.info}>
        <div className={site.row}>
          <h3 className={site.title}>
            <Edit id={`${p.id}-title`} label="Project title" placeholder="Project title" value={p.title} onChange={(title) => set({ title })} />
          </h3>
          <span className={site.date}>
            <Edit id={`${p.id}-year`} label={`Year for ${name}`} placeholder="Year" value={p.year} onChange={(year) => set({ year })} />
          </span>
        </div>
        <div className={site.text}>
          <Edit
            id={`${p.id}-summary`}
            label={`Summary of ${name}`}
            placeholder="What is it, in one or two sentences?"
            multiline
            max={1000}
            value={p.summary}
            onChange={(summary) => set({ summary })}
          />
        </div>
        {showTools && <Tools tools={p.tools} />}
        <p className={styles.error} role="alert">
          {error}
        </p>
      </div>
    </div>
  );
}

function Job({
  job: e,
  onChange,
  itemProps,
  ...item
}: ItemProps & { job: Experience; onChange: Change<Experience> }) {
  const { panel, setPanel, focus } = useUi();
  const { busy, error, run } = useUploads();
  const set = (patch: Partial<Experience>) => onChange((now) => ({ ...now, ...patch }));
  const id = `job-${e.id}`;
  const open = panel === id;
  const name = e.company || e.role || "New experience";
  const close = () => {
    setPanel("");
    focus(`${e.id}-logo`);
  };

  return (
    <article data-item {...itemProps} className={cx(site.job, styles.item, styles.job)}>
      <button
        type="button"
        id={`${e.id}-logo`}
        className={styles.logoButton}
        aria-expanded={open}
        aria-label={`Logo and website for ${name}`}
        title="Logo and website"
        onClick={() => {
          if (open) return close();
          setPanel(id);
          focus(`${e.id}-url`);
        }}
      >
        <Logo src={e.logo} name={e.company || e.role || "?"} />
        <span className={styles.logoEdit}>
          <Icon name="edit" />
        </span>
      </button>
      <div className={site.info}>
        <div className={site.row}>
          <h3 className={site.title}>
            <Edit id={`${e.id}-company`} label="Company" placeholder="Company" value={e.company} onChange={(company) => set({ company })} />
          </h3>
          <span className={site.date}>
            <Edit id={`${e.id}-dates`} label={`Dates at ${name}`} placeholder="Dates" value={e.dates} onChange={(dates) => set({ dates })} />
          </span>
        </div>
        <div>
          <Edit id={`${e.id}-role`} label={`Role at ${name}`} placeholder="Your role" value={e.role} onChange={(role) => set({ role })} />
        </div>
        <div className={site.text}>
          <Edit
            id={`${e.id}-description`}
            label={`What you did at ${name}`}
            placeholder="What did you do there?"
            multiline
            value={e.description}
            onChange={(description) => set({ description })}
          />
        </div>
        {open && (
          <form
            className={styles.panel}
            onSubmit={(ev) => {
              ev.preventDefault();
              if (!busy) close();
            }}
          >
            <Field
              id={`${e.id}-url`}
              label="Company website (optional)"
              placeholder="company.com"
              url
              value={e.url}
              onChange={(url) => set({ url })}
            />
            <p className={styles.hint}>The company name links here. It can also find the logo for you.</p>
            <p className={styles.error} role="alert">
              {error}
            </p>
            <div className={styles.panelActions}>
              <button className={styles.primary} disabled={busy}>
                Done
              </button>
              <button
                type="button"
                className={styles.button}
                disabled={busy || !e.url.trim()}
                onClick={() =>
                  run([e.url], async (url) => {
                    const result = await findLogo(url);
                    if (!result.ok) return result.error;
                    set({ logo: result.src });
                    return "";
                  })
                }
              >
                {busy ? "Working" : "Get logo from website"}
              </button>
              <FileButton
                accept="image/*"
                disabled={busy}
                onPick={(files) =>
                  run(files.slice(0, 1), async (file) => {
                    const logo = await uploadPhoto(file, 400);
                    if (!logo.ok) return logo.error;
                    set({ logo: logo.src });
                    return "";
                  })
                }
              >
                Upload logo
              </FileButton>
              {e.logo && (
                <button type="button" className={styles.button} disabled={busy} onClick={() => set({ logo: "" })}>
                  Remove logo
                </button>
              )}
            </div>
          </form>
        )}
      </div>
      <div className={styles.jobTools}>
        <MoveTools id={e.id} name={name} vertical {...item} />
      </div>
    </article>
  );
}

/* A project's own page */

function ProjectView({
  project: p,
  siteName,
  onChange,
  onBack,
  onRemove,
}: {
  project: Project;
  siteName: string;
  onChange: Change<Project>;
  onBack: () => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<Project>) => onChange((now) => ({ ...now, ...patch }));
  const facts = [
    ["year", "Year", "2026"],
    ["role", "Role", "What you did"],
    ["tools", "Tools", "SolidWorks, Python"],
  ] as const;

  return (
    <>
      <header className={site.band}>
        <div className={`${site.inner} ${site.projectHero}`}>
          <nav className={site.back}>
            <button type="button" className={styles.backButton} onClick={onBack}>
              <Icon name="back" />
              {siteName || "Home page"}
            </button>
          </nav>
          <h1 className={site.name}>
            <Edit id={`${p.id}-title`} label="Project title" placeholder="Project title" value={p.title} onChange={(title) => set({ title })} />
          </h1>
          <div className={site.intro}>
            <Edit
              id={`${p.id}-summary`}
              label="Summary"
              placeholder="What is it, in one or two sentences?"
              multiline
              max={1000}
              value={p.summary}
              onChange={(summary) => set({ summary })}
            />
          </div>
          <EditLinks
            id={`${p.id}-links`}
            links={p.links}
            onChange={(change) => onChange((now) => ({ ...now, links: change(now.links) }))}
          />
        </div>
      </header>
      <main className={`${site.inner} ${site.main}`}>
        <EditPhotos
          id={`${p.id}-photos`}
          images={p.images}
          onChange={(change) => onChange((now) => ({ ...now, images: change(now.images) }))}
        />
        <dl className={site.facts}>
          {facts.map(([key, label, placeholder]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                <Edit
                  id={`${p.id}-${key}`}
                  label={label}
                  placeholder={placeholder}
                  max={key === "tools" ? 500 : 200}
                  value={p[key]}
                  onChange={(value) => set({ [key]: value })}
                />
              </dd>
            </div>
          ))}
        </dl>
        <EditWriteup id={`${p.id}-body`} value={p.body} onChange={(body) => set({ body })} />
        <div className={styles.pageEnd}>
          <button type="button" className={styles.button} onClick={onBack}>
            <Icon name="back" />
            Back to the home page
          </button>
          <button type="button" className={cx(styles.button, styles.danger)} onClick={onRemove}>
            <Icon name="trash" />
            Delete project
          </button>
        </div>
      </main>
    </>
  );
}
