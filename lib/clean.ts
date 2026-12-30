import { sectionOrder, TILE_MAX } from "./projects";
import { cleanLook, cleanStyle } from "./style";
import type { OwnFont, Project, Section, Site, SiteImage, SiteLink, SiteModel, Snippet } from "./types";

export const MAX_BODY = 60000;
export const MAX_CODE = 50000;

type Dict = Record<string, unknown>;

const dict = (v: unknown): Dict => (v && typeof v === "object" ? (v as Dict) : {});
const list = (v: unknown): Dict[] => (Array.isArray(v) ? v.slice(0, 200).map(dict) : []);
const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// A file saved by this app, either on this computer or in Vercel Blob.
const UPLOAD =
  /^(\/uploads\/[\w.-]+|https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\/[\w./-]+)$/;

/** Whether a file is one this app saved. */
export const isUpload = (src: string) => UPLOAD.test(src);

/** Accepts "github.com/me", "me@mail.com", a full link or an uploaded file. Anything unsafe becomes "". */
export function cleanUrl(value: unknown): string {
  const raw = text(value, 1000);
  if (!raw) return "";
  if (UPLOAD.test(raw) || raw === "/resume") return raw;
  if (raw === "https://example.com/resume.pdf") return "/resume"; // the placeholder this site came with
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(raw)) return `mailto:${raw}`;
  const full = /^(https?:|mailto:)/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(full);
    if (url.protocol === "mailto:") return url.href;
    const web = url.protocol === "https:" || url.protocol === "http:";
    return web && url.hostname.includes(".") ? url.href : "";
  } catch {
    return "";
  }
}

/** The photo a cropped one was cut from. */
function cleanCut(value: unknown): SiteImage["from"] {
  const v = dict(value);
  const src = text(v.src, 1000);
  const [width, height] = [v.width, v.height].map((n) => Math.round(Number(n)));
  const b = dict(v.box);
  const [x, y, w, h] = [b.x, b.y, b.w, b.h].map(Number);
  const inside = [x, y].every((n) => n >= 0 && n < 1) && [w, h].every((n) => n > 0 && n <= 1);
  return UPLOAD.test(src) && width > 0 && height > 0 && inside ? { src, width, height, box: { x, y, w, h } } : undefined;
}

function cleanImage(value: unknown): SiteImage | null {
  const v = dict(value);
  const src = text(v.src, 1000);
  const width = Math.round(Number(v.width));
  const height = Math.round(Number(v.height));
  if (!UPLOAD.test(src) || !(width > 0) || !(height > 0)) return null;
  const size = ["wide", "large", "half", "third"].includes(v.size as string) ? { size: v.size as SiteImage["size"] } : {};
  const from = cleanCut(v.from);
  const video = cleanUrl(v.video);
  return { src, width, height, caption: text(v.caption, 1000), ...size, ...(from && { from }), ...(video && { video }) };
}

function cleanModel(value: unknown): SiteModel | null {
  const v = dict(value);
  const src = text(v.src, 1000);
  return UPLOAD.test(src) && src.endsWith(".glb") ? { src, unit: v.unit === "in" ? "in" : "mm" } : null;
}

const strings = (v: unknown) => (Array.isArray(v) ? v.slice(0, 1000).map((x) => text(x)).filter(Boolean) : []);

const cleanImages = (value: unknown) => list(value).map(cleanImage).filter((image) => image !== null);

const one = <T extends string>(value: unknown, options: readonly T[]): T => (options.includes(value as T) ? (value as T) : options[0]);

const KINDS = ["list", "skills", "text", "numbers", "quotes", "photos"] as const;

function cleanCode(value: unknown): Snippet[] {
  // There used to be one box for each language.
  const old = dict(value);
  const all = Array.isArray(value)
    ? list(value)
    : [
        { name: "My script", kind: "js", on: true, code: old.js },
        { name: "My styles", kind: "css", on: true, code: old.css },
      ].filter((s) => s.code);
  return all.slice(0, 60).map((v: Dict) => ({
    id: text(v.id) || crypto.randomUUID(),
    name: text(v.name, 80) || "Untitled",
    kind: one(v.kind, ["js", "css", "html"]),
    where: one(v.where, ["all", "home", "projects", "resume"]),
    on: v.on !== false,
    code: typeof v.code === "string" ? v.code.slice(0, MAX_CODE) : "",
  }));
}

