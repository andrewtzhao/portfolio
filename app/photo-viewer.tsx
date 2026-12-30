"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./site.module.css";
import { ViewIcon } from "./view-icon";

const PHOTOS = "[data-part=project-cover] img, [data-part=photos] img, [data-part=writing] figure > img, [data-part=gallery] img";
type Photo = { src: string; caption: string };

/** Opens a project's photos full screen when you click one. */
export function PhotoViewer() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const page = dialog.current!.closest("[data-part=page]") ?? document.body;
    const all = () => [...page.querySelectorAll<HTMLImageElement>(PHOTOS)];
    all().forEach((img) => {
      img.tabIndex = 0;
      img.setAttribute("role", "button");
    });
    const open = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Enter" && e.key !== " ") return;
      const list = all();
      const i = list.indexOf(e.target as HTMLImageElement);
      if (i < 0) return;
      e.preventDefault();
      setPhotos(list.map((img) => ({ src: img.currentSrc || img.src, caption: img.closest("figure")?.querySelector("figcaption")?.textContent ?? "" })));
      setAt(i);
      dialog.current?.showModal();
    };
    page.addEventListener("click", open);
    page.addEventListener("keydown", open);
    return () => {
      page.removeEventListener("click", open);
      page.removeEventListener("keydown", open);
    };
  }, []);

  const now = photos[at];
  const step = (n: number) => setAt((i) => (i + n + photos.length) % photos.length);
  return (
    <dialog
      ref={dialog}
      className={styles.viewer}
      aria-label="Photo"
      tabIndex={-1}
      autoFocus
      onClick={(e) => {
        if (!(e.target as Element).closest("button")) dialog.current?.close();
      }}
      onKeyDown={(e) => {
        if (photos.length > 1 && e.key === "ArrowLeft") step(-1);
        if (photos.length > 1 && e.key === "ArrowRight") step(1);
      }}
    >
      {now && <img src={now.src} alt={now.caption} />}
      {now?.caption && <p>{now.caption}</p>}
      <button type="button" className={`${styles.viewButton} ${styles.viewClose}`} aria-label="Close" onClick={() => dialog.current?.close()}>
        <ViewIcon name="close" />
      </button>
      {photos.length > 1 && (
        <>
          <button type="button" className={`${styles.viewButton} ${styles.viewLeft}`} aria-label="Previous photo" onClick={() => step(-1)}>
            <ViewIcon name="left" />
          </button>
          <button type="button" className={`${styles.viewButton} ${styles.viewRight}`} aria-label="Next photo" onClick={() => step(1)}>
            <ViewIcon name="right" />
          </button>
        </>
      )}
    </dialog>
  );
}
