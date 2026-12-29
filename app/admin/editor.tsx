"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Logo, Tools, StatusIcon } from "@/app/parts";
import site from "@/app/site.module.css";
import type { BlockType } from "@/lib/blocks";
import { cleanSite, cleanUrl } from "@/lib/clean";
import { projectGroups, sectionOrder } from "@/lib/projects";
import { plainText } from "@/lib/rich";
import { fontFaces, styleProps, withLook, type Style } from "@/lib/style";
import type { Experience, Project, Section, Site, SiteLink } from "@/lib/types";
import { findLogo, logout, saveSite } from "./actions";
import styles from "./admin.module.css";
import { findChanges, type Change as SiteChange } from "./changes";
import { codeItems, CodeView } from "./code-view";
import { copyContent, copyPage } from "./copy-ai";
import { HistoryView } from "./history-view";
import { EditLinks } from "./links";
import { EditModel } from "./model-edit";
import { Menu, MenuButton, type MenuItem } from "./menu";
import { MoveTools, type ItemProps } from "./move-tools";
import { EditPhotos } from "./photos";
import { PreviewView } from "./preview-frame";
import { FormatBar, RichEdit } from "./rich-edit";
import { EditSection, PRESETS, SectionHead, type Preset } from "./section-edit";
import { allSettings, StylePanel } from "./style-panel";
import {
  cx,
  Edit,
  Field,
  FileButton,
  Icon,
  IconButton,
  moveTo,
  type IconName,
  UiProvider,
  useFileDrop,
  useReorder,
  useUi,
  useUploads,
} from "./ui";
import { ACCEPT, setDirect, uploadMedia, uploadPhoto } from "./upload";
import { ResumeView } from "./views";
import { blockItems, EditWriteup } from "./write";

type Kind = "projects" | "experience" | "sections";
type Entry = Project | Experience | Section;
type Deleted = { kind: Kind; entry: Entry; index: number };
type Change<T> = (change: (now: T) => T) => void;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const nameOf = (e: Entry) => plainText("title" in e ? e.title : e.company || e.role).trim();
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

/** The same thing again, with ids of its own. */
function copyOf<T extends Entry>(e: T): T {
  const next = { ...e, id: newId() };
  if ("title" in next && next.title) next.title += " copy";
  if ("items" in next) next.items = next.items.map((i) => ({ ...i, id: newId() }));
  return next;
}

const PLAIN_VIEWS = ["resume", "code", "history"];
const PAGES: { view: string; name: string; icon: IconName }[] = [
  { view: "", name: "Site", icon: "home" },
  { view: "resume", name: "Resume", icon: "file" },
  { view: "code", name: "Code", icon: "code" },
];

