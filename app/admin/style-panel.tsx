"use client";

import type { CSSProperties, ReactNode } from "react";
import { cleanStyle, COLORS, FONT_IDS, FONTS, fontStyle, LOOKS, styleProps, type Style } from "@/lib/style";
import type { SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { cx, FileButton, IconButton, uploadPhoto, useUploads } from "./ui";

type Settings = Omit<Style, "color" | "pageColor">;
type Set = (change: Partial<Style>) => void;

/** One row of buttons. `options` pairs each value with the words on its button. */
function Row<K extends keyof Settings>(props: {
  of: K;
  legend: string;
  options: Record<Style[K] & string, string>;
  value: Style;
  set: Set;
}) {
  return (
    <fieldset className={styles.choices}>
      <legend>{props.legend}</legend>
      <div className={styles.segments}>
        {(Object.entries(props.options) as [Style[K], string][]).map(([option, name]) => (
          <label key={option}>
            <input
              type="radio"
              name={`style-${props.of}`}
              checked={props.value[props.of] === option}
              onChange={() => props.set({ [props.of]: option } as Partial<Style>)}
            />
            <span>{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function FontRow(props: { of: "headingFont" | "bodyFont"; legend: string; value: Style; set: Set }) {
  return (
    <fieldset className={styles.choices}>
      <legend>{props.legend}</legend>
      <div className={styles.fonts}>
        {FONT_IDS.map((id) => (
          <label key={id} style={fontStyle(id)}>
            <input
              type="radio"
              name={`style-${props.of}`}
              checked={props.value[props.of] === id}
              onChange={() => props.set({ [props.of]: id })}
            />
            <span>{FONTS[id].name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Group({ name, open, children }: { name: string; open?: boolean; children: ReactNode }) {
  return (
    <details className={styles.group} name="style-group" open={open}>
      <summary>{name}</summary>
      <div className={styles.groupBody}>{children}</div>
    </details>
  );
}

export function StylePanel({
  value,
  banner,
  onChange,
  onBanner,
  onClose,
}: {
  value: Style;
  banner: SiteImage | null;
  onChange: Set;
  onBanner: (banner: SiteImage | null) => void;
  onClose: () => void;
}) {
  const { busy, error, run } = useUploads();
  const row = { value, set: onChange };
  const custom = !COLORS.some((c) => c.value === value.color);
  const same = (look: Partial<Style>) => JSON.stringify(cleanStyle(look)) === JSON.stringify(cleanStyle(value));

  return (
    <aside
      id="style-panel"
      className={styles.stylePanel}
      aria-label="Style"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={styles.styleHead}>
        <h2>Style</h2>
        <IconButton id="style-close" icon="close" label="Close style" onClick={onClose} />
      </div>

      <Group name="Ready-made looks" open>
        <p className={styles.hint}>Pick one, then change anything below. Your text and photos stay as they are.</p>
        <div className={styles.looks}>
          {LOOKS.map((look) => {
            const full = cleanStyle(look.style);
            const vars = styleProps(full, null).style;
            return (
              <button
                key={look.name}
                type="button"
                aria-pressed={same(look.style)}
                onClick={() => onChange(full)}
              >
                <span
                  className={cx(styles.lookPicture, full.header === "plain" && styles.lookPlain)}
                  style={{ ...vars, ...fontStyle(full.headingFont) } as CSSProperties}
                >
                  Aa
                </span>
                {look.name}
              </button>
            );
          })}
        </div>
      </Group>

      <Group name="Color">
        <fieldset className={styles.choices}>
          <legend>Main color</legend>
          <div className={styles.swatches}>
            {COLORS.map((c) => (
              <label key={c.value} className={styles.swatch} style={{ background: c.value }} title={c.name}>
                <input
                  type="radio"
                  name="style-color"
                  aria-label={c.name}
                  checked={value.color === c.value}
                  onChange={() => onChange({ color: c.value })}
                />
              </label>
            ))}
            <label
              className={cx(styles.swatch, styles.anyColor)}
              data-on={custom || undefined}
              style={custom ? { background: value.color } : undefined}
              title="Pick any color"
            >
              <input
                type="color"
                aria-label="Pick any main color"
                value={value.color}
                onChange={(e) => onChange({ color: e.target.value })}
              />
            </label>
          </div>
        </fieldset>
        <Row of="page" legend="Page background" options={{ plain: "Plain", tint: "Tinted", custom: "My own" }} {...row} />
        {value.page === "custom" ? (
          <label className={styles.colorRow}>
            Background color
            <input type="color" value={value.pageColor} onChange={(e) => onChange({ pageColor: e.target.value })} />
          </label>
        ) : (
          <Row of="theme" legend="Light or dark" options={{ auto: "Match visitor", light: "Light", dark: "Dark" }} {...row} />
        )}
      </Group>

      <Group name="Header">
        <Row
          of="header"
          legend="Background"
          options={{
            mat: "Cutting mat",
            dots: "Dots",
            stripes: "Stripes",
            fade: "Fade",
            solid: "Solid",
            photo: "Photo",
            plain: "None",
          }}
          {...row}
        />
        {value.header === "photo" && (
          <div className={styles.panelActions}>
            <FileButton
              accept="image/*"
              disabled={busy}
              onPick={(files) =>
                run(files.slice(0, 1), async (file) => {
                  const photo = await uploadPhoto(file, 2000);
                  if (!photo.ok) return photo.error;
                  onBanner({ src: photo.src, width: photo.width, height: photo.height, caption: "" });
                  return "";
                })
              }
            >
              {busy ? "Uploading" : banner ? "Change photo" : "Choose a photo"}
            </FileButton>
            {banner && (
              <button type="button" className={styles.button} disabled={busy} onClick={() => onBanner(null)}>
                Remove photo
              </button>
            )}
          </div>
        )}
        <p className={styles.error} role="alert">
          {error}
        </p>
        <Row of="headerSize" legend="Height" options={{ compact: "Short", normal: "Medium", tall: "Tall" }} {...row} />
        <Row of="align" legend="Position" options={{ left: "Left", center: "Centered" }} {...row} />
        <Row of="links" legend="Links" options={{ outline: "Outlined", solid: "Filled", text: "Text", icons: "Icons only" }} {...row} />
        <Row of="portrait" legend="Your photo" options={{ match: "Match corners", circle: "Circle", square: "Square" }} {...row} />
      </Group>

      <Group name="Text">
        <FontRow of="headingFont" legend="Heading font" {...row} />
        <FontRow of="bodyFont" legend="Text font" {...row} />
        <Row of="weight" legend="Heading thickness" options={{ light: "Light", medium: "Medium", bold: "Bold", black: "Heavy" }} {...row} />
        <Row of="nameSize" legend="Name size" options={{ small: "S", medium: "M", large: "L", huge: "XL" }} {...row} />
        <Row of="textSize" legend="Text size" options={{ small: "S", medium: "M", large: "L" }} {...row} />
      </Group>

      <Group name="Projects">
        <Row
          of="layout"
          legend="Layout"
          options={{ feature: "First one big", two: "2 across", three: "3 across", big: "1 across", list: "List" }}
          {...row}
        />
        <Row
          of="photoShape"
          legend="Photo shape"
          options={{ wide: "Wide", landscape: "Standard", square: "Square", tall: "Tall" }}
          {...row}
        />
        <Row of="card" legend="Card" options={{ plain: "None", outline: "Outlined", filled: "Filled" }} {...row} />
        <Row of="hover" legend="On mouse over" options={{ none: "Nothing", zoom: "Zoom photo", lift: "Lift card" }} {...row} />
        <Row of="tools" legend="List tools on the home page" options={{ hide: "No", show: "Yes" }} {...row} />
      </Group>

      <Group name="Experience">
        <Row of="jobs" legend="Layout" options={{ list: "List", timeline: "Timeline", cards: "Cards" }} {...row} />
        <Row of="logoSize" legend="Logo size" options={{ small: "S", medium: "M", large: "L" }} {...row} />
      </Group>

      <Group name="Page">
        <Row of="order" legend="Show first" options={{ projects: "Projects", experience: "Experience" }} {...row} />
        <Row of="corners" legend="Corners" options={{ square: "Square", soft: "Soft", round: "Round" }} {...row} />
        <Row of="spacing" legend="Spacing" options={{ tight: "Tight", normal: "Normal", airy: "Airy" }} {...row} />
        <Row of="width" legend="Page width" options={{ narrow: "Narrow", normal: "Normal", wide: "Wide" }} {...row} />
      </Group>
    </aside>
  );
}
