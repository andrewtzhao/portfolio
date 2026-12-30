import type { CSSProperties } from "react";
import type { OwnFont, SiteImage } from "./types";

/* To add a font: install its @fontsource-variable package, import it in app/layout.tsx, and list it here. */

type Font = { name: string; family: string; kind: "sans" | "serif" | "mono"; width?: string; tracking?: string };

export const FONTS = {
  inter: { name: "Inter", family: "Inter Variable", kind: "sans", tracking: "-0.035em" },
  "archivo-wide": { name: "Archivo Wide", family: "Archivo Variable", kind: "sans", width: "118%", tracking: "-0.025em" },
  archivo: { name: "Archivo", family: "Archivo Variable", kind: "sans" },
  geist: { name: "Geist", family: "Geist Variable", kind: "sans", tracking: "-0.04em" },
  hanken: { name: "Hanken", family: "Hanken Grotesk Variable", kind: "sans" },
  instrument: { name: "Instrument", family: "Instrument Sans Variable", kind: "sans" },
  schibsted: { name: "Schibsted", family: "Schibsted Grotesk Variable", kind: "sans" },
  figtree: { name: "Figtree", family: "Figtree Variable", kind: "sans" },
  bricolage: { name: "Bricolage", family: "Bricolage Grotesque Variable", kind: "sans" },
  space: { name: "Space", family: "Space Grotesk Variable", kind: "sans", tracking: "-0.04em" },
  literata: { name: "Literata", family: "Literata Variable", kind: "serif", tracking: "-0.02em" },
  newsreader: { name: "Newsreader", family: "Newsreader Variable", kind: "serif", tracking: "-0.02em" },
  fraunces: { name: "Fraunces", family: "Fraunces Variable", kind: "serif", tracking: "-0.02em" },
  jetbrains: { name: "JetBrains", family: "JetBrains Mono Variable", kind: "mono", tracking: "-0.055em" },
  "geist-mono": { name: "Geist Mono", family: "Geist Mono Variable", kind: "mono", tracking: "-0.055em" },
} as const satisfies Record<string, Font>;

export type FontId = keyof typeof FONTS;
export const FONT_IDS = Object.keys(FONTS) as FontId[];
/** A font you uploaded is "own-" and its id. */
export type FontPick = FontId | `own-${string}`;

const fontOf = (id: FontPick): Font => (id.startsWith("own-") ? { name: "Your font", family: id, kind: "sans", tracking: "-0.02em" } : FONTS[id as FontId]);

/** The @font-face rules for fonts you uploaded. */
export const fontFaces = (fonts: OwnFont[]) =>
  fonts
    .flatMap((f) =>
      f.files.map(
        (x) =>
          `@font-face{font-family:"own-${f.id}";src:url("${x.src}");font-weight:${f.files.length === 1 && !x.weight.includes(" ") ? "100 900" : x.weight};font-style:${x.italic ? "italic" : "normal"};font-display:swap}`,
      ),
    )
    .join("");

const BACKUP = { sans: "system-ui, sans-serif", serif: "Georgia, serif", mono: "ui-monospace, monospace" };

export function fontStyle(id: FontPick): CSSProperties {
  const font = fontOf(id);
  return { fontFamily: `"${font.family}", ${BACKUP[font.kind]}`, fontStretch: font.width ?? "100%" };
}

