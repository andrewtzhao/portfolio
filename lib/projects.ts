import type { Project } from "./types";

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
export const hasPage = (p: Project) => Boolean(p.body || p.images.length || p.links.length || p.role || p.tools);
