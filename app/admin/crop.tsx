"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { cx, Icon, IconButton, useUploads } from "./ui";
import { uploadPhoto } from "./upload";

/** Parts of the whole photo, from 0 to 1. */
type Box = { x: number; y: number; w: number; h: number };

const ALL: Box = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.05;
const SHAPES: [name: string, ratio: number][] = [["Free", 0], ["2:1", 2], ["3:2", 1.5], ["1:1", 1], ["4:5", 0.8]];
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const isAll = (b: Box) => b.w > 0.995 && b.h > 0.995;

/** A GIF would stop moving, and a video only has a picture until it plays. */
export const canCrop = (image: SiteImage) => !image.video && !/\.gif($|\?)/i.test(image.src);

/** The box after dragging one of its handles. `k` is its height for each bit of width, or 0 for any shape. */
function pull(from: Box, handle: string, dx: number, dy: number, k: number): Box {
  if (handle === "move") return { ...from, x: clamp(from.x + dx, 0, 1 - from.w), y: clamp(from.y + dy, 0, 1 - from.h) };
  let [left, top, right, bottom] = [from.x, from.y, from.x + from.w, from.y + from.h];
  const [west, north] = [handle.includes("w"), handle.includes("n")];
  if (west) left = clamp(left + dx, 0, right - MIN);
  if (handle.includes("e")) right = clamp(right + dx, left + MIN, 1);
  if (north) top = clamp(top + dy, 0, bottom - MIN);
  if (handle.includes("s")) bottom = clamp(bottom + dy, top + MIN, 1);
  if (!k) return { x: left, y: top, w: right - left, h: bottom - top };
  // The opposite corner stays where it is.
  const w = Math.min(Math.max(right - left, (bottom - top) / k), west ? right : 1 - left, (north ? bottom : 1 - top) / k);
  return { x: west ? right - w : left, y: north ? bottom - w * k : top, w, h: w * k };
}

/** The biggest box of one shape, around the middle of the old one. */
function fit(old: Box, k: number): Box {
  const w = Math.min(1, 1 / k);
  const h = w * k;
  return { w, h, x: clamp(old.x + old.w / 2 - w / 2, 0, 1 - w), y: clamp(old.y + old.h / 2 - h / 2, 0, 1 - h) };
}

