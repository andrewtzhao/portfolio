import type { Style } from "./style";

export type { Style };

export type SiteLink = { label: string; url: string };

export type SiteImage = { src: string; width: number; height: number; caption: string; size?: "wide" | "large" | "half" | "third"; /** The whole photo, and the part of it that was kept, from 0 to 1. */ from?: { src: string; width: number; height: number; box: { x: number; y: number; w: number; h: number } }; /** A video this picture stands for: an uploaded file, or a YouTube or Vimeo link. */ video?: string };

/** A 3D model, stored as .glb. The sizes in the file, times 1000, are in `unit`. */
export type SiteModel = { src: string; unit: "mm" | "in" };

export type Project = {
  id: string;
  title: string;
  year: string;
  /** One or two sentences, shown on the home page. */
  summary: string;
  /** The rest is only on the project's own page. */
  role: string;
  tools: string;
  /** Plain text. See lib/blocks.ts for the format. */
  body: string;
  links: SiteLink[];
  /** The first photo is also the small picture on the home page. */
  images: SiteImage[];
  model: SiteModel | null;
  /** How wide it is on the home page. "" follows the layout. */
  size: "" | "wide" | "half";
  /** Style settings that are different on this project's page. */
  look: Partial<Style>;
  /** Still being worked on. Everything else counts as completed. */
  inProgress: boolean;
  hidden: boolean;
};

export type Experience = {
  id: string;
  role: string;
  company: string;
  dates: string;
  description: string;
  url: string;
  /** An uploaded picture. Without one, the site shows the first letter of the company. */
  logo: string;
  hidden: boolean;
};

export type SectionItem = { id: string; title: string; detail: string; date: string; url: string };

/** A section you added. "text" uses `text`, "photos" uses `images`, the rest use `items`. */
export type Section = {
  id: string;
  kind: "list" | "skills" | "text" | "numbers" | "quotes" | "photos";
  title: string;
  text: string;
  images: SiteImage[];
  items: SectionItem[];
  hidden: boolean;
};

/** One tile of the bento grid. `id` is a project, a section or "experience". */
export type Tile = { id: string; w: number; h: number };

/** Your own code. It runs on the public pages, never in the editor itself. */
export type Snippet = {
  id: string;
  name: string;
  kind: "js" | "css" | "html";
  where: "all" | "home" | "projects" | "resume";
  on: boolean;
  code: string;
};

/** A font you uploaded, with a file for each weight. */
export type OwnFont = { id: string; name: string; files: { src: string; weight: string; italic: boolean }[] };

export type Site = {
  name: string;
  intro: string;
  photo: SiteImage | null;
  /** Shown behind the header when the header style is "photo". */
  banner: SiteImage | null;
  style: Style;
  links: SiteLink[];
  /** Section titles. Blank hides them. */
  projectsTitle: string;
  experienceTitle: string;
  /** Titles of the two groups of projects, once something is in progress. */
  progressTitle: string;
  doneTitle: string;
  projects: Project[];
  experience: Experience[];
  sections: Section[];
  /** "projects", "experience" and section ids, top to bottom. */
  order: string[];
  /** The home page as a bento grid: what goes where, four columns wide. New things go last. */
  tiles: Tile[];
  resume: {
    /** Blank uses the intro. */
    summary: string;
    /** Ids of what to leave off the resume. */
    hidden: string[];
  };
  code: Snippet[];
  fonts: OwnFont[];
  /** A line at the bottom of every page. */
  footer: string;
};
