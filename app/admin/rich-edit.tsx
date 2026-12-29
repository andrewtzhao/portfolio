"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cleanUrl } from "@/lib/clean";
import { mergeRuns, parseRich, writeRich, type MarkKey, type Marks, type Run } from "@/lib/rich";
import { COLORS } from "@/lib/style";
import styles from "./admin.module.css";
import { cx, Icon, type IconName, useUi } from "./ui";

/*
 * Text you format where it stands. The box is an editable element, and lib/rich.ts is what
 * gets stored. Formatting works on the text itself, so the browser never decides the HTML.
 */

const TAGS: [MarkKey, string][] = [["code", "code"], ["sub", "sub"], ["sup", "sup"], ["s", "s"], ["u", "u"], ["i", "em"], ["b", "strong"], ["mark", "mark"]];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function toHtml(runs: Run[]): string {
  const html = runs
    .map(({ text, marks }) => {
      let out = esc(marks.math ? `$${text}$` : text).replace(/\n/g, "<br>");
      for (const [key, tag] of TAGS) if (marks[key]) out = `<${tag}>${out}</${tag}>`;
      if (marks.c) out = `<span data-c="${marks.c}" style="--tint:${marks.c}">${out}</span>`;
      if (marks.a) out = `<a href="${esc(marks.a)}">${out}</a>`;
      return out;
    })
    .join("");
  return runs.at(-1)?.text.endsWith("\n") ? `${html}<br>` : html; // an empty last line needs one more
}

/** Reads formatting back from HTML, both ours and what other apps put on the clipboard. */
function fromDom(root: Node, whole = true): Run[] {
  const runs: Run[] = [];
  let breakEnd = false;
  const add = (text: string, marks: Marks) => {
    if (text) runs.push({ text, marks });
  };
  const walk = (node: Node, marks: Marks) => {
    if (node.nodeType === Node.TEXT_NODE) {
      add((node.nodeValue ?? "").replace(/\u00a0/g, " ").replace(/\u200b/g, ""), marks);
      if (node.nodeValue) breakEnd = false;
      return;
    }
    if (!(node instanceof Element) && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = (el.tagName ?? "").toLowerCase();
    if (/^(script|style|meta|title|head)$/.test(tag)) return;
    if (tag === "br") {
      add("\n", {});
      breakEnd = true;
      return;
    }
    if (/^(div|p|li|h\d|tr)$/.test(tag) && runs.length && !runs.at(-1)!.text.endsWith("\n")) add("\n", {});
    const next: Marks = { ...marks };
    const css = el.style;
    if (/^(b|strong)$/.test(tag)) next.b = true;
    if (/^(i|em)$/.test(tag)) next.i = true;
    if (/^(u|ins)$/.test(tag)) next.u = true;
    if (/^(s|strike|del)$/.test(tag)) next.s = true;
    if (/^(sup|sub|mark|code)$/.test(tag)) next[tag as "sup"] = true;
    if (css?.fontWeight) next.b = Number(css.fontWeight) >= 600 || css.fontWeight === "bold" || undefined;
    if (css?.fontStyle === "italic") next.i = true;
    if (css?.textDecoration?.includes("underline") || css?.textDecorationLine?.includes("underline")) next.u = true;
    if (css?.textDecoration?.includes("line-through")) next.s = true;
    if (tag === "a") {
      const url = cleanUrl(el.getAttribute("href"));
      if (url) {
        next.a = url;
        delete next.u; // links are underlined already
      }
    }
    if (el.dataset?.c) next.c = el.dataset.c;
    node.childNodes.forEach((child) => walk(child, next));
  };
  root.childNodes.forEach((child) => walk(child, {}));
  if (whole && breakEnd && runs.length) runs[runs.length - 1] = { ...runs.at(-1)!, text: runs.at(-1)!.text.slice(0, -1) };
  return mergeRuns(runs);
}

const lengthOf = (runs: Run[]) => runs.reduce((n, r) => n + r.text.length, 0);

function cut(runs: Run[], from: number, to = Infinity): Run[] {
  let at = 0;
  return runs.flatMap((r) => {
    const [a, b] = [Math.max(0, from - at), Math.min(r.text.length, to - at)];
    at += r.text.length;
    return b > a ? [{ ...r, text: r.text.slice(a, b) }] : [];
  });
}

/** Where the selection starts and ends, counted in characters. */
function readSelection(root: HTMLElement): [number, number] | null {
  const s = getSelection();
  if (!s?.rangeCount) return null;
  const range = s.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const count = (node: Node, offset: number) => {
    const r = document.createRange();
    r.setStart(root, 0);
    r.setEnd(node, offset);
    return lengthOf(fromDom(r.cloneContents(), false));
  };
  const start = count(range.startContainer, range.startOffset);
  return [start, range.collapsed ? start : count(range.endContainer, range.endOffset)];
}

function writeSelection(root: HTMLElement, start: number, end = start) {
  const range = document.createRange();
  const place = (n: number, set: (node: Node, offset: number) => void) => {
    let left = n;
    const walk = (node: Node): boolean => {
      if (node.nodeType === Node.TEXT_NODE) {
        const size = node.nodeValue!.length;
        if (left <= size) return set(node, left), true;
        left -= size;
      } else if (node.nodeName === "BR") {
        const i = [...node.parentNode!.childNodes].indexOf(node as ChildNode);
        if (left === 0) return set(node.parentNode!, i), true;
        left--;
        if (left === 0) return set(node.parentNode!, i + 1), true;
      } else for (const child of node.childNodes) if (walk(child)) return true;
      return false;
    };
    if (!walk(root)) set(root, root.childNodes.length);
  };
  place(start, (n, o) => range.setStart(n, o));
  place(end, (n, o) => range.setEnd(n, o));
  const s = getSelection()!;
  s.removeAllRanges();
  s.addRange(range);
}

type Api = { toggle: (key: MarkKey, value?: string) => void; marks: () => Marks; clear: () => void; undo: () => void };
const boxes = new WeakMap<Element, Api>();

export type RichProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Not on the page while it is empty, until you edit what it belongs to. */
  optional?: boolean;
  max?: number;
  className?: string;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  onPaste?: (e: ClipboardEvent<HTMLDivElement>) => void;
  onFocus?: () => void;
};

