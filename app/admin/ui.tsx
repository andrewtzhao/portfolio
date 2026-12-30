"use client";

import { createPortal } from "react-dom";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { BlockType } from "@/lib/blocks";
import styles from "./admin.module.css";

export const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/* Shared by everything on the page being edited. */

type Ui = {
  /** The one settings panel that is open, such as "links-0". */
  panel: string;
  setPanel: (id: string) => void;
  /** Focuses the first usable element after the next render. */
  focus: (...ids: string[]) => void;
  onBusy: (busy: boolean) => void;
  undo: () => void;
  redo: () => void;
  /** Adds to the write-up of the open project. */
  writer: { current: ((type: BlockType, text?: string) => void) | null };
};

const UiContext = createContext<Ui | null>(null);
export const UiProvider = UiContext.Provider;
export function useUi(): Ui {
  const ui = useContext(UiContext);
  if (!ui) throw new Error("UiProvider is missing");
  return ui;
}

/* Icons */

const PATHS = {
  grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  back: "M15 5l-7 7 7 7",
  forward: "M9 5l7 7-7 7",
  toUp: "M12 19V5M6 11l6-6 6 6",
  toDown: "M12 5v14M6 13l6 6 6-6",
  toLeft: "M19 12H5M11 6l-6 6 6 6",
  toRight: "M5 12h14M13 6l6 6-6 6",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  plus: "M12 5v14M5 12h14",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
  columns: "M4 5h7v14H4zM13 5h7v14h-7z",
  gallery: "M4 4h9v7H4zM16 4h4v7h-4zM4 14h4v6H4zM11 14h9v6h-9z",
  photo: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
  redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9",
  quote: "M10 7H5v6h5zM10 13c0 2.5-1.5 4-4 4.5M19 7h-5v6h5zM19 13c0 2.5-1.5 4-4 4.5",
  table: "M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14",
  video: "M3 6h18v12H3zM10 9.5v5l4.5-2.5z",
  live: "M13 3L5 14h6l-1 7 8-11h-6z",
  bug: "M8 10a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM12 11v8M8 13H4M20 13h-4M8.500 8.500L6 6M15.500 8.500L18 6M8.500 17L6 19.500M15.500 17l2.500 2.500",
  crop: "M6 2v16h16M2 6h16v16",
  swap: "M7 7h13M16 3l4 4-4 4M17 17H4M8 13l-4 4 4 4",
  size: "M4 6v12M20 6v12M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3",
  school: "M2 9l10-5 10 5-10 5zM6 11v5c3.5 2.7 8.5 2.7 12 0v-5M22 9v6",
  skills: "M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17l3 3 5.3-5.3a4 4 0 0 0 5.2-5.2L15 12l-3-3z",
  award: "M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 13l-1.5 8 4.5-2.5 4.5 2.5L15 13",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  jump: "M5 12h14M13 6l6 6-6 6",
  close: "M6 6l12 12M18 6L6 18",
  style: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  view: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  leave: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
  file: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5",
  find: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M4 11h14M11 4c-4 4-4 10 0 14M11 4c4 4 4 10 0 14",
  wait: "M12 3a9 9 0 1 0 9 9",
  color: "M12 3s7 7 7 11.5a7 7 0 0 1-14 0C5 10 12 3 12 3z",
  text: "M5 6V4h14v2M12 4v16M9 20h6",
  heading: "M6 4v16M18 4v16M6 12h12",
  paragraph: "M4 6h16M4 10h16M4 14h16M4 18h9",
  bullet: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  outline: "M4 5h8M7 10h13M7 15h13M4 20h8",
  header: "M4 4h16v16H4zM4 10h16",
  work: "M4 8h16v12H4zM9 8V4h6v4M4 13h16",
  page: "M6 3h12v18H6zM10 7h4M10 11h4",
  none: "M6 12h12",
  zoom: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
  lift: "M12 15V4M7 9l5-5 5 5M5 20h14",
  hidden: "M4 4l16 16M10 6.3A9 9 0 0 1 12 6c6 0 9 6 9 6a15 15 0 0 1-2.5 3.2M6 8a15 15 0 0 0-3 4s3 6 9 6a9 9 0 0 0 3.5-.7",
  shown: "M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  auto: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18M12 8h7M12 12h9M12 16h7",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3L19 19M19 5l-1.7 1.7M6.7 17.3L5 19",
  bold: "M7 4.5h6a3.5 3.5 0 0 1 0 7H7zM7 11.5h7a4 4 0 0 1 0 8H7z",
  italic: "M10 4h8M6 20h8M14 4l-4 16",
  underline: "M7 4v7a5 5 0 0 0 10 0V4M5 20h14",
  strike: "M4 12h16M17 7.5C16.5 5.5 14.6 4 12 4 9 4 7 5.6 7 8c0 1.700 1 3 3 4M7 16.500c.5 2 2.500 3.500 5 3.500 3 0 5-1.600 5-4",
  marker: "M4 20h16M7 16l-1-4 9-9 5 5-9 9zM12 6l5 5",
  sup: "M4 7l8 11M12 7L4 18M16 5.500c0-1 .8-1.500 1.700-1.500S19.500 4.500 19.500 5.500C19.500 7 16 8 16 10h4",
  sub: "M4 5l8 11M12 5L4 16M16 15.500c0-1 .8-1.500 1.700-1.500s1.800.5 1.800 1.500c0 1.500-3.500 2.500-3.500 4.500h4",
  clear: "M6 5h13M12 5l-2 8M4 4l16 16M9 19h5",
  step: "M10 6h10M10 12h10M10 18h10M4 4.500L5.500 4v4M4 11h2.500L4 14.500h2.500M4 17h2.500v3.500H4",
  note: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  fold: "M8 9l4 4 4-4M4 4h16M4 20h16",
  divider: "M3 12h18M6 6h12M6 18h12",
  math: "M18 5H7l6 7-6 7h11",
  audio: "M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4",
  embed: "M3 5h18v14H3zM3 9h18M9.500 12L8 14l1.500 2M14.500 12l1.500 2-1.500 2",
  button: "M3 8h18v8H3zM8 12h8",
  compare: "M12 3v18M4 6h16v12H4zM8.500 10L7 12l1.500 2M15.500 10l1.500 2-1.500 2",
  numbers: "M4 20V12M10 20V4M16 20v-6M21 20H3",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  search: "M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM20 20l-4.800-4.800",
  phone: "M7 3h10v18H7zM11 18h2",
  tablet: "M5 3h14v18H5zM11 18h2",
  desktop: "M3 4h18v12H3zM9 20h6M12 16v4",
  play: "M7 4.500v15l12-7.500z",
  ai: "M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM19 16v4M17 18h4",
  download: "M12 4v12M7 11l5 5 5-5M4 20h16",
  font: "M4 19l6-15h1l6 15M6.200 14h8.600M17 19h4M19 9v10",
  book: "M5 4h14v16H5zM9 4v16",
  people: "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-3.500 2.500-6 6-6s6 2.500 6 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.800 3 5.500",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
};
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={cx(styles.icon, name === "wait" && styles.spin)} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} strokeWidth={name === "grip" || name === "more" ? 2.4 : 1.6} />
    </svg>
  );
}

