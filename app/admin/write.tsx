"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { Live } from "@/app/live";
import site from "@/app/site.module.css";
import { Equation, Media } from "@/app/writeup";
import { DIVIDER, fromLines, isCode, JOINED, joinBlocks, MEDIA, parseBlocks, readMark, readMedia, readMore, toLines, writeMedia, writeMore, type Block, type BlockType } from "@/lib/blocks";
import { cleanUrl, isUpload, MAX_BODY as MAX } from "@/lib/clean";
import type { SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { CodeBox } from "./code-box";
import { EditGallery } from "./gallery-edit";
import { Cropper, PullCorner } from "./crop";
import { Menu, MenuButton, type MenuItem } from "./menu";
import { cursorAtStart, cursorToEnd, fromMarkdown, htmlToRich, RichEdit, splitAtCursor } from "./rich-edit";
import { cx, Edit, FileButton, Icon, IconButton, useUi, useUploads, type IconName } from "./ui";
import { ACCEPT, uploadAny, type FileKind } from "./upload";

type Row = Block & { key: number };

/** Puts other rows where one row was, in the same column. */
const replaceRow = (rows: Row[], key: number, next: Row[]): Row[] =>
  fromLines(toLines(rows).map((line) => line.map((column) => column.flatMap((r) => (r.key === key ? next : [r])))));

type Side = "above" | "below" | "left" | "right";
/** `line` means the whole line of blocks the row is in, not just its own column. */
type Drop = { key: number; side: Side; line?: boolean };
const MAX_COLUMNS = 3;

/** Moves a row next to another one. */
function placeRow(rows: Row[], key: number, { key: target, side, line: whole }: Drop): Row[] {
  const row = rows.find((r) => r.key === key);
  if (!row || (key === target && !whole)) return rows;
  const at = toLines(rows).findIndex((line) => line.flat().some((r) => r.key === target));
  const before = toLines(rows);
  const lines = before.map((line) => line.map((column) => column.filter((r) => r !== row)).filter((column) => column.length));
  const after = side === "below" || side === "right" ? 1 : 0;
  const line = lines[at];
  if (whole) lines.splice(at + after, 0, [[row]]);
  else if (side === "above" || side === "below") {
    if (line.length < 2) lines.splice(at + after, 0, [[row]]);
    else {
      const column = line.find((c) => c.some((r) => r.key === target))!;
      column.splice(column.findIndex((r) => r.key === target) + after, 0, row);
    }
  } else {
    const [first] = line[0];
    if (line.length < 2 && JOINED.includes(first.type)) {
      // Next to the whole list, not just one item of it.
      const same = (l?: Row[][]) => l?.length === 1 && l[0][0].type === first.type;
      let [from, to] = [at, at];
      while (same(lines[from - 1])) from--;
      while (same(lines[to + 1])) to++;
      const list = lines.slice(from, to + 1).flat(2);
      lines.splice(from, to - from + 1, after ? [list, [row]] : [[row], list]);
    } else line.splice(line.findIndex((c) => c.some((r) => r.key === target)) + after, 0, [row]);
  }
  return fromLines(lines);
}

const KINDS: Record<BlockType, { name: string; icon: IconName; group: string; hint: string; look?: string; words?: string }> = {
  text: { name: "Text", icon: "paragraph", group: "Text", hint: "Write or type /", look: site.writeupText },
  heading: { name: "Heading", icon: "heading", group: "Text", hint: "Heading", look: site.writeupHeading, words: "title" },
  bullet: { name: "Bulleted list", icon: "bullet", group: "Text", hint: "List item", look: styles.bullet },
  step: { name: "Numbered steps", icon: "step", group: "Text", hint: "Step", look: styles.step, words: "ordered list" },
  quote: { name: "Quote", icon: "quote", group: "Text", hint: "Quote", look: site.writeupQuote },
  note: { name: "Note", icon: "note", group: "Text", hint: "Note", look: site.noteBox, words: "callout box" },
  spec: { name: "Spec table", icon: "table", group: "Text", hint: "Weight: 1.2 kg", look: styles.spec, words: "facts properties" },
  more: { name: "Foldable text", icon: "fold", group: "Text", hint: "", words: "toggle collapsible details" },
  divider: { name: "Line", icon: "divider", group: "Text", hint: "", words: "divider separator" },
  photo: { name: "Photo or GIF", icon: "photo", group: "Media", hint: "", words: "image picture" },
  video: { name: "Video", icon: "video", group: "Media", hint: "", words: "youtube vimeo mp4 movie" },
  audio: { name: "Audio", icon: "audio", group: "Media", hint: "", words: "sound music mp3" },
  model: { name: "3D model", icon: "cube", group: "Media", hint: "", words: "stl glb cad" },
  gallery: { name: "Photo gallery", icon: "gallery", group: "Media", hint: "", words: "collage grid slideshow photos pictures images" },
  file: { name: "Slides or PDF", icon: "file", group: "Media", hint: "", words: "presentation powerpoint keynote deck google document file download zip paper" },
  compare: { name: "Before and after", icon: "compare", group: "Media", hint: "", words: "slider comparison" },
  embed: { name: "Another website", icon: "embed", group: "Media", hint: "", words: "embed iframe figma codepen slides spotify sketchfab google" },
  button: { name: "Button", icon: "button", group: "Media", hint: "", words: "link" },
  math: { name: "Equation", icon: "math", group: "Technical", hint: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", words: "latex math formula" },
  code: { name: "Code", icon: "code", group: "Technical", hint: "Paste code", words: "snippet" },
  live: { name: "Custom HTML", icon: "embed", group: "Technical", hint: "", words: "html javascript own code widget" },
};
const TURN: BlockType[] = ["text", "heading", "bullet", "step", "quote", "note", "spec"];

/** Everything a write-up can hold, for any menu that adds something. */
export const blockItems = (add: (type: BlockType, text?: string) => void): MenuItem[] => [
  ...(Object.entries(KINDS) as [BlockType, (typeof KINDS)[BlockType]][]).map(([type, k]) => ({
    name: k.name,
    icon: k.icon,
    group: k.group,
    words: k.words,
    run: () => add(type, type === "divider" ? DIVIDER : ""),
  })),
];

const isRich = (type: BlockType) => !isCode(type) && !MEDIA.includes(type) && type !== "divider" && type !== "more";

/** The write-up, edited one piece at a time. It is stored as plain text, see lib/blocks.ts. */
export function EditWriteup({ id, value, color, main, onChange }: {
  id: string;
  value: string;
  color: string;
  /** The one the Add button in the bar adds to. */
  main?: boolean;
  onChange: (body: string) => void;
}) {
  const { focus, writer } = useUi();
  const nextKey = useRef(0);
  const withKeys = (blocks: Block[]): Row[] => blocks.map((b) => ({ ...b, key: nextKey.current++ }));
  const [rows, setRows] = useState<Row[]>(() => {
    const blocks = parseBlocks(value);
    return withKeys(blocks.length ? blocks : [{ type: "text", text: "" }]);
  });
  const [active, setActive] = useState(-1);
  const [slash, setSlash] = useState<{ key: number; at: DOMRect } | null>(null);
  const { busy, error, run } = useUploads();
  const latest = useRef(rows);
  latest.current = rows;
  const fieldId = (key: number) => `${id}-${key}`;
  const fieldOf = (row?: Row) => (row ? document.getElementById(fieldId(row.key)) : null);

  const update = (next: Row[], focusKey?: number) => {
    const body = joinBlocks(next);
    if (body.length > MAX) return;
    latest.current = next;
    setRows(next);
    onChange(body);
    if (focusKey !== undefined) focus(fieldId(focusKey));
  };
  const setText = (row: Row, text: string) => update(latest.current.map((r) => (r.key === row.key ? { ...r, text } : r)));

  /** Adds after a row, or in its place when that row is still empty. */
  const insert = (blocks: Block[], after = active, ownLine = false) => {
    const now = latest.current;
    const found = now.findIndex((r) => r.key === after);
    const at = found < 0 ? now.length - 1 : found;
    const added = withKeys(blocks);
    const empty = now[at]?.type === "text" && !now[at].text.trim();
    if (empty || (found >= 0 && !ownLine)) update(replaceRow(now, now[at].key, empty ? added : [now[at], ...added]), added.at(-1)!.key);
    else update([...now, ...added], added.at(-1)!.key);
    return added.at(-1)!.key;
  };

  const add = useRef(insert);
  add.current = insert;
  useEffect(() => {
    if (!main) return;
    writer.current = (type, text = "") => add.current([{ type, text }]);
    return () => void (writer.current = null);
  }, [main, writer]);

  /* Dragging a block above, below or beside another one */
  const box = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState<number | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const finish = useRef((_: Drop) => {});
  finish.current = (to) => moving !== null && update(placeRow(latest.current, moving, to));
  useEffect(() => {
    if (moving === null) return;
    let at: Drop | null = null;
    const find = (x: number, y: number): Drop | null => {
      const away = (r: DOMRect) => Math.hypot(Math.max(r.left - x, 0, x - r.right), 3 * Math.max(r.top - y, 0, y - r.bottom));
      const all = [...box.current!.querySelectorAll<HTMLElement>("[data-key]")].map((el) => ({ el, key: Number(el.dataset.key), rect: el.getBoundingClientRect() }));
      const near = all.sort((a, b) => away(a.rect) - away(b.rect))[0];
      if (!near) return null;
      const { key, rect } = near;
      const line = toLines(latest.current).find((l) => l.flat().some((r) => r.key === key))!;
      const wide = near.el.closest("[data-columns]")?.getBoundingClientRect();
      if (wide && y < wide.top + 8) return { key, side: "above", line: true };
      if (wide && y > wide.bottom - 8) return { key, side: "below", line: true };
      if (key === moving) return null;
      const part = (x - rect.left) / rect.width;
      if (line.filter((c) => c.some((r) => r.key !== moving)).length < MAX_COLUMNS) {
        if (part > 0.6) return { key, side: "right" };
        if (part >= 0 && part < 0.25) return { key, side: "left" };
      }
      return { key, side: y < rect.top + rect.height / 2 ? "above" : "below" };
    };
    const over = (e: globalThis.DragEvent) => {
      e.preventDefault();
      at = find(e.clientX, e.clientY);
      setDrop((was) => (was?.key === at?.key && was?.side === at?.side && was?.line === at?.line ? was : at));
    };
    const end = () => {
      setMoving(null);
      setDrop(null);
    };
    const dropped = (e: globalThis.DragEvent) => {
      e.preventDefault();
      if (at) finish.current(at);
      end();
    };
    document.addEventListener("dragover", over);
    document.addEventListener("drop", dropped);
    document.addEventListener("dragend", end);
    return () => {
      document.removeEventListener("dragover", over);
      document.removeEventListener("drop", dropped);
      document.removeEventListener("dragend", end);
    };
  }, [moving]);

  const onRich = (row: Row, text: string) => {
    if (row.type === "text" && text === "/") {
      const field = fieldOf(row);
      setText(row, "");
      if (field) setSlash({ key: row.key, at: field.getBoundingClientRect() });
      return;
    }
    // Typing "- ", "## " or another mark at the start works too.
    const mark = row.type === "text" ? (text === "```" ? { type: "code" as const, text: "" } : /^(## |- |> |! |\| |\d+\. )/.test(text) || text === DIVIDER ? readMark(text) : null) : null;
    if (!mark) return setText(row, text);
    const next = rows.map((r) => (r.key === row.key ? { ...r, ...mark } : r));
    if (mark.type !== "divider") return update(next, row.key);
    const [after] = withKeys([{ type: "text", text: "" }]);
    update(replaceRow(next, row.key, [{ ...row, ...mark }, after]), after.key);
  };

  const removeRow = (row: Row) => {
    const i = rows.indexOf(row);
    const rest = replaceRow(rows, row.key, []);
    const next = rest.length ? rest : withKeys([{ type: "text", text: "" }]);
    update(next, next[Math.max(0, i - 1)].key);
  };

  const onKeyDown = (row: Row, i: number, e: KeyboardEvent<HTMLElement>) => {
    if (e.nativeEvent.isComposing) return;
    const el = e.currentTarget;
    if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      if (row.type !== "text" && !row.text.trim()) return update(rows.map((r) => (r === row ? { ...r, type: "text" } : r)), row.key);
      const [left, right] = splitAtCursor(el);
      const [after] = withKeys([{ type: JOINED.includes(row.type) ? row.type : "text", text: right.trimStart() }]);
      update(replaceRow(rows, row.key, [{ ...row, text: left.trimEnd() }, after]), after.key);
    } else if (e.key === "Backspace" && cursorAtStart(el)) {
      e.preventDefault();
      const before = rows[i - 1] as Row | undefined;
      if (row.type !== "text") update(rows.map((r) => (r === row ? { ...r, type: "text" } : r)), row.key);
      else if (before && isRich(before.type) && row.place !== "beside") {
        cursorToEnd(fieldOf(before)!); // stays where the two pieces meet
        update(replaceRow(rows, row.key, []).map((r) => (r.key === before.key ? { ...r, text: r.text + row.text } : r)));
      } else if (!row.text && rows.length > 1) removeRow(row);
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !e.metaKey && !e.altKey) {
      const range = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0) : null;
      const line = range?.getClientRects()[0] ?? el.getBoundingClientRect();
      const area = el.getBoundingClientRect();
      const up = e.key === "ArrowUp";
      if (up ? line.top - area.top > 14 : area.bottom - line.bottom > 14) return;
      const other = fieldOf(rows[i + (up ? -1 : 1)]);
      if (!other) return;
      e.preventDefault();
      if (up) cursorToEnd(other);
      else other.focus();
    }
  };

  const onPaste = (row: Row, e: ClipboardEvent<HTMLElement>) => {
    const files = [...e.clipboardData.files];
    if (files.length) {
      e.preventDefault();
      return addFiles(files, row.key);
    }
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    if (!text.trim().includes("\n")) return;
    e.preventDefault();
    const blocks = html ? htmlBlocks(html) : parseBlocks(fromMarkdown(text).replace(/^#+ /gm, "## ").replace(/^[*•] /gm, "- "));
    const [left, right] = splitAtCursor(e.currentTarget);
    const added = withKeys(blocks);
    const [after] = withKeys([{ type: row.type, text: right }]);
    update(replaceRow(rows, row.key, [{ ...row, text: left }, ...added, after].filter((r) => r.text.trim())), added.at(-1)?.key);
  };

  /** Files become the right kind of block by themselves. */
  const addFiles = (files: File[], after?: number) => {
    if (busy) return;
    let last = after ?? latest.current.at(-1)?.key; // keeps several files in order
    run(files, async (file) => {
      const sent = await uploadAny(file);
      if (!sent.ok) return sent.error;
      last = insert([{ type: sent.kind, text: writeMedia([sent.src], sent.kind === "photo" || sent.kind === "video" ? "" : sent.name) }], last);
      return "";
    });
  };

  /** One step up or down, or null at the end. A block that is alone on its line passes whole lines. */
  const stepTo = (row: Row, by: 1 | -1): Drop | null => {
    const lines = toLines(rows);
    const at = lines.findIndex((l) => l.flat().includes(row));
    const side = by < 0 ? "above" : "below";
    const column = lines[at].find((c) => c.includes(row))!;
    const next = column[column.indexOf(row) + by];
    if (next) return { key: next.key, side };
    if (lines[at].length > 1) return { key: row.key, side, line: true };
    const line = lines[at + by];
    return line ? { key: line[0][0].key, side, line: true } : null;
  };

  const rowItems = (row: Row): MenuItem[] => {
    const lines = toLines(rows);
    const at = lines.findIndex((l) => l.flat().includes(row));
    const [up, down] = [stepTo(row, -1), stepTo(row, 1)];
    const go = (to: Drop | null) => to && update(placeRow(rows, row.key, to));
    const above = lines[at].length < 2 && at > 0 && lines[at - 1].length < MAX_COLUMNS ? lines[at - 1].at(-1)![0] : null;
    return [
    ...(isRich(row.type)
      ? TURN.map((type) => ({
          name: KINDS[type].name,
          icon: KINDS[type].icon,
          group: "Turn into",
          checked: row.type === type,
          run: () => update(rows.map((r) => (r === row ? { ...r, type } : r)), row.key),
        }))
      : []),
    ...(MEDIA.includes(row.type) && row.text ? [{ name: "Replace", icon: "upload" as const, group: "This", run: () => setText(row, "") }] : []),
    { name: "Duplicate", icon: "copy", group: "This", run: () => insert([{ type: row.type, text: row.text }], row.key) },
    ...(above ? [{ name: "Put beside the one above", icon: "columns" as const, group: "This", run: () => go({ key: above.key, side: "right" }) }] : []),
    ...(lines[at].length > 1 ? [{ name: "Full width", icon: "size" as const, group: "This", run: () => go({ key: row.key, side: "below", line: true }) }] : []),
    { name: "Move up", icon: "up", group: "This", disabled: !up, run: () => go(up) },
    { name: "Move down", icon: "down", group: "This", disabled: !down, run: () => go(down) },
    { name: "Delete", icon: "trash", group: "This", danger: true, run: () => removeRow(row) },
    ];
  };

  const empty = rows.every((r) => !r.text.trim());
  let step = 0;

  const drawRow = (row: Row) => {
    const i = rows.indexOf(row);
    const kind = KINDS[row.type];
    step = row.type !== "step" ? 0 : row.place === "beside" ? 1 : step + 1;
    return (
      <div
        key={row.key}
        data-item
        data-key={row.key}
        data-active={active === row.key || undefined}
        data-dragging={moving === row.key || undefined}
        data-drop={drop?.key === row.key && !drop.line ? drop.side : undefined}
        className={cx(styles.block, kind.look)}
        data-step={step || undefined}
        onFocus={() => setActive(row.key)}
      >
        <div className={styles.blockTools}>
          <span
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", "");
              const item = e.currentTarget.closest("[data-item]");
              if (item) e.dataTransfer.setDragImage(item, 20, 20);
              setMoving(row.key);
            }}
          >
            <MenuButton label="Move or change" icon="grip" items={() => rowItems(row)} />
          </span>
        </div>
        {isRich(row.type) ? (
          <RichEdit
            id={fieldId(row.key)}
            label={`${kind.name} ${i + 1}`}
            placeholder={row.type === "text" && !empty && active !== row.key ? "" : kind.hint}
            max={MAX}
            value={row.text}
            onChange={(text) => onRich(row, text)}
            onKeyDown={(e) => onKeyDown(row, i, e)}
            onPaste={(e) => onPaste(row, e)}
          />
        ) : (
          <Other id={fieldId(row.key)} row={row} color={color} onText={(text) => setText(row, text)} />
        )}
      </div>
    );
  };

  return (
    <div
      ref={box}
      data-moving={moving !== null || undefined}
      className={cx(site.writeup, styles.write)}
      data-area="writing"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        const over = (e.target as Element).closest<HTMLElement>("[data-key]");
        addFiles([...e.dataTransfer.files], over ? Number(over.dataset.key) : undefined);
      }}
    >
      {toLines(rows).map((line) =>
        line.length < 2 ? (
          line[0].map(drawRow)
        ) : (
          <div key={`line-${line[0][0].key}`} className={site.columns} data-columns data-drop={drop?.line && line.flat().some((r) => r.key === drop.key) ? drop.side : undefined}>
            {line.map((column) => (
              <div key={column[0].key}>{column.map(drawRow)}</div>
            ))}
          </div>
        ),
      )}
      <p className={styles.error} role="alert">
        {error}
      </p>
      {busy && (
        <div className={styles.uploading} role="status">
          <Icon name="wait" />
          Uploading
        </div>
      )}
      {/* Clicking under the last block starts a new line. */}
      <div
        className={styles.writeEnd}
        onClick={() => {
          const last = rows.at(-1)!;
          if (isRich(last.type) && !last.text) focus(fieldId(last.key));
          else insert([{ type: "text", text: "" }], last.key, true);
        }}
      />
      {slash && (
        <Menu
          label="Add something"
          search="Add something"
          wide
          at={slash.at}
          items={blockItems((type, text = "") => insert([{ type, text }], slash.key))}
          onClose={() => setSlash(null)}
        />
      )}
    </div>
  );
}

