import type { Style } from "./style";

export type { Style };

export type SiteLink = { label: string; url: string };

export type SiteImage = { src: string; width: number; height: number; caption: string };

export type Project = {
  id: string;
  title: string;
  year: string;
  /** One or two sentences, shown on the home page. */
  summary: string;
  /** The rest is only on the project's own page. */
  role: string;
  tools: string;
  /** Plain text. Blank line = new paragraph, "## " = heading, "- " = bullet. */
  body: string;
  links: SiteLink[];
  /** The first photo is also the small picture on the home page. */
  images: SiteImage[];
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
};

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
  projects: Project[];
  experience: Experience[];
  /** A line at the bottom of every page. */
  footer: string;
};
