"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin, signIn, signOut } from "@/lib/auth";
import { cleanSite, cleanUrl } from "@/lib/clean";
import { fetchLogo } from "@/lib/logo";
import { canSave, listVersions, readVersion, writeUpload, writeSite, type Version } from "@/lib/store";
import type { Site } from "@/lib/types";

type Failed = { ok: false; error: string };

const SIGNED_OUT = "You are signed out. Open /admin in a new tab, sign in, then save again here.";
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
    return { ok: true, site };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not save. Your edits are still here, so try again." };
  }
}

/** The earlier saves, newest first. */
export async function getVersions(): Promise<{ ok: true; versions: Version[] } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  try {
    return { ok: true, versions: await listVersions() };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not load the earlier versions." };
  }
}

export async function getVersion(id: string): Promise<{ ok: true; site: Site } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  try {
    const site = await readVersion(String(id));
    return site ? { ok: true, site } : { ok: false, error: "That version is gone." };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not open that version." };
  }
}

/** Expects a "file" field holding a JPEG, PNG, WebP, PDF or GLB, up to 4 MB. */
export async function uploadFile(form: FormData): Promise<{ ok: true; src: string } | Failed> {
  if (!(await isAdmin())) return { ok: false, error: SIGNED_OUT };
  if (!canSave()) return { ok: false, error: NO_STORAGE };
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file was sent." };
  try {
    const data = Buffer.from(await file.arrayBuffer());
    const type = fileType(data);
    if (!type) return { ok: false, error: "Use a photo, a PDF or a 3D model." };
    return { ok: true, src: await writeUpload(data, type.ext, type.mime) };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not upload the file. Try again." };
  }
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

/** Reads the file's first bytes instead of trusting the name it came with. */
function fileType(data: Buffer) {
  if (data.subarray(0, 3).toString("hex") === "ffd8ff") return { ext: "jpg", mime: "image/jpeg" };
  if (data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return { ext: "png", mime: "image/png" };
  if (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP")
    return { ext: "webp", mime: "image/webp" };
  if (data.length > 200 && data.subarray(0, 4).toString("hex") === "00000100") return { ext: "ico", mime: "image/x-icon" };
  if (data.toString("latin1", 0, 4) === "glTF") return { ext: "glb", mime: "model/gltf-binary" };
  if (data.toString("latin1", 0, 5) === "%PDF-") return { ext: "pdf", mime: "application/pdf" };
  return null;
}