/* Everything that is not a line of text */

function Other({ id, row, color, onText }: { id: string; row: Row; color: string; onText: (text: string) => void }) {
  const { type, text } = row;
  if (type === "divider") return <hr id={id} tabIndex={-1} />;
  if (type === "more") {
    const more = readMore(text);
    return (
      <div className={site.more}>
        <strong>
          <RichEdit id={id} label="Title" placeholder="Title" value={more.title} onChange={(title) => onText(writeMore(title, more.text))} />
        </strong>
        <RichEdit id={`${id}-text`} label="Text inside" placeholder="Text" value={more.text} onChange={(inside) => onText(writeMore(more.title, inside))} />
      </div>
    );
  }
  if (type === "live")
    return (
      <>
        <CodeBox id={id} label="Custom HTML" language="html" small value={text} onChange={onText} />
        {text.trim() && <LivePreview html={text} color={color} />}
      </>
    );
  if (isCode(type))
    return (
      <div className={styles.codeText}>
        <Edit id={id} label={KINDS[type].name} placeholder={KINDS[type].hint} multiline max={MAX} value={text} onChange={onText} />
        {type === "math" && text.trim() && <Equation tex={text} block />}
      </div>
    );
  if (type === "gallery") return <EditGallery id={id} text={text} onText={onText} />;
  return <MediaRow id={id} row={row} onText={onText} />;
}

