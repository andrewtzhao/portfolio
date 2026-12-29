export type BlockType = "heading" | "text" | "bullet";
export type Block = { type: BlockType; text: string };

/** Reads a write-up: blank line = new paragraph, "## " = heading, "- " = bullet. */
export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let open = false; // whether the next plain line continues the last paragraph
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (line.startsWith("## ")) blocks.push({ type: "heading", text: line.slice(3).trim() });
    else if (line.startsWith("- ")) blocks.push({ type: "bullet", text: line.slice(2).trim() });
    else if (line && open && last) last.text += `\n${line}`;
    else if (line) blocks.push({ type: "text", text: line });
    open = Boolean(line) && blocks.at(-1)?.type === "text";
  }
  return blocks;
}

/** The reverse. Empty blocks are left out. */
export function joinBlocks(blocks: Block[]): string {
  const MARK = { heading: "## ", bullet: "- ", text: "" };
  return blocks
    .filter((b) => b.text.trim())
    .map((b, i, all) => {
      const gap = i === 0 ? "" : b.type === "bullet" && all[i - 1].type === "bullet" ? "\n" : "\n\n";
      return gap + MARK[b.type] + b.text.trim();
    })
    .join("");
}
