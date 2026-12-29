"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { COLORS, FONT_IDS, FONTS, fontStyle, type Style } from "@/lib/style";
import type { SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { cx, FileButton, Icon, IconButton, uploadPhoto, useUploads, type IconName } from "./ui";

type Settings = Omit<Style, "color" | "pageColor" | "version" | "headingFont" | "bodyFont">;
type Set = (change: Partial<Style>) => void;

/* Small drawings of what each choice does. */

const draw = (children: ReactNode) => (
  <svg viewBox="0 0 40 30" fill="currentColor" stroke="none" aria-hidden="true">
    {children}
  </svg>
);
const box = (x: number, y: number, w: number, h: number, o = 1, r = 1.5) => (
  <rect key={`${x},${y},${w},${h}`} x={x} y={y} width={w} height={h} rx={r} opacity={o} />
);
const outline = (x: number, y: number, w: number, h: number, r = 2) => (
  <rect key={`o${x},${y}`} x={x} y={y} width={w} height={h} rx={r} fill="none" stroke="currentColor" strokeWidth="1.5" />
);
const letters = (size: number, weight = 500) => (
  <span className={styles.letters} style={{ fontSize: size, fontWeight: weight } as CSSProperties}>
    Aa
  </span>
);
const page = outline(4, 3, 32, 24);
const lines = (x: number, y: number) => [box(x, y, 14, 2.5), box(x, y + 5, 10, 2, 0.4)];

type Option = [name: string, picture: ReactNode];
type Options = { [K in keyof Settings]: { name: string; choices: Record<Settings[K], Option> } };

const OPTIONS: Options = {
  header: {
    name: "Header",
    choices: {
      plain: ["Plain", draw([page, box(9, 8, 13, 2.5), box(9, 13, 9, 2, 0.4)])],
      solid: ["Color", draw([page, box(4, 3, 32, 13, 1, 2)])],
      photo: ["Photo", draw([page, <path key="p" d="M5 21l8-9 6 6 4-4 12 10v2H5z" />, <circle key="c" cx="27" cy="9" r="2.5" />])],
    },
  },
  headerSize: {
    name: "Header height",
    choices: {
      compact: ["Short", draw([page, box(4, 3, 32, 5, 0.6)])],
      normal: ["Medium", draw([page, box(4, 3, 32, 11, 0.6)])],
      tall: ["Tall", draw([page, box(4, 3, 32, 18, 0.6)])],
    },
  },
  align: {
    name: "Position",
    choices: {
      left: ["Left", draw([box(5, 8, 22, 3), box(5, 14, 30, 2, 0.4), box(5, 19, 16, 2, 0.4)])],
      center: ["Centered", draw([box(9, 8, 22, 3), box(5, 14, 30, 2, 0.4), box(12, 19, 16, 2, 0.4)])],
    },
  },
  links: {
    name: "Links",
    choices: {
      text: ["Text", draw([box(5, 13, 13, 3), box(22, 13, 13, 3)])],
      outline: ["Outlined", draw([outline(4, 10, 14, 10, 3), outline(22, 10, 14, 10, 3)])],
      solid: ["Filled", draw([box(4, 10, 14, 10, 1, 3), box(22, 10, 14, 10, 1, 3)])],
      icons: ["Icons only", draw([8, 20, 32].map((x) => <circle key={x} cx={x} cy="15" r="4" />))],
    },
  },
  portrait: {
    name: "Your photo",
    choices: {
      circle: ["Circle", draw(<circle cx="20" cy="15" r="9" />)],
      match: ["Like the corners", draw(box(11, 6, 18, 18, 1, 4))],
      square: ["Square", draw(box(11, 6, 18, 18, 1, 0))],
    },
  },
  nameSize: {
    name: "Name size",
    choices: {
      small: ["Small", letters(13)],
      medium: ["Medium", letters(17)],
      large: ["Large", letters(21)],
      huge: ["Extra large", letters(26)],
    },
  },
  headings: { name: "Titles", choices: { quiet: ["Quiet", letters(14, 450)], loud: ["Loud", letters(22, 700)] } },
  weight: {
    name: "Thickness",
    choices: {
      light: ["Light", letters(19, 300)],
      medium: ["Medium", letters(19, 540)],
      bold: ["Bold", letters(19, 700)],
      black: ["Heavy", letters(19, 900)],
    },
  },
  textSize: {
    name: "Text size",
    choices: { small: ["Small", letters(13)], medium: ["Medium", letters(16)], large: ["Large", letters(20)] },
  },
  layout: {
    name: "Layout",
    choices: {
      big: ["One per row", draw([box(6, 2, 28, 12), box(6, 17, 28, 12)])],
      feature: ["First one big", draw([box(6, 2, 28, 15), box(6, 20, 13, 9), box(21, 20, 13, 9)])],
      two: ["Two per row", draw([box(6, 2, 13, 12), box(21, 2, 13, 12), box(6, 17, 13, 12), box(21, 17, 13, 12)])],
      three: ["Three per row", draw([4, 15.5, 27].flatMap((x) => [box(x, 4, 9, 10), box(x, 17, 9, 10)]))],
      list: ["List", draw([3, 12, 21].flatMap((y) => [box(5, y, 10, 7), box(18, y + 2, 17, 2.5, 0.4)]))],
    },
  },
  photoShape: {
    name: "Photo shape",
    choices: {
      wide: ["Wide", draw(box(5, 5, 30, 20))],
      landscape: ["Standard", draw(box(7.5, 5.5, 25, 19))],
      square: ["Square", draw(box(10, 5, 20, 20))],
      tall: ["Tall", draw(box(11, 3, 18, 24))],
    },
  },
  card: {
    name: "Card",
    choices: {
      plain: ["None", draw([box(8, 3, 24, 15), box(8, 22, 14, 2.5, 0.4)])],
      outline: ["Outlined", draw([outline(7, 2, 26, 26), box(7, 2, 26, 15), box(11, 21, 12, 2.5, 0.4)])],
      filled: ["Filled", draw([box(7, 2, 26, 26, 0.25), box(7, 2, 26, 15), box(11, 21, 12, 2.5, 0.6)])],
    },
  },
  hover: {
    name: "On mouse over",
    choices: {
      none: ["Nothing", <Icon key="i" name="none" />],
      zoom: ["Zoom in", <Icon key="i" name="zoom" />],
      lift: ["Lift up", <Icon key="i" name="lift" />],
    },
  },
  tools: {
    name: "Tools on the home page",
    choices: { hide: ["Hidden", <Icon key="i" name="hidden" />], show: ["Shown", <Icon key="i" name="shown" />] },
  },
  jobs: {
    name: "Layout",
    choices: {
      list: ["List", draw([4, 17].flatMap((y) => [box(5, y, 9, 9, 1, 2), ...lines(18, y + 1)]))],
      cards: ["Cards", draw([3, 21].flatMap((x) => [outline(x, 5, 16, 20), box(x + 4, 9, 5, 5), box(x + 4, 18, 8, 2, 0.4)]))],
      timeline: ["Timeline", draw([box(9, 5, 1.5, 20, 0.4), ...[4, 18].flatMap((y) => [<circle key={y} cx="9.7" cy={y + 4} r="3.5" />, ...lines(18, y)])])],
    },
  },
  logoSize: {
    name: "Logo size",
    choices: {
      small: ["Small", draw(box(16, 11, 8, 8, 1, 2))],
      medium: ["Medium", draw(box(13.5, 8.5, 13, 13, 1, 3))],
      large: ["Large", draw(box(11, 6, 18, 18, 1, 4))],
    },
  },
  order: {
    name: "Show first",
    choices: {
      projects: ["Projects", draw([box(7, 2, 26, 13), box(7, 19, 4, 4), box(14, 20, 16, 2, 0.4), box(7, 25, 4, 4), box(14, 26, 16, 2, 0.4)])],
      experience: ["Experience", draw([box(7, 2, 4, 4), box(14, 3, 16, 2, 0.4), box(7, 8, 4, 4), box(14, 9, 16, 2, 0.4), box(7, 16, 26, 13)])],
    },
  },
  corners: {
    name: "Corners",
    choices: Object.fromEntries(
      ([["square", "Square", 0], ["soft", "Soft", 6], ["round", "Round", 14]] as const).map(([key, name, r]) => [
        key,
        [
          name,
          draw(
            <path
              d={`M11 25V${7 + r}${r ? `a${r} ${r} 0 0 1 ${r} -${r}` : ""}H31`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            />,
          ),
        ],
      ]),
    ) as Record<Style["corners"], Option>,
  },
  spacing: {
    name: "Spacing",
    choices: {
      tight: ["Tight", draw([9, 13.75, 18.5].map((y) => box(9, y, 22, 2.5)))],
      normal: ["Normal", draw([6.5, 13.75, 21].map((y) => box(9, y, 22, 2.5)))],
      airy: ["Airy", draw([3.5, 13.75, 24].map((y) => box(9, y, 22, 2.5)))],
    },
  },
  width: {
    name: "Page width",
    choices: {
      narrow: ["Narrow", draw([page, box(15, 7, 10, 16, 0.7)])],
      normal: ["Normal", draw([page, box(11, 7, 18, 16, 0.7)])],
      wide: ["Wide", draw([page, box(7, 7, 26, 16, 0.7)])],
    },
  },
  page: {
    name: "Background",
    choices: {
      plain: ["Plain", draw(page)],
      tint: ["Tinted", draw([page, box(4, 3, 32, 24, 0.25, 2)])],
      custom: ["Your own color", <Icon key="i" name="color" />],
    },
  },
  theme: {
    name: "Light or dark",
    choices: {
      auto: ["Match the visitor", <Icon key="i" name="auto" />],
      light: ["Light", <Icon key="i" name="sun" />],
      dark: ["Dark", <Icon key="i" name="moon" />],
    },
  },
};

const TABS: { id: string; icon: IconName; name: string }[] = [
  { id: "color", icon: "color", name: "Color" },
  { id: "text", icon: "text", name: "Text" },
  { id: "header", icon: "header", name: "Header" },
  { id: "projects", icon: "photo", name: "Projects" },
  { id: "experience", icon: "work", name: "Experience" },
  { id: "page", icon: "page", name: "Page" },
];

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
  const [tab, setTab] = useState("color");
  const { busy, error, run } = useUploads();
  const custom = !COLORS.some((c) => c.value === value.color);

  const row = (key: keyof Settings) => {
    const choices = Object.entries(OPTIONS[key].choices) as [string, Option][];
    return (
      <fieldset key={key} className={styles.choices}>
        <legend>
          {OPTIONS[key].name} <span>{choices.find(([id]) => id === value[key])?.[1][0]}</span>
        </legend>
        <div className={styles.pictures}>
          {choices.map(([id, [name, picture]]) => (
            <label key={id} title={name}>
              <input
                type="radio"
                name={`style-${key}`}
                aria-label={name}
                checked={value[key] === id}
                onChange={() => onChange({ [key]: id } as Partial<Style>)}
              />
              {picture}
            </label>
          ))}
        </div>
      </fieldset>
    );
  };

  const fonts = (key: "headingFont" | "bodyFont", name: string) => (
    <label className={styles.fontPick}>
      {name}
      <select
        value={value[key]}
        style={fontStyle(value[key])}
        onChange={(e) => onChange({ [key]: e.target.value } as Partial<Style>)}
      >
        {FONT_IDS.map((id) => (
          <option key={id} value={id} style={fontStyle(id)}>
            {FONTS[id].name}
          </option>
        ))}
      </select>
    </label>
  );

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
        <div className={styles.tabs} role="group" aria-label="Style settings">
          {TABS.map((t) => (
            <IconButton key={t.id} icon={t.icon} label={t.name} aria-pressed={tab === t.id} onClick={() => setTab(t.id)} />
          ))}
        </div>
        <IconButton id="style-close" icon="close" label="Close style" onClick={onClose} />
      </div>

      <div className={styles.settings}>
        <h2>{TABS.find((t) => t.id === tab)?.name}</h2>

        {tab === "color" && (
          <>
            <fieldset className={styles.choices}>
              <legend>
                Main color <span>{COLORS.find((c) => c.value === value.color)?.name ?? "Your own"}</span>
              </legend>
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
            {row("page")}
            {value.page === "custom" ? (
              <label className={styles.fontPick}>
                Background color
                <input type="color" value={value.pageColor} onChange={(e) => onChange({ pageColor: e.target.value })} />
              </label>
            ) : (
              row("theme")
            )}
          </>
        )}

        {tab === "text" && (
          <>
            {fonts("headingFont", "Heading font")}
            {fonts("bodyFont", "Text font")}
            {(["weight", "nameSize", "headings", "textSize"] as const).map(row)}
          </>
        )}

        {tab === "header" && (
          <>
            {row("header")}
            {value.header === "photo" && (
              <div className={styles.panelActions}>
                <FileButton
                  className={styles.button}
                  label={banner ? "Change header photo" : "Choose a header photo"}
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
                  <Icon name={busy ? "wait" : "upload"} />
                </FileButton>
                {banner && (
                  <IconButton icon="trash" label="Remove header photo" disabled={busy} onClick={() => onBanner(null)} />
                )}
              </div>
            )}
            <p className={styles.error} role="alert">
              {error}
            </p>
            {(["headerSize", "align", "links", "portrait"] as const).map(row)}
          </>
        )}

        {tab === "projects" && (["layout", "photoShape", "card", "hover", "tools"] as const).map(row)}
        {tab === "experience" && (["jobs", "logoSize"] as const).map(row)}
        {tab === "page" && (["width", "spacing", "corners", "order"] as const).map(row)}
      </div>
    </aside>
  );
}
