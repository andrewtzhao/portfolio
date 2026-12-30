import type { ReactNode } from "react";
import { galleryRows, type GalleryLook, type GalleryPhoto } from "@/lib/blocks";
import { PhotoDeck } from "./photo-deck";
import styles from "./site.module.css";

/** Several photos in one block. `tools` puts the editor's own buttons on each one. */
export function Gallery({ look, photos, title, tools }: { look: GalleryLook; photos: GalleryPhoto[]; title: string; tools?: (photo: GalleryPhoto, i: number) => ReactNode }) {
  if (look === "slides") return <PhotoDeck photos={photos} title={title || "Photos"} tools={tools} />;
  const tile = (photo: GalleryPhoto, i: number, style?: React.CSSProperties) => (
    <div key={photo.src} className={styles.galleryPhoto} style={style}>
      <img src={photo.src} width={photo.width} height={photo.height} alt={title ? `${title}, ${i + 1}` : `Photo ${i + 1}`} loading="lazy" draggable={false} />
      {tools?.(photo, i)}
    </div>
  );
  if (look === "grid")
    return (
      <div className={styles.galleryGrid} data-part="gallery" data-columns={photos.length === 2 || photos.length === 4 ? 2 : 3}>
        {photos.map((p, i) => tile(p, i))}
      </div>
    );
  return (
    <div className={styles.collage} data-part="gallery">
      {galleryRows(photos).map((row) => (
        <div key={row[0].src}>
          {row.map((p) => tile(p, photos.indexOf(p), { flex: `${p.width / p.height} 1 0`, aspectRatio: p.width / p.height }))}
        </div>
      ))}
    </div>
  );
}