export function RichEdit(props: RichProps) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef(toHtml(parseRich(props.value)));
  const shown = useRef(props.value);
  const latest = useRef(props);
  const pending = useRef<Marks | null>(null); // formatting picked before typing
  const { undo } = useUi();
  useLayoutEffect(() => void (latest.current = props));

  const draw = (runs: Run[], at?: [number, number]) => {
    box.current!.innerHTML = toHtml(runs);
    if (at) writeSelection(box.current!, ...at);
  };
  /** Stores what the box holds now. Goes back if it got too long. */
  const store = (runs: Run[]) => {
    const text = writeRich(runs);
    if (text.length > (latest.current.max ?? 3000)) return draw(parseRich(shown.current));
    box.current!.toggleAttribute("data-empty", !lengthOf(runs));
    box.current!.toggleAttribute("data-optional", Boolean(props.optional) && !lengthOf(runs));
    shown.current = text;
    latest.current.onChange(text);
  };
  const replace = (start: number, end: number, added: Run[]) => {
    const now = fromDom(box.current!);
    const next = mergeRuns([...cut(now, 0, start), ...added, ...cut(now, end)]);
    const at = start + lengthOf(added);
    draw(next, [at, at]);
    store(next);
  };

  // Someone else changed the text, such as an undo.
  useLayoutEffect(() => {
    if (props.value === shown.current) return;
    const el = box.current!;
    const at = document.activeElement === el ? readSelection(el) : null;
    shown.current = props.value;
    const runs = parseRich(props.value);
    draw(runs, at ? [Math.min(at[0], lengthOf(runs)), Math.min(at[1], lengthOf(runs))] : undefined);
    el.toggleAttribute("data-empty", !lengthOf(runs));
  }); // every time, since the text can be put back to what it was before

  useEffect(() => {
    const el = box.current!;
    const marksAt = (): Marks => {
      const at = readSelection(el);
      if (!at) return {};
      if (pending.current) return pending.current;
      const runs = fromDom(el);
      const inside = at[0] === at[1] ? cut(runs, Math.max(0, at[0] - 1), Math.max(1, at[0])) : cut(runs, ...at);
      // On only if all of the selection has it.
      return inside.reduce<Marks>(
        (all, r) => Object.fromEntries(Object.entries(all).filter(([k, v]) => r.marks[k as MarkKey] === v)),
        inside[0]?.marks ?? {},
      );
    };
    boxes.set(el, {
      marks: marksAt,
      undo,
      toggle: (key, value) => {
        const at = readSelection(el);
        if (!at) return;
        const now = marksAt();
        const next = (m: Marks): Marks => {
          const out = { ...m };
          const on = value !== undefined ? value : now[key] ? undefined : true;
          if (key === "sup") delete out.sub;
          if (key === "sub") delete out.sup;
          if (on) Object.assign(out, { [key]: on });
          else delete out[key];
          return out;
        };
        if (at[0] === at[1]) {
          if (key !== "a") pending.current = next(now);
          return;
        }
        const runs = fromDom(el);
        const changed = mergeRuns([...cut(runs, 0, at[0]), ...cut(runs, ...at).map((r) => ({ ...r, marks: next(r.marks) })), ...cut(runs, at[1])]);
        draw(changed, at);
        store(changed);
      },
      clear: () => {
        const at = readSelection(el);
        if (!at) return;
        const runs = fromDom(el);
        const changed = mergeRuns([...cut(runs, 0, at[0]), ...cut(runs, ...at).map((r) => ({ ...r, marks: {} })), ...cut(runs, at[1])]);
        draw(changed, at);
        store(changed);
      },
    });
    // React's own beforeinput event does not say what kind of input it is.
    const onBefore = (e: InputEvent) => {
      if (e.isComposing) return;
      if (e.inputType === "insertText" && pending.current && e.data) {
        e.preventDefault();
        const at = readSelection(el);
        if (at) replace(...at, [{ text: e.data, marks: pending.current }]);
        pending.current = null;
      } else if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") {
        e.preventDefault();
        const at = readSelection(el);
        if (at) replace(...at, [{ text: "\n", marks: {} }]);
      } else if (e.inputType.startsWith("format") || e.inputType.startsWith("history")) e.preventDefault();
    };
    el.addEventListener("beforeinput", onBefore);
    return () => el.removeEventListener("beforeinput", onBefore);
  });

  return (
    <div
      ref={box}
      id={props.id}
      className={cx(styles.rich, props.className)}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={props.label}
      data-rich
      data-placeholder={props.placeholder}
      data-empty={first.current ? undefined : ""}
      data-optional={props.optional && !first.current ? "" : undefined}
      dangerouslySetInnerHTML={{ __html: first.current }}
      onInput={() => store(fromDom(box.current!))}
      onFocus={props.onFocus}
      onBlur={() => (pending.current = null)}
      onClick={(e) => {
        if ((e.target as Element).closest("a")) e.preventDefault();
      }}
      onKeyDown={(e) => {
        props.onKeyDown?.(e);
        if (e.defaultPrevented || e.nativeEvent.isComposing) return;
        if (e.key === "Escape") e.currentTarget.blur();
        const key = shortcut(e);
        if (!key) return;
        e.preventDefault();
        e.stopPropagation();
        if (key === "a") dispatchEvent(new Event("rich-link"));
        else boxes.get(box.current!)!.toggle(key);
        dispatchEvent(new Event("rich-refresh"));
      }}
      onPaste={(e) => {
        props.onPaste?.(e);
        if (e.defaultPrevented) return;
        e.preventDefault();
        const at = readSelection(box.current!);
        if (at) replace(...at, clipboardRuns(e.clipboardData));
      }}
    />
  );
}