export function Editor({ initial, direct }: { initial: Site; direct: boolean }) {
  useEffect(() => setDirect(direct), [direct]);
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [view, setView] = useState(""); // "" is the home page, "resume", "code", "history" or a project's id
  const [panel, setPanel] = useState("");
  const [styling, setStyling] = useState(false);
  const [area, setArea] = useState(""); // the part of the page Customize is about
  const [wanted, setWanted] = useState(""); // a setting picked from the command menu
  const [preview, setPreview] = useState(false);
  const [menu, setMenu] = useState(false);
  const [snippet, setSnippet] = useState("");
  const [note, setNote] = useState("");
  const writer = useRef<((type: BlockType, text?: string) => void) | null>(null);
  const steps = useRef({ undo: () => {}, redo: () => {} });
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
      undo: () => steps.current.undo(),
      redo: () => steps.current.redo(),
      writer,
    }),
    [panel],
  );
  const { focus } = ui;

  /* The open project is in the address, so the browser's Back button works. */

  const go = (id: string) => {
    setPreview(false);
    if (id === view) return;
    setArea("");
    history.pushState(null, "", id ? `#${id}` : location.pathname);
    setView(id);
    setPanel("");
    if (PLAIN_VIEWS.includes(id)) setStyling(false);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const read = () => {
      setPreview(false);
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
    focus(`${id}-menu`);
  };

  const duplicate = (kind: Kind, entry: Entry) => {
    const copy = copyOf(entry);
    edit((s) => ({
      ...s,
      [kind]: (s[kind] as Entry[]).flatMap((e) => (e.id === entry.id ? [e, copy] : [e])),
      ...(kind === "sections" && { order: sectionOrder(s).flatMap((id) => (id === entry.id ? [id, copy.id] : [id])) }),
    }));
    if (kind === "projects" && view) go(copy.id);
    focus(`${copy.id}-${kind === "experience" ? "company" : "title"}`);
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
    go("");
    focus(`${id}-company`);
  };

  const addSection = ({ name, kind, title }: Preset) => {
    const id = newId();
    const items = kind === "text" || kind === "photos" ? [] : [{ id: newId(), title: "", detail: "", date: "", url: "" }];
    const entry: Section = { id, kind, title: title ?? name, text: "", images: [], items, hidden: false };
    editList("sections", (all) => [...all, entry]);
    go("");
    focus(items.length ? `${items[0].id}-title` : `${id}-title`);
  };

  const moveSection = (id: string, step: 1 | -1) => {
    const order = sectionOrder(draft);
    const other = order[order.indexOf(id) + step];
    if (!other) return;
    edit((s) => ({ ...s, order: moveTo(sectionOrder(s), (x) => x, id, other) }));
    focus(`${id}-menu`);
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

  const openStyle = (part = "", find = "") => {
    if (PLAIN_VIEWS.includes(view)) go("");
    setPreview(false);
    setArea(part);
    setWanted(find);
    setStyling(true);
    if (find) focus("style-search");
  };
  steps.current = { undo: () => step(past, future), redo: () => step(future, past) };

  const jump = (c: SiteChange) => {
    const known = ["", "resume", "code"].includes(c.view) || draft.projects.some((p) => p.id === c.view);
    if (c.where === "Style") return openStyle("", c.what);
    go(known ? c.view : "");
    if (c.view === "code") setSnippet(c.field?.replace("snippet-", "") ?? "");
    if (c.field) focus(c.field);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && !e.defaultPrevented && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenu((on) => !on);
      }
      // Inside a text box, the browser's own undo is the expected one.
      const typing = (e.target as Element).closest?.("input:not([type=range], [type=radio], [type=checkbox]), textarea, select, [data-typing]");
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

  /* Everything you can add, for the page that is open */

  const addItems = (): MenuItem[] => {
    if (view === "code")
      return codeItems((code) => {
        const id = newId();
        edit((s) => ({ ...s, code: [...s.code, { ...code, id, on: true }] }));
        setSnippet(id);
      });
    const site: MenuItem[] = [
      { name: "Project", icon: "cube", group: "Site", run: addProject },
      { name: "Job", icon: "work", group: "Site", words: "experience work", run: addJob },
      ...PRESETS.map((p) => ({ name: p.name, icon: p.icon, group: "Sections", words: p.words, run: () => addSection(p) })),
    ];
    if (!project) return site;
    const press = (id: string) => () => document.getElementById(id)?.click();
    return [
      { name: "Photos or videos on top", icon: "photo", group: "This project", words: "gallery cover upload gif", run: press(`${project.id}-photos-add`) },
      { name: "3D model on top", icon: "cube", group: "This project", words: "stl glb cad", disabled: Boolean(project.model), run: press(`${project.id}-model-add`) },
      { name: "Link", icon: "link", group: "This project", words: "github website button", run: press(`${project.id}-links-add`) },
      ...blockItems((type, text) => writer.current?.(type, text)),
    ];
  };

  const say = (work: Promise<unknown>, done: string) => {
    setNote("Copying");
    work.then(
      () => setNote(done),
      () => setNote("Your browser blocked copying. Try again."),
    );
  };
  const page = PLAIN_VIEWS.includes(view) && view !== "resume" ? "" : view;
  const aiItems: MenuItem[] = [
    { name: "Copy this page's code for AI", icon: "ai", group: "Site", words: "context html css ui prompt", run: () => say(copyPage(draft, page), "Copied. Paste it into your AI and say what you want.") },
    { name: "Copy all my text for AI", icon: "copy", group: "Site", words: "context content json prompt", run: () => say(copyContent(draft), "Copied. Paste it into your AI and say what you want.") },
  ];
  const moreItems = (): MenuItem[] => [
    { name: "Find anything", icon: "search", group: "Editor", note: "⌘K", run: () => setMenu(true) },
    { name: "Versions", icon: "clock", group: "Editor", words: "history changes before after restore", run: () => go("history") },
    ...aiItems,
    {
      name: "Download a copy",
      icon: "download",
      group: "Site",
      words: "export backup json",
      run: () => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
        link.download = `portfolio-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      },
    },
    { name: "Open a downloaded copy", icon: "upload", group: "Site", words: "import restore backup json", run: () => importer.current?.click() },
    { name: "View the live site", icon: "view", group: "Site", run: () => void window.open("/", "_blank", "noopener") },
    {
      name: "Sign out",
      icon: "leave",
      group: "Account",
      run: () => {
        if (!unsafeToLeave || confirm("Sign out and lose your unsaved changes?")) void logout();
      },
    },
  ];
  const everything = (): MenuItem[] => [
    ...PAGES.map((p) => ({ name: p.name, icon: p.icon, group: "Go to", run: () => go(p.view) })),
    ...draft.projects.map((p) => ({ name: nameOf(p) || "New project", icon: "photo" as const, group: "Go to", words: "project", run: () => go(p.id) })),
    { name: preview ? "Back to editing" : "Preview", icon: "play", group: "Go to", run: () => setPreview(!preview) },
    { name: "Save", icon: "check", group: "Go to", note: "⌘S", disabled: !dirty, run: () => void save() },
    ...moreItems().slice(1),
    ...addItems().map((i) => ({ ...i, group: "Add", words: `add ${i.words ?? ""}` })),
    ...allSettings.map((s) => ({ name: s.name, icon: s.icon, group: "Customize", words: `${s.group} setting`, run: () => openStyle("", s.name) })),
  ];

  const plain = PLAIN_VIEWS.includes(view);
  const importer = useRef<HTMLInputElement>(null);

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
        {project && <span className={styles.crumb}>{nameOf(project) || "New project"}</span>}
        <span className={styles.push} />
        <div className={styles.barTools}>
          {!preview && (view === "" || project) && (
            <MenuButton id="add" label="Add" text="Add" icon="plus" search="Add something" wide className={styles.barButton} items={addItems} />
          )}
          {!plain && !preview && (
            <button type="button" id="style-open" className={styles.barButton} aria-expanded={styling} aria-controls="side-panel" onClick={() => (styling ? setStyling(false) : openStyle())}>
              <Icon name="style" />
              <span>Customize</span>
            </button>
          )}
          {!["code", "history"].includes(view) && (
            <button type="button" className={styles.barButton} aria-pressed={preview} onClick={() => setPreview(!preview)}>
              <Icon name={preview ? "edit" : "play"} />
              <span>{preview ? "Edit" : "Preview"}</span>
            </button>
          )}
          <hr />
          <IconButton icon="undo" label="Undo" disabled={!past.current.length} onClick={ui.undo} />
          <IconButton icon="redo" label="Redo" disabled={!future.current.length} onClick={ui.redo} />
          <MenuButton label="More" icon="more" items={moreItems} />
        </div>
        <button
          type="button"
          id="history-open"
          className={cx(styles.state, Boolean(error) && styles.error)}
          aria-pressed={view === "history"}
          aria-label={`${status || "Everything is live"}. Open versions.`}
          data-tip={dirty ? "See what changed" : "Everything is live"}
          onClick={() => go(view === "history" ? "" : "history")}
        >
          {working ? <Icon name="wait" /> : <span className={cx(styles.dot, dirty || error ? styles.dotEdited : styles.dotLive)} />}
          {status && <span role="status">{status}</span>}
        </button>
        <button type="button" className={styles.primary} aria-disabled={!dirty || saving} onClick={save}>
          Save
        </button>
        <input
          ref={importer}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              const read = JSON.parse(await file.text());
              if (!read || typeof read !== "object" || !Array.isArray(read.projects)) throw new Error();
              editFrom(() => cleanSite(read));
              setDeleted(null);
              go("");
              setNote("Opened. It goes live when you save.");
            } catch {
              setNote("This isn't a copy of a portfolio.");
            }
          }}
        />
      </header>

      {preview ? (
        <PreviewView site={draft} view={project || view === "resume" ? view : ""} onView={(id) => {
          history.replaceState(null, "", id ? `#${id}` : location.pathname);
          setView(id);
        }} />
      ) : view === "history" ? (
        <HistoryView
          saved={saved}
          draft={draft}
          changes={changes}
          savedCount={savedCount}
          onJump={jump}
          onUndo={(c) => editFrom(c.undo)}
          onUndoAll={discard}
          onRestore={(version) => {
            editFrom(() => version);
            setDeleted(null);
          }}
        />
      ) : view === "code" ? (
        <CodeView draft={draft} edit={edit} picked={snippet} onPick={setSnippet} />
      ) : view === "resume" ? (
        <ResumeView draft={draft} edit={edit} />
      ) : (
        <div className={styles.workspace}>
          {draft.fonts.length > 0 && <style>{fontFaces(draft.fonts)}</style>}
          <div
            className={cx(site.frame, styles.canvas)}
            // Entries that fade in would be hard to edit.
            {...styleProps({ ...look, motion: "none" }, banner)}
            data-picking={styling || undefined}
            onClickCapture={(e) => {
              if (!styling) return;
              const part = (e.target as Element).closest<HTMLElement>("[data-area]")?.dataset.area;
              setArea(part ?? "");
              setWanted("");
            }}
          >
            {project ? (
              <ProjectView
                key={`${project.id}-${resets}`}
                project={project}
                siteName={draft.name}
                look={look}
                onChange={editEntry<Project>("projects", project.id)}
                onStyle={() => {
                  setScope("project");
                  openStyle();
                }}
                onBack={() => {
                  go("");
                  focus(`${project.id}-open`);
                }}
                onCopy={() => duplicate("projects", project)}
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
                duplicate={duplicate}
                addProject={addProject}
                addJob={addJob}
                addItems={addItems}
                customize={openStyle}
                copyPart={(part) => say(copyPage(draft, "", { part }), "Copied. Paste it into your AI and say what you want.")}
                moveSection={moveSection}
                resets={resets}
              />
            )}
          </div>
          {styling && (
            <StylePanel
              key={wanted}
              start={wanted}
              area={area}
              onArea={setArea}
              fonts={draft.fonts}
              onFonts={(change) => edit((s) => ({ ...s, fonts: change(s.fonts) }))}
              value={styleScope === "project" ? look : draft.style}
              own={styleScope === "project" && project ? project.look : draft.style}
              project={project ? nameOf(project) || "This project" : ""}
              scope={styleScope}
              banner={draft.banner}
              onScope={setScope}
              onChange={changeStyle}
              onBanner={(banner) => edit((s) => ({ ...s, banner }))}
              onClose={() => {
                setStyling(false);
                focus("style-open");
              }}
            />
          )}
        </div>
      )}

      <FormatBar />
      {menu && <Menu label="Find anything" search="Find anything" items={everything()} onClose={() => setMenu(false)} />}

      {deleted ? (
        <div className={styles.toast}>
          <span>Deleted {nameOf(deleted.entry) || "entry"}. It stays live until you save.</span>
          <button type="button" id="undo" className={styles.button} onClick={() => undo(deleted)}>
            Undo
          </button>
          <IconButton icon="close" label="Dismiss" onClick={() => setDeleted(null)} />
        </div>
      ) : (
        note && (
          <div className={styles.toast} role="status">
            <span>{note}</span>
            <IconButton icon="close" label="Dismiss" onClick={() => setNote("")} />
          </div>
        )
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
  duplicate: (kind: Kind, entry: Entry) => void;
  addItems: () => MenuItem[];
  customize: (area: string) => void;
  copyPart: (selector: string) => void;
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

  const tools = (area: string, part: string): MenuItem[] => [
    { name: "Customize", icon: "style", run: () => props.customize(area) },
    { name: "Copy its code for AI", icon: "ai", run: () => props.copyPart(part) },
  ];

  const work = (
    <section key="projects" className={site.section} aria-label="Projects" data-area="projects">
      <SectionHead
        {...place("projects")}
        title={draft.projectsTitle}
        placeholder="Projects title (optional)"
        onTitle={(projectsTitle) => set({ projectsTitle })}
        items={tools("projects", "#projects")}
      >
        <button type="button" id="add-projects" className={styles.quiet} onClick={props.addProject}>
          <Icon name="plus" />
          Project
        </button>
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
                onCopy={() => props.duplicate("projects", p)}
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
    <section key="experience" className={site.section} aria-label="Experience" data-area="experience">
      <SectionHead
        {...place("experience")}
        title={draft.experienceTitle}
        placeholder="Experience title (optional)"
        onTitle={(experienceTitle) => set({ experienceTitle })}
        items={tools("experience", "#experience")}
      >
        <button type="button" id="add-experience" className={styles.quiet} onClick={props.addJob}>
          <Icon name="plus" />
          Job
        </button>
      </SectionHead>
      <div className={site.jobs}>
        {draft.experience.map((e, i) => (
          <Job
            key={e.id}
            job={e}
            onChange={editEntry<Experience>("experience", e.id)}
            onMove={(step) => props.move("experience", e.id, step)}
            onRemove={() => props.remove("experience", e)}
            onCopy={() => props.duplicate("experience", e)}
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
      <header className={site.band} data-area="header">
        <div className={`${site.inner} ${site.hero}`}>
          <div className={site.heroText}>
            <h1 className={site.name}>
              <Edit id="name" label="Your name" placeholder="Your name" value={draft.name} onChange={(name) => set({ name })} />
            </h1>
            <div className={site.intro}>
              <RichEdit
                id="intro"
                label="Intro"
                placeholder="Say who you are in a sentence or two"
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
          <div className={styles.portraitEdit} data-area="photo">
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
            <section key={id} className={site.section} aria-label={name} data-area="section" data-hidden={s.hidden || undefined}>
              <SectionHead
                {...place(id)}
                title={s.title}
                placeholder="Section title (optional)"
                onTitle={(title) => change((now) => ({ ...now, title }))}
                items={[
                  ...tools("section", `[data-id="${id}"]`),
                  { name: "Duplicate section", icon: "copy", run: () => props.duplicate("sections", s) },
                  { name: s.hidden ? "Show on the site" : "Hide from the site", icon: s.hidden ? "shown" : "hidden", run: () => change((now) => ({ ...now, hidden: !s.hidden })) },
                  { name: "Delete section", icon: "trash", danger: true, run: () => props.remove("sections", s) },
                ]}
              />
              <EditSection section={s} color={draft.style.color} resets={props.resets} newId={newId} onChange={change} />
            </section>
          );
        })}
        <div className={styles.addSection}>
          <MenuButton id="add-sections" label="Add a section" text="Add a section" icon="plus" search="Add something" wide className={styles.addTile} items={props.addItems} />
        </div>
        <footer className={site.footer}>
          <RichEdit
            id="footer"
            label="Footer"
            placeholder="Add a line at the bottom (optional)"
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
      const sent = await uploadMedia(file);
      if (!sent.ok) return sent.error;
      onChange((now) => ({ ...now, images: [...now.images, sent.image] }));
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
            className={styles.addTile}
            accept={`${ACCEPT.photo},${ACCEPT.video}`}
            multiple
            disabled={busy}
            onPick={add}
          >
            <Icon name={busy ? "wait" : "photo"} />
            {busy ? "Uploading" : "Add a photo or video"}
          </FileButton>
        )}
        <div className={styles.tools}>
          <button type="button" id={`${p.id}-open`} className={styles.toolText} aria-label={`Edit the page of ${name}`} onClick={onOpen}>
            <Icon name="edit" />
            Edit page
          </button>
          <MoveTools
            id={p.id}
            name={name}
            hidden={p.hidden}
            onHide={(hidden) => set({ hidden })}
            extra={[
              { name: "In progress", icon: "clock", group: "Status", checked: p.inProgress, run: () => set({ inProgress: true }) },
              { name: "Completed", icon: "check", group: "Status", checked: !p.inProgress, run: () => set({ inProgress: false }) },
              ...([["", "Automatic"], ["wide", "Full width"], ["half", "Half width"]] as const).map(([size, label]) => ({
                name: label,
                icon: "size" as const,
                group: "Width",
                checked: p.size === size,
                run: () => set({ size }),
              })),
            ]}
            {...item}
          />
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
          <RichEdit
            id={`${p.id}-summary`}
            label={`Summary of ${name}`}
            placeholder="What is it, in one or two sentences?"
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
          <RichEdit
            id={`${e.id}-description`}
            label={`What you did at ${name}`}
            placeholder="What did you do there?"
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
              <button className={styles.primary} disabled={busy}>Done</button>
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
                <Icon name={busy ? "wait" : "find"} />
                Find logo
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
                <Icon name="upload" />
                Upload
              </FileButton>
              {e.logo && (
                <IconButton icon="trash" label="Remove logo" disabled={busy} onClick={() => set({ logo: "" })} />
              )}
            </div>
          </form>
        )}
      </div>
      <div className={styles.jobTools}>
        <MoveTools id={e.id} name={name} vertical hidden={e.hidden} onHide={(hidden) => set({ hidden })} {...item} />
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
  onCopy,
  onRemove,
}: {
  project: Project;
  siteName: string;
  look: Style;
  onChange: Change<Project>;
  onStyle: () => void;
  onBack: () => void;
  onCopy: () => void;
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
      <header className={site.band} data-area="header">
        <div className={`${site.inner} ${site.projectHero}`}>
          <nav className={cx(site.back, styles.projectBar)}>
            <button type="button" className={styles.backButton} onClick={onBack}>
              <Icon name="back" />
              {siteName || "Home page"}
            </button>
            <MenuButton
              label="Options for this project"
              icon="more"
              items={() => [
                { name: "Customize this page", icon: "style", run: onStyle },
                { name: "Duplicate project", icon: "copy", run: onCopy },
                { name: p.hidden ? "Show on the site" : "Hide from the site", icon: p.hidden ? "shown" : "hidden", run: () => set({ hidden: !p.hidden }) },
                { name: "Delete project", icon: "trash", danger: true, run: onRemove },
              ]}
            />
          </nav>
          <h1 className={site.name}>
            <Edit id={`${p.id}-title`} label="Project title" placeholder="Project title" value={p.title} onChange={(title) => set({ title })} />
          </h1>
          <div className={site.intro}>
            <RichEdit
              id={`${p.id}-summary`}
              label="Summary"
              placeholder="What is it, in one or two sentences?"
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
            <dl className={site.facts} data-area="facts">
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
            <EditWriteup main id={`${p.id}-body`} value={p.body} color={look.color} onChange={(body) => set({ body })} />
          </div>
        </div>
      </main>
    </>
  );
}
