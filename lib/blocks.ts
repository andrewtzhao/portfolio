/*
 * Write-ups are stored as plain text:
 *   ## Heading          - Bullet          1. Step         > Quote         ! Note
 *   | Weight: 1.2 kg    ---               @more Title | Text that opens
 *   @photo url Caption  @video url Caption  @audio url Title  @file url Name
 *   @gallery collage url#1600x900 url#800x1200 | Caption      (or grid, or slides)
 *   @embed url Caption  @model url Caption  @button url Label  @compare url url Caption
 *   ```code```          ```math (LaTeX)```  ```live (HTML that runs on the page)```
 * "@beside" on its own line puts the next block to the right of the one before it, and "@under" keeps it in that column.
 * A blank line starts a new paragraph. See lib/rich.ts for bold, links and the rest.
 */
export type MediaType = "photo" | "video" | "audio" | "file" | "embed" | "model" | "button" | "compare" | "gallery";
export type BlockType =
  | "text" | "heading" | "bullet" | "step" | "quote" | "note" | "spec" | "more" | "divider" | "math" | "code" | "live" | MediaType;
/** `place` is only there for blocks that sit side by side. See toLines. */
export type Block = { type: BlockType; text: string; place?: "beside" | "under" };

const MARKS = {
  heading: "## ", bullet: "- ", step: "1. ", quote: "> ", note: "! ", spec: "| ", more: "@more ",
  photo: "@photo ", video: "@video ", audio: "@audio ", file: "@file ", embed: "@embed ", model: "@model ", button: "@button ", compare: "@compare ", gallery: "@gallery ",
} as const;
const marked = Object.entries(MARKS) as [keyof typeof MARKS, string][];
const FENCES: BlockType[] = ["live", "math"];
export const DIVIDER = "---";
export const MEDIA: BlockType[] = ["photo", "video", "audio", "file", "embed", "model", "button", "compare", "gallery"];

/** These sit in one list or table with their neighbors. */
export const JOINED: BlockType[] = ["bullet", "step", "spec"];
export const isCode = (type: BlockType) => type === "code" || type === "live" || type === "math";

/** The kind of block a line starts, if it starts with a mark. */
export function readMark(line: string): Block | null {
  if (line === DIVIDER) return { type: "divider", text: DIVIDER };
  const step = line.match(/^\d{1,3}\. (.*)/);
  if (step) return { type: "step", text: step[1].trim() };
  const found = marked.find(([, mark]) => line.startsWith(mark));
  return found ? { type: found[0], text: line.slice(found[1].length).trim() } : null;
}

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.split(/\r?\n/);
  let place: Block["place"];
  const push = (block: Block) => {
    blocks.push(place && blocks.length ? { ...block, place } : block);
    place = undefined;
  };
  let open = false; // whether the next plain line continues the last paragraph
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === "@beside" || line === "@under") {
      place = line === "@beside" ? "beside" : "under";
      open = false;
      continue;
    }
    const fence = line.match(/^(`{3,})(\w*)$/);
    if (fence) {
      const end = lines.findIndex((l, j) => j > i && l.trim() === fence[1]);
      const last = end < 0 ? lines.length : end;
      push({ type: FENCES.find((t) => t === fence[2]) ?? "code", text: lines.slice(i + 1, last).join("\n") });
      i = last;
      open = false;
      continue;
    }
    const block = readMark(line);
    const last = blocks.at(-1);
    if (block) push(block);
    else if (line && open && last) last.text += `\n${line}`;
    else if (line) push({ type: "text", text: line });
    open = Boolean(line) && !block;
  }
  return blocks;
}

/** Lines from top to bottom, each with its columns, each with its blocks. Most lines are one block. */
export function toLines<T extends Block>(blocks: T[]): T[][][] {
  const lines: T[][][] = [];
  for (const b of blocks) {
    const line = b.place && lines.at(-1);
    if (!line) lines.push([[b]]);
    else if (b.place === "beside") line.push([b]);
    else line.at(-1)!.push(b);
  }
  return lines;
}

/** The reverse. Empty columns go away, and a line with one column left is ordinary blocks again. */
export const fromLines = <T extends Block>(lines: T[][][]): T[] =>
  lines.flatMap((line) => {
    const columns = line.filter((column) => column.length);
    return columns.flatMap((column, c) =>
      column.map((b, i) => ({ ...b, place: columns.length < 2 ? undefined : i ? ("under" as const) : c ? ("beside" as const) : undefined })),
    );
  });

/** The reverse. Empty blocks are left out. */
export function joinBlocks(blocks: Block[]): string {
  return fromLines(toLines(blocks).map((line) => line.map((column) => column.filter((b) => b.text.trim()))))
    .map((b, i, all) => {
      const gap = i === 0 ? "" : b.place ? `\n\n@${b.place}\n` : JOINED.includes(b.type) && all[i - 1].type === b.type ? "\n" : "\n\n";
      if (isCode(b.type)) {
        // A longer fence than any inside the code, so the code cannot end it early.
        const inside = b.text.match(/`{3,}/g)?.map((f) => f.length) ?? [];
        const fence = "`".repeat(Math.max(2, ...inside) + 1);
        return `${gap}${fence}${b.type === "code" ? "" : b.type}\n${b.text.replace(/^\n+|\s+$/g, "")}\n${fence}`;
      }
      const mark = b.type in MARKS ? MARKS[b.type as keyof typeof MARKS] : "";
      return gap + mark + b.text.trim();
    })
    .join("");
}

