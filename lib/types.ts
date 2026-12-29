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
};

export type Site = {
  name: string;
  intro: string;
  links: SiteLink[];
  projects: Project[];
  experience: Experience[];
};
