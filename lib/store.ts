import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
const PREFIX = "content/site-";
const KEEP = 20;

const hasBlob = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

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

/** Earlier saves, newest first. Only the live site keeps them. */
export async function listVersions(): Promise<Version[]> {
  if (!hasBlob()) return [];
  return (await versions()).map((b) => ({ id: b.pathname, time: b.uploadedAt.getTime() }));
}

export async function readVersion(id: string): Promise<Site | null> {
  const found = hasBlob() && (await versions()).find((b) => b.pathname === id);
  if (!found) return null;
  const res = await fetch(found.url);
  if (!res.ok) throw new Error(`Could not read an earlier save (${res.status})`);
  return cleanSite(await res.json());
}

export async function writeSite(site: Site): Promise<void> {
  const json = JSON.stringify(site, null, 2) + "\n";
  if (!hasBlob()) return writeFile(LOCAL_FILE, json);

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
