import type { Project, Site } from "./types";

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

/** What visitors get to see. */
export const withoutHidden = (s: Site): Site => ({
  ...s,
  projects: s.projects.filter((p) => !p.hidden),
  experience: s.experience.filter((e) => !e.hidden),
  sections: s.sections.filter((x) => !x.hidden),
});