export function IconButton({
  icon,
  label,
  ...rest
}: { icon: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={styles.iconButton} aria-label={label} data-tip={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

/** Closes the settings it is in. */
export function DoneButton({ disabled }: { disabled: boolean }) {
  return (
    <button className={cx(styles.iconButton, styles.done)} aria-label="Done" data-tip="Done" disabled={disabled}>
      <Icon name="check" />
    </button>
  );
}

/* Text you edit where it stands. It takes on the look of whatever it sits in. */

export function Edit(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  /** Not on the page while it is empty, until you edit what it belongs to. */
  optional?: boolean;
  max?: number;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
}) {
  const { value, placeholder, multiline } = props;
  return (
    // The hidden copy in ::after sets the size, so the field grows with its text.
    <span className={styles.edit} data-copy={value || placeholder} data-optional={props.optional && !value ? "" : undefined}>
      <textarea
        id={props.id}
        rows={1}
        cols={1}
        aria-label={props.label}
        placeholder={placeholder}
        maxLength={props.max ?? (multiline ? 3000 : 200)}
        value={value}
        onChange={(e) =>
          props.onChange(multiline ? e.target.value : e.target.value.replace(/\s*\n\s*/g, " "))
        }
        onKeyDown={(e) => {
          props.onKeyDown?.(e);
          if (e.defaultPrevented || e.nativeEvent.isComposing) return;
          if (e.key === "Escape" || (e.key === "Enter" && !multiline)) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        onPaste={props.onPaste}
        onFocus={props.onFocus}
      />
    </span>
  );
}

/** A labeled box, for the few things that are not visible on the page itself. */
export function Field(props: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  url?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={props.id}>{props.label}</label>
      <input
        id={props.id}
        value={props.value}
        placeholder={props.placeholder}
        maxLength={props.url ? 1000 : 200}
        {...(props.url && { inputMode: "url", autoCapitalize: "none", autoCorrect: "off", spellCheck: false })}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

/* Uploads */

/** Runs uploads one at a time. `one` returns an error message, or "" if it worked. */
export function useUploads() {
  const { onBusy } = useUi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async <T,>(items: T[], one: (item: T) => Promise<string>) => {
    setBusy(true);
    onBusy(true);
    setError("");
    const errors: string[] = [];
    for (const item of items) {
      const message = await one(item).catch(
        () => "Could not reach the server. Check your connection and try again.",
      );
      if (message) errors.push(item instanceof File ? `${item.name}: ${message}` : message);
    }
    setError(errors.join("\n"));
    setBusy(false);
    onBusy(false);
  };

  return { busy, error, run };
}

export function FileButton(props: {
  id?: string;
  label?: string;
  className?: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onPick: (files: File[]) => void;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        id={props.id}
        className={props.className ?? styles.button}
        aria-label={props.label}
        data-tip={props.label}
        disabled={props.disabled}
        onClick={() => input.current?.click()}
      >
        {props.children}
      </button>
      <input
        ref={input}
        type="file"
        accept={props.accept}
        multiple={props.multiple}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // lets the same file be picked again
          if (files.length) props.onPick(files);
        }}
      />
    </>
  );
}

/** Lets photos be dropped anywhere on an element. */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  return {
    over,
    dropProps: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        const files = [...e.dataTransfer.files];
        if (files.length) onFiles(files);
      },
    },
  };
}

