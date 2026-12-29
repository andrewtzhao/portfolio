"use client";

import { useEffect, useRef, useState } from "react";
import type { SiteModel } from "@/lib/types";
import type { Angle, Look, ModelScene } from "./model-scene";
import styles from "./site.module.css";
import { ViewIcon } from "./view-icon";

const LOOKS: Look[] = ["drawing", "solid", "xray"];
const VIEWS: Angle[] = ["3D", "Front", "Side", "Top"];
const LOOK_NAMES = { drawing: "Drawing", solid: "Solid", xray: "X-ray" };

const show = (n: number) => String(+n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2));

/** A 3D model to turn, take apart and measure. The 3D code only loads on pages that have one. */
export function ModelViewer(props: {
  src: string;
  unit: SiteModel["unit"];
  title: string;
  look: Look;
  sizes: boolean;
  spin: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const scene = useRef<ModelScene | null>(null);
  const draw = useRef(() => {}); // asks for one more frame
  const [values, setValues] = useState<number[]>([]);
  const [parts, setParts] = useState(1);
  const [failed, setFailed] = useState(false);
  const [look, setLook] = useState(props.look);
  const [sizes, setSizes] = useState(props.sizes);
  const [apart, setApart] = useState(0);
  const [full, setFull] = useState(false);
  const [turning, setTurning] = useState(false);

  useEffect(() => setLook(props.look), [props.look]);
  useEffect(() => setSizes(props.sizes), [props.sizes]);

  const { src, spin } = props;
  useEffect(() => {
    const area = box.current!;
    let gone = false;
    let frame = 0;
    let visible = false;
    let last = 0;
    let quiet = 0; // frames since something moved
    const stops: (() => void)[] = [];

    const start = async () => {
      const [{ createScene }, res] = await Promise.all([import("./model-scene"), fetch(src)]);
      if (!res.ok) throw new Error(`Could not load the model (${res.status})`);
      const data = await res.arrayBuffer();
      if (gone) return;
      const css = getComputedStyle(area);
      const dark = getComputedStyle(document.documentElement).colorScheme === "dark" ||
        (css.colorScheme.includes("dark") && css.colorScheme.includes("light") && matchMedia("(prefers-color-scheme: dark)").matches);
      const made = await createScene(canvas.current!, data, { ink: css.color, paper: dark ? "#3a3f42" : "#ffffff", look: props.look });
      if (gone) return made.dispose();
      scene.current = made;
      made.controls.autoRotate = spin && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      made.controls.addEventListener("start", () => {
        made.controls.autoRotate = false;
        setTurning(true);
      });
      made.controls.addEventListener("end", () => setTurning(false));

      const tick = (now: number) => {
        frame = 0;
        const { clientWidth: w, clientHeight: h } = area;
        made.render(Math.min((now - last) / 1000, 0.05));
        last = now;
        made.labels(w, h).forEach((at, i) => {
          const label = labels.current[i];
          if (label) label.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
        });
        // Stops drawing once nothing moves, to save the battery.
        if (visible && (made.controls.autoRotate || quiet++ < 40)) frame = requestAnimationFrame(tick);
      };
      draw.current = () => {
        quiet = 0;
        if (visible && !frame) frame = requestAnimationFrame(tick);
      };
      made.controls.addEventListener("change", () => (quiet = 0));
      made.controls.addEventListener("start", draw.current);

      const onSize = new ResizeObserver(() => {
        made.resize(area.clientWidth, area.clientHeight);
        draw.current();
      });
      onSize.observe(area);
      stops.push(() => onSize.disconnect(), () => made.dispose());
      setValues(made.values);
      setParts(made.parts);
      visible = true;
      draw.current();
    };

    // Waits until the model is about to be on screen, and rests while it is not.
    let started = false;
    const watch = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !started) {
          started = true;
          start().catch((error) => {
            console.error(error);
            if (!gone) setFailed(true);
          });
        }
        draw.current();
      },
      { rootMargin: "200px" },
    );
    watch.observe(area);

    return () => {
      gone = true;
      watch.disconnect();
      cancelAnimationFrame(frame);
      stops.forEach((stop) => stop());
      scene.current = null;
      draw.current = () => {};
    };
  }, [src, spin]);

  // Full screen moves this same box above the page, so the model does not load twice.
  useEffect(() => {
    const area = box.current;
    if (!full || !area) return;
    const page = document.documentElement;
    const before = page.style.overflow;
    area.popover = "manual";
    area.showPopover();
    area.focus({ preventScroll: true });
    page.style.overflow = "hidden";
    scene.current?.setFull(true);
    draw.current();
    const outside = (e: FocusEvent) => {
      if (!area.contains(e.target as Node)) area.focus({ preventScroll: true });
    };
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("focusin", outside);
      page.style.overflow = before;
      if (area.isConnected) area.hidePopover();
      area.popover = null;
      scene.current?.setFull(false);
      scene.current?.lookFrom("3D", true);
      setApart(0);
      draw.current();
    };
  }, [full]);

  // Your own scripts can turn it: el.dispatchEvent(new CustomEvent("model-set", { detail: { turn, apart } }))
  const figure = useRef<HTMLElement>(null);
  const turned = useRef(0);
  useEffect(() => {
    const el = figure.current;
    const set = (e: Event) => {
      const { turn, apart: open } = (e as CustomEvent<{ turn?: number; apart?: number }>).detail ?? {};
      if (typeof open === "number") setApart(Math.max(0, Math.min(1, open)));
      if (typeof turn === "number" && scene.current) {
        scene.current.controls.autoRotate = false;
        scene.current.turn(turn - turned.current, 0);
        turned.current = turn;
      }
      draw.current();
    };
    el?.addEventListener("model-set", set);
    return () => el?.removeEventListener("model-set", set);
  }, []);

  const ready = values.length > 0;
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    s.setLook(look);
    s.setSizes(sizes && apart === 0);
    s.explode(apart);
    draw.current();
  }, [ready, look, sizes, apart, src]);

  if (failed) return <p className={styles.modelNote}>The 3D model could not load in this browser.</p>;
  return (
    <figure ref={figure} className={styles.model} data-ready={ready || undefined} data-part="model">
      <div className={styles.modelBox}>
        <div
          ref={box}
          className={styles.modelStage}
          data-full={full || undefined}
          data-turning={turning || undefined}
          tabIndex={0}
          role={full ? "dialog" : "application"}
          aria-modal={full || undefined}
          aria-label={`3D model of ${props.title}. Drag it, or use the arrow keys, to turn it.`}
          onKeyDown={(e) => {
            if (full && e.key === "Escape") return setFull(false);
            if (e.target !== e.currentTarget) return;
            const turn = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
            if (!turn || !scene.current) return;
            e.preventDefault();
            scene.current.controls.autoRotate = false;
            scene.current.turn(turn[0], turn[1]);
            draw.current();
          }}
        >
          <canvas ref={canvas} />
          {sizes && apart === 0 &&
            values.map((v, i) => (
              <span key={i} ref={(el) => void (labels.current[i] = el)} className={styles.modelSize}>
                {show(v)} {props.unit}
              </span>
            ))}
          {ready && (
            <button type="button" className={`${styles.viewButton} ${full ? styles.viewClose : styles.viewOpen}`} aria-label={full ? "Close" : "Full screen"} title={full ? undefined : "Full screen"} onClick={() => setFull(!full)}>
              <ViewIcon name={full ? "close" : "expand"} />
            </button>
          )}
          {full && (
            <div className={styles.modelTools}>
              {parts > 1 && <input type="range" aria-label="Take apart" title="Take apart" min={0} max={1} step={0.01} value={apart} onChange={(e) => setApart(Number(e.target.value))} />}
              <div>
                {VIEWS.map((angle) => (
                  <button
                    key={angle}
                    type="button"
                    onClick={() => {
                      scene.current?.lookFrom(angle);
                      draw.current();
                    }}
                  >
                    {angle}
                  </button>
                ))}
                <button type="button" aria-label="Sizes" title="Sizes" aria-pressed={sizes} onClick={() => setSizes(!sizes)}>
                  <ViewIcon name="sizes" />
                </button>
                <button type="button" aria-label={`Look: ${LOOK_NAMES[look]}`} title={LOOK_NAMES[look]} onClick={() => setLook(LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length])}>
                  <ViewIcon name="look" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </figure>
  );
}
