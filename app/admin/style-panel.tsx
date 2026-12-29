"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { COLORS, DEFAULT_STYLE, EXACT_OF, FONT_IDS, FONTS, fontStyle, RANGES, type RangeKey, type Style } from "@/lib/style";
import type { SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { cx, FileButton, Icon, IconButton, uploadPhoto, useUploads, type IconName } from "./ui";

type Settings = Omit<Style, "color" | "pageColor" | "inkColor" | "exact" | "version" | "headingFont" | "bodyFont">;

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
  ink: {
    name: "Text color",
    choices: { auto: ["Automatic", <Icon key="i" name="auto" />], custom: ["Your own color", <Icon key="i" name="color" />] },
  },
  titleColor: {
    name: "Title color",
    choices: {
      ink: ["Same as text", letters(19, 560)],
      accent: ["Main color", <span key="a" className={styles.accentLetters}>Aa</span>],
    },
  },
  pattern: {
    name: "Paper",
    choices: {
      none: ["Blank", draw(page)],
      grid: ["Grid", draw([page, <path key="g" d="M11 4v22M18 4v22M25 4v22M5 9h30M5 15h30M5 21h30" stroke="currentColor" strokeWidth=".8" />])],
      dots: ["Dots", draw([page, ...[10, 16.5, 23, 29.5].flatMap((x) => [9, 15, 21].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1" />))])],
      lines: ["Lines", draw([page, <path key="l" d="M5 9h30M5 15h30M5 21h30" stroke="currentColor" strokeWidth=".8" />])],
    },
  },
  slant: {
    name: "Titles in italics",
    choices: {
      none: ["Off", letters(19, 540)],
      italic: ["On", <i key="i" className={styles.letters} style={{ fontSize: 19 }}>Aa</i>],
    },
  },
  letterCase: {
    name: "Capitals in titles",
    choices: {
      normal: ["As typed", letters(18, 540)],
      lower: ["all lowercase", <span key="l" className={styles.letters} style={{ fontSize: 18 }}>aa</span>],
      upper: ["ALL CAPITALS", <span key="u" className={styles.letters} style={{ fontSize: 16 }}>AA</span>],
    },
  },
  nav: {
    name: "Menu at the top",
    choices: {
      hide: ["Off", draw(page)],
      show: ["On", draw([page, box(7, 6, 7, 2), box(20, 6, 4, 2, 0.5), box(26, 6, 6, 2, 0.5), <path key="p" d="M4 11h32" stroke="currentColor" />])],
    },
  },
  headerLine: {
    name: "Line under the header",
    choices: {
      none: ["Off", draw([page, box(9, 8, 13, 2.5)])],
      line: ["On", draw([page, box(9, 8, 13, 2.5), <path key="p" d="M4 16h32" stroke="currentColor" strokeWidth="1.5" />])],
    },
  },
  portraitSide: {
    name: "Photo side",
    choices: {
      right: ["Right", draw([...lines(5, 11), <circle key="c" cx="30" cy="15" r="5" />])],
      left: ["Left", draw([<circle key="c" cx="10" cy="15" r="5" />, ...lines(20, 11)])],
    },
  },
  photoFit: {
    name: "Photos",
    choices: {
      fill: ["Fill the frame", draw(box(5, 5, 30, 20))],
      fit: ["Show all of it", draw([outline(5, 5, 30, 20), box(13, 6, 14, 18)])],
    },
  },
  photoEdge: {
    name: "Photo edge",
    choices: {
      line: ["Thin line", draw([box(8, 6, 24, 17, 0.25), outline(8, 6, 24, 17)])],
      none: ["None", draw(box(8, 6, 24, 17, 0.5))],
      shadow: ["Shadow", draw([box(10, 10, 24, 17, 0.25), box(8, 6, 24, 17)])],
    },
  },
  photoColor: {
    name: "Photo color",
    choices: {
      color: ["In color", <Icon key="i" name="color" />],
      gray: ["Black and white", <Icon key="i" name="auto" />],
      wake: ["Color on mouse over", <Icon key="i" name="sun" />],
    },
  },
  status: {
    name: "In progress and completed",
    choices: {
      groups: ["Two groups", draw([box(6, 2, 10, 2), box(6, 6, 13, 7, 0.5), box(6, 17, 10, 2), box(6, 21, 13, 7, 0.5), box(21, 21, 13, 7, 0.5)])],
      label: ["Label", draw([box(8, 4, 24, 14, 0.4), box(8, 22, 10, 2.5), box(23, 22, 9, 2.5)])],
      hide: ["Hidden", <Icon key="i" name="hidden" />],
    },
  },
  years: {
    name: "Years",
    choices: { show: ["Shown", <Icon key="i" name="shown" />], hide: ["Hidden", <Icon key="i" name="hidden" />] },
  },
  summaries: {
    name: "Summaries",
    choices: { show: ["Shown", <Icon key="i" name="shown" />], hide: ["Hidden", <Icon key="i" name="hidden" />] },
  },
  projectLayout: {
    name: "Layout",
    choices: {
      pictures: ["Pictures first", draw([box(7, 2, 26, 14), box(7, 19, 22, 2, 0.4), box(7, 23, 26, 2, 0.4), box(7, 27, 14, 2, 0.4)])],
      writing: ["Writing first", draw([box(7, 2, 22, 2, 0.4), box(7, 6, 26, 2, 0.4), box(7, 10, 14, 2, 0.4), box(7, 15, 26, 14)])],
      side: ["Side by side", draw([box(4, 5, 14, 2, 0.4), box(4, 10, 15, 2, 0.4), box(4, 15, 12, 2, 0.4), box(4, 20, 15, 2, 0.4), box(22, 4, 14, 21)])],
    },
  },
  gallery: {
    name: "Photos",
    choices: {
      grid: ["Grid", draw([box(6, 2, 28, 13), box(6, 17, 13, 11), box(21, 17, 13, 11)])],
      stack: ["One per row", draw([box(6, 2, 28, 12), box(6, 17, 28, 12)])],
      strip: ["Sideways strip", draw([box(2, 7, 13, 16), box(17, 7, 13, 16), box(32, 7, 8, 16, 0.5)])],
    },
  },
  facts: {
    name: "Year, role and tools",
    choices: {
      row: ["In a row", draw([4, 16, 28].flatMap((x) => [box(x, 10, 7, 2, 0.4), box(x, 15, 9, 2.5)]))],
      table: ["Table", draw([6, 13, 20].flatMap((y) => [box(5, y, 8, 2.5, 0.4), box(18, y, 16, 2.5)]))],
    },
  },
  nextLink: {
    name: "Link to the next project",
    choices: { show: ["Shown", <Icon key="i" name="shown" />], hide: ["Hidden", <Icon key="i" name="hidden" />] },
  },
  modelLook: {
    name: "3D look",
    choices: {
      drawing: ["Drawing", <Icon key="i" name="cube" />],
      solid: ["Solid", draw([<path key="a" d="M20 4l10 5.5-10 5.5-10-5.5z" opacity=".5" />, <path key="b" d="M10 9.5l10 5.5v11l-10-5.5z" />, <path key="c" d="M30 9.5l-10 5.5v11l10-5.5z" opacity=".75" />])],
      xray: ["X-ray", draw(<path d="M20 4l10 5.5v11L20 26l-10-5.5v-11zM10 9.5l10 5.5 10-5.5M20 15v11M10 20.5l10-5.5 10 5.5M20 4v11" fill="none" stroke="currentColor" />)],
    },
  },
  modelSizes: {
    name: "3D sizes",
    choices: { show: ["Shown", <Icon key="i" name="size" />], hide: ["Hidden", <Icon key="i" name="hidden" />] },
  },
  modelSpin: {
    name: "3D spin",
    choices: { slow: ["Slow", <Icon key="i" name="redo" />], none: ["Off", <Icon key="i" name="none" />] },
  },
  modelBack: {
    name: "3D background",
    choices: { tile: ["Gray", draw(box(5, 5, 30, 20, 0.4))], none: ["None", draw(outline(5, 5, 30, 20))] },
  },
  dates: {
    name: "Dates",
    choices: {
      right: ["Right", draw([...lines(5, 11), box(27, 11, 8, 2.5, 0.6)])],
      left: ["Left", draw([box(5, 11, 8, 2.5, 0.6), ...lines(18, 11)])],
      below: ["Below", draw([box(8, 7, 18, 2.5), box(8, 13, 9, 2.5, 0.6), box(8, 19, 22, 2, 0.4)])],
    },
  },
  logoShape: {
    name: "Logo shape",
    choices: {
      match: ["Like the corners", draw(box(12, 7, 16, 16, 1, 4))],
      circle: ["Circle", draw(<circle cx="20" cy="15" r="8" />)],
      hide: ["No logos", <Icon key="i" name="hidden" />],
    },
  },
  logoColor: {
    name: "Logo color",
    choices: { color: ["In color", <Icon key="i" name="color" />], gray: ["Black and white", <Icon key="i" name="auto" />] },
  },
  jobLines: {
    name: "Lines between jobs",
    choices: {
      none: ["Off", draw([...lines(8, 5), ...lines(8, 18)])],
      line: ["On", draw([...lines(8, 4), <path key="p" d="M8 15h24" stroke="currentColor" />, ...lines(8, 19)])],
    },
  },
  sectionLayout: {
    name: "Section titles",
    choices: {
      stack: ["Above", draw([box(6, 3, 12, 2.5), box(6, 9, 28, 17, 0.5)])],
      side: ["Beside", draw([box(3, 5, 8, 2.5), box(15, 5, 22, 20, 0.5)])],
    },
  },
  sectionLines: {
    name: "Lines between sections",
    choices: {
      none: ["Off", draw([box(8, 3, 24, 9, 0.5), box(8, 18, 24, 9, 0.5)])],
      line: ["On", draw([box(8, 2, 24, 9, 0.5), <path key="p" d="M8 15h24" stroke="currentColor" strokeWidth="1.5" />, box(8, 19, 24, 9, 0.5)])],
    },
  },
  motion: {
    name: "Movement",
    choices: { none: ["None", <Icon key="i" name="none" />], fade: ["Fade in while scrolling", <Icon key="i" name="lift" />] },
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

/* Exact sizes, and what the ready-made ones come to. */
const EXACT: Record<RangeKey, { name: string; unit: string; base: (s: Style) => number }> = {
  name: { name: "Name size", unit: "px", base: (s) => ({ small: 30, medium: 44, large: 64, huge: 112 })[s.nameSize] },
  text: { name: "Text size", unit: "px", base: (s) => ({ small: 14, medium: 15, large: 17 })[s.textSize] },
  leading: { name: "Line height", unit: "", base: () => 1.6 },
  tracking: { name: "Letter spacing", unit: "em", base: () => 0 },
  portrait: { name: "Photo size", unit: "px", base: () => 104 },
  gap: { name: "Space between projects", unit: "px", base: () => 88 },
  logo: { name: "Logo size", unit: "px", base: (s) => ({ small: 36, medium: 48, large: 64 })[s.logoSize] },
  column: { name: "Page width", unit: "px", base: (s) => ({ narrow: 640, normal: 800, wide: 1120 })[s.width] },
  space: { name: "Spacing", unit: "x", base: (s) => ({ tight: 0.65, normal: 1, airy: 1.5 })[s.spacing] },
  radius: { name: "Corner size", unit: "px", base: (s) => ({ square: 0, soft: 8, round: 18 })[s.corners] },
};

const OTHER_NAMES: Record<string, string> = {
  color: "Main color",
  pageColor: "Background color",
  inkColor: "Text color",
  headingFont: "Heading font",
  bodyFont: "Text font",
};

/** What to call a setting and its value in the list of changes. */
export const styleName = (key: string) => OPTIONS[key as keyof Settings]?.name ?? OTHER_NAMES[key] ?? key;
export function styleValue(key: string, value: unknown): string {
  if (key === "headingFont" || key === "bodyFont") return FONTS[value as Style["bodyFont"]].name;
  if (key === "color") return COLORS.find((c) => c.value === value)?.name ?? String(value);
  const choices = OPTIONS[key as keyof Settings]?.choices as Record<string, Option> | undefined;
  return choices?.[value as string]?.[0] ?? String(value);
}
export const exactName = (key: RangeKey) => EXACT[key].name;
export const exactValue = (key: RangeKey, n: number | undefined) => (n === undefined ? "Automatic" : `${n}${EXACT[key].unit}`);

type Row = keyof Settings | { exact: RangeKey };
const TABS: { id: string; icon: IconName; name: string; on: "both" | "site" | "project"; rows: Row[] }[] = [
  { id: "color", icon: "color", name: "Color", on: "both", rows: ["page", "theme", "ink", "titleColor", "pattern"] },
  {
    id: "text",
    icon: "text",
    name: "Text",
    on: "both",
    rows: ["nameSize", { exact: "name" }, "weight", "slant", "letterCase", "headings", "textSize", { exact: "text" }, { exact: "leading" }, { exact: "tracking" }],
  },
  { id: "header", icon: "header", name: "Header", on: "both", rows: ["header", "headerSize", "headerLine", "align", "links", "nav"] },
  { id: "you", icon: "photo", name: "Your photo", on: "site", rows: ["portrait", "portraitSide", { exact: "portrait" }] },
  {
    id: "projects",
    icon: "bullet",
    name: "Projects on the home page",
    on: "site",
    rows: ["layout", { exact: "gap" }, "photoShape", "photoFit", "photoEdge", "photoColor", "card", "hover", "status", "years", "summaries", "tools"],
  },
  { id: "project", icon: "cube", name: "Project pages", on: "both", rows: ["projectLayout", "gallery", "facts", "modelLook", "modelSizes", "modelSpin", "modelBack", "nextLink"] },
  { id: "experience", icon: "work", name: "Experience", on: "site", rows: ["jobs", "dates", "jobLines", "logoShape", "logoColor", "logoSize", { exact: "logo" }] },
  {
    id: "page",
    icon: "page",
    name: "Page",
    on: "both",
    rows: ["width", { exact: "column" }, "spacing", { exact: "space" }, "corners", { exact: "radius" }, "sectionLayout", "sectionLines", "motion"],
  },
];
/** These only do something on the home page. */
const HOME_ONLY: Row[] = ["sectionLayout", "sectionLines"];
/** These only show on home, but a project can still have its own. */
const PROJECT_EXTRA: Row[] = ["photoEdge", "photoColor"];

/**
 * `value` is what the page looks like now. `own` holds the settings made here: all of them
 * for the site, or only what one project does differently.
 */
export function StylePanel({
  value,
  own,
  project,
  scope,
  banner,
  onScope,
  onChange,
  onBanner,
  onClose,
}: {
  value: Style;
  own: Partial<Style>;
  /** The open project's name, or "" on the home page. */
  project: string;
  scope: "site" | "project";
  banner: SiteImage | null;
  onScope: (scope: "site" | "project") => void;
  onChange: (change: (own: Partial<Style>) => Partial<Style>) => void;
  onBanner: (banner: SiteImage | null) => void;
  onClose: () => void;
}) {
  const [picked, setTab] = useState("color");
  const { busy, error, run } = useUploads();
  const one = scope === "project";
  const tabs = TABS.filter((t) => t.on === "both" || t.on === scope);
  const tab = tabs.find((t) => t.id === picked) ?? tabs[0];
  const custom = !COLORS.some((c) => c.value === value.color);
  const resetName = one ? "Same as the site" : "Back to the default";

  const set = (patch: Partial<Style>) =>
    onChange((now) => {
      const exact = { ...now.exact };
      // Picking a ready-made size replaces the exact one.
      for (const key of Object.keys(patch) as (keyof Style)[]) if (EXACT_OF[key]) delete exact[EXACT_OF[key]];
      return { ...now, ...patch, exact };
    });
  const reset = (...keys: (keyof Style)[]) =>
    onChange((now) => {
      const next = { ...now };
      for (const key of keys) {
        if (one) delete next[key];
        else Object.assign(next, { [key]: DEFAULT_STYLE[key] });
      }
      return next;
    });
  const setExact = (key: RangeKey, n?: number) =>
    onChange((now) => {
      const exact = { ...now.exact };
      if (n === undefined) delete exact[key];
      else exact[key] = n;
      return { ...now, exact };
    });
  const changed = (key: keyof Style) => (one ? key in own : own[key] !== DEFAULT_STYLE[key]);

  const resetButton = (on: boolean, name: string, onClick: () => void) =>
    on && <IconButton icon="undo" label={`${name}: ${resetName.toLowerCase()}`} data-tip={resetName} onClick={onClick} />;

  const row = (item: Row) => {
    if (typeof item === "object") return exactRow(item.exact);
    const choices = Object.entries(OPTIONS[item].choices) as [string, Option][];
    const { name } = OPTIONS[item];
    return (
      <fieldset key={item} className={styles.choices}>
        <legend>
          {name} <span>{choices.find(([id]) => id === value[item])?.[1][0]}</span>
        </legend>
        {resetButton(changed(item), name, () => reset(item))}
        <div className={styles.pictures}>
          {choices.map(([id, [choice, picture]]) => (
            <label key={id} title={choice}>
              <input
                type="radio"
                name={`style-${item}`}
                aria-label={choice}
                checked={value[item] === id}
                onChange={() => set({ [item]: id } as Partial<Style>)}
              />
              {picture}
            </label>
          ))}
        </div>
        {item === "page" && value.page === "custom" && colorPick("pageColor", "Background color")}
        {item === "ink" && value.ink === "custom" && colorPick("inkColor", "Text color")}
      </fieldset>
    );
  };

  const exactRow = (key: RangeKey) => {
    const [min, max, step] = RANGES[key];
    const { name, unit, base } = EXACT[key];
    const n = value.exact[key] ?? base(value);
    return (
      <div key={key} className={styles.slider}>
        <label htmlFor={`exact-${key}`}>{name}</label>
        <output>{`${n}${unit}`}</output>
        {resetButton(own.exact?.[key] !== undefined, name, () => setExact(key))}
        <input
          id={`exact-${key}`}
          type="range"
          min={min}
          max={max}
          step={step}
          value={n}
          onChange={(e) => setExact(key, Number(e.target.value))}
        />
      </div>
    );
  };

  const colorPick = (key: "pageColor" | "inkColor", name: string) => (
    <input
      className={styles.colorPick}
      type="color"
      aria-label={name}
      value={value[key]}
      onChange={(e) => set({ [key]: e.target.value })}
    />
  );

  const fonts = (key: "headingFont" | "bodyFont") => (
    <label className={styles.fontPick}>
      {OTHER_NAMES[key]}
      <select value={value[key]} style={fontStyle(value[key])} onChange={(e) => set({ [key]: e.target.value } as Partial<Style>)}>
        {FONT_IDS.map((id) => (
          <option key={id} value={id} style={fontStyle(id)}>
            {FONTS[id].name}
          </option>
        ))}
      </select>
    </label>
  );

  const rows = one ? tab.rows.filter((r) => !HOME_ONLY.includes(r)).concat(tab.id === "project" ? PROJECT_EXTRA : []) : tab.rows;

  return (
    <aside
      id="side-panel"
      className={styles.stylePanel}
      aria-label="Style"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={styles.styleHead}>
        <div className={styles.tabs} role="group" aria-label="Style settings">
          {tabs.map((t) => (
            <IconButton key={t.id} icon={t.icon} label={t.name} aria-pressed={tab.id === t.id} onClick={() => setTab(t.id)} />
          ))}
        </div>
        <IconButton id="side-close" icon="close" label="Close style" onClick={onClose} />
      </div>

      <div className={styles.settings}>
        {project && (
          <div className={styles.scope} role="group" aria-label="What to style">
            <button type="button" aria-pressed={one} onClick={() => onScope("project")}>
              This project
            </button>
            <button type="button" aria-pressed={!one} onClick={() => onScope("site")}>
              Whole site
            </button>
          </div>
        )}
        <h2>{tab.name}</h2>

        {tab.id === "color" && (
          <fieldset className={styles.choices}>
            <legend>
              Main color <span>{COLORS.find((c) => c.value === value.color)?.name ?? "Your own"}</span>
            </legend>
            {resetButton(changed("color"), "Main color", () => reset("color"))}
            <div className={styles.swatches}>
              {COLORS.map((c) => (
                <label key={c.value} className={styles.swatch} style={{ background: c.value }} title={c.name}>
                  <input
                    type="radio"
                    name="style-color"
                    aria-label={c.name}
                    checked={value.color === c.value}
                    onChange={() => set({ color: c.value })}
                  />
                </label>
              ))}
              <label
                className={cx(styles.swatch, styles.anyColor)}
                data-on={custom || undefined}
                style={custom ? { background: value.color } : undefined}
                title="Pick any color"
              >
                <input type="color" aria-label="Pick any main color" value={value.color} onChange={(e) => set({ color: e.target.value })} />
              </label>
            </div>
          </fieldset>
        )}
        {tab.id === "text" && (
          <>
            {fonts("headingFont")}
            {fonts("bodyFont")}
          </>
        )}
        {rows.map((item) => (item === "theme" && value.page === "custom" ? null : row(item)))}

        {tab.id === "header" && value.header === "photo" && !one && (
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
              Header photo
            </FileButton>
            {banner && <IconButton icon="trash" label="Remove header photo" disabled={busy} onClick={() => onBanner(null)} />}
          </div>
        )}
        <p className={styles.error} role="alert">
          {error}
        </p>
      </div>
    </aside>
  );
}
