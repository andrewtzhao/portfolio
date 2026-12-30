"use client";

import { useState, type CSSProperties, type ReactNode, useSyncExternalStore } from "react";
import { COLORS, DEFAULT_STYLE, fixedMode, FONT_IDS, FONTS, fontStyle, gradientColors, type FontId, type FontPick, RANGES, type RangeKey, type Style, titleSize } from "@/lib/style";
import type { OwnFont, SiteImage } from "@/lib/types";
import styles from "./admin.module.css";
import { uploadFile } from "./actions";
import { canCrop, Cropper } from "./crop";
import { MenuButton } from "./menu";
import { cx, FileButton, Icon, IconButton, useUploads, type IconName } from "./ui";
import { uploadPhoto } from "./upload";

type Settings = Omit<Style, "color" | "pageColor" | "inkColor" | "gradientFrom" | "gradientTo" | "gradientIn" | "exact" | "version" | "headingFont" | "bodyFont">;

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
      gradient: ["Gradient", draw([page, ...[0, 1, 2, 3, 4].map((i) => box(4 + i * 6.4, 3, 6.6, 13, 1 - i * 0.2, 0))])],
      photo: ["Photo", draw([page, <path key="p" d="M5 21l8-9 6 6 4-4 12 10v2H5z" />, <circle key="c" cx="27" cy="9" r="2.5" />])],
    },
  },
  gradientWay: {
    name: "Gradient direction",
    choices: {
      down: ["Down", draw([0, 1, 2, 3].map((i) => box(4, 3 + i * 6, 32, 6.2, 1 - i * 0.25, 0)))],
      across: ["Across", draw([0, 1, 2, 3].map((i) => box(4 + i * 8, 3, 8.2, 24, 1 - i * 0.25, 0)))],
      diagonal: ["Diagonal", draw([<path key="a" d="M4 3h14L4 17z" />, <path key="b" d="M18 3h14L4 27V17z" opacity=".6" />, <path key="c" d="M32 3h4v24H4z" opacity=".25" />])],
      glow: ["Glow", draw([box(4, 3, 32, 24, 0.2, 0), <path key="a" d="M6 3a14 17 0 0 0 28 0z" opacity=".5" />, <path key="b" d="M12 3a8 9 0 0 0 16 0z" />])],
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
  videoPlay: {
    name: "Videos",
    choices: { click: ["Play when clicked", <Icon key="i" name="play" />], loop: ["Play by themselves, without sound", <Icon key="i" name="redo" />] },
  },
  coverVideo: {
    name: "Cover videos",
    choices: {
      hover: ["Play on mouse over", <Icon key="i" name="play" />],
      loop: ["Always play", <Icon key="i" name="redo" />],
      off: ["Show a picture", <Icon key="i" name="photo" />],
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
  projectCover: {
    name: "Cover",
    choices: {
      below: ["Below the title", draw([box(7, 3, 18, 3), box(7, 8, 12, 2, 0.4), box(7, 13, 26, 14)])],
      above: ["Above the title", draw([box(7, 3, 26, 14), box(7, 20, 18, 3), box(7, 25, 12, 2, 0.4)])],
      banner: ["Banner", draw([box(0, 0, 40, 15, 1, 0), box(7, 19, 18, 3), box(7, 24, 12, 2, 0.4)])],
    },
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
  arrange: {
    name: "Home page",
    choices: {
      sections: ["Sections", draw([box(6, 3, 28, 9), box(6, 15, 28, 3, 0.5), box(6, 21, 28, 3, 0.5)])],
      bento: ["Bento", draw([box(4, 3, 17, 14), box(23, 3, 13, 6, 0.5), box(23, 11, 13, 16, 0.75), box(4, 19, 8, 8, 0.5), box(14, 19, 7, 8, 0.75)])],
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
  title: { name: "Title size", unit: "px", base: titleSize },
  leading: { name: "Line height", unit: "", base: () => 1.6 },
  tracking: { name: "Letter spacing", unit: "em", base: () => 0 },
  portrait: { name: "Photo size", unit: "px", base: () => 104 },
  gap: { name: "Space between projects", unit: "px", base: () => 88 },
  logo: { name: "Logo size", unit: "px", base: (s) => ({ small: 36, medium: 48, large: 64 })[s.logoSize] },
  column: { name: "Page width", unit: "px", base: (s) => ({ narrow: 640, normal: s.arrange === "bento" ? 1040 : 800, wide: 1120 })[s.width] },
  space: { name: "Spacing", unit: "x", base: (s) => ({ tight: 0.65, normal: 1, airy: 1.5 })[s.spacing] },
  radius: { name: "Corner size", unit: "px", base: (s) => ({ square: 0, soft: 8, round: 18 })[s.corners] },
};

const OTHER_NAMES: Record<string, string> = {
  color: "Main color",
  pageColor: "Background color",
  inkColor: "Text color",
  gradientFrom: "Gradient start",
  gradientTo: "Gradient end",
  headingFont: "Heading font",
  bodyFont: "Text font",
};

/** What to call a setting and its value in the list of changes. */
export const styleName = (key: string) => OPTIONS[key as keyof Settings]?.name ?? OTHER_NAMES[key] ?? key;
export const fontName = (id: FontPick, own: OwnFont[]) => own.find((f) => `own-${f.id}` === id)?.name ?? FONTS[id as FontId]?.name ?? "A removed font";
export function styleValue(key: string, value: unknown, own: OwnFont[] = []): string {
  if (key === "headingFont" || key === "bodyFont") return fontName(value as FontPick, own);
  if (key === "color") return COLORS.find((c) => c.value === value)?.name ?? String(value);
  const choices = OPTIONS[key as keyof Settings]?.choices as Record<string, Option> | undefined;
  return choices?.[value as string]?.[0] ?? String(value);
}
export const exactName = (key: RangeKey) => EXACT[key].name;
export const exactValue = (key: RangeKey, n: number | undefined) => (n === undefined ? "Automatic" : `${n}${EXACT[key].unit}`);

type Row = keyof Settings | "color" | "headingFont" | "bodyFont" | { exact: RangeKey };
type Set = { name: string; main: Row[]; more?: Row[] };
type Group = Set & { id: string; icon: IconName; on: "both" | "site" | "project" };

/** Settings by what they change. The rarely used ones wait under More. */
const GROUPS: Group[] = [
  { id: "look", icon: "color", name: "Look", on: "both", main: ["color", "page", "theme", { exact: "radius" }], more: ["ink", "titleColor", "pattern", "motion"] },
  {
    id: "text",
    icon: "text",
    name: "Text",
    on: "both",
    main: ["headingFont", "bodyFont", { exact: "title" }, { exact: "text" }, { exact: "name" }, "weight"],
    more: ["headings", { exact: "leading" }, { exact: "tracking" }, "slant", "letterCase"],
  },
  { id: "layout", icon: "page", name: "Page", on: "both", main: ["arrange", { exact: "column" }, { exact: "space" }, "nav"], more: ["sectionLayout", "sectionLines"] },
  { id: "header", icon: "header", name: "Header", on: "both", main: ["header", "gradientWay", "align", "links"], more: ["headerSize", "headerLine", "portrait", { exact: "portrait" }, "portraitSide"] },
  {
    id: "projects",
    icon: "photo",
    name: "Projects",
    on: "site",
    main: ["layout", "photoShape", "card", "status"],
    more: [{ exact: "title" }, { exact: "text" }, { exact: "gap" }, "hover", "coverVideo", "photoFit", "photoEdge", "photoColor", "years", "summaries", "tools"],
  },
  { id: "experience", icon: "work", name: "Experience", on: "site", main: ["jobs", { exact: "logo" }, "dates"], more: ["logoShape", "logoColor", "jobLines"] },
  {
    id: "project",
    icon: "cube",
    name: "Project pages",
    on: "both",
    main: ["projectCover", "projectLayout", "gallery", "facts"],
    more: ["videoPlay", "photoEdge", "photoColor", "modelLook", "modelSizes", "modelSpin", "modelBack", "nextLink"],
  },
];

/** What shows when you click a part of the page, by its data-area. */
const AREAS: Record<string, Set> = {
  header: { name: "Header", main: ["header", "gradientWay", "align", { exact: "name" }, "headingFont"], more: ["weight", "headerSize", "headerLine", "letterCase", "slant"] },
  photo: { name: "Your photo", main: ["portrait", { exact: "portrait" }, "portraitSide"] },
  links: { name: "Links", main: ["links"] },
  projects: GROUPS[4],
  experience: GROUPS[5],
  section: { name: "Section", main: [{ exact: "title" }, { exact: "text" }, "headings", "sectionLayout", "sectionLines", { exact: "space" }] },
  gallery: { name: "Photos and videos", main: ["projectCover", "gallery", "videoPlay", { exact: "radius" }], more: ["photoEdge", "photoColor"] },
  model: { name: "3D model", main: ["modelLook", "modelBack", "modelSizes", "modelSpin"] },
  facts: { name: "Details", main: ["facts"] },
  writing: { name: "Writing", main: ["bodyFont", { exact: "title" }, { exact: "text" }, { exact: "leading" }, "projectLayout"], more: ["headingFont", "headings", { exact: "tracking" }] },
};
/** These only do something on the home page. */
/** These do nothing on the bento grid. */
const NOT_BENTO: Row[] = ["layout", "card", "sectionLayout", "sectionLines", "photoShape"];
const HOME_ONLY: Row[] = ["arrange", "sectionLayout", "sectionLines", "portrait", "portraitSide"];

/** Seldom useful, so these only show once they are in use. */
const RARE: Row[] = ["pattern", "titleColor", "slant", "letterCase", "photoColor", "logoColor", "jobLines", "headerLine", "sectionLines", "modelBack"];

/** Settings that are only on or off: the value for off, then for on. */
const SWITCHES: { [K in keyof Settings]?: [Settings[K], Settings[K]] } = {
  headerLine: ["none", "line"], nav: ["hide", "show"], years: ["hide", "show"], summaries: ["hide", "show"], tools: ["hide", "show"],
  nextLink: ["hide", "show"], modelSizes: ["hide", "show"], modelSpin: ["none", "slow"], modelBack: ["none", "tile"], jobLines: ["none", "line"],
  sectionLines: ["none", "line"], motion: ["none", "fade"], slant: ["none", "italic"], titleColor: ["ink", "accent"],
};
const SWITCH_NAMES: { [K in keyof Settings]?: string } = { motion: "Fade in while scrolling", titleColor: "Titles in the main color", modelSpin: "Turn slowly", modelBack: "Background behind 3D", modelSizes: "Show 3D sizes" };

const rowName = (row: Row) =>
  typeof row === "object" ? EXACT[row.exact].name : row in OPTIONS ? (SWITCH_NAMES[row as keyof Settings] ?? OPTIONS[row as keyof Settings].name) : OTHER_NAMES[row];
const rowId = (row: Row) => (typeof row === "object" ? `exact-${row.exact}` : row);
const rowWords = (row: Row) =>
  `${rowName(row)} ${typeof row === "string" && row in OPTIONS ? Object.values(OPTIONS[row as keyof Settings].choices).map((c) => (c as Option)[0]).join(" ") : ""}`.toLowerCase();

/** Every setting by name, for the command menu. */
export const allSettings = GROUPS.flatMap((g) => [...g.main, ...(g.more ?? [])].filter((row) => !RARE.includes(row)).map((row) => ({ name: rowName(row), group: g.name, icon: g.icon })));

/* Your own fonts */

const WEIGHTS: [RegExp, string][] = [
  [/variable|\[wght|[-_ ]vf\b/i, "100 900"], [/thin|hairline/i, "100"], [/(extra|ultra)[-_ ]?light/i, "200"], [/semi[-_ ]?light/i, "300"], [/light|leicht/i, "300"],
  [/(semi|demi)[-_ ]?bold|halbfett/i, "600"], [/(extra|ultra)[-_ ]?bold/i, "800"], [/black|heavy/i, "900"], [/bold|fett/i, "700"], [/medium|kr[aä]ftig/i, "500"],
];
/** "Acme-BoldItalic.woff2" is the bold italic of Acme. */
function readFontName(file: string) {
  const name = file.replace(/\.\w+$/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
  const family = name
    .replace(/[-_ ]?(variable|\[[^\]]*\]|vf|thin|hairline|(extra|ultra|semi|demi)?[-_ ]?(light|bold)|black|heavy|medium|regular|normal|book|roman|italic|oblique|web)(?![a-z])/gi, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return { family: family || name, weight: WEIGHTS.find(([test]) => test.test(name))?.[1] ?? "400", italic: /italic|oblique|kursiv/i.test(name) };
}

/**
 * `value` is what the page looks like now. `own` holds the settings made here: all of them
 * for the site, or only what one project does differently.
 */
const DARK = () => matchMedia("(prefers-color-scheme: dark)");
function onDevice(changed: () => void) {
  const query = DARK();
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

export function StylePanel({
  value,
  own,
  project,
  scope,
  banner,
  fonts,
  area,
  start,
  onArea,
  onScope,
  onChange,
  onBanner,
  onFonts,
  onClose,
}: {
  value: Style;
  own: Partial<Style>;
  /** The open project's name, or "" on the home page. */
  project: string;
  scope: "site" | "project";
  banner: SiteImage | null;
  fonts: OwnFont[];
  /** The part of the page that was clicked. */
  area: string;
  /** What to search for when it opens. */
  start: string;
  onArea: (area: string) => void;
  onScope: (scope: "site" | "project") => void;
  onChange: (change: (own: Partial<Style>) => Partial<Style>) => void;
  onBanner: (banner: SiteImage | null) => void;
  onFonts: (change: (now: OwnFont[]) => OwnFont[]) => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState("look");
  const [cropping, setCropping] = useState(false);
  const [more, setMore] = useState("");
  const [query, setQuery] = useState(start);
  const { busy, error, run } = useUploads();
  const darkDevice = useSyncExternalStore(onDevice, () => DARK().matches, () => false);
  const one = scope === "project";
  const custom = !COLORS.some((c) => c.value === value.color);
  const resetName = one ? "Same as the site" : "Back to the default";

  const set = (patch: Partial<Style>) => onChange((now) => ({ ...now, ...patch }));
  const reset = (key: keyof Style) =>
    onChange((now) => {
      const next = { ...now };
      if (one) delete next[key];
      else Object.assign(next, { [key]: DEFAULT_STYLE[key] });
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

  const usable = (row: Row) =>
    !(row === "gradientWay" && value.header !== "gradient") && !(row === "headerLine" && value.header === "gradient") && !(one && HOME_ONLY.includes(row)) && !(value.arrange === "bento" && NOT_BENTO.includes(row)) && !(row === "theme" && value.page === "custom") && !(RARE.includes(row) && !changed(row as keyof Style));

  const resetButton = (on: boolean, name: string, onClick: () => void) =>
    on && <IconButton icon="undo" label={`${name}: ${resetName.toLowerCase()}`} data-tip={resetName} onClick={onClick} />;

  const colorPick = (key: "pageColor" | "inkColor", name: string) => (
    <input className={styles.colorPick} type="color" aria-label={name} value={value[key]} onChange={(e) => set({ [key]: e.target.value })} />
  );

  // Both are saved as they look right now, so what you pick is what you see.
  const mode = fixedMode(value) ?? (darkDevice ? "dark" : "light");
  const ends = gradientColors(value, mode);
  const setEnds = (gradientFrom: string, gradientTo: string) => set({ gradientFrom, gradientTo, gradientIn: mode });
  const endPick = (i: 0 | 1, name: string) => (
    <input className={styles.colorPick} type="color" aria-label={name} value={ends[i]} onChange={(e) => (i ? setEnds(ends[0], e.target.value) : setEnds(e.target.value, ends[1]))} />
  );

  const row = (item: Row): ReactNode => {
    if (!usable(item)) return null;
    if (typeof item === "object") return exactRow(item.exact);
    if (item === "color") return colorRow;
    if (item === "headingFont" || item === "bodyFont") return fontRow(item);
    const name = rowName(item);
    const flip = SWITCHES[item] as [string, string] | undefined;
    if (flip)
      return (
        <div key={item} className={styles.line}>
          <label htmlFor={`style-${item}`}>{name}</label>
          {resetButton(changed(item), name, () => reset(item))}
          <input
            id={`style-${item}`}
            type="checkbox"
            role="switch"
            className={styles.switch}
            checked={value[item] === flip[1]}
            onChange={(e) => set({ [item]: flip[Number(e.target.checked)] } as Partial<Style>)}
          />
        </div>
      );
    const choices = Object.entries(OPTIONS[item].choices) as [string, Option][];
    return (
      <fieldset key={item} className={styles.choices}>
        <legend>
          {name} <span>{choices.find(([id]) => id === value[item])?.[1][0]}</span>
        </legend>
        {resetButton(changed(item), name, () => reset(item))}
        <div className={styles.pictures}>
          {choices.map(([id, [choice, picture]]) => (
            <label key={id} title={choice}>
              <input type="radio" name={`style-${item}`} aria-label={choice} checked={value[item] === id} onChange={() => set({ [item]: id } as Partial<Style>)} />
              {picture}
            </label>
          ))}
        </div>
        {item === "page" && value.page === "custom" && colorPick("pageColor", "Background color")}
        {item === "ink" && value.ink === "custom" && colorPick("inkColor", "Text color")}
        {item === "header" && value.header === "gradient" && (
          <div className={styles.twoColors}>
            {endPick(0, "Gradient start")}
            {endPick(1, "Gradient end")}
            <IconButton icon="swap" label="Swap colors" onClick={() => setEnds(ends[1], ends[0])} />
          </div>
        )}
        {item === "header" && value.header === "photo" && !one && (
          <div className={styles.panelActions}>
            <FileButton
              className={styles.button}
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
              {banner ? "Change photo" : "Choose a photo"}
            </FileButton>
            {banner && canCrop(banner) && <IconButton icon="crop" label="Crop header photo" disabled={busy} onClick={() => setCropping(true)} />}
            {banner && cropping && <Cropper image={banner} onDone={(cut) => onBanner({ ...banner, ...cut })} onClose={() => setCropping(false)} />}
            {banner && <IconButton icon="trash" label="Remove header photo" disabled={busy} onClick={() => onBanner(null)} />}
          </div>
        )}
      </fieldset>
    );
  };

  const exactRow = (key: RangeKey) => {
    const [min, max, step] = RANGES[key];
    const { name, unit, base } = EXACT[key];
    const n = value.exact[key] ?? base(value);
    return (
      <div key={key} className={styles.line}>
        <label htmlFor={`exact-${key}`}>{name}</label>
        {resetButton(own.exact?.[key] !== undefined, name, () => setExact(key))}
        <input id={`exact-${key}`} type="range" min={min} max={max} step={step} value={n} onChange={(e) => setExact(key, Number(e.target.value))} />
        <output>{`${n}${unit}`}</output>
      </div>
    );
  };

  const colorRow = (
    <fieldset key="color" className={styles.choices}>
      <legend>
        Main color <span>{COLORS.find((c) => c.value === value.color)?.name ?? "Your own"}</span>
      </legend>
      {resetButton(changed("color"), "Main color", () => reset("color"))}
      <div className={styles.swatches}>
        {COLORS.map((c) => (
          <label key={c.value} className={styles.swatch} style={{ background: c.value }} title={c.name}>
            <input type="radio" name="style-color" aria-label={c.name} checked={value.color === c.value} onChange={() => set({ color: c.value })} />
          </label>
        ))}
        <label className={cx(styles.swatch, styles.anyColor)} data-on={custom || undefined} style={custom ? { background: value.color } : undefined} title="Pick any color">
          <input type="color" aria-label="Pick any main color" value={value.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      </div>
    </fieldset>
  );

  const addFonts = (key: "headingFont" | "bodyFont") => (files: File[]) => {
    const added: Record<string, string> = {};
    run(files, async (file) => {
      if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) return "Use a TTF, OTF, WOFF or WOFF2 file.";
      if (/trial|\btest\b|unlicensed/i.test(file.name)) return "This is a trial font. Its license doesn't cover public websites.";
      if (file.size > 3_900_000) return "This is over 4 MB. Use the WOFF2 version.";
      const form = new FormData();
      form.set("file", file);
      const sent = await uploadFile(form);
      if (!sent.ok) return sent.error;
      const { family, weight, italic } = readFontName(file.name);
      const known = fonts.find((f) => f.name === family)?.id;
      const id = (added[family] ??= known ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      onFonts((now) => {
        const entry = { src: sent.src, weight, italic };
        const old = now.find((f) => f.id === id);
        if (!old) return [...now, { id, name: family, files: [entry] }];
        return now.map((f) => (f.id === id ? { ...f, files: [...f.files.filter((x) => x.weight !== weight || x.italic !== italic), entry] } : f));
      });
      set({ [key]: `own-${id}` } as Partial<Style>);
      return "";
    });
  };

  const fontRow = (key: "headingFont" | "bodyFont") => (
    <div key={key} className={styles.line}>
      <label htmlFor={`style-${key}`}>{OTHER_NAMES[key]}</label>
      {resetButton(changed(key), OTHER_NAMES[key], () => reset(key))}
      <select id={`style-${key}`} value={value[key]} style={fontStyle(value[key])} onChange={(e) => set({ [key]: e.target.value } as Partial<Style>)}>
        {fonts.length > 0 && (
          <optgroup label="Yours">
            {fonts.map((f) => (
              <option key={f.id} value={`own-${f.id}`}>
                {f.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Ready to use">
          {FONT_IDS.map((id) => (
            <option key={id} value={id} style={fontStyle(id)}>
              {FONTS[id].name}
            </option>
          ))}
        </optgroup>
      </select>
      <FileButton label="Upload your own font" className={styles.iconButton} accept=".ttf,.otf,.woff,.woff2" multiple disabled={busy} onPick={addFonts(key)}>
        <Icon name={busy ? "wait" : "upload"} />
      </FileButton>
    </div>
  );

  const rows = (id: string, { main, more: rest = [] }: Set) => {
    const extra = rest.filter(usable);
    return (
      <div className={styles.settings}>
        {main.map(row)}
        {id === "text" && fonts.length > 0 && (
          <ul className={styles.ownFonts}>
            {fonts.map((f) => (
              <li key={f.id}>
                <span style={fontStyle(`own-${f.id}`)}>{f.name}</span>
                <small>{f.files.length === 1 ? "1 file" : `${f.files.length} files`}</small>
                <MenuButton label={`Options for ${f.name}`} icon="more" items={() => [{ name: "Remove this font", icon: "trash", danger: true, run: () => onFonts((now) => now.filter((x) => x.id !== f.id)) }]} />
              </li>
            ))}
          </ul>
        )}
        {more === id && extra.map(row)}
        {extra.length > 0 && (
          <button type="button" className={styles.moreButton} aria-expanded={more === id} onClick={() => setMore(more === id ? "" : id)}>
            {more === id ? "Less" : "More"}
            <Icon name={more === id ? "up" : "down"} />
          </button>
        )}
      </div>
    );
  };

  const groups = GROUPS.filter((g) => g.on === "both" || g.on === scope);
  const words = query.trim().toLowerCase();
  const seen: string[] = [];
  const found = groups
    .map((g) => ({
      ...g,
      hits: [...g.main, ...(g.more ?? [])].filter((r) => {
        if (!usable(r) || seen.includes(rowId(r)) || !(`${g.name.toLowerCase()} ${rowWords(r)}`).includes(words)) return false;
        seen.push(rowId(r));
        return true;
      }),
    }))
    .filter((g) => g.hits.length);
  const part = AREAS[area];

  return (
    <aside
      id="side-panel"
      className={styles.stylePanel}
      aria-label="Customize"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={styles.styleHead}>
        <div className={styles.menuSearch}>
          <Icon name="search" />
          <input id="style-search" value={query} placeholder="Find a setting" aria-label="Find a setting" onChange={(e) => setQuery(e.target.value)} />
        </div>
        <IconButton id="side-close" icon="close" label="Close" onClick={onClose} />
      </div>
      {project && (
        <div className={styles.scopeRow}>
          <div className={styles.scope} role="group" aria-label="What to change">
            <button type="button" aria-pressed={one} onClick={() => onScope("project")}>
              This project
            </button>
            <button type="button" aria-pressed={!one} onClick={() => onScope("site")}>
              Whole site
            </button>
          </div>
        </div>
      )}
      <p className={styles.error} role="alert">
        {error}
      </p>

      {words ? (
        found.length ? (
          found.map((g) => (
            <section key={g.id} className={styles.found}>
              <h2>{g.name}</h2>
              <div className={styles.settings}>{g.hits.map(row)}</div>
            </section>
          ))
        ) : (
          <p className={styles.nothing}>Nothing found</p>
        )
      ) : part ? (
        <section>
          <button type="button" className={styles.areaBack} onClick={() => onArea("")}>
            <Icon name="back" />
            All settings
          </button>
          <h2 className={styles.areaTitle}>{part.name}</h2>
          {rows(`area-${area}`, part)}
        </section>
      ) : (
        groups.map((g) => (
          <section key={g.id} className={styles.settingGroup} data-open={open === g.id || undefined}>
            <h2>
              <button type="button" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? "" : g.id)}>
                <Icon name={g.icon} />
                {g.name}
                <Icon name={open === g.id ? "up" : "down"} />
              </button>
            </h2>
            {open === g.id && rows(g.id, g)}
          </section>
        ))
      )}
    </aside>
  );
}
