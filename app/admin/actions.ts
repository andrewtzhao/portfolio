"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin, signIn, signOut } from "@/lib/auth";
import { cleanSite, cleanUrl } from "@/lib/clean";
import { playerUrl } from "@/lib/embed";
import { checkLink, type LinkKind, type LinkResult } from "@/lib/link-check";
import { fetchLogo } from "@/lib/logo";
import { canSave, deleteVersions, readVersions, writeDraft, writeSite, writeUpload, type OldSite } from "@/lib/store";
import type { Site } from "@/lib/types";

type Failed = { ok: false; error: string };

const SIGNED_OUT = "You are signed out. Open /admin in a new tab, sign in, then try again here.";
const NO_STORAGE = "Storage is not set up. Connect a public Blob store in Vercel, then redeploy.";

export async function login(_: string, form: FormData): Promise<string> {
  if (!(await signIn(String(form.get("password") ?? "")))) return "Wrong password.";
  redirect("/admin");
}

export async function logout(): Promise<void> {
  await signOut();
  redirect("/admin");
}

export async function saveSite(input: Site): Promise<{ ok: true; site: Site } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  if (!canSave()) return { ok: false, error: NO_STORAGE };
  try {
    const site = cleanSite(input);
    await writeSite(site);
    revalidatePath("/", "layout"); // every public page
    revalidatePath("/site.json");
    // An older draft is ignored anyway, so this may fail.
    await writeDraft(null).catch((error) => console.error("Published, but could not remove the draft", error));
    return { ok: true, site };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not publish. Your edits are still here, so try again." };
  }
}

/** Keeps your edits for later without touching the live site. `null` throws the draft away. */
export async function saveDraft(input: Site | null): Promise<{ ok: true } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  if (!canSave()) return { ok: false, error: NO_STORAGE };
  try {
    await writeDraft(input && cleanSite(input));
    return { ok: true };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not save the draft. Your edits are still here, so try again." };
  }
}

/** The earlier saves, newest first. */
export async function getVersions(): Promise<{ ok: true; versions: OldSite[] } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  try {
    return { ok: true, versions: await readVersions() };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not load the earlier versions." };
  }
}

/** Deletes earlier saves for good. The live one can't be deleted. */
export async function removeVersions(ids: string[]): Promise<{ ok: true } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  try {
    await deleteVersions(ids.map(String));
    return { ok: true };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not delete the old versions. Try again." };
  }
}

/** Expects a "file" field holding a picture, a font, a PDF or a GLB, up to 4 MB. */
export async function uploadFile(form: FormData): Promise<{ ok: true; src: string } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  if (!canSave()) return { ok: false, error: NO_STORAGE };
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file was sent." };
  try {
    const data = Buffer.from(await file.arrayBuffer());
    const type = fileType(data);
    if (!type) return { ok: false, error: "This kind of file can't be used here." };
    return { ok: true, src: await writeUpload(data, type.ext, type.mime) };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not upload the file. Try again." };
  }
}

/** The picture that belongs to a YouTube or Vimeo video, saved as a copy. */
export async function videoPicture(link: string): Promise<{ ok: true; src: string; url: string } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  if (!canSave()) return { ok: false, error: NO_STORAGE };
  const url = cleanUrl(link);
  const player = playerUrl(url);
  if (!player) return { ok: false, error: "Use a link to a YouTube or Vimeo video." };
  const id = player.split("/").pop();
  try {
    let pictures: string[];
    if (player.includes("youtube")) pictures = ["maxresdefault", "hqdefault"].map((size) => `https://i.ytimg.com/vi/${id}/${size}.jpg`);
    else {
      const res = await fetch(`https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(`https://vimeo.com/${id}`)}`);
      const { thumbnail_url: found } = res.ok ? await res.json() : {};
      pictures = /^https:\/\/i\.vimeocdn\.com\//.test(found) ? [found] : [];
    }
    for (const picture of pictures) {
      const res = await fetch(picture);
      const data = res.ok && Buffer.from(await res.arrayBuffer());
      const type = data && fileType(data);
      if (data && type && type.mime.startsWith("image/")) return { ok: true, url, src: await writeUpload(data, type.ext, type.mime) };
    }
  } catch (error) {
    console.error(error);
  }
  return { ok: false, error: "That video could not be found. Check that it isn't private." };
}

/** Looks for a logo on a company's own website and saves a copy. */
export async function findLogo(address: string): Promise<{ ok: true; src: string } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  if (!canSave()) return { ok: false, error: NO_STORAGE };
  const url = cleanUrl(address);
  if (!url.startsWith("http")) return { ok: false, error: "Check the website address." };
  try {
    for await (const data of fetchLogo(url)) {
      const type = fileType(data);
      if (type?.mime.startsWith("image/")) return { ok: true, src: await writeUpload(data, type.ext, type.mime) };
    }
  } catch (error) {
    console.error(error);
  }
  return { ok: false, error: "No logo found on that website. Upload a picture of it instead." };
}

/** Opens up to 12 links to see whether they work. */
export async function checkLinks(links: { url: string; kind: LinkKind }[]): Promise<{ ok: true; results: LinkResult[] } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  const list = links.slice(0, 12).map((l) => ({ url: cleanUrl(l.url), kind: l.kind }));
  return { ok: true, results: await Promise.all(list.map((l) => (l.url ? checkLink(l.url, l.kind) : { state: "broken" as const, why: "Not a web address" }))) };
}

/** Reads the file's first bytes instead of trusting the name it came with. */
function fileType(data: Buffer) {
  if (data.subarray(0, 3).toString("hex") === "ffd8ff") return { ext: "jpg", mime: "image/jpeg" };
  if (data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return { ext: "png", mime: "image/png" };
  if (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP")
    return { ext: "webp", mime: "image/webp" };
  if (data.length > 200 && data.subarray(0, 4).toString("hex") === "00000100") return { ext: "ico", mime: "image/x-icon" };
  const start = data.toString("latin1", 0, 4);
  if (start === "wOF2") return { ext: "woff2", mime: "font/woff2" };
  if (start === "wOFF") return { ext: "woff", mime: "font/woff" };
  if (start === "OTTO") return { ext: "otf", mime: "font/otf" };
  if (start === "true" || data.subarray(0, 4).toString("hex") === "00010000") return { ext: "ttf", mime: "font/ttf" };
  if (start === "glTF") return { ext: "glb", mime: "model/gltf-binary" };
  if (data.toString("latin1", 0, 5) === "%PDF-") return { ext: "pdf", mime: "application/pdf" };
  return null;
}
