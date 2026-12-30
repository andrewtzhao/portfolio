"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Logo, Tools, StatusIcon, tileSpan } from "@/app/parts";
import { Rich } from "@/app/writeup";
import site from "@/app/site.module.css";
import type { BlockType } from "@/lib/blocks";
import { cleanSite, cleanUrl } from "@/lib/clean";
import { hasPage, homeTiles, projectGroups, sectionOrder, splitCover, TILE_MAX } from "@/lib/projects";
import { plainText } from "@/lib/rich";
import { fontFaces, styleProps, withLook, type Style } from "@/lib/style";
import type { Experience, Project, Section, Site, SiteImage, SiteLink, Tile } from "@/lib/types";
import { findLogo, logout, saveDraft, saveSite } from "./actions";
import styles from "./admin.module.css";
import type { Issue } from "./check";
import { CheckPanel } from "./check-panel";
import { findChanges, type Change as SiteChange } from "./changes";
import { codeItems, CodeView } from "./code-view";
import { copyPage } from "./copy-ai";
import { HistoryView } from "./history-view";
import { EditLinks } from "./links";
import { EditModel } from "./model-edit";
import { canCrop, Cropper } from "./crop";
import { Menu, MenuButton, type MenuItem } from "./menu";
import { MoveTools, type ItemProps } from "./move-tools";
import { EditCover, EditPhotos } from "./photos";
import { PreviewView } from "./preview-frame";
import { FormatBar, RichEdit } from "./rich-edit";
import { EditSection, PRESETS, sectionAdds, SectionHead, type Preset } from "./section-edit";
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

