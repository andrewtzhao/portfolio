import { cleanStyle } from "./style";
import type { Site, SiteImage, SiteLink } from "./types";

type Dict = Record<string, unknown>;

const dict = (v: unknown): Dict => (v && typeof v === "object" ? (v as Dict) : {});
const list = (v: unknown): Dict[] => (Array.isArray(v) ? v.slice(0, 200).map(dict) : []);
const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// A file saved by this app, either on this computer or in Vercel Blob.
const UPLOAD =
  /^(\/uploads\/[\w.-]+|https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\/[\w./-]+)$/;

/** Accepts "github.com/me", "me@mail.com", a full link or an uploaded file. Anything unsafe becomes "". */
export function cleanUrl(value: unknown): string {
  const raw = text(value, 1000);
  if (!raw) return "";
  if (UPLOAD.test(raw)) return raw;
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

function cleanImage(value: unknown): SiteImage | null {
  const v = dict(value);
  const src = text(v.src, 1000);
  const width = Math.round(Number(v.width));
  const height = Math.round(Number(v.height));
  if (!UPLOAD.test(src) || !(width > 0) || !(height > 0)) return null;
  return { src, width, height, caption: text(v.caption) };
}

const cleanLinks = (value: unknown): SiteLink[] =>
  list(value)
    .map((l) => ({ label: text(l.label), url: cleanUrl(l.url) }))
    .filter((l) => l.label && l.url);

/** Turns whatever the browser sent into a well-formed Site. Blank entries are dropped. */
export function cleanSite(value: unknown): Site {
  const v = dict(value);
  return {
    name: text(v.name) || "Your Name",
    intro: text(v.intro, 3000),
    photo: cleanImage(v.photo),
    banner: cleanImage(v.banner),
    style: cleanStyle(v.style),
    projectsTitle: text(v.projectsTitle),
    experienceTitle: typeof v.experienceTitle === "string" ? text(v.experienceTitle) : "Experience",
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
        body: text(p.body, 30000),
        links: cleanLinks(p.links),
        images: list(p.images)
          .map(cleanImage)
          .filter((image) => image !== null),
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
      }))
      .filter((e) => e.role || e.company),
  };
}