/** Cuts a photo in a window of its own. The whole photo is kept, so it can be cut again. */
export function Cropper({ image, square, onDone, onClose }: { image: SiteImage; square?: boolean; onDone: (cut: Pick<SiteImage, "src" | "width" | "height" | "from">) => void; onClose: () => void }) {
  const whole = image.from ?? image;
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: string; x: number; y: number; box: Box } | null>(null);
  const { busy, error, run } = useUploads();
  const kOf = (ratio: number) => (ratio ? whole.width / whole.height / ratio : 0);
  const [ratio, setRatio] = useState(square ? 1 : 0);
  const [box, setBox] = useState<Box>(() => image.from?.box ?? (square ? fit(ALL, kOf(1)) : ALL));

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  const start = (handle: string) => (e: PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, box };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const { width, height } = stage.current!.getBoundingClientRect();
    setBox(pull(d.box, d.handle, (e.clientX - d.x) / width, (e.clientY - d.y) / height, kOf(ratio)));
  };
  const stop = () => void (drag.current = null);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
    if (!step) return;
    e.preventDefault();
    const k = kOf(ratio);
    // With a fixed shape, either direction changes both sides.
    setBox(e.shiftKey ? pull(box, "se", step[0] || (k ? step[1] : 0), k ? (step[0] || step[1]) * k : step[1], k) : pull(box, "move", step[0], step[1], 0));
  };

  const save = () => {
    const { src, width, height } = whole;
    if (isAll(box)) {
      onDone({ src, width, height, from: undefined });
      return onClose();
    }
    run([box], async () => {
      const file = await cut(src, box).catch(() => null);
      if (!file) return "Could not open this photo. Try again.";
      const sent = await uploadPhoto(file);
      if (!sent.ok) return sent.error;
      onDone({ src: sent.src, width: sent.width, height: sent.height, from: { src, width, height, box } });
      onClose();
      return "";
    });
  };

  const percent = (n: number) => `${n * 100}%`;
  return createPortal(
    <dialog
      ref={dialog}
      className={styles.cropper}
      aria-label="Crop"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div ref={stage} className={styles.cropStage}>
        <img src={whole.src} alt="" width={whole.width} height={whole.height} draggable={false} />
        <div
          className={styles.cropBox}
          tabIndex={0}
          role="group"
          aria-label="Part to keep. Arrow keys move it, and Shift with the arrow keys changes its size."
          style={{ left: percent(box.x), top: percent(box.y), width: percent(box.w), height: percent(box.h) }}
          onPointerDown={start("move")}
          onPointerMove={onPointerMove}
          onPointerUp={stop}
          onPointerCancel={stop}
          onKeyDown={onKeyDown}
        >
          {HANDLES.filter((h) => !ratio || h.length === 2).map((h) => (
            <i key={h} data-at={h} onPointerDown={start(h)} />
          ))}
        </div>
      </div>
      <p className={styles.error} role="alert">
        {error}
      </p>
      <div className={styles.cropBar}>
        {!square && (
          <div className={styles.scope} role="group" aria-label="Shape">
            {SHAPES.map(([name, r]) => (
              <button
                key={name}
                type="button"
                aria-pressed={ratio === r}
                onClick={() => {
                  setRatio(r);
                  if (r) setBox(fit(box, kOf(r)));
                }}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <IconButton
          icon="undo"
          label="Whole photo"
          disabled={busy || isAll(box)}
          onClick={() => {
            setRatio(square ? 1 : 0);
            setBox(ALL);
          }}
        />
        <span />
        <button type="button" className={cx(styles.button)} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={styles.primary} disabled={busy} onClick={save}>
          {busy && <Icon name="wait" />}
          Done
        </button>
      </div>
    </dialog>,
    document.body,
  );
}

async function cut(src: string, box: Box): Promise<File> {
  // Fetched first, so the browser lets the picture be read back.
  const url = URL.createObjectURL(await (await fetch(src)).blob());
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(box.w * w));
    canvas.height = Math.max(1, Math.round(box.h * h));
    canvas.getContext("2d")!.drawImage(img, box.x * w, box.y * h, box.w * w, box.h * h, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("No picture");
    return new File([blob], "crop.png", { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The corner that changes a photo's width. Sizes are parts of the space it sits in, smallest first.
 * `onLive` gets the size while it is dragged, and null once that is over.
 */
export function PullCorner({ name, size, sizes, onLive, onSize }: { name: string; size: number; sizes: number[]; onLive: (size: number | null) => void; onSize: (size: number) => void }) {
  const from = useRef<{ x: number; width: number; space: number; now: number } | null>(null);
  const near = (n: number) => sizes.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
  const stop = (keep: boolean) => {
    const d = from.current;
    from.current = null;
    if (!d) return;
    onLive(null);
    if (keep && d.now !== near(size)) onSize(d.now);
  };
  return (
    <button
      type="button"
      className={styles.resize}
      data-pull
      aria-label={`Width of ${name}, ${Math.round(size * 100)}%. Use the arrow keys.`}
      title="Drag to resize"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
        const figure = e.currentTarget.closest<HTMLElement>("figure, [data-sized]")!;
        from.current = { x: e.clientX, width: figure.offsetWidth, space: figure.parentElement!.clientWidth, now: near(size) };
      }}
      onPointerMove={(e) => {
        const d = from.current;
        if (!d) return;
        d.now = near((d.width + e.clientX - d.x) / d.space);
        onLive(d.now);
      }}
      onPointerUp={() => stop(true)}
      onPointerCancel={() => stop(false)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const next = sizes[sizes.indexOf(near(size)) + step];
        if (next) onSize(next);
      }}
    />
  );
}
