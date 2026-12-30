import Link from "next/link";
import { newTab } from "@/lib/new-tab";
import { hasPage, projectGroups, splitCover, withSlugs } from "@/lib/projects";
import { withLook } from "@/lib/style";
import type { Project, Site } from "@/lib/types";
import { ModelViewer } from "./model-viewer";
import { Links, Photos, ProjectCover, StatusIcon } from "./parts";
import { PhotoViewer } from "./photo-viewer";
import { Shell } from "./shell";
import styles from "./site.module.css";
import { Rich, Writeup } from "./writeup";

/** The projects that have a page, in the same order as the home page. */
export const projectPages = (site: Site) =>
  projectGroups(withSlugs(site.projects), site.style).flatMap((g) => g.projects).filter(hasPage);

export function ProjectPage({ site, project, run }: { site: Site; project: Project; run?: boolean }) {
  const pages = projectPages(site);
  const next = pages.length > 1 ? pages[(pages.findIndex((p) => p.id === project.id) + 1) % pages.length] : null;
  const style = withLook(site.style, project.look);
  // A photo header on a project shows that project.
  const banner = project.look.header === "photo" ? (project.images[0] ?? site.banner) : site.banner;
  const { cover, rest } = splitCover(project, style);
  const top = cover && <ProjectCover image={cover} title={project.title} />;
  const facts = [
    ["Status", project.inProgress && site.style.status !== "hide" ? "In progress" : ""],
    ["Year", project.year],
    ["Role", project.role],
    ["Tools", project.tools],
  ].filter(([, value]) => value);

  return (
    <Shell site={site} style={style} banner={banner} page="projects" run={run}>
      {style.projectCover === "banner" && top}
      <header className={styles.band} data-part="header">
        <div className={`${styles.inner} ${styles.projectHero}`}>
          <nav className={styles.back}>
            <Link href="/" {...newTab("/")}>{site.name}</Link>
          </nav>
          {style.projectCover === "above" && top}
          <h1 className={styles.name} data-part="name">{project.title}</h1>
          {project.summary && <p className={styles.intro} data-part="intro"><Rich text={project.summary} /></p>}
          <Links links={project.links} />
        </div>
      </header>

      <main className={`${styles.inner} ${styles.main}`}>
        <div className={styles.projectBody}>
          {(project.model || rest.length > 0) && (
            <div className={styles.media}>
            {project.model && (
              <ModelViewer
                src={project.model.src}
                unit={project.model.unit}
                title={project.title}
                look={style.modelLook}
                sizes={style.modelSizes === "show"}
                spin={style.modelSpin === "slow"}
              />
            )}

            {rest.length > 0 && <Photos images={rest} title={project.title} loop={style.videoPlay === "loop"} />}
            </div>
          )}
          {(facts.length > 0 || project.body) && (
            <div className={styles.words}>
            {facts.length > 0 && (
              <dl className={styles.facts} data-part="facts">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd className={label === "Status" ? styles.status : undefined}>
                      {label === "Status" && <StatusIcon done={false} />}
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            {project.body && <Writeup text={project.body} color={style.color} />}
            </div>
          )}
        </div>

        {next && style.nextLink === "show" && (
          <nav className={styles.next}>
            <span>Next project</span>
            <Link href={`/projects/${next.slug}`} {...newTab("/")}>{next.title}</Link>
          </nav>
        )}
        <PhotoViewer />
        {site.footer && <footer className={styles.footer}><Rich text={site.footer} /></footer>}
      </main>
    </Shell>
  );
}