/** A media block holds one address, or two for a comparison, then the caption. */
/** `width` is how much of the column a photo takes, in percent. It is stored at the end of the address: "#w=60". */
export function readMedia(type: BlockType, text: string): { urls: string[]; caption: string; width?: number } {
  if (type === "gallery") {
    const { photos, caption } = readGallery(text);
    return { urls: photos.map((p) => p.src), caption };
  }
  const words = text.split(" ");
  const n = type === "compare" ? 2 : 1;
  const sized = type === "photo" && words[0].match(/^(.+)#w=(\d{2})$/);
  if (sized) return { urls: [sized[1]], caption: words.slice(1).join(" "), width: Number(sized[2]) };
  return { urls: words.slice(0, n).map((u) => (u === "-" ? "" : u)), caption: words.slice(n).join(" ") };
}

/** "-" keeps the place of an address that is still missing. */
export const writeMedia = (urls: string[], caption: string, width?: number): string =>
  width && width < 100 && urls[0] ? writeMedia([`${urls[0]}#w=${width}`], caption) :
  urls.some(Boolean) || caption ? [...urls.map((u) => u.replace(/\s/g, "%20") || "-"), caption.replace(/\n/g, " ")].join(" ").trimEnd() : "";

export const GALLERY_LOOKS = ["collage", "grid", "slides"] as const;
export type GalleryLook = (typeof GALLERY_LOOKS)[number];
export type GalleryPhoto = { src: string; width: number; height: number };

/** A gallery holds its look, then each photo with its size, then the caption. */
export function readGallery(text: string): { look: GalleryLook; photos: GalleryPhoto[]; caption: string } {
  const at = text.indexOf(" | ");
  const [look, ...urls] = (at < 0 ? text : text.slice(0, at)).split(/\s+/).filter(Boolean);
  const photos = urls.map((url) => {
    const [, src, width, height] = url.match(/^(.+)#(\d{1,5})x(\d{1,5})$/) ?? [];
    return src && +width && +height ? { src, width: +width, height: +height } : { src: url, width: 3, height: 2 };
  });
  return {
    look: GALLERY_LOOKS.find((l) => l === look) ?? "collage",
    photos: photos.filter((p, i) => photos.findIndex((x) => x.src === p.src) === i),
    caption: at < 0 ? "" : text.slice(at + 3),
  };
}
export const writeGallery = (look: GalleryLook, photos: GalleryPhoto[], caption: string): string =>
  photos.length ? `${look} ${photos.map((p) => `${p.src.replace(/\s/g, "%20")}#${p.width}x${p.height}`).join(" ")}${caption.trim() ? ` | ${caption.replace(/\n/g, " ")}` : ""}` : "";

/** Splits photos into rows that fill the width, as close to the same height as their shapes allow. */
export function galleryRows(photos: GalleryPhoto[]): GalleryPhoto[][] {
  const sums = [0];
  photos.forEach((p, i) => sums.push(sums[i] + p.width / p.height));
  const total = sums[photos.length];
  const count = Math.max(1, Math.min(photos.length, Math.round(total / 2.8)));
  // best[r][n]: the least uneven way to put the first n photos in r rows.
  const best = [sums.map((_, n) => ({ cost: n ? Infinity : 0, from: 0 }))];
  for (let r = 1; r <= count; r++)
    best.push(sums.map((sum, n) => {
      let pick = { cost: Infinity, from: 0 };
      for (let from = 0; from < n; from++) {
        const cost = best[r - 1][from].cost + (sum - sums[from] - total / count) ** 2;
        if (cost < pick.cost) pick = { cost, from };
      }
      return pick;
    }));
  const rows: GalleryPhoto[][] = [];
  for (let r = count, n = photos.length; r > 0; r--) {
    const { from } = best[r][n];
    rows.unshift(photos.slice(from, n));
    n = from;
  }
  return rows;
}

export function readMore(text: string): { title: string; text: string } {
  const at = text.indexOf(" | ");
  return at < 0 ? { title: text, text: "" } : { title: text.slice(0, at), text: text.slice(at + 3).replace(/ \\ /g, "\n") };
}
export const writeMore = (title: string, text: string) => `${title.replace(/ \| /g, " / ")} | ${text.replace(/\n/g, " \\ ")}`;
