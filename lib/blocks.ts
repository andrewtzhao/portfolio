/*
 * Write-ups are stored as plain text:
 *   ## Heading          - Bullet          > Quote          | Weight: 1.2 kg
 *   @video https://...  ```code```        ```live (HTML that runs on the page)```
 * A blank line starts a new paragraph. Text can have **bold**, `code` and [links](https://...).
 */
export type BlockType = "text" | "heading" | "bullet" | "quote" | "spec" | "video" | "code" | "live";
export type Block = { type: BlockType; text: string };

const MARKS = { heading: "## ", bullet: "- ", quote: "> ", spec: "| ", video: "@video " } as const;
const marked = Object.entries(MARKS) as [keyof typeof MARKS, string][];

/** These sit in one list or table with their neighbors. */
export const JOINED: BlockType[] = ["bullet", "spec"];
export const isCode = (type: BlockType) => type === "code" || type === "live";

/** The kind of block a line starts, if it starts with a mark. */
export function readMark(line: string): Block | null {
  const found = marked.find(([, mark]) => line.startsWith(mark));
  return found ? { type: found[0], text: line.slice(found[1].length).trim() } : null;
}

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.split(/\r?\n/);
  let open = false; // whether the next plain line continues the last paragraph
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const fence = line.match(/^(`{3,})(\w*)$/);
    if (fence) {
      const end = lines.findIndex((l, j) => j > i && l.trim() === fence[1]);
      const last = end < 0 ? lines.length : end;
      blocks.push({ type: fence[2] === "live" ? "live" : "code", text: lines.slice(i + 1, last).join("\n") });
      i = last;
      open = false;
      continue;
    }
    const block = readMark(line);
    const last = blocks.at(-1);
    if (block) blocks.push(block);
    else if (line && open && last) last.text += `\n${line}`;
    else if (line) blocks.push({ type: "text", text: line });
    open = Boolean(line) && !block;
  }
  return blocks;
}

/** The reverse. Empty blocks are left out. */
export function joinBlocks(blocks: Block[]): string {
  return blocks
    .filter((b) => b.text.trim())
    .map((b, i, all) => {
      const gap = i === 0 ? "" : JOINED.includes(b.type) && all[i - 1].type === b.type ? "\n" : "\n\n";
      if (isCode(b.type)) {
        // A longer fence than any inside the code, so the code cannot end it early.
        const inside = b.text.match(/`{3,}/g)?.map((f) => f.length) ?? [];
        const fence = "`".repeat(Math.max(2, ...inside) + 1);
        return `${gap}${fence}${b.type === "live" ? "live" : ""}\n${b.text.replace(/^\n+|\s+$/g, "")}\n${fence}`;
      }
      return gap + (b.type === "text" ? "" : MARKS[b.type as keyof typeof MARKS]) + b.text.trim();
    })
    .join("");
}
