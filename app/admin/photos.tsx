"use client";

import { useState } from "react";
import { photoClass } from "@/app/parts";
import { Video } from "@/app/video";
import site from "@/app/site.module.css";
import type { SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { canCrop, Cropper, PullCorner } from "./crop";
import { MenuButton, type MenuItem } from "./menu";
import { RichEdit } from "./rich-edit";
import { cx, FileButton, Icon, IconButton, moveTo, useFileDrop, useReorder, useUploads } from "./ui";
import { ACCEPT, linkVideo, uploadMedia } from "./upload";

const src = (image: SiteImage) => image.src;

/** How much of a row each width takes. */
const WIDTHS = { third: 1 / 3, half: 1 / 2, large: 2 / 3, wide: 1 } as const;
const widthOf = (part: number) => (Object.keys(WIDTHS) as (keyof typeof WIDTHS)[]).find((key) => WIDTHS[key] === part);

/** Photos and videos, in the same rows visitors see. */
export function EditPhotos({
  id,
  images,
  cover = true,
  extra,
  onCover,
  onChange,
}: {
  id: string;
  images: SiteImage[];
  /** Whether the first one is the picture on the home page. */
  cover?: boolean;
  /** More options for the first one. */
  extra?: MenuItem[];
  /** When the cover is shown somewhere else, any photo here can take its place. */
  onCover?: (image: SiteImage) => void;
  onChange: (change: (now: SiteImage[]) => SiteImage[]) => void;
}) {
  const { busy, error, run } = useUploads();
  const [percent, setPercent] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [cropping, setCropping] = useState("");
  const [live, setLive] = useState<{ src: string; part: number } | null>(null);

  const add = (files: File[]) => {
    if (busy) return;
    run(files, async (file) => {
      setPercent(0);
      const sent = await uploadMedia(file, setPercent);
      if (!sent.ok) return sent.error;
      onChange((now) => [...now, sent.image]);
      return "";
    });
  };
  const { over, dropProps } = useFileDrop(add);
  const { itemProps, handleProps } = useReorder((from, to) => onChange((now) => moveTo(now, src, from, to)));

  return (
    <div {...dropProps} data-area="gallery" className={cx(styles.dropArea, over && styles.dropOver)}>
      {images.length > 0 && (
        <div className={site.photos}>
          {images.map((image, i) => {
            const key = `${id}-${image.src}`;
            const patch = (change: Partial<SiteImage>) => onChange((now) => now.map((x) => (x.src === image.src ? { ...x, ...change } : x)));
            const to = (other: number) => onChange((now) => moveTo(now, src, image.src, images[other].src));
            const size = (name: string, value: SiteImage["size"]) => ({
              name,
              group: "Width",
              icon: "size" as const,
              checked: image.size === value,
              run: () => patch({ size: value }),
            });
            const shown = live?.src === image.src ? { ...image, size: widthOf(live.part) } : image;
            const part = WIDTHS[image.size ?? (image.height > image.width && images.length > 1 ? "half" : "wide")];
            return (
              <figure key={image.src} data-item data-fields {...itemProps(image.src)} className={cx(photoClass(shown), styles.item)} data-resizing={shown === image ? undefined : ""}>
                <div className={styles.photoFrame}>
                  {image.video ? (
                    <Video src={image.video} poster={image.src} title={image.caption} />
                  ) : (
                    <img src={image.src} width={image.width} height={image.height} alt="" />
                  )}
                  <div className={styles.tools}>
                    {images.length > 1 && (
                      <span className={styles.grip} title="Drag to move" {...handleProps(image.src)}>
                        <Icon name="grip" />
                      </span>
                    )}
                    <MenuButton
                      label={`Options for ${image.video ? "video" : "photo"} ${i + 1}`}
                      icon="more"
                      items={() => [
                        ...(image.caption ? [] : [{ name: "Add a caption", icon: "text" as const, run: () => document.getElementById(`${key}-caption`)?.focus() }]),
                        ...(cover && (onCover || i > 0) ? [{ name: "Make it the cover", icon: "star" as const, run: () => (onCover ? onCover(image) : to(0)) }] : []),
                        ...(i > 0 ? [{ name: "Move earlier", icon: "toLeft" as const, run: () => to(i - 1) }] : []),
                        ...(i < images.length - 1 ? [{ name: "Move later", icon: "toRight" as const, run: () => to(i + 1) }] : []),
                        ...(canCrop(image) ? [{ name: "Crop", icon: "crop" as const, run: () => setCropping(image.src) }] : []),
                        size("Automatic", undefined),
                        size("Full width", "wide"),
                        size("Two thirds", "large"),
                        size("Half width", "half"),
                        size("One third", "third"),
                        ...(i === 0 && !onCover && extra ? extra : []),
                        { name: "Remove", icon: "trash", group: "This", danger: true, run: () => onChange((now) => now.filter((x) => x.src !== image.src)) },
                      ]}
                    />
                  </div>
                  <PullCorner
                    name={`${image.video ? "video" : "photo"} ${i + 1}`}
                    size={part}
                    sizes={Object.values(WIDTHS)}
                    onLive={(to) => setLive(to === null ? null : { src: image.src, part: to })}
                    onSize={(to) => patch({ size: widthOf(to) })}
                  />
                  {cropping === image.src && <Cropper image={image} onDone={patch} onClose={() => setCropping("")} />}
                </div>
                <figcaption>
                  <RichEdit id={`${key}-caption`} label={`Caption ${i + 1}`} placeholder="Caption" optional max={1000} value={image.caption} onChange={(caption) => patch({ caption })} />
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
      <p className={styles.error} role="alert">
        {error}
      </p>
      {/* The menus press these. */}
      <FileButton id={`${id}-add`} className={styles.away} accept={`${ACCEPT.photo},${ACCEPT.video}`} multiple disabled={busy} onPick={add}>
        Add photos or videos
      </FileButton>
      <button type="button" id={`${id}-link`} className={styles.away} disabled={busy} onClick={() => setLink("")}>
        Add a video link
      </button>
      {busy && link === null && (
        <div className={styles.uploading} role="status">
          <Icon name="wait" />
          {percent ? `Uploading ${percent}%` : "Uploading"}
        </div>
      )}
      {link !== null && (
          <form
            className={styles.linkForm}
            onSubmit={(e) => {
              e.preventDefault();
              run([link], async (url) => {
                const found = await linkVideo(url);
                if (!found.ok) return found.error;
                onChange((now) => [...now, found.image]);
                setLink(null);
                return "";
              });
            }}
          >
            <input autoFocus value={link} placeholder="Paste the video's link" aria-label="Video link" inputMode="url" onChange={(e) => setLink(e.target.value)} />
            <button className={styles.iconButton} aria-label="Add this video" disabled={busy || !link.trim()}>
              <Icon name={busy ? "wait" : "check"} />
            </button>
            <IconButton icon="close" label="Cancel" disabled={busy} onClick={() => setLink(null)} />
          </form>
      )}
    </div>
  );
}

/** A project's cover while it is shown before the title. */
export function EditCover({ id, image, extra, onChange }: { id: string; image: SiteImage; extra: MenuItem[]; onChange: (change: (now: SiteImage[]) => SiteImage[]) => void }) {
  const key = `${id}-${image.src}`;
  const [cropping, setCropping] = useState(false);
  const patch = (change: Partial<SiteImage>) => onChange((now) => now.map((x) => (x.src === image.src ? { ...x, ...change } : x)));
  return (
    <figure data-item data-fields data-area="gallery" className={cx(site.projectCover, styles.item)}>
      <div className={styles.photoFrame}>
        <span className={site.cover}>
          <img src={image.src} alt="" />
        </span>
        <div className={styles.tools}>
          <MenuButton
            label="Options for the cover"
            icon="more"
            items={() => [
              ...(image.caption || image.video ? [] : [{ name: "Add a caption", icon: "text" as const, run: () => document.getElementById(`${key}-caption`)?.focus() }]),
              ...(canCrop(image) ? [{ name: "Crop", icon: "crop" as const, run: () => setCropping(true) }] : []),
              ...extra,
              { name: "Remove", icon: "trash", group: "This", danger: true, run: () => onChange((now) => now.filter((x) => x.src !== image.src)) },
            ]}
          />
        </div>
        {cropping && <Cropper image={image} onDone={patch} onClose={() => setCropping(false)} />}
      </div>
      {!image.video && (
        <figcaption>
          <RichEdit
            id={`${key}-caption`}
            label="Cover caption"
            placeholder="Caption"
            optional
            max={1000}
            value={image.caption}
            onChange={(caption) => patch({ caption })}
          />
        </figcaption>
      )}
    </figure>
  );
}
