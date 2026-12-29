"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Logo, Tools, StatusIcon } from "@/app/parts";
import site from "@/app/site.module.css";
import { cleanUrl } from "@/lib/clean";
import { projectGroups, sectionOrder } from "@/lib/projects";
import { styleProps, withLook, type Style } from "@/lib/style";
import type { Experience, Project, Section, Site, SiteLink } from "@/lib/types";
import { findLogo, logout, saveSite } from "./actions";
import styles from "./admin.module.css";
import { findChanges, type Change as SiteChange } from "./changes";
import { HistoryPanel } from "./history-panel";
import { EditLinks } from "./links";
import { EditModel } from "./model-edit";
import { HideButton, MoveTools, type ItemProps } from "./move-tools";
import { EditPhotos } from "./photos";
import { EditSection, PRESETS, SectionHead } from "./section-edit";
import { StylePanel } from "./style-panel";
import {
  cx,
  DoneButton,
  Edit,
  Field,
  FileButton,
  Icon,
  IconButton,
  moveTo,
  type IconName,
  UiProvider,
  uploadPhoto,
  useFileDrop,
  useReorder,
  useUi,
  useUploads,
} from "./ui";
import { CodeView, ResumeView } from "./views";
import { EditWriteup } from "./write";

type Kind = "projects" | "experience" | "sections";
type Entry = Project | Experience | Section;
type Deleted = { kind: Kind; entry: Entry; index: number };
type Change<T> = (change: (now: T) => T) => void;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const nameOf = (e: Entry) => ("title" in e ? e.title : e.company || e.role).trim();
const idOf = (e: Entry) => e.id;

const isBlank = (e: Entry) =>
  !Object.entries(e).some(
    ([key, v]) => !["id", "kind", "size", "hidden", "look", "inProgress"].includes(key) && (typeof v === "string" ? v.trim() : Array.isArray(v) ? v.length : v),
  );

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
  for (const x of s.sections)
    for (const i of x.items) {
      if ((i.date.trim() || i.url.trim()) && !i.title.trim() && !i.detail.trim())
        return { message: "Give this entry a title.", field: `${i.id}-title` };
      if (i.url.trim() && !cleanUrl(i.url))
        return { message: `Check the link for "${i.title || i.detail}".`, field: `${i.id}-url`, panel: `item-${i.id}` };
    }
  return null;
}

const PAGES: { view: string; name: string; icon: IconName }[] = [
  { view: "", name: "Site", icon: "home" },
  { view: "resume", name: "Resume", icon: "file" },
  { view: "code", name: "Code", icon: "code" },
];