export function Editor({ initial, initialDraft, direct }: { initial: Site; initialDraft: Site | null; direct: boolean }) {
  useEffect(() => setDirect(direct), [direct]);
  const [draft, setDraft] = useState(initialDraft ?? initial);
  const [saved, setSaved] = useState(initial); // what is live
  const [kept, setKept] = useState(initialDraft ?? initial); // what is safe on the server, live or as a draft
  const [view, setView] = useState(""); // "" is the home page, "resume", "code", "history" or a project's id
  const [panel, setPanel] = useState("");
  const [styling, setStyling] = useState(false);
  const [checking, setChecking] = useState(false);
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
  const [cleared, setCleared] = useState<{ before: Site; blank: Site } | null>(null);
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
  const loose = draft !== kept && JSON.stringify(draft) !== JSON.stringify(kept);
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
    focus(`${copy.id}-${kind === "experience" ? "company" : "title"}`, `${copy.id}-menu`);
  };

  const remove = (kind: Kind, entry: Entry) => {
    const index = draft[kind].findIndex((e) => e.id === entry.id);
    editList(kind, (all) => all.filter((e) => e.id !== entry.id));
    setPanel("");
    if (view === entry.id) go("");
    if (isBlank(entry)) return focus("add");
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
    if (kind === "photos") setTimeout(() => document.getElementById(`${id}-photos-add`)?.click(), 80); // straight to picking them
    focus(items.length ? `${items[0].id}-title` : kind === "text" ? `${id}-text-0` : `${id}-title`);
  };

  const bento = draft.style.arrange === "bento";
  const setTiles = (change: (all: Tile[]) => Tile[]) => edit((s) => ({ ...s, tiles: change(homeTiles(s)) }));
  /** Moves a section, or on the bento grid any tile, to where another one is. */
  const placeAt = (from: string, to: string) =>
    bento ? setTiles((all) => moveTo(all, (t) => t.id, from, to)) : edit((s) => ({ ...s, order: moveTo(sectionOrder(s), (x) => x, from, to) }));
  const moveSection = (id: string, step: 1 | -1) => {
    const order = bento ? homeTiles(draft).map((t) => t.id) : sectionOrder(draft);
    const other = order[order.indexOf(id) + step];
    if (!other) return;
    placeAt(id, other);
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
        setKept(result.site);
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

  /** Keeps the edits for later. The live site stays as it is. */
  const keep = async (site: Site = draft): Promise<boolean> => {
    if (busy.current) return false;
    if (uploads) {
      setError("Wait for the upload to finish.");
      return false;
    }
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await saveDraft(JSON.stringify(site) === JSON.stringify(saved) ? null : site);
      if (result.ok) setKept(site);
      else setError(result.error);
      return result.ok;
    } catch {
      setError("Could not reach the server. Your edits are still here, so try again.");
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  /** Opens a live page. Some browsers replace this tab instead of opening one, so the edits are kept first. */
  const visit = async (path: string) => {
    if (loose && !(await keep())) return;
    await new Promise((done) => setTimeout(done, 60)); // lets the warning about unsaved edits go away
    if (!window.open?.(path, "_blank")) location.assign(path);
  };

  const discard = () => {
    editFrom(() => saved);
    if (kept !== saved) void keep(saved);
    setDeleted(null);
    setPanel("");
  };

  /** A blank site. What is live stays until the next publish, and Undo steps back. */
  const restart = () => {
    const blank: Site = { ...cleanSite({}), name: "" };
    setCleared({ before: draft, blank });
    editFrom(() => blank);
    setDeleted(null);
    setPanel("");
    setPreview(false);
    go("");
    focus("name");
  };

  const openStyle = (part = "", find = "") => {
    if (PLAIN_VIEWS.includes(view)) go("");
    setPreview(false);
    setArea(part);
    setWanted(find);
    setChecking(false);
    setStyling(true);
    if (find) focus("style-search");
  };
  const openCheck = () => {
    if (PLAIN_VIEWS.includes(view)) go("");
    setPreview(false);
    setStyling(false);
    setChecking(true);
  };
  const openIssue = (issue: Issue) => {
    go(issue.view);
    if (issue.view === "code") setSnippet(issue.fields[0].replace("snippet-", ""));
    setPanel(issue.panel ?? "");
    setResets((n) => n + 1); // numbers the paragraphs again, to match what was checked
    focus(...issue.fields, `${issue.view}-title`);
    setTimeout(() => document.activeElement?.scrollIntoView({ block: "nearest" }), 80); // on a phone, out from under the panel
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
        if (loose) void keep();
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

  const unsafeToLeave = loose || uploads > 0 || saving;
  useEffect(() => {
    if (!unsafeToLeave) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsafeToLeave]);

  const working = saving || uploads > 0;
  const count = changes.length;
  const status = error || (saving ? "Saving" : uploads ? "Uploading" : dirty ? (!loose ? "Draft saved" : count === 1 ? "1 change" : count ? `${count} changes` : "Not saved") : "");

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
    const press = (id: string) => () => document.getElementById(id)?.click();
    const at = (id: string) => () => focus(id);
    if (project) {
      const p = project;
      return [
        { name: "Photos or videos", icon: "photo", group: "This project", words: "gallery cover upload gif", run: press(`${p.id}-photos-add`) },
        { name: "Video link", icon: "video", group: "This project", words: "youtube vimeo", run: press(`${p.id}-photos-link`) },
        ...(p.model ? [] : [{ name: "3D model", icon: "cube" as const, group: "This project", words: "stl glb cad", run: press(`${p.id}-model-add`) }]),
        { name: "Link", icon: "link", group: "This project", words: "github website button", run: press(`${p.id}-links-add`) },
        ...(p.year && p.role && p.tools ? [] : [{ name: "Year, role and tools", icon: "note" as const, group: "This project", words: "details facts", run: at(`${p.id}-${!p.year ? "year" : !p.role ? "role" : "tools"}`) }]),
        ...blockItems((type, text) => writer.current?.(type, text)),
      ];
    }
    return [
      { name: "Project", icon: "cube", group: "Site", run: addProject },
      { name: "Job", icon: "work", group: "Site", words: "experience work", run: addJob },
      { name: "Link", icon: "link", group: "Site", words: "github linkedin email resume", run: press("links-add") },
      ...(draft.photo ? [] : [{ name: "Photo of you", icon: "people" as const, group: "Site", words: "portrait", run: press("portrait") }]),
      ...(draft.intro ? [] : [{ name: "Intro", icon: "text" as const, group: "Site", run: at("intro") }]),
      ...(draft.footer ? [] : [{ name: "Footer", icon: "divider" as const, group: "Site", run: at("footer") }]),
      ...PRESETS.map((x) => ({ name: x.name, icon: x.icon, group: "Sections", words: x.words, run: () => addSection(x) })),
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
    { name: "Copy page for AI", icon: "ai", group: "Site", words: "context html css ui prompt", run: () => say(copyPage(draft, page), "Copied") },
  ];
  const projectItems = (): MenuItem[] => {
    if (!project) return [];
    const set = (patch: Partial<Project>) => editEntry<Project>("projects", project.id)((now) => ({ ...now, ...patch }));
    return [
      { name: "In progress", group: "This project", checked: project.inProgress, run: () => set({ inProgress: true }) },
      { name: "Completed", group: "This project", checked: !project.inProgress, run: () => set({ inProgress: false }) },
      { name: "Duplicate", icon: "copy", group: "This project", run: () => duplicate("projects", project) },
      { name: project.hidden ? "Show on the site" : "Hide from the site", icon: project.hidden ? "shown" : "hidden", group: "This project", run: () => set({ hidden: !project.hidden }) },
      { name: "Delete", icon: "trash", group: "This project", danger: true, run: () => remove("projects", project) },
    ];
  };
  const moreItems = (): MenuItem[] => [
    ...projectItems(),
    { name: "Save draft", icon: "file", group: "Editor", note: "⌘S", disabled: !loose, run: () => void keep() },
    { name: "Find anything", icon: "search", group: "Editor", note: "⌘K", run: () => setMenu(true) },
    { name: "Versions", icon: "clock", group: "Editor", words: "history changes before after restore", run: () => go("history") },
    { name: "Check site", icon: "bug", group: "Site", words: "debug debugger broken links test errors problems missing", run: openCheck },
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
    { name: "Open a copy", icon: "upload", group: "Site", words: "import restore backup json", run: () => importer.current?.click() },
    { name: "View site", icon: "view", group: "Site", run: () => void visit("/") },
    { name: "Start from scratch", icon: "trash", group: "Site", words: "blank clear new empty erase", run: restart },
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
    { name: "Publish", icon: "check", group: "Go to", words: "save live", disabled: !dirty, run: () => void save() },
    ...moreItems().filter((i) => i.name !== "Find anything"),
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
        <div id="bar-slot" className={styles.slot} />
        <span className={styles.push} />
        <div className={styles.barTools}>
          {!preview && (view === "" || project) && (
            <MenuButton id="add" label="Add" icon="plus" search="Add something" wide items={addItems} />
          )}
          {!plain && !preview && (
            <button type="button" id="style-open" className={styles.iconButton} aria-label="Customize" data-tip="Customize" aria-expanded={styling} aria-controls="side-panel" onClick={() => (styling ? setStyling(false) : openStyle())}>
              <Icon name="style" />
            </button>
          )}
          {!["code", "history"].includes(view) && (
            <button type="button" className={styles.iconButton} aria-label={preview ? "Edit" : "Preview"} data-tip={preview ? "Edit" : "Preview"} aria-pressed={preview} onClick={() => setPreview(!preview)}>
              <Icon name={preview ? "edit" : "play"} />
            </button>
          )}
          <hr />
          <IconButton icon="undo" label="Undo" disabled={!past.current.length} onClick={ui.undo} />
          <IconButton icon="redo" label="Redo" disabled={!future.current.length} onClick={ui.redo} />
          <MenuButton id="more" label="More" icon="more" items={moreItems} />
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
        {loose && (
          <button type="button" className={cx(styles.quiet, styles.keep)} disabled={saving} onClick={() => void keep()}>
            Save draft
          </button>
        )}
        <button type="button" className={styles.primary} aria-disabled={!dirty || saving} onClick={save}>
          Publish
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
              setNote("Opened. It goes live when you publish.");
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
        <ResumeView draft={draft} edit={edit} onVisit={() => void visit("/resume")} />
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
                draft={draft}
                look={look}
                onChange={editEntry<Project>("projects", project.id)}
                onPlace={(projectCover) =>
                  edit((now) => ({
                    ...now,
                    style: { ...now.style, projectCover },
                    projects: now.projects.map(({ look: { projectCover: _, ...look }, ...p }) => ({ ...p, look })),
                  }))
                }
                open={go}
                onBack={() => {
                  go("");
                  focus(`${project.id}-menu`);
                }}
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
                customize={openStyle}
                copyPart={(part) => say(copyPage(draft, "", { part }), "Copied")}
                moveSection={moveSection}
                placeAt={placeAt}
                setTiles={setTiles}
                resets={resets}
              />
            )}
          </div>
          {checking && (
            <CheckPanel
              site={draft}
              onOpen={openIssue}
              onClose={() => {
                setChecking(false);
                focus("more");
              }}
            />
          )}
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

      {cleared && cleared.blank === draft ? (
        <div className={styles.toast} role="status">
          <span>Cleared. Your live site stays until you publish.</span>
          <button type="button" className={styles.button} onClick={() => editFrom(() => cleared.before)}>
            Undo
          </button>
          <IconButton icon="close" label="Dismiss" onClick={() => setCleared(null)} />
        </div>
      ) : deleted ? (
        <div className={styles.toast}>
          <span>Deleted {nameOf(deleted.entry) || "entry"}. It stays live until you publish.</span>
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
  duplicate: (kind: Kind, entry: Entry) => void;
  customize: (area: string) => void;
  copyPart: (selector: string) => void;
  moveSection: (id: string, step: 1 | -1) => void;
  placeAt: (from: string, to: string) => void;
  setTiles: (change: (all: Tile[]) => Tile[]) => void;
  resets: number;
}) {
  const { draft, edit, editEntry } = props;
  const bento = draft.style.arrange === "bento";
  const tiles = homeTiles(draft).filter((t) => t.id !== "experience" || draft.experience.length);
  const order = bento ? tiles.map((t) => t.id) : sectionOrder(draft);
  const parts = useReorder(props.placeAt);
  const place = (id: string) => ({
    id,
    first: order[0] === id,
    last: order.at(-1) === id,
    onMove: (step: 1 | -1) => props.moveSection(id, step),
    handleProps: parts.handleProps(id),
    tile: bento ? sizes(id) : undefined,
  });
  const resize = (id: string, size: Partial<Tile>) => props.setTiles((all) => all.map((t) => (t.id === id ? { ...t, ...size } : t)));
  const sizes = (id: string): MenuItem[] => {
    const { w, h } = tiles.find((t) => t.id === id) ?? { w: 1, h: 1 };
    return [
      { name: "Wider", icon: "toRight", group: "Size", disabled: w >= TILE_MAX.w, run: () => resize(id, { w: w + 1 }) },
      { name: "Narrower", icon: "toLeft", group: "Size", disabled: w <= 1, run: () => resize(id, { w: w - 1 }) },
      { name: "Taller", icon: "toDown", group: "Size", disabled: h >= TILE_MAX.h, run: () => resize(id, { h: h + 1 }) },
      { name: "Shorter", icon: "toUp", group: "Size", disabled: h <= 1, run: () => resize(id, { h: h - 1 }) },
    ];
  };
  const set = (patch: Partial<Site>) => edit((s) => ({ ...s, ...patch }));
  const portrait = useUploads();
  const [cropping, setCropping] = useState(false);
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
    { name: "Copy for AI", icon: "ai", run: () => props.copyPart(part) },
  ];

  const card = (p: Project, rest: Pick<ItemProps, "first" | "last" | "onMove" | "itemProps" | "handleProps"> & { label: boolean; sizes?: MenuItem[] }) => (
    <ProjectCard
      key={p.id}
      project={p}
      showTools={draft.style.tools === "show"}
      onChange={editEntry<Project>("projects", p.id)}
      onOpen={() => props.open(p.id)}
      onRemove={() => props.remove("projects", p)}
      onCopy={() => props.duplicate("projects", p)}
      {...rest}
    />
  );

  const work = (
    <section key="projects" data-item {...parts.itemProps("projects")} className={cx(site.section, styles.part)} aria-label="Projects" data-area="projects">
      <SectionHead
        {...place("projects")}
        title={draft.projectsTitle}
        placeholder="Title"
        onTitle={(projectsTitle) => set({ projectsTitle })}
        optional={draft.projects.length > 0}
        items={tools("projects", "#projects")}
      />
      {projectGroups(draft.projects, draft.style).map((group) => (
        <div key={group.key} className={site.group}>
          {group.key !== "all" && (
            <h2 className={site.groupTitle}>
              <StatusIcon done={group.key === "done"} />
              <Edit
                id={`${group.key}-title`}
                label={group.key === "progress" ? "In progress title" : "Completed title"}
                placeholder={"Title"}
                value={group.key === "progress" ? draft.progressTitle : draft.doneTitle}
                onChange={(title) => set(group.key === "progress" ? { progressTitle: title } : { doneTitle: title })}
              />
            </h2>
          )}
          <div className={site.projects}>
            {group.projects.map((p, i) =>
              card(p, {
                label: p.inProgress && draft.style.status === "label",
                first: i === 0,
                last: i === group.projects.length - 1,
                onMove: (step) => props.move("projects", p.id, step),
                itemProps: projects.itemProps(p.id),
                handleProps: projects.handleProps(p.id),
              }),
            )}
          </div>
        </div>
      ))}
    </section>
  );

  const experience = (
    <section key="experience" data-item {...parts.itemProps("experience")} className={cx(site.section, styles.part)} aria-label="Experience" data-area="experience">
      <SectionHead
        {...place("experience")}
        title={draft.experienceTitle}
        placeholder="Title"
        onTitle={(experienceTitle) => set({ experienceTitle })}
        optional={draft.experience.length > 0}
        items={tools("experience", "#experience")}
      />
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

  const extra = (id: string) => {
    const s = draft.sections.find((x) => x.id === id);
    if (!s) return null;
    const change = editEntry<Section>("sections", id);
    return (
      <section key={id} data-item {...parts.itemProps(id)} className={cx(site.section, styles.part)} aria-label={s.title || "this section"} data-area="section" data-hidden={s.hidden || undefined}>
        <SectionHead
          {...place(id)}
          title={s.title}
          placeholder="Title"
          optional={Boolean(s.items.length || s.images.length || s.text)}
          onTitle={(title) => change((now) => ({ ...now, title }))}
          items={[
            ...sectionAdds(s),
            ...tools("section", `[data-id="${id}"]`),
            { name: "Duplicate", icon: "copy", run: () => props.duplicate("sections", s) },
            { name: s.hidden ? "Show on the site" : "Hide from the site", icon: s.hidden ? "shown" : "hidden", run: () => change((now) => ({ ...now, hidden: !s.hidden })) },
            { name: "Delete", icon: "trash", danger: true, run: () => props.remove("sections", s) },
          ]}
        />
        <EditSection section={s} color={draft.style.color} resets={props.resets} newId={newId} onChange={change} />
      </section>
    );
  };

  return (
    <>
      <header className={site.band} data-area="header">
        <div className={`${site.inner} ${site.hero}`}>
          <div className={site.heroText} data-fields>
            <h1 className={site.name}>
              <Edit id="name" label="Your name" placeholder="Your name" value={draft.name} onChange={(name) => set({ name })} />
            </h1>
            <div className={site.intro}>
              <RichEdit
                id="intro"
                label="Intro"
                placeholder="Intro"
                optional={draft.projects.length > 0}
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
          <div className={cx(styles.portraitEdit, !draft.photo && !portrait.busy && !portrait.error && styles.gone)} data-area="photo">
            <FileButton
              id="portrait"
              label={draft.photo ? "Change your photo" : "Add a photo of you"}
              className={cx(site.portrait, styles.portraitButton)}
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
                {canCrop(draft.photo) && <IconButton icon="crop" label="Crop your photo" onClick={() => setCropping(true)} />}
                <IconButton icon="trash" label="Remove your photo" onClick={() => set({ photo: null })} />
              </div>
            )}
            {draft.photo && cropping && (
              <Cropper square image={draft.photo} onDone={(cut) => edit((s) => ({ ...s, photo: s.photo && { ...s.photo, ...cut } }))} onClose={() => setCropping(false)} />
            )}
            <p className={styles.error} role="alert">
              {portrait.error}
            </p>
          </div>
        </div>
      </header>
      <main className={cx(site.inner, site.main, bento ? site.bento : site.sections)}>
        {bento
          ? tiles.map((t, i) => {
              const p = draft.projects.find((x) => x.id === t.id);
              return (
                <TileBox key={t.id} tile={t} name={p?.title || "this tile"} onSize={(size) => resize(t.id, size)}>
                  {p
                    ? card(p, {
                        label: p.inProgress && draft.style.status !== "hide",
                        first: i === 0,
                        last: i === tiles.length - 1,
                        onMove: (step) => props.moveSection(p.id, step),
                        itemProps: parts.itemProps(p.id),
                        handleProps: parts.handleProps(p.id),
                        sizes: sizes(p.id),
                      })
                    : t.id === "experience"
                      ? experience
                      : extra(t.id)}
                </TileBox>
              );
            })
          : order.map((id) => (id === "projects" ? draft.projects.length > 0 && work : id === "experience" ? draft.experience.length > 0 && experience : extra(id)))}
        <footer className={site.footer} data-optional={draft.footer ? undefined : ""}>
          <RichEdit
            id="footer"
            label="Footer"
            placeholder="Footer"
            max={500}
            value={draft.footer}
            onChange={(footer) => set({ footer })}
          />
        </footer>
      </main>
    </>
  );
}

