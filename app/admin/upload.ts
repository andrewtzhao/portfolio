import type { SiteImage } from "@/lib/types";
import { uploadFile, videoPicture } from "./actions";
import { shrink } from "./shrink";

/* Everything that turns a file or a link into something the site can show. */

type Failed = { ok: false; error: string };
export type Uploaded = { ok: true; src: string };
export type Progress = (percent: number) => void;

const MAX = 200_000_000;
const HEIC = "This browser can't open it. If it's an iPhone HEIC photo, export it as a JPEG first.";

/** Set by the page: whether files go straight to Vercel Blob. */
let direct = false;
export const setDirect = (on: boolean) => void (direct = on);

const ending = (file: File) => file.name.split(".").pop()?.toLowerCase() ?? "";

export type FileKind = "photo" | "video" | "audio" | "model" | "file";
export function fileKind(file: File): FileKind {
  if (/^(stl|glb)$/.test(ending(file))) return "model";
  if (file.type.startsWith("image/") || /^(heic|heif)$/.test(ending(file))) return "photo";
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  return "file";
}
export const ACCEPT: Record<FileKind, string> = {
  photo: "image/*",
  video: "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov",
  audio: "audio/*",
  model: ".stl,.glb",
  file: ".pdf,.zip,.pptx,.ppt,.key,application/pdf,application/zip",
};

/** Sends a file as it is. */
export async function sendFile(file: Blob, ext: string, onProgress?: Progress): Promise<Uploaded | Failed> {
  if (file.size > MAX) return { ok: false, error: "This is over 200 MB. Make it smaller, or paste a link instead." };
  try {
    if (direct) {
      const { upload } = await import("@vercel/blob/client");
      const blob = await upload(`uploads/${crypto.randomUUID()}.${ext}`, file, {
        access: "public",
        handleUploadUrl: "/admin/upload",
        contentType: file.type || "application/octet-stream",
        multipart: file.size > 20_000_000,
        onUploadProgress: (e) => onProgress?.(Math.round(e.percentage)),
      });
      return { ok: true, src: blob.url };
    }
    const res = await fetch(`/admin/upload?ext=${encodeURIComponent(ext)}`, { method: "POST", body: file });
    const result = await res.json();
    return res.ok ? { ok: true, src: result.url } : { ok: false, error: result.error };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "Could not upload the file. Check your connection and try again." };
  }
}

export type Photo = { ok: true; src: string; width: number; height: number };

export async function uploadPhoto(file: File, maxSide = 1600): Promise<Photo | Failed> {
  // Shrinking a GIF would stop it from moving.
  if (file.type === "image/gif") {
    const size = await imageSize(URL.createObjectURL(file)).catch(() => null);
    if (!size) return { ok: false, error: HEIC };
    const sent = await sendFile(file, "gif");
    return sent.ok ? { ...sent, ...size } : sent;
  }
  const photo = await shrink(file, maxSide).catch(() => null);
  if (!photo) return { ok: false, error: HEIC };
  const form = new FormData();
  form.set("file", photo.blob, "photo");
  const result = await uploadFile(form);
  if (!result.ok) return result;
  return { ok: true, src: result.src, width: photo.width, height: photo.height };
}

async function imageSize(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return { width: img.naturalWidth, height: img.naturalHeight };
}

/** A picture from the start of a video, for the home page and until it plays. */
async function firstFrame(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    const wait = (event: string) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Too slow")), 15000);
        video.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
        video.addEventListener("error", () => (clearTimeout(timer), reject(new Error("Not playable"))), { once: true });
      });
    await wait("loadeddata");
    const seeked = wait("seeked");
    video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    await seeked;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("No picture");
    return new File([blob], "frame.png", { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A photo or a video, ready for a gallery. */
export async function uploadMedia(file: File, onProgress?: Progress): Promise<{ ok: true; image: SiteImage } | Failed> {
  const kind = fileKind(file);
  if (kind === "photo") {
    const photo = await uploadPhoto(file);
    return photo.ok ? { ok: true, image: { src: photo.src, width: photo.width, height: photo.height, caption: "" } } : photo;
  }
  if (kind !== "video") return { ok: false, error: "Only photos and videos fit here." };
  const frame = await firstFrame(file).catch(() => null);
  if (!frame) return { ok: false, error: "This browser can't play it. Export it as an MP4 first." };
  const [picture, video] = [await uploadPhoto(frame), await sendFile(file, ending(file), onProgress)];
  if (!picture.ok) return picture;
  if (!video.ok) return video;
  return { ok: true, image: { src: picture.src, width: picture.width, height: picture.height, caption: "", video: video.src } };
}

/** A YouTube or Vimeo link, with its own picture. */
export async function linkVideo(link: string): Promise<{ ok: true; image: SiteImage } | Failed> {
  const found = await videoPicture(link);
  if (!found.ok) return found;
  const size = await imageSize(found.src).catch(() => ({ width: 1280, height: 720 }));
  return { ok: true, image: { src: found.src, ...size, caption: "", video: found.url } };
}

/** Reads an STL or GLB. Also gives back a picture of it. */
export async function uploadModel(file: File): Promise<{ ok: true; src: string; picture: File } | Failed> {
  const { readModel, snapshot } = await import("./model"); // big, so it loads only when needed
  let model: Blob;
  let picture: File;
  try {
    model = await readModel(file);
    picture = await snapshot(model);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "This file could not be read." };
  }
  const sent = await sendFile(new Blob([model], { type: "model/gltf-binary" }), "glb");
  return sent.ok ? { ...sent, picture } : sent;
}

/** Any file, for a write-up. */
export async function uploadAny(file: File, onProgress?: Progress): Promise<{ ok: true; kind: FileKind; src: string; name: string } | Failed> {
  const kind = fileKind(file);
  if (/^(pptx?|key|odp|docx?)$/.test(ending(file))) return { ok: false, error: "Save it as a PDF first, then upload that." };
  const name = file.name.replace(/\.\w+$/, "").replace(/[_\s]+/g, " ");
  const sent = kind === "photo" ? await uploadPhoto(file) : kind === "model" ? await uploadModel(file) : await sendFile(file, ending(file), onProgress);
  return sent.ok ? { ok: true, kind, src: sent.src, name } : sent;
}