export function Editor({ initial }: { initial: Site }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [view, setView] = useState(""); // "" is the home page, "resume", "code" or a project's id
  const [panel, setPanel] = useState("");
  const [side, setSide] = useState<"" | "style" | "history">("");
  const [scope, setScope] = useState<"site" | "project">("project");
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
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
  const changes = useMemo(() => (dirty ? findChanges(saved, draft) : []), [dirty, saved, draft]);

  /* Undo and redo. Quick edits in a row, such as typing a word, are one step. */

  const past = useRef<Site[]>([]);
  const future = useRef<Site[]>([]);
  const lastEdit = useRef(0);
  const edit: Change<Site> = (change) => {
    if (Date.now() - lastEdit.current > 700) past.current = [...past.current.slice(-99), draft];
    lastEdit.current = Date.now();
    future.current = [];
    setError("");
    setDraft(change);
  };
  const step = (from: typeof past, to: typeof past) => {
    const next = from.current.pop();
    if (!next) return;
    to.current.push(draft);
    lastEdit.current = 0;
    setDraft(next);
    setDeleted(null);
    setError("");
    setResets((n) => n + 1);
  };
  /** For edits made outside the page itself, so open write-ups show them too. */
  const editFrom = (change: (now: Site) => Site) => {
    lastEdit.current = 0;
    edit(change);
    lastEdit.current = 0;
    setResets((n) => n + 1);
  };
  const editList = (kind: Kind, change: (entries: Entry[]) => Entry[]) =>
    edit((s) => ({ ...s, [kind]: change(s[kind]) }) as Site);
  const editEntry =
    <T extends Entry>(kind: Kind, id: string): Change<T> =>
    (change) =>
      editList(kind, (all) => all.map((e) => (e.id === id ? change(e as T) : e)));

  const move = (kind: Kind, id: string, step: 1 | -1) => {
    // Projects move within their own group.
    const all: Entry[] =
      kind === "projects" ? (projectGroups(draft.projects, draft.style).find((g) => g.projects.some((p) => p.id === id))?.projects ?? []) : draft[kind];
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
    focus(`${entry.id}-${kind === "experience" ? "company" : "title"}`);
  };

  const addProject = () => {
    const id = newId();
    const entry: Project = { id, title: "", year: "", summary: "", role: "", tools: "", body: "", links: [], images: [], model: null, size: "", look: {}, inProgress: false, hidden: false };
    editList("projects", (all) => [...all, entry]);
    go(id);
    focus(`${id}-title`);
  };

  const addJob = () => {
    const id = newId();
    const entry: Experience = { id, role: "", company: "", dates: "", description: "", url: "", logo: "", hidden: false };
    editList("experience", (all) => [entry, ...all]); // newest first
    focus(`${id}-company`);
  };

  const addSection = ({ name, kind }: (typeof PRESETS)[number]) => {
    const id = newId();
    const items = kind === "text" ? [] : [{ id: newId(), title: "", detail: "", date: "", url: "" }];
    const entry: Section = { id, kind, title: kind === "text" ? "" : name, text: "", items, hidden: false };
    editList("sections", (all) => [...all, entry]);
    focus(items.length ? `${items[0].id}-title` : `${id}-title`);
  };

  const moveSection = (id: string, step: 1 | -1) => {
    const order = sectionOrder(draft);
    const other = order[order.indexOf(id) + step];
    if (!other) return;
    edit((s) => ({ ...s, order: moveTo(sectionOrder(s), (x) => x, id, other) }));
    focus(`${id}-${step === 1 ? "down" : "up"}`, `${id}-${step === 1 ? "up" : "down"}`);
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
        setSavedCount((n) => n + 1);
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
    editFrom(() => saved);
    setDeleted(null);
    setPanel("");
  };

  const openSide = (name: "style" | "history") => {
    setSide(side === name ? "" : name);
    if (side !== name) focus("side-close");
  };
  const closeSide = () => {
    setSide("");
    focus(`${side}-open`);
  };

  const jump = (c: SiteChange) => {
    const known = ["", "resume", "code"].includes(c.view) || draft.projects.some((p) => p.id === c.view);
    go(known ? c.view : "");
    if (c.field) focus(c.field);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
      // Inside a text box, the browser's own undo is the expected one.
      const typing = (e.target as Element).closest?.("input:not([type=range], [type=radio]), textarea, select");
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !typing && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) step(future, past);
        else step(past, future);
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

  const working = saving || uploads > 0;
  const count = changes.length;
  const status = error || (saving ? "Saving" : uploads ? "Uploading" : dirty ? (count === 1 ? "1 change" : count ? `${count} changes` : "Not saved") : "");

  // A project's own settings sit on top of the site's.
  const styleScope = project ? scope : "site";
  const look = project ? withLook(draft.style, project.look) : draft.style;
  const banner = project?.look.header === "photo" ? (project.images[0] ?? draft.banner) : draft.banner;
  const changeStyle = (change: (own: Partial<Style>) => Partial<Style>) =>
    project && scope === "project"
      ? editEntry<Project>("projects", project.id)((now) => ({ ...now, look: change(now.look) }))
      : edit((s) => ({ ...s, style: change(s.style) as Style }));

  return (
    <UiProvider value={ui}>
      <header className={styles.bar}>
        <nav className={styles.pages} aria-label="Pages">
          {PAGES.map((p) => (
            <button
              key={p.view}
              type="button"
              aria-label={p.name}
              aria-current={(p.view === "" ? view === "" || Boolean(project) : view === p.view) ? "page" : undefined}
              onClick={() => go(p.view)}
            >
              <Icon name={p.icon} />
              <span>{p.name}</span>
            </button>
          ))}
        </nav>
        {project && <span className={styles.crumb}>{project.title || "New project"}</span>}
        <span className={styles.push} />
        <div className={styles.barTools}>
          <IconButton icon="undo" label="Undo" disabled={!past.current.length} onClick={() => step(past, future)} />
          <IconButton icon="redo" label="Redo" disabled={!future.current.length} onClick={() => step(future, past)} />
          <IconButton
            id="style-open"
            icon="style"
            label="Style"
            aria-expanded={side === "style"}
            aria-controls="side-panel"
            onClick={() => openSide("style")}
          />
          <a href="/" target="_blank" rel="noopener" className={styles.iconButton} aria-label="View site" data-tip="View site">
            <Icon name="view" />
          </a>
          <form
            action={logout}
            onSubmit={(e) => {
              if (unsafeToLeave && !confirm("Sign out and lose your unsaved changes?")) e.preventDefault();
            }}
          >
            <button className={styles.iconButton} aria-label="Sign out" data-tip="Sign out">
              <Icon name="leave" />
            </button>
          </form>
        </div>
        <button
          type="button"
          id="history-open"
          className={cx(styles.state, Boolean(error) && styles.error)}
          aria-expanded={side === "history"}
          aria-controls="side-panel"
          aria-label={`${status || "Everything is live"}. Open changes and versions.`}
          data-tip={dirty ? "See what changed" : "Everything is live"}
          onClick={() => openSide("history")}
        >
          {working ? <Icon name="wait" /> : <span className={cx(styles.dot, dirty || error ? styles.dotEdited : styles.dotLive)} />}
          {status && <span role="status">{status}</span>}
        </button>
        <button type="button" className={styles.primary} aria-disabled={!dirty || saving} onClick={save}>
          Save
        </button>
      </header>

      <div className={styles.workspace}>
        <div
          className={cx(site.frame, styles.canvas)}
          // Entries that fade in would be hard to edit.
          {...styleProps({ ...look, motion: "none" }, banner)}
        >
          {view === "resume" ? (
            <ResumeView draft={draft} edit={edit} />
          ) : view === "code" ? (
            <CodeView code={draft.code} onChange={(patch) => edit((s) => ({ ...s, code: { ...s.code, ...patch } }))} />
          ) : project ? (
            <ProjectView
              key={`${project.id}-${resets}`}
              project={project}
              siteName={draft.name}
              look={look}
              onChange={editEntry<Project>("projects", project.id)}
              onStyle={() => {
                setScope("project");
                setSide("style");
                focus("side-close");
              }}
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
              reorder={(kind, from, to) =>
                editList(kind, (all) => {
                  const moved = moveTo(all, idOf, from, to);
                  if (kind !== "projects" || draft.style.status !== "groups") return moved;
                  // Dropping onto the other group changes the status too.
                  const { inProgress } = all.find((e) => e.id === to) as Project;
                  return moved.map((e) => (e.id === from ? { ...(e as Project), inProgress } : e));
                })
              }
              remove={remove}
              addProject={addProject}
              addJob={addJob}
              addSection={addSection}
              moveSection={moveSection}
              resets={resets}
            />
          )}
        </div>
        {side === "style" && (
          <StylePanel
            value={styleScope === "project" ? look : draft.style}
            own={styleScope === "project" && project ? project.look : draft.style}
            project={project ? project.title || "This project" : ""}
            scope={styleScope}
            banner={draft.banner}
            onScope={setScope}
            onChange={changeStyle}
            onBanner={(banner) => edit((s) => ({ ...s, banner }))}
            onClose={closeSide}
          />
        )}
        {side === "history" && (
          <HistoryPanel
            changes={changes}
            savedCount={savedCount}
            onJump={jump}
            onUndo={(c) => editFrom(c.undo)}
            onUndoAll={discard}
            onOpen={(version) => {
              editFrom(() => version);
              setDeleted(null);
            }}
            onClose={closeSide}
          />
        )}
      </div>

      {deleted && (
        <div className={styles.toast}>
          <span>Deleted {nameOf(deleted.entry) || "entry"}. It stays live until you save.</span>
          <IconButton id="undo" icon="undo" label="Undo delete" onClick={() => undo(deleted)} />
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
  addSection: (preset: (typeof PRESETS)[number]) => void;
  moveSection: (id: string, step: 1 | -1) => void;
  resets: number;
}) {
  const { draft, edit, editEntry } = props;
  const order = sectionOrder(draft);
  const place = (id: string) => ({
    id,
    first: order[0] === id,
    last: order.at(-1) === id,
    onMove: (step: 1 | -1) => props.moveSection(id, step),
  });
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
    <section key="projects" className={site.section} aria-label="Projects">
      <SectionHead
        {...place("projects")}
        title={draft.projectsTitle}
        placeholder="Projects title (optional)"
        onTitle={(projectsTitle) => set({ projectsTitle })}
      >
        <IconButton id="add-projects" icon="plus" label="Add a project" onClick={props.addProject} />
      </SectionHead>
      {projectGroups(draft.projects, draft.style).map((group) => (
        <div key={group.key} className={site.group}>
          {group.key !== "all" && (
            <h2 className={site.groupTitle}>
              <StatusIcon done={group.key === "done"} />
              <Edit
                id={`${group.key}-title`}
                label={group.key === "progress" ? "In progress title" : "Completed title"}
                placeholder={group.key === "progress" ? "In progress title (optional)" : "Completed title (optional)"}
                value={group.key === "progress" ? draft.progressTitle : draft.doneTitle}
                onChange={(title) => set(group.key === "progress" ? { progressTitle: title } : { doneTitle: title })}
              />
            </h2>
          )}
          <div className={site.projects}>
            {group.projects.map((p, i) => (
              <ProjectCard
                key={p.id}
                project={p}
                showTools={draft.style.tools === "show"}
                label={p.inProgress && draft.style.status === "label"}
                onChange={editEntry<Project>("projects", p.id)}
                onOpen={() => props.open(p.id)}
                onMove={(step) => props.move("projects", p.id, step)}
                onRemove={() => props.remove("projects", p)}
                first={i === 0}
                last={i === group.projects.length - 1}
                itemProps={projects.itemProps(p.id)}
                handleProps={projects.handleProps(p.id)}
              />
            ))}
          </div>
        </div>
      ))}
    </section>
  );

  const experience = (
    <section key="experience" className={site.section} aria-label="Experience">
      <SectionHead
        {...place("experience")}
        title={draft.experienceTitle}
        placeholder="Experience title (optional)"
        onTitle={(experienceTitle) => set({ experienceTitle })}
      >
        <IconButton id="add-experience" icon="plus" label="Add experience" onClick={props.addJob} />
      </SectionHead>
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
                <Icon name={portrait.busy ? "wait" : "photo"} />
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
        {order.map((id) => {
          if (id === "projects") return work;
          if (id === "experience") return experience;
          const s = draft.sections.find((x) => x.id === id);
          if (!s) return null;
          const change = editEntry<Section>("sections", id);
          const name = s.title || "this section";
          return (
            <section key={id} className={site.section} aria-label={name} data-hidden={s.hidden || undefined}>
              <SectionHead {...place(id)} title={s.title} placeholder="Section title" onTitle={(title) => change((now) => ({ ...now, title }))}>
                <HideButton name={name} hidden={s.hidden} onChange={(hidden) => change((now) => ({ ...now, hidden }))} />
                <IconButton icon="trash" label={`Delete ${name}`} onClick={() => props.remove("sections", s)} />
              </SectionHead>
              <EditSection section={s} color={draft.style.color} resets={props.resets} newId={newId} onChange={change} />
            </section>
          );
        })}
        <div className={styles.addSection} role="group" aria-label="Add a section">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" id={p.name === "Education" ? "add-sections" : undefined} onClick={() => props.addSection(p)}>
              <Icon name={p.icon} />
              {p.name}
            </button>
          ))}
        </div>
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

