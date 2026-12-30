import { isCode, MEDIA, parseBlocks, readGallery, readMedia, readMore, type Block } from "@/lib/blocks";
import { homeTiles, sectionOrder } from "@/lib/projects";
import { RANGES, type RangeKey, type Style } from "@/lib/style";
import type { Experience, Project, Section, SectionItem, Site, SiteImage, SiteLink } from "@/lib/types";
import { plainText } from "@/lib/rich";
import { exactName, exactValue, styleName, styleValue } from "./style-panel";

export type Change = {
  id: string;
  /** Where it is, such as a project's name. */
  where: string;
  what: string;
  before: string;
  after: string;
  /** The page it is on, and what to focus there. */
  view: string;
  field?: string;
  /** Where to point at it in the preview. */
  mark?: string;
  undo: (now: Site) => Site;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Only the words that differ, with a little of what is around them. */
export function trim(before: string, after: string): [string, string] {
  const end = Math.min(before.length, after.length);
  let a = 0;
  while (a < end && before[a] === after[a]) a++;
  let z = 0;
  while (z < end - a && before.at(-1 - z) === after.at(-1 - z)) z++;
  const from = a < 24 ? 0 : Math.max(0, before.lastIndexOf(" ", a - 12) + 1);
  const cut = (s: string) => {
    const to = Math.min(s.length, s.length - z + 12);
    const part = s.slice(from, Math.min(to, from + 160));
    return (from ? "…" : "") + part.trim() + (from + part.length < s.length ? "…" : "");
  };
  return [cut(before), cut(after)];
}

/** What is only in one of the two lists. The rest is the same or just moved. */
function differ(before: string[], after: string[]): [string, string] {
  const only = (list: string[], other: string[]) => {
    const left = [...other];
    return list.filter((x) => {
      const i = left.indexOf(x);
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    });
  };
  const [gone, added] = [only(before, after), only(after, before)];
  if (!gone.length && !added.length) return ["", "Moved"];
  if (gone.length === 1 && added.length === 1) return trim(gone[0], added[0]);
  const say = (list: string[]) => [...list.slice(0, 4).map((x) => (x.length > 90 ? `${x.slice(0, 88).trim()}…` : x)), ...(list.length > 4 ? [`and ${list.length - 4} more`] : [])].join("\n");
  return [say(gone), say(added)];
}

const MEDIA_NAMES: Partial<Record<Block["type"], string>> = {
  photo: "Photo", video: "Video", audio: "Audio", file: "File", embed: "Website", model: "3D model", button: "Button", compare: "Before and after", gallery: "Photo gallery", code: "Code", math: "Equation", live: "Custom HTML", divider: "Line",
};
const GALLERY_NAMES = { collage: "Collage", grid: "Grid", slides: "Slideshow" };
const sayBlock = (block: Block) => sayWords(block) + (block.place === "beside" ? " (side by side)" : "");
const sayWords = ({ type, text }: Block) => {
  if (type === "more") return plainText(readMore(text).title);
  if (type === "gallery") {
    const { look, photos, caption } = readGallery(text);
    return [`${GALLERY_NAMES[look]} of ${photos.length} photo${photos.length === 1 ? "" : "s"}`, plainText(caption)].filter(Boolean).join(": ");
  }
  if (MEDIA.includes(type)) return [MEDIA_NAMES[type], plainText(readMedia(type, text).caption)].filter(Boolean).join(": ");
  if (isCode(type)) return `${MEDIA_NAMES[type]}: ${text.trim().replace(/\s+/g, " ")}`;
  return MEDIA_NAMES[type] ?? plainText(text);
};

const GRADIENT: (keyof Style)[] = ["gradientFrom", "gradientTo", "gradientIn"];

const FIELDS: Record<string, string> = {
  name: "Name", intro: "Intro", footer: "Footer", projectsTitle: "Projects title", experienceTitle: "Experience title",
  progressTitle: "In progress title", doneTitle: "Completed title", title: "Title", year: "Year", summary: "Summary", role: "Role", tools: "Tools", body: "Writing", company: "Company",
  dates: "Dates", description: "Description", url: "Website", text: "Writing",
};

/** Names are enough, unless only an address changed. */
function links(was: SiteLink[], is: SiteLink[]): { before: string; after: string } {
  const names = (all: SiteLink[]) => all.map((l) => l.label || l.url).join(", ") || "None";
  if (names(was) !== names(is)) return { before: names(was), after: names(is) };
  const [before, after] = differ(was.map((l) => `${l.label}: ${l.url}`), is.map((l) => `${l.label}: ${l.url}`));
  return { before, after };
}

/** What happened to photos when none were added or removed. */
function sayPhotos(was: SiteImage[], is: SiteImage[]) {
  const whole = (i: SiteImage) => i.from?.src ?? i.src;
  if (was.some((i, n) => whole(i) !== whole(is[n]))) return "Changed or moved";
  const did = [was.some((i, n) => i.src !== is[n].src) && "cropped", was.some((i, n) => i.size !== is[n].size) && "resized", was.some((i, n) => i.caption !== is[n].caption) && "new caption"].filter(Boolean).join(", ");
  return did ? did[0].toUpperCase() + did.slice(1) : "Changed";
}

/** Everything that is different between two versions of the site. */
export function findChanges(saved: Site, now: Site): Change[] {
  const out: Change[] = [];
  const part = (name: string) => `[data-part="${name}"]`;
  const byId = (id: string) => `[data-id="${id}"]`;
  const add = (c: Omit<Change, "id">) => out.push({ ...c, id: `${c.view}/${c.where}/${c.what}/${out.length}` });

  /* The home page */
  for (const key of ["name", "intro", "projectsTitle", "experienceTitle", "progressTitle", "doneTitle", "footer"] as const) {
    if (saved[key] === now[key]) continue;
    const [before, after] = trim(plainText(saved[key]), plainText(now[key]));
    const field = { name: "name", intro: "intro", footer: "footer", projectsTitle: "projects-title", experienceTitle: "experience-title", progressTitle: "progress-title", doneTitle: "done-title" }[key];
    const mark = key === "name" || key === "intro" ? part(key) : key === "footer" ? "footer" : undefined;
    add({ where: "Home page", what: FIELDS[key], before, after, view: "", field, mark, undo: (s) => ({ ...s, [key]: saved[key] }) });
  }
  if (!same(saved.links, now.links))
    add({ where: "Home page", what: "Links", ...links(saved.links, now.links), view: "", field: "links-0", mark: part("links"), undo: (s) => ({ ...s, links: saved.links }) });
  for (const [key, what] of [["photo", "Your photo"], ["banner", "Header photo"]] as const)
    if (!same(saved[key], now[key]))
      add({ where: "Home page", what, before: saved[key] ? "A photo" : "None", after: !now[key] ? "None" : saved[key] ? "A different photo" : "Added", view: "", mark: part(key === "photo" ? "photo" : "header"), undo: (s) => ({ ...s, [key]: saved[key] }) });

  /* Projects, jobs and sections */
  type Entry = Project | Experience | Section;
  const kinds = [
    { key: "projects", one: "project", name: (e: Entry) => (e as Project).title },
    { key: "experience", one: "job", name: (e: Entry) => (e as Experience).company || (e as Experience).role },
    { key: "sections", one: "section", name: (e: Entry) => (e as Section).title },
  ] as const;
  for (const { key, one, name } of kinds) {
    const was = saved[key] as Entry[];
    const is = now[key] as Entry[];
    const put = (s: Site, change: (all: Entry[]) => Entry[]) => ({ ...s, [key]: change(s[key] as Entry[]) }) as Site;

    for (const e of is) {
      const old = was.find((x) => x.id === e.id);
      const where = name(e) || (old && name(old)) || `New ${one}`;
      const view = key === "projects" ? e.id : "";
      const first = `${e.id}-${key === "experience" ? "company" : "title"}`;
      if (!old) {
        add({ where, what: `New ${one}`, before: "", after: "Added", view, field: first, mark: key === "projects" ? undefined : byId(e.id), undo: (s) => put(s, (all) => all.filter((x) => x.id !== e.id)) });
        continue;
      }
      for (const [field, value] of Object.entries(e)) {
        const old1 = (old as unknown as Record<string, unknown>)[field];
        if (field === "id" || same(old1, value)) continue;
        const undo = (s: Site) => put(s, (all) => all.map((x) => (x.id === e.id ? ({ ...x, [field]: old1 } as Entry) : x)));
        const spot: Record<string, string> = { title: "name", summary: "intro", body: "writing", links: "links", images: "photos", model: "model", year: "facts", role: "facts", tools: "facts", inProgress: "facts" };
        const base = { where, view, undo, mark: key !== "projects" ? byId(e.id) : spot[field] && part(spot[field]) };
        if (field === "look") styles(old1 as Partial<Style>, value as Partial<Style>, base, (s, change) => put(s, (all) => all.map((x) => (x.id === e.id ? ({ ...x, look: change((x as Project).look) } as Entry) : x))));
        else if (field === "hidden") add({ ...base, view: "", mark: byId(e.id), what: "On the site", before: old1 ? "Hidden" : "Shown", after: value ? "Hidden" : "Shown" });
        else if (field === "inProgress") add({ ...base, what: "Status", before: old1 ? "In progress" : "Completed", after: value ? "In progress" : "Completed" });
        else if (field === "size") add({ ...base, view: "", mark: byId(e.id), what: "Size on the home page", before: String(old1 || "automatic"), after: String(value || "automatic") });
        else if (field === "logo") add({ ...base, what: "Logo", before: old1 ? "A logo" : "None", after: !value ? "None" : old1 ? "A different logo" : "Added" });
        else if (field === "model") add({ ...base, what: "3D model", before: old1 ? "A model" : "None", after: !value ? "Removed" : old1 ? "Changed" : "Added" });
        else if (field === "links") add({ ...base, what: "Links", ...links(old1 as SiteLink[], value as SiteLink[]) });
        else if (field === "images") {
          const [a, b] = [(old1 as unknown[]).length, (value as unknown[]).length];
          add({ ...base, what: "Photos and videos", before: a > b ? `${a - b} removed` : "", after: a === b ? sayPhotos(old1 as SiteImage[], value as SiteImage[]) : b > a ? `${b - a} added` : "" });
        } else if (field === "items") {
          const say = (all: unknown) => (all as SectionItem[]).map((i) => [i.title, i.date, i.detail].filter(Boolean).map(plainText).join(", ") || "Empty entry");
          const [before, after] = differ(say(old1), say(value));
          add({ ...base, what: "Entries", before, after });
        } else if (field === "body" || field === "text") {
          const [before, after] = differ(parseBlocks(String(old1)).map(sayBlock), parseBlocks(String(value)).map(sayBlock));
          add({ ...base, what: "Writing", before, after: after === "Moved" && !before ? "Moved or formatted" : after });
        } else {
          const [a, b] = [String(old1), String(value)];
          const words = field !== "url" && plainText(a) !== plainText(b);
          const [before, after] = words ? trim(plainText(a), plainText(b)) : field === "url" ? [a, b] : ["", "Formatting"];
          add({ ...base, what: FIELDS[field] ?? field, before, after, field: `${e.id}-${field}` });
        }
      }
    }
    was.forEach((e, i) => {
      if (is.some((x) => x.id === e.id)) return;
      add({ where: name(e) || one, what: `Deleted ${one}`, before: name(e) || one, after: "", view: "", undo: (s) => put(s, (all) => [...all.slice(0, i), e, ...all.slice(i)]) });
    });
    const shared = (all: Entry[], other: Entry[]) => all.filter((e) => other.some((x) => x.id === e.id));
    const [a, b] = [shared(was, is), shared(is, was)];
    if (key !== "sections" && !same(a.map((e) => e.id), b.map((e) => e.id)))
      add({
        where: "Home page",
        what: `Order of ${key === "projects" ? "projects" : "jobs"}`,
        before: a.map(name).join(", "),
        after: b.map(name).join(", "),
        view: "",
        undo: (s) => put(s, (all) => {
          const at = (e: Entry) => { const i = was.findIndex((x) => x.id === e.id); return i < 0 ? was.length : i; };
          return [...all].sort((x, y) => at(x) - at(y));
        }),
      });
  }

  const title = (s: Site, id: string) => (id === "projects" ? "Projects" : id === "experience" ? "Experience" : s.sections.find((x) => x.id === id)?.title || "Section");
  const [a, b] = [sectionOrder(saved), sectionOrder(now)];
  const [a1, b1] = [a.filter((x) => b.includes(x)), b.filter((x) => a.includes(x))];
  if (!same(a1, b1))
    add({ where: "Home page", what: "Order of sections", before: a1.map((x) => title(saved, x)).join(", "), after: b1.map((x) => title(now, x)).join(", "), view: "", undo: (s) => ({ ...s, order: saved.order }) });

  if (now.style.arrange === "bento") {
    const both = (s: Site, other: Site) => homeTiles(s).filter((t) => homeTiles(other).some((x) => x.id === t.id));
    const [was, is] = [both(saved, now), both(now, saved)];
    const moved = !same(was.map((t) => t.id), is.map((t) => t.id));
    const sized = is.some((t) => !same(t, was.find((x) => x.id === t.id)));
    if (moved || sized)
      add({ where: "Home page", what: "Bento layout", before: "", after: [moved && "Moved", sized && "Resized"].filter(Boolean).join(", "), view: "", undo: (s) => ({ ...s, tiles: saved.tiles }) });
  }

  /* Style, resume and code */
  styles(saved.style, now.style, { where: "Style", view: "" }, (s, change) => ({ ...s, style: change(s.style) as Style }));
  if (saved.resume.summary !== now.resume.summary) {
    const [before, after] = trim(saved.resume.summary, now.resume.summary);
    add({ where: "Resume", what: "Summary", before: before || "Same as the intro", after: after || "Same as the intro", view: "resume", field: "resume-summary", undo: (s) => ({ ...s, resume: { ...s.resume, summary: saved.resume.summary } }) });
  }
  if (!same([...saved.resume.hidden].sort(), [...now.resume.hidden].sort()))
    add({ where: "Resume", what: "What it shows", before: `${saved.resume.hidden.length} left off`, after: `${now.resume.hidden.length} left off`, view: "resume", undo: (s) => ({ ...s, resume: { ...s.resume, hidden: saved.resume.hidden } }) });
  for (const now1 of now.code) {
    const old = saved.code.find((c) => c.id === now1.id);
    const at = { where: "Code", view: "code", field: `snippet-${now1.id}` };
    if (!old) add({ ...at, what: now1.name, before: "", after: "Added", undo: (s) => ({ ...s, code: s.code.filter((c) => c.id !== now1.id) }) });
    else if (!same(old, now1)) {
      const [before, after] = old.code !== now1.code ? trim(old.code, now1.code) : old.on !== now1.on ? [old.on ? "On" : "Off", now1.on ? "On" : "Off"] : [`${old.name}, ${old.where}`, `${now1.name}, ${now1.where}`];
      add({ ...at, what: now1.name, before, after, undo: (s) => ({ ...s, code: s.code.map((c) => (c.id === old.id ? old : c)) }) });
    }
  }
  saved.code.forEach((old, i) => {
    if (now.code.some((c) => c.id === old.id)) return;
    add({ where: "Code", what: `Deleted ${old.name}`, before: old.name, after: "", view: "code", undo: (s) => ({ ...s, code: [...s.code.slice(0, i), old, ...s.code.slice(i)] }) });
  });
  if (!same(saved.fonts, now.fonts)) {
    const names = (s: Site) => s.fonts.map((f) => f.name).join(", ") || "None";
    add({ where: "Style", what: "Your fonts", before: names(saved), after: names(now), view: "", undo: (s) => ({ ...s, fonts: saved.fonts }) });
  }
  return out;

  function styles(
    was: Partial<Style>,
    is: Partial<Style>,
    base: { where: string; view: string },
    put: (s: Site, change: (own: Partial<Style>) => Partial<Style>) => Site,
  ) {
    for (const key of new Set([...Object.keys(was), ...Object.keys(is)]) as Set<keyof Style>) {
      if (key === "exact" || key === "version" || key === "gradientIn" || was[key] === is[key]) continue;
      const say = (own: Partial<Style>) => (key in own ? styleValue(key, own[key], [...saved.fonts, ...now.fonts]) : "Same as the site");
      add({
        ...base,
        what: styleName(key),
        before: say(was),
        after: say(is),
        undo: (s) => put(s, (own) => {
          const next = { ...own };
          // The colors of a gradient only make sense together.
          for (const k of GRADIENT.includes(key) ? GRADIENT : [key]) {
            if (k in was) Object.assign(next, { [k]: was[k] });
            else delete next[k];
          }
          return next;
        }),
      });
    }
    for (const key of Object.keys(RANGES) as RangeKey[]) {
      const [x, y] = [was.exact?.[key], is.exact?.[key]];
      if (x === y) continue;
      add({
        ...base,
        what: exactName(key),
        before: exactValue(key, x),
        after: exactValue(key, y),
        undo: (s) => put(s, (own) => {
          const exact = { ...own.exact };
          if (x === undefined) delete exact[key];
          else exact[key] = x;
          return { ...own, exact };
        }),
      });
    }
  }
}

/** One line about a set of changes, such as "Intro, Links and 3 more". */
export function sayChanges(changes: Change[]): string {
  const names = [...new Set(changes.map((c) => (/^(Home page|Style|Resume|Code)$/.test(c.where) ? c.what : c.where)))];
  return names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", ").replace(/, ([^,]*)$/, " and $1");
}
