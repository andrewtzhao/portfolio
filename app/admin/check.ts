import { hasPage, withSlugs } from "@/lib/projects";
import { MEDIA, parseBlocks, readMedia, readMore, isCode } from "@/lib/blocks";
import { cleanUrl, isUpload } from "@/lib/clean";
import { isVideoFile } from "@/lib/embed";
import type { LinkKind, LinkResult } from "@/lib/link-check";
import { parseRich, plainText } from "@/lib/rich";
import type { SectionItem, Site, SiteImage, SiteLink } from "@/lib/types";

/** Where something is, and how to open it in the editor. */
type Place = { where: string; what: string; view: string; fields: string[]; panel?: string };
export type Issue = Place & { id: string; level: "broken" | "look"; why: string; url?: string };
/** An address to try. Files are the ones this site stores itself. */
export type Address = { url: string; kind: LinkKind | "file" };

export const keyOf = (a: Address) => `${a.kind} ${a.url}`;

const SAMPLE = /\bsample (text|drawing|company|robot arm|circuit board|bridge)\b|^(your (name|role)|one line on what you did there\.|say what you built and how well|say who you are and what you make)/i;

/** A company's front page is where a link goes when nobody filled it in. */
function placeholder(url: string): string {
  if (/@example\.(com|org|net)$/i.test(url.split("?")[0])) return "Still the sample email";
  if (!url.startsWith("http")) return "";
  const { hostname, pathname, search } = new URL(url);
  const host = hostname.replace(/^www\./, "");
  if (/^example\.(com|org|net)$/.test(host)) return "Still a sample link";
  const profile = ["github.com", "linkedin.com", "youtube.com", "instagram.com", "x.com", "twitter.com", "vimeo.com", "behance.net", "dribbble.com"].includes(host);
  return profile && pathname === "/" && !search ? `Goes to ${host}, not to your page` : "";
}

