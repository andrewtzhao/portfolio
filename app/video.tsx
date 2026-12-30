"use client";

import { useEffect, useRef } from "react";
import { newTab } from "@/lib/new-tab";
import { cleanUrl } from "@/lib/clean";
import { isVideoFile, playerUrl } from "@/lib/embed";
import styles from "./site.module.css";

/** An uploaded video, or a YouTube or Vimeo player. */
export function Video({ src, title, poster, loop }: { src: string; title?: string; poster?: string; loop?: boolean }) {
  const player = playerUrl(src);
  if (player)
    return (
      <iframe
        className={styles.video}
        src={player}
        title={title || "Video"}
        loading="lazy"
        allow="fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  if (!isVideoFile(src)) return <a href={cleanUrl(src)} {...newTab(src)}>{title || src}</a>;
  return loop ? <Clip src={src} poster={poster} when="visible" /> : <video className={styles.clip} src={src} poster={poster} controls playsInline preload="metadata" />;
}

/** A silent video that plays by itself while it is on screen, or while the mouse is on its project. */
export function Clip({ src, poster, when }: { src: string; poster?: string; when: "visible" | "hover" }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const play = () => void el.play().catch(() => {});
    if (when === "visible" || matchMedia("(hover: none)").matches) {
      const watch = new IntersectionObserver(([e]) => (e.isIntersecting ? play() : el.pause()), { threshold: 0.4 });
      watch.observe(el);
      return () => watch.disconnect();
    }
    const area = el.closest("[data-part=project]") ?? el;
    const stop = () => {
      el.pause();
      el.load(); // back to the picture
    };
    area.addEventListener("pointerenter", play);
    area.addEventListener("pointerleave", stop);
    return () => {
      area.removeEventListener("pointerenter", play);
      area.removeEventListener("pointerleave", stop);
    };
  }, [src, when]);
  return <video ref={video} className={styles.clip} src={src} poster={poster} muted loop playsInline preload={poster ? "none" : "metadata"} />;
}
