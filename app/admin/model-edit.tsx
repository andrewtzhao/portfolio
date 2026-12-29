"use client";

import { ModelViewer } from "@/app/model-viewer";
import type { Style } from "@/lib/style";
import type { Project } from "@/lib/types";
import { uploadFile } from "./actions";
import styles from "./admin.module.css";
import { cx, FileButton, Icon, IconButton, uploadPhoto, useUploads } from "./ui";

export function EditModel({
  project: p,
  style,
  onChange,
}: {
  project: Project;
  style: Style;
  onChange: (change: (now: Project) => Project) => void;
}) {
  const { busy, error, run } = useUploads();

  const pick = (files: File[]) =>
    run(files.slice(0, 1), async (file) => {
      // The 3D code is big, so it loads only when it is needed.
      const { readModel, snapshot } = await import("./model");
      let model: Blob;
      let picture: File;
      try {
        model = await readModel(file);
        picture = await snapshot(model);
      } catch (e) {
        return e instanceof Error ? e.message : "This file could not be read.";
      }
      const form = new FormData();
      form.set("file", model, "model.glb");
      const result = await uploadFile(form);
      if (!result.ok) return result.error;
      const cover = p.images.length ? null : await uploadPhoto(picture);
      onChange((now) => ({
        ...now,
        model: { src: result.src, unit: now.model?.unit ?? "mm" },
        images:
          cover?.ok && !now.images.length
            ? [{ src: cover.src, width: cover.width, height: cover.height, caption: "" }]
            : now.images,
      }));
      return "";
    });

  const button = (className: string, label: string) => (
    <FileButton label={label} className={className} accept=".stl,.glb" disabled={busy} onPick={pick}>
      <Icon name={busy ? "wait" : p.model ? "upload" : "cube"} />
      {!p.model && !busy && "3D model"}
    </FileButton>
  );

  return (
    <div>
      {p.model ? (
        <div className={cx(styles.item, styles.modelEdit)}>
          <ModelViewer
            src={p.model.src}
            unit={p.model.unit}
            title={p.title || "this project"}
            look={style.modelLook}
            sizes={style.modelSizes === "show"}
            spin={style.modelSpin === "slow"}
          />
          <div className={styles.tools}>
            <button
              type="button"
              className={styles.unit}
              aria-label={`Sizes are in ${p.model.unit}`}
              data-tip="Switch between mm and inches"
              onClick={() =>
                onChange((now) => ({ ...now, model: now.model && { ...now.model, unit: now.model.unit === "mm" ? "in" : "mm" } }))
              }
            >
              {p.model.unit}
            </button>
            {button(styles.iconButton, "Replace the 3D model")}
            <IconButton icon="trash" label="Remove the 3D model" onClick={() => onChange((now) => ({ ...now, model: null }))} />
          </div>
        </div>
      ) : (
        button(styles.addTile, "Add a 3D model (STL or GLB)")
      )}
      <p className={styles.error} role="alert">
        {error}
      </p>
    </div>
  );
}