/** Goes through the whole site. `results` holds what is known about each address so far. */
export function checkSite(site: Site, results: Record<string, LinkResult>, origin: string): { issues: Issue[]; addresses: Address[] } {
  const issues: Issue[] = [];
  const addresses = new Map<string, Address>();
  const add = (place: Place, level: Issue["level"], why: string, url?: string) => issues.push({ ...place, level, why, url, id: `${issues.length}-${place.fields[0]}-${why}` });

  const pages = ["/", "/resume", ...withSlugs(site.projects.filter((p) => !p.hidden && p.title.trim())).filter(hasPage).map((p) => `/projects/${p.slug}`)];

  const address = (raw: string, place: Place, kind: Address["kind"] = "link") => {
    if (!raw.trim()) return add(place, "broken", kind === "link" ? "No address yet" : "Nothing in it yet");
    const url = cleanUrl(raw);
    if (!url) return add(place, "broken", "Not a web address");
    if (url === "/resume") return;
    const sample = placeholder(url);
    if (sample) return add(place, "look", sample, url);
    if (url.startsWith("http") && new URL(url).origin === origin) {
      const path = new URL(url).pathname.replace(/(.)\/$/, "$1");
      if (!isUpload(path) && !pages.includes(path)) add(place, "broken", "No page here. A project's address follows its title", url);
      return;
    }
    const a: Address = { url, kind: isUpload(url) ? "file" : kind };
    addresses.set(keyOf(a), a);
    const found = results[keyOf(a)];
    if (found && found.state !== "ok") add(place, found.state === "broken" ? "broken" : "look", found.why, a.kind === "file" ? undefined : url);
  };
  const file = (src: string, place: Place) => address(src, place, "file");

  /** The links inside written text. */
  const rich = (text: string, place: Omit<Place, "what">) => {
    let last = "";
    for (const run of parseRich(text)) {
      if (run.marks.a && run.marks.a !== last) address(run.marks.a, { ...place, what: run.text.trim() || "Link" });
      last = run.marks.a ?? "";
    }
  };
  const links = (all: SiteLink[], id: string, place: Pick<Place, "where" | "view">) =>
    all.forEach((l, i) => {
      if (!l.label.trim() && !l.url.trim()) return;
      const at = { ...place, what: l.label.trim() || "Link", panel: `${id}-${i}`, fields: [`${id}-${i}-url`] };
      if (!l.label.trim()) add({ ...at, fields: [`${id}-${i}-label`] }, "broken", "No label yet");
      address(l.url, at);
    });
  const images = (all: SiteImage[], id: string, place: Pick<Place, "where" | "view">) =>
    all.forEach((image, i) => {
      const fields = [`${id}-${image.src}-caption`];
      const at = { ...place, what: `${image.video ? "Video" : "Photo"} ${i + 1}`, fields };
      file(image.src, at);
      if (image.video) address(image.video, at, isVideoFile(image.video) ? "link" : "video");
      rich(image.caption, { ...place, fields });
    });

  const writing = (text: string, id: string, place: Pick<Place, "where" | "view">) =>
    parseBlocks(text).forEach(({ type, text: inside }, i) => {
      const at = { ...place, fields: [`${id}-${i}`] };
      if (isCode(type) || type === "divider") return;
      if (type === "more") {
        const more = readMore(inside);
        rich(more.title, at);
        return rich(more.text, { ...at, fields: [`${id}-${i}-text`] });
      }
      if (!MEDIA.includes(type)) return rich(inside, at);
      const { urls, caption } = readMedia(type, inside);
      const name = { photo: "Photo", video: "Video", audio: "Audio", file: "File", embed: "Website", model: "3D model", button: "Button", compare: "Before and after", gallery: "Photo gallery" }[type as string] ?? "Link";
      for (const url of urls) address(url, { ...at, what: plainText(caption).slice(0, 60) || name }, type === "embed" ? "embed" : type === "video" && !isVideoFile(url) ? "video" : type === "button" ? "link" : "file");
    });

  /* The top of the home page */
  const home = { where: "Home page", view: "" };
  const sample = (texts: string[], place: Place) => texts.some((t) => SAMPLE.test(plainText(t).trim())) && add(place, "look", "Still has sample text");
  if (!site.name.trim()) add({ ...home, what: "Name", fields: ["name"] }, "broken", "No name yet");
  sample([site.name], { ...home, what: "Name", fields: ["name"] });
  sample([site.intro], { ...home, what: "Intro", fields: ["intro"] });
  rich(site.intro, { ...home, fields: ["intro"] });
  links(site.links, "links", home);
  if (site.photo) file(site.photo.src, { ...home, what: "Your photo", fields: ["portrait"] });
  if (site.banner && site.style.header === "photo") file(site.banner.src, { ...home, what: "Header photo", fields: ["name"] });

  /* Projects */
  const titles = new Map<string, number>();
  for (const p of site.projects) {
    if (p.hidden) continue;
    const place = { where: plainText(p.title).trim() || "New project", view: p.id };
    const top = [`${p.id}-title`];
    if (!p.title.trim()) {
      if (hasPage(p) || p.summary) add({ ...place, what: "Title", fields: top }, "broken", "No title yet, so it won't show");
      continue;
    }
    const same = p.title.trim().toLowerCase();
    titles.set(same, (titles.get(same) ?? 0) + 1);
    if (titles.get(same) === 2) add({ ...place, what: "Title", fields: top }, "look", "Two projects have this title");
    if (SAMPLE.test(p.title) || SAMPLE.test(p.summary) || p.images.some((x) => x.src.startsWith("/uploads/sample-"))) add({ ...place, what: "Project", fields: top }, "look", "Still a sample");
    if (!p.images.length) add({ ...place, what: "Project", fields: top }, "look", "No photo yet");
    rich(p.summary, { ...place, fields: [`${p.id}-summary`] });
    links(p.links, `${p.id}-links`, place);
    if (p.model) file(p.model.src, { ...place, what: "3D model", fields: top });
    images(p.images, `${p.id}-photos`, place);
    writing(p.body, `${p.id}-body`, place);
  }

  /* Jobs and sections */
  for (const e of site.experience) {
    if (e.hidden) continue;
    const place = { ...home, where: e.company.trim() || e.role.trim() || "New job" };
    sample([e.company, e.role, e.description], { ...place, what: "Job", fields: [`${e.id}-company`] });
    if (e.logo) file(e.logo, { ...place, what: "Logo", fields: [`${e.id}-logo`] });
    if (e.url.trim()) address(e.url, { ...place, what: "Website", panel: `job-${e.id}`, fields: [`${e.id}-url`] });
    rich(e.description, { ...place, fields: [`${e.id}-description`] });
  }
  const entry = (i: SectionItem, listed: boolean, where: string) => {
    if (listed && i.url.trim()) address(i.url, { ...home, where, what: plainText(i.title || i.detail) || "Entry", panel: `item-${i.id}`, fields: [`${i.id}-url`] });
    rich(i.detail, { ...home, where, fields: [`${i.id}-detail`] });
  };
  for (const s of site.sections) {
    if (s.hidden) continue;
    const place = { ...home, where: s.title.trim() || "Section" };
    if (s.kind === "text") writing(s.text, `${s.id}-text`, place);
    else if (s.kind === "photos") images(s.images, `${s.id}-photos`, place);
    else for (const i of s.items) entry(i, s.kind === "list", place.where);
  }
  rich(site.footer, { ...home, fields: ["footer"] });

  /* Fonts and scripts */
  for (const f of site.fonts) if ([site.style.headingFont, site.style.bodyFont].includes(`own-${f.id}` as never)) for (const x of f.files) file(x.src, { ...home, where: "Fonts", what: f.name, fields: ["name"] });
  for (const c of site.code) {
    if (!c.on || c.kind !== "js" || !c.code.trim()) continue;
    try {
      new AsyncFunction(c.code); // only reads it, never runs it
    } catch (error) {
      add({ where: "Code", what: c.name, view: "code", fields: [`snippet-${c.id}`] }, "broken", error instanceof Error ? error.message : "Has a typo in it");
    }
  }
  return { issues, addresses: [...addresses.values()] };
}

const AsyncFunction = (async () => {}).constructor as new (code: string) => unknown;
