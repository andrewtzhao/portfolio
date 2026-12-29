"use client";

import { ModelViewer } from "@/app/model-viewer";
import type { Style } from "@/lib/style";
import type { Project, SiteModel } from "@/lib/types";
import styles from "./admin.module.css";
import { MenuButton } from "./menu";
import { cx, FileButton, Icon, useUploads } from "./ui";
import { uploadModel, uploadPhoto } from "./upload";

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
      const result = await uploadModel(file);
      if (!result.ok) return result.error;
      const cover = p.images.length ? null : await uploadPhoto(result.picture);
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

  const model = (change: Partial<SiteModel>) => onChange((now) => ({ ...now, model: now.model && { ...now.model, ...change } }));
  const press = () => document.getElementById(`${p.id}-model-add`)?.click();

  return (
    <div data-area="model" className={cx(!p.model && !busy && !error && styles.gone)}>
      <FileButton id={`${p.id}-model-add`} className={styles.away} accept=".stl,.glb" disabled={busy} onPick={pick}>
        Add a 3D model
      </FileButton>
      {p.model && (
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
            <MenuButton
              label="Options for the 3D model"
              icon="more"
              items={() => [
                { name: "Millimeters", group: "Sizes in", checked: p.model?.unit === "mm", run: () => model({ unit: "mm" }) },
                { name: "Inches", group: "Sizes in", checked: p.model?.unit === "in", run: () => model({ unit: "in" }) },
                { name: "Replace", icon: "upload", run: press },
                { name: "Remove", icon: "trash", danger: true, run: () => onChange((now) => ({ ...now, model: null })) },
              ]}
            />
          </div>
        </div>
      )}
      {busy && (
        <div className={styles.uploading} role="status">
          <Icon name="wait" />
          Uploading
        </div>
      )}
      <p className={styles.error} role="alert">
        {error}
      </p>
    </div>
  );
}
