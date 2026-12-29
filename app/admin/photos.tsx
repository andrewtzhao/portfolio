"use client";

import { photoClass } from "@/app/parts";
import site from "@/app/site.module.css";
import type { SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { cx, Edit, FileButton, Icon, IconButton, moveTo, uploadPhoto, useFileDrop, useReorder, useUi, useUploads } from "./ui";

const src = (image: SiteImage) => image.src;

export function EditPhotos({
  id,
  images,
  onChange,
}: {
  id: string;
  images: SiteImage[];
  onChange: (change: (now: SiteImage[]) => SiteImage[]) => void;
}) {
  const { focus } = useUi();
  const { busy, error, run } = useUploads();

  const add = (files: File[]) => {
    if (busy) return;
    run(files, async (file) => {
      const photo = await uploadPhoto(file);
      if (!photo.ok) return photo.error;
      onChange((now) => [...now, { src: photo.src, width: photo.width, height: photo.height, caption: "" }]);
      return "";
    });
  };

  const { over, dropProps } = useFileDrop(add);
  const { itemProps, handleProps } = useReorder((from, to) => onChange((now) => moveTo(now, src, from, to)));
  const move = (from: number, to: number) => onChange((now) => moveTo(now, src, images[from].src, images[to].src));

  return (
    <div {...dropProps} className={cx(styles.dropArea, over && styles.dropOver)}>
      {images.length > 0 && (
        <div className={site.photos}>
          {images.map((image, i) => {
            const key = `${id}-${image.src}`;
            const n = i + 1;
            return (
              <figure
                key={image.src}
                data-item
                {...itemProps(image.src)}
                className={cx(photoClass(image), styles.item)}
              >
                <div className={styles.photoFrame}>
                  <img src={image.src} width={image.width} height={image.height} alt="" />
                  {i === 0 && (
                    <span className={styles.badge} role="img" aria-label="Cover photo" title="Cover photo">
                      <Icon name="star" />
                    </span>
                  )}
                  <div className={styles.tools}>
                    {images.length > 1 && (
                      <>
                        <span className={styles.grip} title="Drag to reorder" {...handleProps(image.src)}>
                          <Icon name="grip" />
                        </span>
                        <IconButton
                          id={`${key}-earlier`}
                          icon="back"
                          label={`Move photo ${n} earlier`}
                          disabled={i === 0}
                          onClick={() => {
                            move(i, i - 1);
                            focus(`${key}-earlier`, `${key}-later`);
                          }}
                        />
                        <IconButton
                          id={`${key}-later`}
                          icon="forward"
                          label={`Move photo ${n} later`}
                          disabled={i === images.length - 1}
                          onClick={() => {
                            move(i, i + 1);
                            focus(`${key}-later`, `${key}-earlier`);
                          }}
                        />
                      </>
                    )}
                    <IconButton
                      icon="size"
                      label={`Photo width: ${image.size === "wide" ? "full" : (image.size ?? "automatic")}`}
                      onClick={() => {
                        const size = image.size === "wide" ? ("half" as const) : image.size ? undefined : ("wide" as const);
                        onChange((now) => now.map((x) => (x.src === image.src ? { ...x, size } : x)));
                      }}
                    />
                    {i > 0 && (
                      <IconButton
                        icon="star"
                        label={`Make photo ${n} the cover`}
                        onClick={() => {
                          move(i, 0);
                          focus(`${key}-later`);
                        }}
                      />
                    )}
                    <IconButton
                      icon="trash"
                      label={`Remove photo ${n}`}
                      onClick={() => {
                        onChange((now) => now.filter((x) => x.src !== image.src));
                        focus(`${id}-add`);
                      }}
                    />
                  </div>
                </div>
                <figcaption>
                  <Edit
                    id={`${key}-caption`}
                    label={`Photo ${n} caption`}
                    placeholder="Add a caption"
                    value={image.caption}
                    onChange={(caption) =>
                      onChange((now) => now.map((x) => (x.src === image.src ? { ...x, caption } : x)))
                    }
                  />
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
      <p className={styles.error} role="alert">
        {error}
      </p>
      <FileButton
        id={`${id}-add`}
        label="Add photos. You can also drop them here."
        className={styles.addTile}
        accept="image/*"
        multiple
        disabled={busy}
        onPick={add}
      >
        <Icon name={busy ? "wait" : "photo"} />
        {!busy && <Icon name="plus" />}
      </FileButton>
    </div>
  );
}
