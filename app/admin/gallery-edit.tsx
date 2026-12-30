"use client";

import { useState } from "react";
import { Gallery } from "@/app/gallery";
import site from "@/app/site.module.css";
import { readGallery, writeGallery, type GalleryLook, type GalleryPhoto } from "@/lib/blocks";
import styles from "./admin.module.css";
import { canCrop, Cropper } from "./crop";
import { MenuButton } from "./menu";
import { RichEdit } from "./rich-edit";
import { FileButton, Icon, moveTo, useReorder, useUploads, type IconName } from "./ui";
import { ACCEPT, uploadPhoto } from "./upload";

const LOOKS: [GalleryLook, string, IconName][] = [["collage", "Collage", "gallery"], ["grid", "Grid", "table"], ["slides", "Slideshow", "video"]];
const src = (p: GalleryPhoto) => p.src;

/** Several photos in one block, drawn the way visitors see them. */
export function EditGallery({ id, text, onText }: { id: string; text: string; onText: (text: string) => void }) {
  const { look, photos, caption } = readGallery(text);
  const { busy, error, run } = useUploads();
  const [cropping, setCropping] = useState<GalleryPhoto | null>(null);
  const save = (next: GalleryPhoto[], as = look) => onText(writeGallery(as, next, caption));
  const { itemProps, handleProps } = useReorder((from, to) => save(moveTo(photos, src, from, to)));

  const add = async (files: File[]) => {
    const added: GalleryPhoto[] = [];
    await run(files, async (file) => {
      const sent = await uploadPhoto(file);
      if (!sent.ok) return sent.error;
      added.push({ src: sent.src, width: sent.width, height: sent.height });
      return "";
    });
    if (added.length) save([...photos, ...added]);
  };

  const button = (empty: boolean) => (
    <FileButton id={empty ? id : `${id}-add`} className={empty ? undefined : styles.away} accept={ACCEPT.photo} multiple disabled={busy} onPick={(files) => void add(files)}>
      <Icon name={busy ? "wait" : "upload"} />
      Choose photos
    </FileButton>
  );
  const problem = (
    <p className={styles.error} role="alert">
      {error}
    </p>
  );

  if (!photos.length)
    return (
      <div className={styles.mediaEmpty}>
        <Icon name="gallery" />
        {button(true)}
        {problem}
      </div>
    );

  return (
    <div className={styles.media} id={id} tabIndex={-1}>
      <div className={site.inline}>
        <Gallery
          look={look}
          photos={photos}
          title=""
          tools={(photo, i) => (
            <div data-item {...itemProps(photo.src)} className={styles.galleryTools}>
              <div className={styles.tools}>
                {photos.length > 1 && look !== "slides" && (
                  <span className={styles.grip} title="Drag to move" {...handleProps(photo.src)}>
                    <Icon name="grip" />
                  </span>
                )}
                <MenuButton
                  label={`Options for photo ${i + 1}`}
                  icon="more"
                  items={() => [
                    { name: "Add photos", icon: "plus", run: () => document.getElementById(`${id}-add`)?.click() },
                    ...(canCrop({ ...photo, caption: "" }) ? [{ name: "Crop", icon: "crop" as const, run: () => setCropping(photo) }] : []),
                    { name: "Move earlier", icon: "toLeft", disabled: i === 0, run: () => save(moveTo(photos, src, photo.src, photos[i - 1].src)) },
                    { name: "Move later", icon: "toRight", disabled: i === photos.length - 1, run: () => save(moveTo(photos, src, photo.src, photos[i + 1].src)) },
                    ...LOOKS.map(([value, name, icon]) => ({ name, icon, group: "Layout", checked: look === value, run: () => save(photos, value) })),
                    { name: "Remove this photo", icon: "trash", group: "This", danger: true, run: () => save(photos.filter((p) => p.src !== photo.src)) },
                  ]}
                />
              </div>
            </div>
          )}
        />
      </div>
      {cropping && (
        <Cropper
          image={{ ...cropping, caption: "" }}
          onDone={(cut) => save(photos.map((p) => (p.src === cropping.src ? { src: cut.src, width: cut.width, height: cut.height } : p)))}
          onClose={() => setCropping(null)}
        />
      )}
      {button(false)}
      {busy && (
        <div className={styles.uploading} role="status">
          <Icon name="wait" />
          Uploading
        </div>
      )}
      {problem}
      <div className={styles.mediaCaption}>
        <RichEdit id={`${id}-caption`} label="Caption" placeholder="Caption" value={caption} onChange={(c) => onText(writeGallery(look, photos, c))} />
      </div>
    </div>
  );
}
