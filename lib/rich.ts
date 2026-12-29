import { cleanUrl } from "./clean";

/*
 * Text with formatting is stored as plain text with a few marks:
 *   **bold**  `code`  $math$  [link](https://...)
 *   <i> <u> <s> <mark> <sup> <sub>  and  <c=#1c4f9c>color</c>
 */
export type Marks = {
  a?: string; c?: string; mark?: true; b?: true; i?: true; u?: true; s?: true; sup?: true; sub?: true; code?: true; math?: true;
};
export type MarkKey = keyof Marks;
export type Run = { text: string; marks: Marks };

/** Outermost first. */
const ORDER: MarkKey[] = ["a", "c", "mark", "b", "i", "u", "s", "sup", "sub", "code", "math"];

const FORMAT =
  /\*\*(.+?)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)|\$(?=\S)([^$\n]*[^\s$\\])\$(?!\d)|<(i|u|s|mark|sup|sub)>(.+?)<\/\6>|<c=(#[0-9a-f]{6})>(.+?)<\/c>/g;

/** The text in pieces, each with the formatting it has. */
export function parseRich(text: string, marks: Marks = {}): Run[] {
  const runs: Run[] = [];
  const plain = (s: string) => s && runs.push({ text: s, marks });
  let end = 0;
  for (const m of text.matchAll(FORMAT)) {
    const [all, bold, code, label, url, math, tag, inside, color, colored] = m;
    if (label && !cleanUrl(url)) continue;
    plain(text.slice(end, m.index));
    end = m.index + all.length;
    if (bold) runs.push(...parseRich(bold, { ...marks, b: true }));
    else if (code) runs.push({ text: code, marks: { ...marks, code: true } });
    else if (label) runs.push(...parseRich(label, { ...marks, a: cleanUrl(url) }));
    else if (math) runs.push({ text: math, marks: { ...marks, math: true } });
    else if (tag) runs.push(...parseRich(inside, { ...marks, [tag]: true }));
    else runs.push(...parseRich(colored, { ...marks, c: color }));
  }
  plain(text.slice(end));
  return runs;
}

/** Only the words. */
export const plainText = (text: string) => parseRich(text).map((r) => r.text).join("");

const same = (a: Marks, b: Marks) => ORDER.every((k) => a[k] === b[k]);

/** Joins neighbors that look the same, and drops empty pieces. */
export function mergeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    const last = out.at(-1);
    if (!run.text) continue;
    if (last && same(last.marks, run.marks)) last.text += run.text;
    else out.push({ ...run });
  }
  return out;
}

const OPEN = (k: MarkKey, v: Marks[MarkKey]) =>
  k === "a" ? "[" : k === "b" ? "**" : k === "code" ? "`" : k === "math" ? "$" : k === "c" ? `<c=${v}>` : `<${k}>`;
const CLOSE = (k: MarkKey, v: Marks[MarkKey]) =>
  k === "a" ? `](${String(v).replace(/[()\s]/g, (c) => (c === "(" ? "%28" : c === ")" ? "%29" : "%20"))})`
    : k === "b" ? "**" : k === "code" ? "`" : k === "math" ? "$" : `</${k}>`;

/** The reverse of parseRich. Marks never run across a line break. */
export function writeRich(runs: Run[]): string {
  let out = "";
  let open: [MarkKey, Marks[MarkKey]][] = [];
  const closeTo = (n: number) => {
    while (open.length > n) out += CLOSE(...open.pop()!);
  };
  for (const run of mergeRuns(runs))
    for (const [i, line] of run.text.split("\n").entries()) {
      if (i) {
        closeTo(0);
        out += "\n";
      }
      if (!line) continue;
      const want = ORDER.filter((k) => run.marks[k]).map((k): [MarkKey, Marks[MarkKey]] => [k, run.marks[k]]);
      let keep = 0;
      while (keep < open.length && open[keep][0] === want[keep]?.[0] && open[keep][1] === want[keep][1]) keep++;
      closeTo(keep);
      for (const mark of want.slice(keep)) out += OPEN(...mark);
      open = want;
      out += line;
    }
  closeTo(0);
  return out;
}