function ProjectCard({
  project: p,
  showTools,
  label,
  onChange,
  onOpen,
  itemProps,
  ...item
}: ItemProps & { project: Project; showTools: boolean; label: boolean; onChange: Change<Project>; onOpen: () => void }) {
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
  const { focus } = useUi();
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
      data-size={p.size || undefined}
      data-hidden={p.hidden || undefined}
    >
      <div className={cx(site.cover, styles.coverEdit)}>
        {cover ? (
          <button type="button" className={styles.coverOpen} tabIndex={-1} aria-hidden="true" onClick={onOpen}>
            <img src={cover.src} alt="" />
            {p.model && <span className={site.has3d}>3D</span>}
          </button>
        ) : (
          <FileButton
            label={`Add photos to ${name}`}
            className={styles.addTile}
            accept="image/*"
            multiple
            disabled={busy}
            onPick={add}
          >
            <Icon name={busy ? "wait" : "photo"} />
          </FileButton>
        )}
        <div className={styles.tools}>
          <IconButton id={`${p.id}-open`} icon="edit" label={`Edit photos and page for ${name}`} data-tip="Edit photos and page" onClick={onOpen} />
          <IconButton
            icon="size"
            label={`Width on the home page: ${p.size === "wide" ? "full" : p.size || "automatic"}`}
            onClick={() => set({ size: p.size === "" ? "wide" : p.size === "wide" ? "half" : "" })}
          />
          <IconButton
            id={`${p.id}-status`}
            icon={p.inProgress ? "clock" : "check"}
            label={p.inProgress ? `${name} is in progress. Mark it completed` : `${name} is completed. Mark it in progress`}
            data-tip={p.inProgress ? "In progress" : "Completed"}
            onClick={() => {
              set({ inProgress: !p.inProgress });
              focus(`${p.id}-status`);
            }}
          />
          <HideButton name={name} hidden={p.hidden} onChange={(hidden) => set({ hidden })} />
          <MoveTools id={p.id} name={name} {...item} />
        </div>
      </div>
      <div className={site.info}>
        <div className={site.row}>
          <h3 className={site.title}>
            <Edit id={`${p.id}-title`} label="Project title" placeholder="Project title" value={p.title} onChange={(title) => set({ title })} />
          </h3>
          <span className={site.date}>
            {label && <span className={site.status}><StatusIcon done={false} />In progress</span>}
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
    <article data-item {...itemProps} className={cx(site.job, styles.item, styles.job)} data-hidden={e.hidden || undefined}>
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
              label="Company website"
              placeholder="company.com"
              url
              value={e.url}
              onChange={(url) => set({ url })}
            />
            <p className={styles.error} role="alert">
              {error}
            </p>
            <div className={styles.panelActions}>
              <DoneButton disabled={busy} />
              <IconButton
                icon={busy ? "wait" : "find"}
                label="Find the logo on that website"
                disabled={busy || !e.url.trim()}
                onClick={() =>
                  run([e.url], async (url) => {
                    const result = await findLogo(url);
                    if (!result.ok) return result.error;
                    set({ logo: result.src });
                    return "";
                  })
                }
              />
              <FileButton
                label="Upload a logo"
                className={styles.iconButton}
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
                <Icon name="upload" />
              </FileButton>
              {e.logo && (
                <IconButton icon="trash" label="Remove logo" disabled={busy} onClick={() => set({ logo: "" })} />
              )}
            </div>
          </form>
        )}
      </div>
      <div className={styles.jobTools}>
        <HideButton name={name} hidden={e.hidden} onChange={(hidden) => set({ hidden })} />
        <MoveTools id={e.id} name={name} vertical {...item} />
      </div>
    </article>
  );
}

