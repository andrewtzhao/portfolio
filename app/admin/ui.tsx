"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { uploadFile } from "./actions";
import styles from "./admin.module.css";
import { shrink } from "./shrink";

export const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/* Shared by everything on the page being edited. */

type Ui = {
  /** The one settings panel that is open, such as "links-0". */
  panel: string;
  setPanel: (id: string) => void;
  /** Focuses the first usable element after the next render. */
  focus: (...ids: string[]) => void;
  onBusy: (busy: boolean) => void;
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
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  plus: "M12 5v14M5 12h14",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
  photo: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  close: "M6 6l12 12M18 6L6 18",
  style: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} strokeWidth={name === "grip" ? 2.6 : 1.8} />
    </svg>
  );
}

export function IconButton({
  icon,
  label,
  ...rest
}: { icon: keyof typeof PATHS; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={styles.iconButton} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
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
  max?: number;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
}) {
  const { value, placeholder, multiline } = props;
  return (
    // The hidden copy in ::after sets the size, so the field grows with its text.
    <span className={styles.edit} data-copy={value || placeholder}>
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

export async function uploadPhoto(file: File, maxSide = 1600) {
  const photo = await shrink(file, maxSide).catch(() => null);
  if (!photo)
    return {
      ok: false as const,
      error: "This browser can't open it. If it's an iPhone HEIC photo, export it as a JPEG first.",
    };
  const form = new FormData();
  form.set("file", photo.blob, "photo");
  const result = await uploadFile(form);
  if (!result.ok) return result;
  return { ok: true as const, src: result.src, width: photo.width, height: photo.height };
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
        title={props.label}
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
        const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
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