/** A tile of the bento grid, with a corner to drag for its size. */
function TileBox({ tile, name, onSize, children }: { tile: Tile; name: string; onSize: (size: { w: number; h: number }) => void; children: ReactNode }) {
  const [live, setLive] = useState<{ w: number; h: number } | null>(null);
  const start = useRef<{ x: number; y: number; column: number; row: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const size = live ?? tile;
  const by = (w: number, h: number) => ({
    w: Math.max(1, Math.min(TILE_MAX.w, tile.w + w)),
    h: Math.max(1, Math.min(TILE_MAX.h, tile.h + h)),
  });
  const stop = (keep: boolean) => {
    if (keep && live && (live.w !== tile.w || live.h !== tile.h)) onSize(live);
    start.current = null;
    setLive(null);
  };
  return (
    <div ref={box} className={cx(site.tile, styles.tileBox)} style={tileSpan(size)} data-h={size.h} data-resizing={live ? "" : undefined}>
      {children}
      <button
        type="button"
        className={styles.resize}
        aria-label={`Size of ${name}, ${size.w} by ${size.h}. Use the arrow keys.`}
        title="Drag to resize"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.focus({ preventScroll: true });
          e.currentTarget.setPointerCapture(e.pointerId);
          const grid = getComputedStyle(box.current!.parentElement!);
          const gap = parseFloat(grid.columnGap) || 0;
          start.current = { x: e.clientX, y: e.clientY, column: parseFloat(grid.gridTemplateColumns) + gap, row: 160 + gap };
          setLive({ w: tile.w, h: tile.h });
        }}
        onPointerMove={(e) => {
          const from = start.current;
          if (from) setLive(by(Math.round((e.clientX - from.x) / from.column), Math.round((e.clientY - from.y) / from.row)));
        }}
        onPointerUp={() => stop(true)}
        onPointerCancel={() => stop(false)}
        onKeyDown={(e) => {
          const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (!step) return;
          e.preventDefault();
          onSize(by(step[0], step[1]));
        }}
      />
    </div>
  );
}