/* A project's own page */

function ProjectView({
  project: p,
  siteName,
  look,
  onChange,
  onStyle,
  onBack,
  onRemove,
}: {
  project: Project;
  siteName: string;
  look: Style;
  onChange: Change<Project>;
  onStyle: () => void;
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
          <nav className={cx(site.back, styles.projectBar)}>
            <button type="button" className={styles.backButton} onClick={onBack}>
              <Icon name="back" />
              {siteName || "Home page"}
            </button>
            <button type="button" className={styles.button} onClick={onStyle}>
              <Icon name="style" />
              Customize this page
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
        <div className={site.projectBody}>
          <div className={site.media}>
            <EditModel project={p} style={look} onChange={onChange} />
            <EditPhotos
              id={`${p.id}-photos`}
              images={p.images}
              onChange={(change) => onChange((now) => ({ ...now, images: change(now.images) }))}
            />
          </div>
          <div className={site.words}>
            <dl className={site.facts}>
              <div>
                <dt>Status</dt>
                <dd className={cx(styles.scope, styles.statusPick)} role="group" aria-label="Status">
                  <button type="button" aria-pressed={p.inProgress} onClick={() => set({ inProgress: true })}>
                    In progress
                  </button>
                  <button type="button" aria-pressed={!p.inProgress} onClick={() => set({ inProgress: false })}>
                    Completed
                  </button>
                </dd>
              </div>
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
            <EditWriteup id={`${p.id}-body`} value={p.body} color={look.color} onChange={(body) => set({ body })} />
          </div>
        </div>
        <div className={styles.pageEnd}>
          <IconButton icon="back" label="Back to the home page" onClick={onBack} />
          <IconButton icon="trash" label="Delete project" onClick={onRemove} />
        </div>
      </main>
    </>
  );
}