const cleanFonts = (value: unknown): OwnFont[] =>
  list(value)
    .map((f) => ({
      id: text(f.id, 40).replace(/[^\w-]/g, "") || crypto.randomUUID(),
      name: text(f.name, 80).replace(/["\\<>]/g, "") || "My font",
      files: list(f.files)
        .map((x) => ({
          src: text(x.src, 1000),
          weight: /^[1-9]\d{2}( [1-9]\d{2})?$/.test(text(x.weight)) ? text(x.weight) : "400",
          italic: x.italic === true,
        }))
        .filter((x) => UPLOAD.test(x.src)),
    }))
    .filter((f) => f.files.length);

const cleanSections = (value: unknown): Section[] =>
  list(value)
    .map((s) => ({
      id: text(s.id) || crypto.randomUUID(),
      kind: one(s.kind, KINDS),
      title: text(s.title),
      text: text(s.text, MAX_BODY),
      images: cleanImages(s.images),
      items: list(s.items)
        .map((i) => ({
          id: text(i.id) || crypto.randomUUID(),
          title: text(i.title),
          detail: text(i.detail, 2000),
          date: text(i.date),
          url: cleanUrl(i.url),
        }))
        .filter((i) => i.title || i.detail),
      hidden: s.hidden === true,
    }))
    .filter((s) => s.title || s.text || s.items.length || s.images.length);

const whole = (v: unknown, max: number) => Math.max(1, Math.min(max, Math.round(Number(v)) || 1));

const cleanLinks = (value: unknown): SiteLink[] =>
  list(value)
    .map((l) => ({ label: text(l.label), url: cleanUrl(l.url) }))
    .filter((l) => l.label && l.url);

/** Turns whatever the browser sent into a well-formed Site. Blank entries are dropped. */
export function cleanSite(value: unknown): Site {
  const v = dict(value);
  const sections = cleanSections(v.sections);
  // The order used to be a style setting.
  const order = Array.isArray(v.order) ? strings(v.order) : dict(v.style).order === "experience" ? ["experience"] : [];
  const resume = dict(v.resume);
  return {
    name: text(v.name) || "Your Name",
    intro: text(v.intro, 3000),
    photo: cleanImage(v.photo),
    banner: cleanImage(v.banner),
    style: cleanStyle(v.style),
    projectsTitle: text(v.projectsTitle),
    experienceTitle: typeof v.experienceTitle === "string" ? text(v.experienceTitle) : "Experience",
    progressTitle: typeof v.progressTitle === "string" ? text(v.progressTitle) : "In progress",
    doneTitle: typeof v.doneTitle === "string" ? text(v.doneTitle) : "Completed",
    footer: text(v.footer, 500),
    links: cleanLinks(v.links),
    projects: list(v.projects)
      .map((p) => ({
        id: text(p.id) || crypto.randomUUID(),
        title: text(p.title),
        year: text(p.year),
        summary: text(p.summary, 1000),
        role: text(p.role),
        tools: text(p.tools, 500),
        body: text(p.body, MAX_BODY),
        links: cleanLinks(p.links),
        images: cleanImages(p.images),
        model: cleanModel(p.model),
        size: (p.size === "wide" || p.size === "half" ? p.size : "") as Project["size"],
        look: cleanLook(p.look),
        inProgress: p.inProgress === true,
        hidden: p.hidden === true,
      }))
      .filter((p) => p.title),
    experience: list(v.experience)
      .map((e) => ({
        id: text(e.id) || crypto.randomUUID(),
        role: text(e.role),
        company: text(e.company),
        dates: text(e.dates),
        description: text(e.description, 3000),
        url: cleanUrl(e.url),
        logo: UPLOAD.test(text(e.logo, 1000)) ? text(e.logo, 1000) : "",
        hidden: e.hidden === true,
      }))
      .filter((e) => e.role || e.company),
    sections,
    order: sectionOrder({ order, sections }),
    tiles: list(v.tiles)
      .map((t) => ({ id: text(t.id), w: whole(t.w, TILE_MAX.w), h: whole(t.h, TILE_MAX.h) }))
      .filter((t) => t.id),
    resume: { summary: text(resume.summary, 3000), hidden: strings(resume.hidden) },
    code: cleanCode(v.code),
    fonts: cleanFonts(v.fonts),
  };
}