/** What was copied, with its formatting when it came from another app. */
export function clipboardRuns(data: DataTransfer): Run[] {
  const html = data.getData("text/html");
  if (html) {
    const runs = fromDom(new DOMParser().parseFromString(html.replace(/>\s*\n\s*</g, "><"), "text/html").body);
    while (runs.length && !runs[0].text.trim()) runs.shift();
    while (runs.length && !runs.at(-1)!.text.trim()) runs.pop();
    if (runs.length) return runs;
  }
  return parseRich(fromMarkdown(data.getData("text/plain").replace(/\r/g, "")));
}

/** The marks other apps use for italics and strikethrough. */
export const fromMarkdown = (text: string) =>
  text.replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]+?)\*(?![\w*])/gm, "$1<i>$2</i>").replace(/~~(?=\S)(.+?)~~/g, "<s>$1</s>").replace(/==(?=\S)(.+?)==/g, "<mark>$1</mark>");

/** The text before and after the cursor, to split a paragraph in two. */
export function splitAtCursor(el: HTMLElement): [string, string] {
  const at = readSelection(el) ?? [0, 0];
  const runs = fromDom(el);
  return [writeRich(cut(runs, 0, at[0])), writeRich(cut(runs, at[1]))];
}
export const cursorAtStart = (el: HTMLElement) => {
  const at = readSelection(el);
  return at?.[0] === 0 && at[1] === 0;
};
export const cursorToEnd = (el: HTMLElement) => {
  el.focus();
  if (el.isContentEditable) writeSelection(el, lengthOf(fromDom(el)));
};
export const htmlToRich = (root: Node) => writeRich(fromDom(root));

