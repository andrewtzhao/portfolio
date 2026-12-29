import type { CSSProperties } from "react";
import type { SiteImage } from "./types";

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

const BACKUP = { sans: "system-ui, sans-serif", serif: "Georgia, serif", mono: "ui-monospace, monospace" };

export function fontStyle(id: FontId): CSSProperties {
  const font: Font = FONTS[id];
  return { fontFamily: `"${font.family}", ${BACKUP[font.kind]}`, fontStretch: font.width ?? "100%" };
}

/** Every setting and what it can be. The first value is the default. */
const CHOICES = {
  header: ["mat", "dots", "stripes", "fade", "solid", "photo", "plain"],
  align: ["left", "center"],
  headerSize: ["normal", "compact", "tall"],
  portrait: ["match", "circle", "square"],
  links: ["outline", "solid", "text", "icons"],

  headingFont: FONT_IDS,
  bodyFont: FONT_IDS,
  nameSize: ["large", "small", "medium", "huge"],
  weight: ["bold", "light", "medium", "black"],
  textSize: ["medium", "small", "large"],

  layout: ["feature", "two", "three", "big", "list"],
  photoShape: ["wide", "landscape", "square", "tall"],
  card: ["plain", "outline", "filled"],
  hover: ["zoom", "none", "lift"],
  tools: ["hide", "show"],

  jobs: ["list", "cards", "timeline"],
  logoSize: ["medium", "small", "large"],

  order: ["projects", "experience"],
  page: ["plain", "tint", "custom"],
  theme: ["auto", "light", "dark"],
  corners: ["soft", "square", "round"],
  spacing: ["normal", "tight", "airy"],
  width: ["normal", "narrow", "wide"],
} as const;

type Choices = typeof CHOICES;
export type Style = { [K in keyof Choices]: Choices[K][number] } & {
  /** "#rrggbb" */
  color: string;
  /** "#rrggbb", used when `page` is "custom". */
  pageColor: string;
};

export const COLORS = [
  { name: "Green", value: "#1d5b49" },
  { name: "Blue", value: "#1c4f9c" },
  { name: "Purple", value: "#5b3a8e" },
  { name: "Berry", value: "#99264d" },
  { name: "Orange", value: "#d9591c" },
  { name: "Yellow", value: "#f4c22b" },
  { name: "Gray", value: "#33393f" },
];

const hex = (value: unknown, backup: string) => {
  const v = typeof value === "string" ? value.toLowerCase() : "";
  return /^#[0-9a-f]{6}$/.test(v) ? v : backup;
};

/** Fills in anything missing or unknown, so older saved sites keep working. */
export function cleanStyle(value: unknown): Style {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const picked = Object.entries(CHOICES).map(([key, options]) => [
    key,
    (options as readonly unknown[]).includes(v[key]) ? v[key] : options[0],
  ]);
  return {
    ...Object.fromEntries(picked),
    color: hex(v.color, COLORS[0].value),
    pageColor: hex(v.pageColor, "#eef2f6"),
  } as Style;
}

export const DEFAULT_STYLE = cleanStyle(null);

/** Complete styles to start from. Each one replaces every setting. */
export const LOOKS: { name: string; style: Partial<Style> }[] = [
  { name: "Workbench", style: {} },
  {
    name: "Blueprint",
    style: { color: "#1c4f9c", headingFont: "jetbrains", nameSize: "medium", corners: "square", card: "outline", layout: "two" },
  },
  {
    name: "Billboard",
    style: {
      color: "#d9591c", header: "solid", headerSize: "tall", headingFont: "archivo-wide", nameSize: "huge", weight: "black",
      corners: "square", links: "solid", layout: "big",
    },
  },
  {
    name: "Night shift",
    style: { color: "#5b3a8e", header: "fade", headingFont: "geist", bodyFont: "geist", theme: "dark", card: "filled", jobs: "cards", hover: "lift", layout: "two" },
  },
  {
    name: "Gallery",
    style: {
      color: "#33393f", header: "plain", weight: "medium", nameSize: "medium", links: "text", layout: "three", photoShape: "square",
      corners: "square", width: "wide",
    },
  },
  {
    name: "Field notes",
    style: { color: "#1d5b49", header: "dots", headingFont: "literata", bodyFont: "literata", weight: "medium", page: "tint", layout: "list", jobs: "timeline", width: "narrow" },
  },
  {
    name: "Sunny",
    style: { color: "#f4c22b", header: "stripes", align: "center", headingFont: "bricolage", bodyFont: "figtree", corners: "round", page: "tint", card: "filled", links: "solid", portrait: "circle", hover: "lift", layout: "two" },
  },
  {
    name: "Poster",
    style: { color: "#99264d", header: "solid", headingFont: "fraunces", weight: "black", nameSize: "huge", bodyFont: "instrument", links: "icons", spacing: "airy", photoShape: "landscape" },
  },
];

function brightness(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Whether white text is easier to read on this color than black text. */
const needsWhite = (color: string) => 1.05 / (brightness(color) + 0.05) >= (brightness(color) + 0.05) / 0.055;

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
  const heading: Font = FONTS[s.headingFont];
  return {
    ...attributes,
    style: {
      "--accent": s.color,
      "--on-accent": needsWhite(s.color) ? "#ffffff" : "#111111",
      "--body": fontStyle(s.bodyFont).fontFamily,
      "--body-width": fontStyle(s.bodyFont).fontStretch,
      "--display": fontStyle(s.headingFont).fontFamily,
      "--display-width": heading.width ?? "100%",
      "--display-tracking": heading.tracking ?? "-0.03em",
      ...(custom && { "--page": s.pageColor }),
      ...(look.header === "photo" && banner && { "--banner": `url("${banner.src}")` }),
    } as CSSProperties,
  };
}
