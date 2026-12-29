import { sectionOrder } from "@/lib/projects";
import { RANGES, type RangeKey, type Style } from "@/lib/style";
import type { Experience, Project, Section, Site, SiteLink } from "@/lib/types";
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

const FIELDS: Record<string, string> = {
  name: "Name", intro: "Intro", footer: "Footer", projectsTitle: "Projects title", experienceTitle: "Experience title",
  progressTitle: "In progress title", doneTitle: "Completed title", title: "Title", year: "Year", summary: "Summary", role: "Role", tools: "Tools", body: "Writing", company: "Company",
  dates: "Dates", description: "Description", url: "Website", text: "Writing",
};

const links = (all: SiteLink[]) => all.map((l) => l.label || l.url).join(", ") || "None";
const count = (n: number, one: string, many = `${one}s`) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

/** Everything that is different between two versions of the site. */
export function findChanges(saved: Site, now: Site): Change[] {
  const out: Change[] = [];
  const add = (c: Omit<Change, "id">) => out.push({ ...c, id: `${c.view}/${c.where}/${c.what}/${out.length}` });

  /* The home page */
  for (const key of ["name", "intro", "projectsTitle", "experienceTitle", "progressTitle", "doneTitle", "footer"] as const) {
    if (saved[key] === now[key]) continue;
    const [before, after] = trim(saved[key], now[key]);
    const field = { name: "name", intro: "intro", footer: "footer", projectsTitle: "projects-title", experienceTitle: "experience-title", progressTitle: "progress-title", doneTitle: "done-title" }[key];
    add({ where: "Home page", what: FIELDS[key], before, after, view: "", field, undo: (s) => ({ ...s, [key]: saved[key] }) });
  }
  if (!same(saved.links, now.links))
    add({ where: "Home page", what: "Links", before: links(saved.links), after: links(now.links), view: "", field: "links-0", undo: (s) => ({ ...s, links: saved.links }) });
  for (const [key, what] of [["photo", "Your photo"], ["banner", "Header photo"]] as const)
    if (!same(saved[key], now[key]))
      add({ where: "Home page", what, before: saved[key] ? "A photo" : "None", after: !now[key] ? "None" : saved[key] ? "A different photo" : "Added", view: "", undo: (s) => ({ ...s, [key]: saved[key] }) });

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
        add({ where, what: `New ${one}`, before: "", after: "Added", view, field: first, undo: (s) => put(s, (all) => all.filter((x) => x.id !== e.id)) });
        continue;
      }
      for (const [field, value] of Object.entries(e)) {
        const old1 = (old as unknown as Record<string, unknown>)[field];
        if (field === "id" || same(old1, value)) continue;
        const undo = (s: Site) => put(s, (all) => all.map((x) => (x.id === e.id ? ({ ...x, [field]: old1 } as Entry) : x)));
        const base = { where, view, undo };
        if (field === "look") styles(old1 as Partial<Style>, value as Partial<Style>, base, (s, change) => put(s, (all) => all.map((x) => (x.id === e.id ? ({ ...x, look: change((x as Project).look) } as Entry) : x))));
        else if (field === "hidden") add({ ...base, what: "On the site", before: old1 ? "Hidden" : "Shown", after: value ? "Hidden" : "Shown" });
        else if (field === "inProgress") add({ ...base, what: "Status", before: old1 ? "In progress" : "Completed", after: value ? "In progress" : "Completed" });
        else if (field === "size") add({ ...base, view: "", what: "Size on the home page", before: String(old1 || "automatic"), after: String(value || "automatic") });
        else if (field === "logo") add({ ...base, what: "Logo", before: old1 ? "A logo" : "None", after: !value ? "None" : old1 ? "A different logo" : "Added" });
        else if (field === "model") add({ ...base, what: "3D model", before: old1 ? "A model" : "None", after: !value ? "Removed" : old1 ? "Changed" : "Added" });
        else if (field === "links") add({ ...base, what: "Links", before: links(old1 as SiteLink[]), after: links(value as SiteLink[]) });
        else if (field === "images") {
          const [a, b] = [(old1 as unknown[]).length, (value as unknown[]).length];
          add({ ...base, what: "Photos", before: count(a, "photo"), after: a === b ? "Changed or moved" : count(b, "photo") });
        } else if (field === "items") {
          const [a, b] = [(old1 as unknown[]).length, (value as unknown[]).length];
          add({ ...base, what: "Entries", before: count(a, "entry", "entries"), after: a === b ? "Edited" : count(b, "entry", "entries") });
        } else {
          const [before, after] = trim(String(old1), String(value));
          add({ ...base, what: FIELDS[field] ?? field, before, after, field: field === "body" || field === "text" ? undefined : `${e.id}-${field}` });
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

  /* Style, resume and code */
  styles(saved.style, now.style, { where: "Style", view: "" }, (s, change) => ({ ...s, style: change(s.style) as Style }));
  if (saved.resume.summary !== now.resume.summary) {
    const [before, after] = trim(saved.resume.summary, now.resume.summary);
    add({ where: "Resume", what: "Summary", before: before || "Same as the intro", after: after || "Same as the intro", view: "resume", field: "resume-summary", undo: (s) => ({ ...s, resume: { ...s.resume, summary: saved.resume.summary } }) });
  }
  if (!same([...saved.resume.hidden].sort(), [...now.resume.hidden].sort()))
    add({ where: "Resume", what: "What it shows", before: `${saved.resume.hidden.length} left off`, after: `${now.resume.hidden.length} left off`, view: "resume", undo: (s) => ({ ...s, resume: { ...s.resume, hidden: saved.resume.hidden } }) });
  for (const [key, what] of [["css", "CSS"], ["js", "JavaScript"]] as const)
    if (saved.code[key] !== now.code[key]) {
      const [before, after] = trim(saved.code[key], now.code[key]);
      add({ where: "Code", what, before, after, view: "code", field: `code-${key}`, undo: (s) => ({ ...s, code: { ...s.code, [key]: saved.code[key] } }) });
    }
  return out;

  function styles(
    was: Partial<Style>,
    is: Partial<Style>,
    base: { where: string; view: string },
    put: (s: Site, change: (own: Partial<Style>) => Partial<Style>) => Site,
  ) {
    for (const key of new Set([...Object.keys(was), ...Object.keys(is)]) as Set<keyof Style>) {
      if (key === "exact" || key === "version" || was[key] === is[key]) continue;
      const say = (own: Partial<Style>) => (key in own ? styleValue(key, own[key]) : "Same as the site");
      add({
        ...base,
        what: styleName(key),
        before: say(was),
        after: say(is),
        undo: (s) => put(s, (own) => {
          const next = { ...own };
          if (key in was) Object.assign(next, { [key]: was[key] });
          else delete next[key];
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
