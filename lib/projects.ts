import type { Style } from "./style";
import type { Project, Site, SiteImage, Tile } from "./types";

/** Page addresses come from the title: "Solar Car" lives at /projects/solar-car. */
export function withSlugs(projects: Project[]): (Project & { slug: string })[] {
  const used = new Set<string>();
  return projects.map((project) => {
    const base =
      project.title
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "project";
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    return { ...project, slug };
  });
}

/** A project only gets its own page once there is more to say than the summary. */
export const hasPage = (p: Project) => 
  Boolean(p.body || p.model || p.images.length || p.links.length || p.role || p.tools);

type Group<T> = { key: "all" | "progress" | "done"; projects: T[] };

/** In progress first, then completed. One group while nothing is in progress. */
export function projectGroups<T extends Project>(projects: T[], { status }: Pick<Site["style"], "status">): Group<T>[] {
  if (status !== "groups" || !projects.some((p) => p.inProgress)) return [{ key: "all", projects }];
  const groups: Group<T>[] = [
    { key: "progress", projects: projects.filter((p) => p.inProgress) },
    { key: "done", projects: projects.filter((p) => !p.inProgress) },
  ];
  return groups.filter((g) => g.projects.length);
}

/** Every section on the home page, top to bottom. Anything missing from the saved order goes last. */
export function sectionOrder({ order, sections }: Pick<Site, "order" | "sections">): string[] {
  const known = ["projects", "experience", ...sections.map((s) => s.id)];
  const kept = [...new Set(order)].filter((id) => known.includes(id));
  return [...kept, ...known.filter((id) => !kept.includes(id))];
}

export const TILE_MAX = { w: 4, h: 6 };

/** Every tile of the bento grid, in order. Anything that has no size yet goes last. */
export function homeTiles(s: Pick<Site, "tiles" | "order" | "sections" | "projects">): Tile[] {
  const all = sectionOrder(s).flatMap((id): Tile[] => {
    if (id === "projects") return s.projects.map((p) => ({ id: p.id, w: p.size === "wide" ? 4 : 2, h: 2 }));
    const kind = s.sections.find((x) => x.id === id)?.kind;
    return [{ id, w: kind === "numbers" || kind === "photos" ? 4 : 2, h: kind === "numbers" ? 1 : 2 }];
  });
  const kept = s.tiles.filter((t, i) => all.some((x) => x.id === t.id) && s.tiles.findIndex((x) => x.id === t.id) === i);
  return [...kept, ...all.filter((x) => !kept.some((t) => t.id === x.id))];
}

/** What visitors get to see. */
export const withoutHidden = (s: Site): Site => ({
  ...s,
  projects: s.projects.filter((p) => !p.hidden),
  experience: s.experience.filter((e) => !e.hidden),
  sections: s.sections.filter((x) => !x.hidden),
});

/** The picture to show before a project's title, if any, and the photos left to show further down. */
export function splitCover({ images, look }: Project, style: Style): { cover: SiteImage | null; rest: SiteImage[] } {
  // A photo header of its own already shows the cover up there.
  const cover = style.projectCover === "below" || look.header === "photo" ? null : (images[0] ?? null);
  // A video is only a still picture up there, so it also stays where it can play.
  return { cover, rest: cover && !cover.video ? images.slice(1) : images };
}