/* Reordering by dragging a handle. The arrow buttons do the same for touch and keyboard. */

export function useReorder(onDrop: (from: string, to: string) => void) {
  const [dragging, setDragging] = useState("");
  const [target, setTarget] = useState("");
  const stop = () => {
    setDragging("");
    setTarget("");
  };
  return {
    itemProps: (id: string) => ({
      "data-dragging": dragging === id || undefined,
      "data-target": (target === id && dragging !== id) || undefined,
      onDragOver: (e: DragEvent) => {
        if (!dragging) return;
        e.preventDefault();
        setTarget(id);
      },
      onDrop: (e: DragEvent) => {
        if (!dragging) return;
        e.preventDefault();
        if (dragging !== id) onDrop(dragging, id);
        stop();
      },
    }),
    handleProps: (id: string) => ({
      draggable: true,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", "");
        const item = e.currentTarget.closest("[data-item]");
        if (item) e.dataTransfer.setDragImage(item, 20, 20);
        setDragging(id);
      },
      onDragEnd: stop,
    }),
  };
}

/** Moves the entry `key` matches to where `to` is now. */
export function moveTo<T>(list: T[], key: (item: T) => string, from: string, to: string): T[] {
  const a = list.findIndex((x) => key(x) === from);
  const b = list.findIndex((x) => key(x) === to);
  if (a < 0 || b < 0 || a === b) return list;
  const next = [...list];
  next.splice(b, 0, ...next.splice(a, 1));
  return next;
}

/** Puts a page's own tools in the top bar, so they need no row of their own. */
export function InBar({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("bar-slot")), []);
  return slot && createPortal(children, slot);
}