/** From a quarter of the column to all of it. */
const INLINE_SIZES = Array.from({ length: 16 }, (_, i) => (25 + i * 5) / 100);

const LINK_HINTS: Partial<Record<BlockType, string>> = {
  photo: "Or paste a link",
  video: "Or a YouTube or Vimeo link",
  audio: "Or paste a link",
  file: "Or a PDF or Google Slides link",
  embed: "Paste a link",
  button: "Paste a link",
};

function MediaRow({ id, row, onText }: { id: string; row: Row; onText: (text: string) => void }) {
  const { type, text } = row;
  const { urls, caption, width } = readMedia(type, text);
  const [live, setLive] = useState<number | null>(null);
  const [cropping, setCropping] = useState<SiteImage | null>(null);
  const { busy, error, run } = useUploads();
  const [percent, setPercent] = useState(0);
  const [link, setLink] = useState("");
  const [wrong, setWrong] = useState(false);
  const ready = urls.length > 0 && urls.every((u) => cleanUrl(u)) && (type !== "compare" || urls.length === 2);
  const kind = (type === "compare" ? "photo" : type) as FileKind;
  const uploads = kind in ACCEPT;

  const pick = (slot: number) => (files: File[]) =>
    run(files.slice(0, 1), async (file) => {
      setPercent(0);
      const sent = await uploadAny(file, setPercent);
      if (!sent.ok) return sent.error;
      if (sent.kind !== kind && type !== "file") return `Choose a ${KINDS[type].name.toLowerCase()} file.`;
      const next = type === "compare" ? [urls[0] ?? "", urls[1] ?? ""] : [""];
      next[slot] = sent.src;
      onText(writeMedia(next, caption || (type === "photo" || type === "video" || type === "compare" ? "" : sent.name)));
      return "";
    });

  if (ready)
    return (
      <div className={styles.media} id={id} tabIndex={-1}>
        {type === "photo" ? (
          <div className={cx(styles.photoFrame, styles.inlinePhoto)} data-sized style={{ width: `${live ?? width ?? 100}%` }}>
            <Media type={type} text={writeMedia(urls, "")} bare />
            {isUpload(urls[0]) && !/\.gif$/i.test(urls[0]) && (
              <div className={styles.tools}>
                <IconButton
                  icon="crop"
                  label="Crop"
                  onClick={(e) => {
                    const img = e.currentTarget.closest("[data-sized]")?.querySelector("img");
                    if (img?.naturalWidth) setCropping({ src: urls[0], width: img.naturalWidth, height: img.naturalHeight, caption: "" });
                  }}
                />
              </div>
            )}
            <PullCorner
              name="this photo"
              size={(width ?? 100) / 100}
              sizes={INLINE_SIZES}
              onLive={(to) => setLive(to === null ? null : Math.round(to * 100))}
              onSize={(to) => onText(writeMedia(urls, caption, Math.round(to * 100)))}
            />
            {cropping && <Cropper image={cropping} onDone={(cut) => onText(writeMedia([cut.src], caption, width))} onClose={() => setCropping(null)} />}
          </div>
        ) : (
          <Media type={type} text={writeMedia(urls, type === "button" ? caption : "")} bare />
        )}
        <div className={styles.mediaCaption}>
          {type === "file" && <Icon name="file" />}
          <RichEdit
            id={`${id}-caption`}
            label={type === "button" ? "Words on the button" : "Caption"}
            placeholder={type === "button" ? "Button text" : type === "file" ? "File name" : "Caption"}
            value={caption}
            onChange={(c) => onText(writeMedia(urls, c, width))}
          />
        </div>
      </div>
    );

  return (
    <div className={styles.mediaEmpty}>
      <Icon name={KINDS[type].icon} />
      {uploads &&
        (type === "compare" ? ["Before", "After"] : ["Upload"]).map((name, slot) => (
          <FileButton key={name} id={slot ? undefined : id} accept={ACCEPT[kind]} disabled={busy} onPick={pick(slot)}>
            <Icon name={busy ? "wait" : urls[slot] && type === "compare" ? "check" : "upload"} />
            {busy && percent ? `${percent}%` : name}
          </FileButton>
        ))}
      {LINK_HINTS[type] && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const url = cleanUrl(link);
            setWrong(!url);
            if (url) onText(writeMedia([url], ""));
          }}
        >
          <input
            id={uploads ? undefined : id}
            value={link}
            aria-label="Link"
            aria-invalid={wrong || undefined}
            placeholder={LINK_HINTS[type]}
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => {
              setLink(e.target.value);
              setWrong(false);
            }}
          />
          <button className={styles.iconButton} aria-label="Use this link" disabled={!link.trim()}>
            <Icon name="check" />
          </button>
        </form>
      )}
      <p className={styles.error} role="alert">
        {error || (wrong ? "Check this address." : "")}
      </p>
    </div>
  );
}

