import { cleanUrl } from "./clean";

/** The player address for a YouTube or Vimeo link, or "". */
export function playerUrl(url: string): string {
  const youtube = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{6,})/)?.[1];
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube}`;
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1];
  return vimeo ? `https://player.vimeo.com/video/${vimeo}` : "";
}

export const isVideoFile = (url: string) => /\.(mp4|webm|mov|m4v)($|\?)/i.test(url);

/** Turns the link people copy into the one a site lets others show. */
export function embedUrl(link: string): string {
  const url = cleanUrl(link);
  if (!url.startsWith("http")) return "";
  const player = playerUrl(url);
  if (player) return player;
  const { hostname, pathname } = new URL(url);
  const host = hostname.replace(/^www\./, "");
  if (host === "figma.com") return `https://www.figma.com/embed?embed_host=share&url=${encodeURIComponent(url)}`;
  if (host === "codepen.io") return url.replace("/pen/", "/embed/");
  if (host === "loom.com") return url.replace("/share/", "/embed/");
  if (host === "open.spotify.com" && !pathname.startsWith("/embed")) return url.replace("open.spotify.com/", "open.spotify.com/embed/");
  if (host === "docs.google.com" || host === "drive.google.com") return url.replace(/\/(edit|view)([?#].*)?$/, "/preview");
  if (host === "sketchfab.com") {
    const id = pathname.match(/([0-9a-f]{32})/)?.[1];
    if (id) return `https://sketchfab.com/models/${id}/embed`;
  }
  return url;
}

/** Sound players are short, everything else is a picture's shape. */
export const embedShape = (url: string) => (/open\.spotify\.com\/embed\/(track|episode)/.test(url) ? "short" : "wide");