/** Every setting and what it can be. The first value is the default. */
const CHOICES = {
  page: ["plain", "tint", "custom"],
  theme: ["auto", "light", "dark"],
  ink: ["auto", "custom"],
  titleColor: ["ink", "accent"],
  pattern: ["none", "grid", "dots", "lines"],

  nameSize: ["small", "medium", "large", "huge"],
  headings: ["quiet", "loud"],
  weight: ["medium", "light", "bold", "black"],
  slant: ["none", "italic"],
  letterCase: ["normal", "lower", "upper"],
  textSize: ["medium", "small", "large"],

  header: ["plain", "solid", "gradient", "photo"],
  gradientWay: ["down", "across", "diagonal", "glow"],
  nav: ["hide", "show"],
  align: ["left", "center"],
  headerSize: ["normal", "compact", "tall"],
  headerLine: ["none", "line"],
  links: ["text", "outline", "solid", "icons"],
  portrait: ["circle", "match", "square"],
  portraitSide: ["right", "left"],

  arrange: ["sections", "bento"],
  layout: ["big", "feature", "two", "three", "list"],
  photoShape: ["wide", "landscape", "square", "tall"],
  photoFit: ["fill", "fit"],
  photoEdge: ["line", "none", "shadow"],
  photoColor: ["color", "gray", "wake"],
  videoPlay: ["click", "loop"],
  coverVideo: ["hover", "loop", "off"],
  card: ["plain", "outline", "filled"],
  hover: ["zoom", "none", "lift"],
  status: ["groups", "label", "hide"],
  years: ["show", "hide"],
  summaries: ["show", "hide"],
  tools: ["hide", "show"],

  projectCover: ["below", "above", "banner"],
  projectLayout: ["pictures", "writing", "side"],
  gallery: ["grid", "stack", "strip"],
  facts: ["row", "table"],
  nextLink: ["show", "hide"],
  modelLook: ["drawing", "solid", "xray"],
  modelSizes: ["show", "hide"],
  modelSpin: ["slow", "none"],
  modelBack: ["tile", "none"],

  jobs: ["list", "cards", "timeline"],
  dates: ["right", "left", "below"],
  logoSize: ["small", "medium", "large"],
  logoShape: ["match", "circle", "hide"],
  logoColor: ["color", "gray"],
  jobLines: ["none", "line"],

  width: ["normal", "narrow", "wide"],
  sectionLayout: ["stack", "side"],
  sectionLines: ["none", "line"],
  spacing: ["normal", "tight", "airy"],
  corners: ["soft", "square", "round"],
  motion: ["none", "fade"],
} as const;

/** Exact values that replace the ready-made sizes above: lowest, highest, step. */
export const RANGES = {
  name: [18, 140, 1],
  text: [12, 24, 0.5],
  title: [12, 60, 0.5],
  leading: [1.2, 2.1, 0.05],
  tracking: [-0.05, 0.12, 0.005],
  portrait: [40, 320, 4],
  gap: [0, 160, 4],
  logo: [16, 110, 2],
  column: [480, 1400, 10],
  space: [0.3, 3, 0.05],
  radius: [0, 48, 1],
} as const;
export type RangeKey = keyof typeof RANGES;

/** Raise this to put every saved site back on the defaults. */
const VERSION = 2;

type Choices = typeof CHOICES;
export type Style = { [K in keyof Choices]: Choices[K][number] } & {
  version: number;
  headingFont: FontPick;
  bodyFont: FontPick;
  /** "#rrggbb" */
  color: string;
  /** "#rrggbb", used when `page` is "custom". */
  pageColor: string;
  /** "#rrggbb", used when `ink` is "custom". */
  inkColor: string;
  /** "#rrggbb", the two ends of a gradient header. */
  gradientFrom: string;
  gradientTo: string;
  exact: Partial<Record<RangeKey, number>>;
};

export const COLORS = [
  { name: "Gray", value: "#33393f" },
  { name: "Green", value: "#1d5b49" },
  { name: "Blue", value: "#1c4f9c" },
  { name: "Purple", value: "#5b3a8e" },
  { name: "Berry", value: "#99264d" },
  { name: "Orange", value: "#d9591c" },
  { name: "Yellow", value: "#f4c22b" },
];

const hex = (value: unknown, backup: string) => {
  const v = typeof value === "string" ? value.toLowerCase() : "";
  return /^#[0-9a-f]{6}$/.test(v) ? v : backup;
};

const font = (value: unknown): FontPick =>
  typeof value === "string" && (/^own-[\w-]{1,40}$/.test(value) || value in FONTS) ? (value as FontPick) : "inter";

/** Fills in anything missing or unknown, so older saved sites keep working. */
export function cleanStyle(value: unknown): Style {
  const given = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const v = given.version === VERSION ? given : {};
  const picked = Object.entries(CHOICES).map(([key, options]) => [
    key,
    (options as readonly unknown[]).includes(v[key]) ? v[key] : options[0],
  ]);
  return {
    ...Object.fromEntries(picked),
    version: VERSION,
    headingFont: font(v.headingFont),
    bodyFont: font(v.bodyFont),
    color: hex(v.color, COLORS[0].value),
    pageColor: hex(v.pageColor, "#eef2f6"),
    inkColor: hex(v.inkColor, "#1b1c1f"),
    gradientFrom: hex(v.gradientFrom, "#17386f"),
    gradientTo: hex(v.gradientTo, "#3d72c2"),
    exact: Object.fromEntries(
      Object.entries(RANGES).flatMap(([key, [low, high]]) => {
        const n = (v.exact as Record<string, unknown> | undefined)?.[key];
        return typeof n === "number" && n >= low && n <= high ? [[key, n]] : [];
      }),
    ),
  } as Style;
}

