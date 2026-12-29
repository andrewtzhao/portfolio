"use client";

import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import site from "@/app/site.module.css";
import { joinBlocks, parseBlocks, type Block, type BlockType } from "@/lib/blocks";
import styles from "./admin.module.css";
import { cx, Edit, useUi } from "./ui";

type Row = Block & { key: number };

const MAX = 30000;
const TYPES: [BlockType, string][] = [
  ["text", "Text"],
  ["heading", "Heading"],
  ["bullet", "Bullet"],
];
const HINTS = { text: "Write something", heading: "Heading", bullet: "List item" };
const OUTLINE = ["The problem", "What I did", "How it turned out", "What I learned"];

/** The write-up, edited one paragraph at a time. It is stored as the same plain text as before. */
export function EditWriteup({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (body: string) => void;
}) {
  const { focus } = useUi();
  const nextKey = useRef(0);
  const withKeys = (blocks: Block[]): Row[] => blocks.map((b) => ({ ...b, key: nextKey.current++ }));
  const [rows, setRows] = useState<Row[]>(() => {
    const blocks = parseBlocks(value);
    return withKeys(blocks.length ? blocks : [{ type: "text", text: "" }]);
  });
  const [active, setActive] = useState(-1);
  const fieldId = (key: number) => `${id}-${key}`;

  const update = (next: Row[], focusKey?: number) => {
    const body = joinBlocks(next);
    if (body.length > MAX) return;
    setRows(next);
    onChange(body);
    if (focusKey !== undefined) focus(fieldId(focusKey));
  };

  const at = rows.findIndex((r) => r.key === active);
  const current = rows[at] as Row | undefined;

  const setType = (type: BlockType) => {
    if (current) update(rows.map((r) => (r === current ? { ...r, type } : r)), current.key);
    else {
      const [row] = withKeys([{ type, text: "" }]);
      update([...rows, row], row.key);
    }
  };

  const onText = (row: Row, text: string) => {
    // Typing "- " or "## " at the start still works, for people used to that.
    const mark = row.type === "text" && text.match(/^(- |## )/)?.[0];
    const change: Partial<Row> = mark
      ? { type: mark === "- " ? "bullet" : "heading", text: text.slice(mark.length) }
      : { text };
    update(rows.map((r) => (r.key === row.key ? { ...r, ...change } : r)));
  };

  const onKeyDown = (row: Row, i: number, e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    const { selectionStart: from, selectionEnd: to } = e.currentTarget;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (row.type === "bullet" && !row.text.trim()) {
        update(rows.map((r) => (r === row ? { ...r, type: "text" } : r)), row.key);
        return;
      }
      const [after] = withKeys([
        { type: row.type === "bullet" ? "bullet" : "text", text: row.text.slice(to).trimStart() },
      ]);
      const before = { ...row, text: row.text.slice(0, from).trimEnd() };
      update([...rows.slice(0, i), before, after, ...rows.slice(i + 1)], after.key);
    } else if (e.key === "Backspace" && from === 0 && to === 0) {
      if (row.type !== "text") {
        e.preventDefault();
        update(rows.map((r) => (r === row ? { ...r, type: "text" } : r)), row.key);
      } else if (!row.text && rows.length > 1) {
        e.preventDefault();
        const other = document.getElementById(fieldId(rows[i === 0 ? 1 : i - 1].key)) as HTMLTextAreaElement;
        other.focus();
        if (i > 0) other.setSelectionRange(other.value.length, other.value.length);
        update(rows.filter((r) => r !== row));
      }
    }
  };

  const onPaste = (row: Row, i: number, e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData("text/plain");
    if (!text.trim().includes("\n")) return;
    e.preventDefault();
    const { selectionStart: from, selectionEnd: to } = e.currentTarget;
    const added = withKeys(parseBlocks(text));
    const before = { ...row, text: row.text.slice(0, from) };
    const after = withKeys([{ type: row.type, text: row.text.slice(to) }]);
    update(
      [
        ...rows.slice(0, i),
        ...[before, ...added, ...after].filter((r) => r.text.trim()),
        ...rows.slice(i + 1),
      ],
      added.at(-1)?.key,
    );
  };

  const empty = rows.every((r) => !r.text.trim());

  return (
    <div className={cx(site.writeup, styles.write)}>
      <div className={styles.writeBar} role="group" aria-label="Paragraph type">
        {TYPES.map(([type, name]) => (
          <button
            key={type}
            type="button"
            className={styles.button}
            aria-pressed={current?.type === type}
            onMouseDown={(e) => e.preventDefault()} // keeps the cursor in the text
            onClick={() => setType(type)}
          >
            {name}
          </button>
        ))}
        {empty && (
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              const next = withKeys(
                OUTLINE.flatMap((text) => [
                  { type: "heading" as const, text },
                  { type: "text" as const, text: "" },
                ]),
              );
              update(next, next[1].key);
            }}
          >
            Start with an outline
          </button>
        )}
      </div>
      {rows.map((row, i) => {
        // Always the same element, so changing the type keeps the cursor where it is.
        const look = { heading: site.writeupHeading, text: site.writeupText, bullet: styles.bullet }[row.type];
        return (
          <div key={row.key} className={cx(styles.block, look)}>
            <Edit
              id={fieldId(row.key)}
              label={`${TYPES.find(([t]) => t === row.type)?.[1]} ${i + 1}`}
              placeholder={HINTS[row.type]}
              multiline
              max={MAX}
              value={row.text}
              onChange={(text) => onText(row, text)}
              onFocus={() => setActive(row.key)}
              onKeyDown={(e) => onKeyDown(row, i, e)}
              onPaste={(e) => onPaste(row, i, e)}
            />
          </div>
        );
      })}
      <p className={styles.hint}>Press Enter to start a new paragraph or bullet.</p>
    </div>
  );
}