function shortcut(e: KeyboardEvent): MarkKey | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null;
  const key = e.key.toLowerCase();
  if (e.shiftKey) return ({ x: "s", h: "mark" } as Record<string, MarkKey>)[key] ?? null;
  return ({ b: "b", i: "i", u: "u", e: "code", k: getSelection()?.isCollapsed ? undefined : "a" } as Record<string, MarkKey | undefined>)[key] ?? null;
}

/* The bar over selected text */

const mac = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform);
const keys = (s: string) => (mac ? s.replace("Shift+", "⇧").replace("Mod+", "⌘") : s.replace("Mod", "Ctrl"));
const BUTTONS: [MarkKey, string, IconName, string?][] = [
  ["b", "Bold", "bold", "Mod+B"],
  ["i", "Italic", "italic", "Mod+I"],
  ["u", "Underline", "underline", "Mod+U"],
  ["s", "Strikethrough", "strike", "Mod+Shift+X"],
  ["mark", "Highlight", "marker", "Mod+Shift+H"],
];
const MORE: [MarkKey, string, IconName, string?][] = [
  ["code", "Code", "code", "Mod+E"],
  ["sup", "Raised", "sup"],
  ["sub", "Lowered", "sub"],
];

export function FormatBar() {
  const [at, setAt] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [mode, setMode] = useState<"" | "link" | "color">("");
  const [url, setUrl] = useState("");
  const target = useRef<HTMLElement | null>(null);
  const saved = useRef<[number, number]>([0, 0]);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const read = () => {
      if (bar.current?.contains(document.activeElement)) return;
      const s = getSelection();
      const el = s?.anchorNode && (s.anchorNode instanceof Element ? s.anchorNode : s.anchorNode.parentElement)?.closest<HTMLElement>("[data-rich]");
      const box = !el || s.isCollapsed ? null : s.getRangeAt(0).getBoundingClientRect();
      if (!el || !box?.width || !el.contains(s!.focusNode)) {
        setAt(null);
        setMode("");
        return;
      }
      target.current = el;
      saved.current = readSelection(el) ?? [0, 0];
      setMarks(boxes.get(el)?.marks() ?? {});
      const below = box.top < 120 || matchMedia("(pointer: coarse)").matches;
      setAt({ x: box.left + box.width / 2, y: below ? box.bottom + 10 : box.top - 10, below });
    };
    const link = () => {
      read();
      const now = target.current && boxes.get(target.current)?.marks();
      setUrl(now?.a ?? "");
      setMode("link");
    };
    document.addEventListener("selectionchange", read);
    addEventListener("scroll", read, true);
    addEventListener("resize", read);
    addEventListener("rich-refresh", read);
    addEventListener("rich-link", link);
    return () => {
      document.removeEventListener("selectionchange", read);
      removeEventListener("scroll", read, true);
      removeEventListener("resize", read);
      removeEventListener("rich-refresh", read);
      removeEventListener("rich-link", link);
    };
  }, []);

  // Keeps the bar on the screen, however wide it is.
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!at || !bar.current) return;
    const half = bar.current.offsetWidth / 2;
    setShift(Math.max(8 + half - at.x, 0) + Math.min(innerWidth - 8 - half - at.x, 0));
  }, [at, mode]);

  if (!at) return null;
  const act = (run: (api: Api) => void) => {
    const el = target.current;
    const api = el && boxes.get(el);
    if (!el || !api) return;
    el.focus({ preventScroll: true });
    writeSelection(el, ...saved.current);
    run(api);
    setMarks(api.marks());
  };
  const button = ([key, name, icon, note]: [MarkKey, string, IconName, string?]) => (
    <button
      key={key}
      type="button"
      className={styles.iconButton}
      aria-label={name}
      aria-pressed={Boolean(marks[key])}
      data-tip={note ? `${name}  ${keys(note)}` : name}
      onClick={() => act((a) => a.toggle(key))}
    >
      <Icon name={icon} />
    </button>
  );
  const setLink = () => {
    const clean = cleanUrl(url);
    if (url.trim() && !clean) return;
    act((a) => a.toggle("a", clean));
    setMode("");
  };

  return createPortal(
    <div
      ref={bar}
      className={styles.format}
      data-below={at.below || undefined}
      role="toolbar"
      aria-label="Text formatting"
      style={{ left: at.x + shift, top: at.y }}
      onPointerDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); // keeps the text selected
      }}
    >
      {mode === "link" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setLink();
          }}
        >
          <input
            autoFocus
            value={url}
            aria-label="Link address"
            placeholder="Paste a link"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              setMode("");
              act(() => {});
            }}
          />
          <button className={styles.iconButton} aria-label="Add the link" disabled={Boolean(url.trim()) && !cleanUrl(url)}>
            <Icon name="check" />
          </button>
          {marks.a && (
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Remove the link"
              onClick={() => {
                act((a) => a.toggle("a", ""));
                setMode("");
              }}
            >
              <Icon name="trash" />
            </button>
          )}
        </form>
      ) : mode === "color" ? (
        <>
          <button type="button" className={styles.iconButton} aria-label="Back" onClick={() => setMode("")}>
            <Icon name="back" />
          </button>
          {["", ...COLORS.slice(1).map((c) => c.value)].map((c) => (
            <button
              key={c}
              type="button"
              className={cx(styles.swatch, !c && styles.noColor)}
              style={c ? { background: c } : undefined}
              aria-label={COLORS.find((x) => x.value === c)?.name ?? "No color"}
              aria-pressed={(marks.c ?? "") === c}
              onClick={() => act((a) => a.toggle("c", c))}
            />
          ))}
          <label className={cx(styles.swatch, styles.anyColor)}>
            <input type="color" aria-label="Any color" value={marks.c ?? "#1c4f9c"} onChange={(e) => act((a) => a.toggle("c", e.target.value))} />
          </label>
        </>
      ) : (
        <>
          {BUTTONS.map(button)}
          <button type="button" className={styles.iconButton} aria-label="Text color" data-tip="Color" aria-pressed={Boolean(marks.c)} onClick={() => setMode("color")}>
            <Icon name="color" />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Link"
            data-tip={`Link  ${keys("Mod+K")}`}
            aria-pressed={Boolean(marks.a)}
            onClick={() => {
              setUrl(marks.a ?? "");
              setMode("link");
            }}
          >
            <Icon name="link" />
          </button>
          <hr />
          {MORE.map(button)}
          <button type="button" className={styles.iconButton} aria-label="Remove formatting" data-tip="Remove formatting" onClick={() => act((a) => a.clear())}>
            <Icon name="clear" />
          </button>
        </>
      )}
    </div>,
    document.body,
  );
}