/** Only the settings that are given, for one project's own look. */
export function cleanLook(value: unknown): Partial<Style> {
  const given = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const full = cleanStyle({ ...given, version: VERSION });
  return Object.fromEntries(
    Object.entries(full).filter(([key, v]) =>
      key === "exact" ? Object.keys(v as object).length > 0 : key !== "version" && given[key] === v,
    ),
  );
}

/** Which exact value a ready-made size stands in for. */
export const EXACT_OF: { [K in keyof Style]?: RangeKey } = {
  nameSize: "name",
  textSize: "text",
  logoSize: "logo",
  width: "column",
  spacing: "space",
  corners: "radius",
};

/** The site's style with a project's own settings on top. */
export function withLook(style: Style, look: Partial<Style>): Style {
  const exact = { ...style.exact };
  for (const [key, range] of Object.entries(EXACT_OF)) if (key in look) delete exact[range];
  return { ...style, ...look, exact: { ...exact, ...look.exact } };
}

export const DEFAULT_STYLE = cleanStyle(null);

function brightness(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Whether white text is easier to read on these colors than black text. With two, the harder one counts. */
const needsWhite = (...colors: string[]) => {
  const light = colors.map((c) => brightness(c) + 0.05);
  return 1.05 / Math.max(...light) >= Math.min(...light) / 0.055;
};

const WAYS = { down: "linear-gradient(to bottom", across: "linear-gradient(to right", diagonal: "linear-gradient(135deg", glow: "radial-gradient(120% 140% at 50% 0%" };

/** How big titles are until they get a size of their own. The text slider leaves them alone. */
export const titleSize = (s: Style) =>
  Math.round({ small: 14, medium: 15, large: 17 }[s.textSize] * (s.headings === "loud" ? 1.3 : 1.0667) * 2) / 2;

/** Goes on the element around a page. site.module.css reads these. */
export function styleProps(s: Style, banner: SiteImage | null) {
  const custom = s.page === "custom";
  const look: Style = {
    ...s,
    header: s.header === "photo" && !banner ? "solid" : s.header,
    // A page color you picked decides for itself whether the text is light or dark.
    theme: custom ? (needsWhite(s.pageColor) ? "dark" : "light") : s.theme,
  };
  const attributes = Object.fromEntries(
    (Object.keys(CHOICES) as (keyof Choices)[]).map((key) => [
      `data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
      look[key],
    ]),
  );
  const heading = fontOf(s.headingFont);
  const { name, text, title = text && titleSize(s), leading, tracking, portrait, gap, logo, column, space, radius } = s.exact;
  const exact = {
    "--name": name && `min(${name}px, 13vw)`,
    "--size": text && `${text}px`,
    "--title": title && `min(${title}px, 11vw)`,
    // Section titles keep their proportion to the other titles.
    "--heading": title && `min(${Math.round(title * (s.headings === "loud" ? 1.346 : 0.875) * 10) / 10}px, 12vw)`,
    "--leading": leading,
    "--tracking": tracking && `${tracking}em`,
    "--portrait": portrait && `min(${portrait}px, 60vw)`,
    "--gap": gap !== undefined && `${gap}px`,
    "--logo": logo && `${logo}px`,
    "--column": column && `${column}px`,
    "--space": space,
    "--radius": radius !== undefined && `${radius}px`,
  };
  return {
    ...attributes,
    "data-gap": gap === undefined ? undefined : "exact",
    style: {
      "--accent": s.color,
      "--on-accent": needsWhite(s.color) ? "#ffffff" : "#111111",
      "--body": fontStyle(s.bodyFont).fontFamily,
      "--body-width": fontStyle(s.bodyFont).fontStretch,
      "--display": fontStyle(s.headingFont).fontFamily,
      "--display-width": heading.width ?? "100%",
      "--display-tracking": heading.tracking ?? "-0.03em",
      ...(custom && { "--page": s.pageColor }),
      ...(s.ink === "custom" && { "--ink": s.inkColor }),
      ...Object.fromEntries(Object.entries(exact).filter(([, value]) => value || value === 0)),
      ...(look.header === "gradient" && {
        "--gradient": `${WAYS[s.gradientWay]}, ${s.gradientFrom}, ${s.gradientTo})`,
        "--gradient-from": s.gradientFrom,
        "--on-gradient": needsWhite(s.gradientFrom, s.gradientTo) ? "#ffffff" : "#111111",
      }),
      ...(look.header === "photo" && banner && { "--banner": `url("${banner.src}")` }),
    } as CSSProperties,
  };
}