function ProjectCard({
  project: p,
  showTools,
  label,
  sizes,
  onChange,
  onOpen,
  itemProps,
  ...item
}: ItemProps & { project: Project; showTools: boolean; label: boolean; sizes?: MenuItem[]; onChange: Change<Project>; onOpen: () => void }) {
  const { focus } = useUi();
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
  const tools = (
    <div className={cx(styles.tools, !cover && styles.above)}>
      <MoveTools
        id={p.id}
        name={name}
        hidden={p.hidden}
        onHide={(hidden) => set({ hidden })}
        extra={[
          { name: "Open page", icon: "jump", run: onOpen },
          ...(cover ? [] : [{ name: "Add photos or videos", icon: "photo" as const, run: () => document.getElementById(`${p.id}-cover-add`)?.click() }]),
          { name: "In progress", group: "Status", checked: p.inProgress, run: () => set({ inProgress: true }) },
          { name: "Completed", group: "Status", checked: !p.inProgress, run: () => set({ inProgress: false }) },
          ...(sizes ??
            ([["", "Automatic"], ["wide", "Full"], ["half", "Half"]] as const).map(([size, label]) => ({
              name: label,
              group: "Width",
              checked: p.size === size,
              run: () => set({ size }),
            }))),
        ]}
        {...item}
      />
    </div>
  );

  return (
    <div
      data-item
      data-fields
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
      <FileButton id={`${p.id}-cover-add`} className={styles.away} accept={`${ACCEPT.photo},${ACCEPT.video}`} multiple disabled={busy} onPick={add}>
        Add photos or videos
      </FileButton>
      {cover ? (
        <div className={cx(site.cover, styles.coverEdit)}>
          {/* The picture opens the project, and can be dragged to move it. */}
          <button type="button" className={styles.coverOpen} tabIndex={-1} aria-hidden="true" onClick={onOpen} {...item.handleProps}>
            <img src={cover.src} alt="" draggable={false} />
            {p.model && <span className={site.has3d}>3D</span>}
          </button>
          {tools}
        </div>
      ) : (
        tools
      )}
      {busy && (
        <div className={styles.uploading} role="status">
          <Icon name="wait" />
          Uploading
        </div>
      )}
      {/* Opens the project like the picture does, with the cursor in the words that were clicked. */}
      <a
        href={`#${p.id}`}
        draggable={false}
        className={cx(site.info, styles.openText)}
        onClick={(e) => {
          e.preventDefault();
          const field = (e.target as Element).closest<HTMLElement>("[data-field]")?.dataset.field;
          onOpen();
          if (field && matchMedia("(hover: hover)").matches) focus(`${p.id}-${field}`);
        }}
      >
        <span className={site.row}>
          <h3 className={site.title} data-field="title">
            {p.title || <span className={styles.untitled}>Project title</span>}
          </h3>
          {(p.year || label) && (
            <span className={site.date}>
              {label && <span className={site.status}><StatusIcon done={false} />In progress</span>}
              {p.year && <span data-field="year">{p.year}</span>}
            </span>
          )}
        </span>
        {p.summary && <span className={site.text} data-field="summary"><Rich text={p.summary} flat /></span>}
        {showTools && <Tools tools={p.tools} />}
      </a>
      <p className={styles.error} role="alert">
        {error}
      </p>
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
    <article data-item data-fields {...itemProps} className={cx(site.job, styles.item, styles.job)} data-hidden={e.hidden || undefined}>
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
            <Edit id={`${e.id}-dates`} label={`Dates at ${name}`} placeholder="Dates" optional value={e.dates} onChange={(dates) => set({ dates })} />
          </span>
        </div>
        <div>
          <Edit id={`${e.id}-role`} label={`Role at ${name}`} placeholder="Role" optional={Boolean(e.company)} value={e.role} onChange={(role) => set({ role })} />
        </div>
        <div className={site.text}>
          <RichEdit
            id={`${e.id}-description`}
            label={`What you did at ${name}`}
            placeholder="Description"
            optional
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
  draft,
  look,
  onChange,
  onPlace,
  open,
  onBack,
}: {
  project: Project;
  draft: Site;
  look: Style;
  onChange: Change<Project>;
  /** Where every project shows its cover. */
  onPlace: (place: Style["projectCover"]) => void;
  open: (id: string) => void;
  onBack: () => void;
}) {
  const set = (patch: Partial<Project>) => onChange((now) => ({ ...now, ...patch }));
  const facts = [
    ["year", "Year", "2026"],
    ["role", "Role", "What you did"],
    ["tools", "Tools", "SolidWorks, Python"],
  ] as const;
  const { cover, rest } = splitCover(p, look);
  const editImages = (change: (now: SiteImage[]) => SiteImage[]) => onChange((now) => ({ ...now, images: change(now.images) }));
  const places = (
    [
      ["below", "Below the title"],
      ["above", "Above the title"],
      ["banner", "Banner"],
    ] as const
  ).map(([place, name]): MenuItem => ({ name, icon: "photo", group: "Cover on every project", checked: look.projectCover === place, run: () => onPlace(place) }));
  const top = cover && <EditCover id={`${p.id}-photos`} image={cover} extra={places} onChange={editImages} />;
  const status = p.inProgress && draft.style.status !== "hide";
  const pages = projectGroups(draft.projects.filter((x) => !x.hidden), draft.style).flatMap((g) => g.projects).filter(hasPage);
  const next = pages.length > 1 && look.nextLink === "show" ? pages[(pages.findIndex((x) => x.id === p.id) + 1) % pages.length] : null;

  return (
    <>
      {look.projectCover === "banner" && top}
      <header className={site.band} data-area="header">
        <div className={`${site.inner} ${site.projectHero}`}>
          <nav className={site.back}>
            <button type="button" className={styles.backButton} onClick={onBack}>
              {draft.name || "Home page"}
            </button>
          </nav>
          {look.projectCover === "above" && top}
          <div data-fields>
          <h1 className={site.name}>
            <Edit id={`${p.id}-title`} label="Project title" placeholder="Project title" value={p.title} onChange={(title) => set({ title })} />
          </h1>
          <div className={site.intro}>
            <RichEdit
              id={`${p.id}-summary`}
              label="Summary"
              placeholder="Summary"
              optional
              max={1000}
              value={p.summary}
              onChange={(summary) => set({ summary })}
            />
          </div>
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
          <div className={cx(site.media, !p.model && !rest.length && styles.bare)}>
            <EditModel project={p} style={look} onChange={onChange} />
            <EditPhotos
              id={`${p.id}-photos`}
              images={rest}
              extra={p.look.header === "photo" ? undefined : places}
              onCover={cover ? (image) => editImages((now) => [image, ...now.filter((x) => x.src !== image.src)]) : undefined}
              onChange={(change) => editImages((now) => (cover && !cover.video ? [...now.slice(0, 1), ...change(now.slice(1))] : change(now)))}
            />
          </div>
          <div className={site.words}>
            <dl className={site.facts} data-area="facts" data-fields data-optional={status || p.year || p.role || p.tools ? undefined : ""}>
              {status && (
                <div>
                  <dt>Status</dt>
                  <dd className={site.status}>
                    <StatusIcon done={false} />
                    In progress
                  </dd>
                </div>
              )}
              {facts.map(([key, label, placeholder]) => (
                <div key={key} data-optional={p[key] ? undefined : ""}>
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
        {next && (
          <nav className={site.next}>
            <span>Next project</span>
            <button type="button" className={styles.nextButton} onClick={() => open(next.id)}>
              {next.title}
            </button>
          </nav>
        )}
        {draft.footer && <footer className={site.footer}><Rich text={draft.footer} /></footer>}
      </main>
    </>
  );
}
