import "server-only";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, list, put, type ListBlobResultBlob } from "@vercel/blob";
import { cleanSite } from "./clean";
import { withoutHidden } from "./projects";
import type { Site } from "./types";

// On your computer: content/site.json and public/uploads.
// On Vercel: a public Blob store. Every save is a new file, because an
// overwritten blob can stay stale in the CDN for up to a minute. It also
// means the last few versions are kept as backups.
const LOCAL_FILE = path.join(process.cwd(), "content", "site.json");
const LOCAL_HISTORY = path.join(process.cwd(), "content", "history");
const LOCAL_DRAFT = path.join(process.cwd(), "content", "draft.json");
const PREFIX = "content/site-";
const DRAFT = "content/draft-";
const KEEP = 20;

const hasBlob = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

export const usesBlob = hasBlob;
export const canSave = () => hasBlob() || !process.env.VERCEL;

/** All saved versions, newest first. The timestamp in the name has a fixed length, so it sorts. */
async function versions(): Promise<ListBlobResultBlob[]> {
  const { blobs } = await list({ prefix: PREFIX });
  return blobs.sort((a, b) => (a.pathname < b.pathname ? 1 : -1));
}

// Errors are thrown on purpose. If Blob is down, Next.js keeps serving the last good page.
export async function readSite(): Promise<Site> {
  if (hasBlob()) {
    const [latest] = await versions();
    if (latest) {
      const res = await fetch(latest.url);
      if (!res.ok) throw new Error(`Could not read saved content (${res.status})`);
      return cleanSite(await res.json());
    }
  }
  return cleanSite(JSON.parse(await readFile(LOCAL_FILE, "utf8")));
}

export type Version = { id: string; time: number };

export type OldSite = Version & { site: Site };

const localVersions = async () => (await readdir(LOCAL_HISTORY).catch(() => [])).filter((f) => /^\d+\.json$/.test(f)).sort().reverse();

/** Every save that is still kept, newest first. */
export async function readVersions(): Promise<OldSite[]> {
  if (!hasBlob()) {
    const files = await localVersions();
    return Promise.all(
      files.map(async (f) => ({ id: f, time: parseInt(f), site: cleanSite(JSON.parse(await readFile(path.join(LOCAL_HISTORY, f), "utf8"))) })),
    );
  }
  const all = await Promise.all(
    (await versions()).map(async (b) => {
      const res = await fetch(b.url, { cache: "force-cache" }); // a save never changes
      return res.ok ? { id: b.pathname, time: b.uploadedAt.getTime(), site: cleanSite(await res.json()) } : null;
    }),
  );
  return all.filter((v) => v !== null);
}

/** Deletes these earlier saves for good. The newest one is the live site, so it always stays. */
export async function deleteVersions(ids: string[]): Promise<void> {
  if (!hasBlob()) {
    const old = (await localVersions()).slice(1).filter((f) => ids.includes(f));
    await Promise.all(old.map((f) => rm(path.join(LOCAL_HISTORY, f))));
    return;
  }
  const old = (await versions()).slice(1).filter((b) => ids.includes(b.pathname));
  if (old.length) await del(old.map((b) => b.url));
}

export async function writeSite(site: Site): Promise<void> {
  const json = JSON.stringify(site, null, 2) + "\n";
  if (!hasBlob()) {
    await mkdir(LOCAL_HISTORY, { recursive: true });
    const before = await localVersions();
    // The first save also keeps what was there before it.
    if (!before.length) await copyFile(LOCAL_FILE, path.join(LOCAL_HISTORY, `${Math.floor((await stat(LOCAL_FILE)).mtimeMs)}.json`));
    await writeFile(LOCAL_FILE, json);
    await writeFile(path.join(LOCAL_HISTORY, `${Date.now()}.json`), json);
    await Promise.all(before.slice(KEEP - 1).map((f) => rm(path.join(LOCAL_HISTORY, f))));
    return;
  }

  await put(`${PREFIX}${Date.now()}.json`, json, {
    access: "public",
    addRandomSuffix: true,
    contentType: "application/json",
  });
  try {
    const old = (await versions()).slice(KEEP);
    if (old.length) await del(old.map((b) => b.url));
  } catch (error) {
    console.error("Saved, but could not remove old versions", error);
  }
}

/** The time in a saved file's name. */
const timeOf = (b?: ListBlobResultBlob) => Number(b?.pathname.match(/-(\d+)/)?.[1] ?? 0);

/** What was saved for later, unless something newer went live since. */
export async function readDraft(): Promise<Site | null> {
  if (!hasBlob()) {
    const json = await readFile(LOCAL_DRAFT, "utf8").catch(() => "");
    return json ? cleanSite(JSON.parse(json)) : null;
  }
  const [{ blobs }, [live]] = await Promise.all([list({ prefix: DRAFT }), versions()]);
  const [latest] = blobs.sort((a, b) => timeOf(b) - timeOf(a));
  if (!latest || timeOf(latest) < timeOf(live)) return null;
  const res = await fetch(latest.url);
  if (!res.ok) throw new Error(`Could not read the draft (${res.status})`);
  return cleanSite(await res.json());
}

/** Keeps one draft. `null` throws it away. The live site never reads it. */
export async function writeDraft(site: Site | null): Promise<void> {
  const json = JSON.stringify(site, null, 2) + "\n";
  if (!hasBlob()) return site ? writeFile(LOCAL_DRAFT, json) : rm(LOCAL_DRAFT, { force: true });
  const { blobs } = await list({ prefix: DRAFT });
  // The new one is safe before the old one goes. The random part keeps its address unguessable.
  if (site) await put(`${DRAFT}${Date.now()}.json`, json, { access: "public", addRandomSuffix: true, contentType: "application/json" });
  if (blobs.length) await del(blobs.map((b) => b.url));
}

/** The site without anything marked as hidden. */
export const readPublicSite = async (): Promise<Site> => withoutHidden(await readSite());

export async function writeUpload(data: Buffer, ext: string, contentType: string): Promise<string> {
  const name = `${randomUUID()}.${ext}`;
  if (hasBlob()) {
    const blob = await put(`uploads/${name}`, data, { access: "public", contentType });
    return blob.url;
  }
  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), data);
  return `/uploads/${name}`;
}