/** Shows the demo a moment after the typing stops. */
function LivePreview({ html, color }: { html: string; color: string }) {
  const [shown, setShown] = useState(html);
  useEffect(() => {
    const timer = setTimeout(() => setShown(html), 500);
    return () => clearTimeout(timer);
  }, [html]);
  return (
    <div className={styles.livePreview}>
      <Live html={shown} color={color} />
    </div>
  );
}

/** Splits what was copied from a document or a page into blocks. */
function htmlBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  const add = (type: BlockType, el: Node) => {
    const text = htmlToRich(el).replace(/\n{2,}/g, "\n").trim();
    if (text) blocks.push({ type, text: type === "text" ? text : text.replace(/\n/g, " ") });
  };
  const inner = "p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,hr,section,article";
  const walk = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) add("heading", el);
    else if (tag === "pre") blocks.push({ type: "code", text: el.textContent ?? "" });
    else if (tag === "hr") blocks.push({ type: "divider", text: DIVIDER });
    else if (tag === "blockquote") add("quote", el);
    else if (tag === "li") {
      const own = el.cloneNode(true) as Element;
      own.querySelectorAll("ul,ol").forEach((x) => x.remove());
      add(el.parentElement?.tagName === "OL" ? "step" : "bullet", own);
      el.querySelectorAll(":scope > ul, :scope > ol").forEach(walk);
    } else if (tag === "tr") {
      const cells = [...el.children].map((c) => (c.textContent ?? "").trim());
      if (cells.some(Boolean)) blocks.push({ type: "spec", text: `${cells[0]}: ${cells.slice(1).join(", ")}` });
    } else if (el.querySelector(inner) || tag === "table") {
      let loose: Node[] = [];
      const flush = () => {
        const holder = document.createElement("p");
        holder.append(...loose.map((n) => n.cloneNode(true)));
        loose = [];
        add("text", holder);
      };
      for (const child of el.childNodes) {
        const block = child instanceof Element && (child.matches(`${inner},tbody,thead,tr`) || child.querySelector(inner));
        if (!block) loose.push(child);
        else {
          flush();
          walk(child as Element);
        }
      }
      flush();
    } else add("text", el);
  };
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style,script,meta,title").forEach((x) => x.remove());
  walk(doc.body);
  return blocks;
}
