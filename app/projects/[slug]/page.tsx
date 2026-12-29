import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPage, projectGroups, withSlugs } from "@/lib/projects";
import { readPublicSite } from "@/lib/store";
import { withLook } from "@/lib/style";
import type { SiteImage } from "@/lib/types";
import { ModelViewer } from "../../model-viewer";
import { Links, photoClass, StatusIcon } from "../../parts";
import { Shell } from "../../shell";
import styles from "../../site.module.css";
import { Rich, Writeup } from "../../writeup";

export const dynamic = "force-static";

type Props = { params: Promise<{ slug: string }> };

async function load({ params }: Props) {
  const { slug } = await params;
  const site = await readPublicSite();
  // The same order as the home page, so "next" is the next one there.
  const projects = projectGroups(withSlugs(site.projects), site.style).flatMap((g) => g.projects).filter(hasPage);
  const index = projects.findIndex((p) => p.slug === slug);
  if (index === -1) notFound();
  const next = projects.length > 1 ? projects[(index + 1) % projects.length] : null;
  return { site, project: projects[index], next };
}

export async function generateStaticParams() {
  const { projects } = await readPublicSite();
  return withSlugs(projects).filter(hasPage).map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { site, project } = await load(props);
  const title = `${project.title} | ${site.name}`;
  const description = project.summary;
  return { title, description, openGraph: { title, description, type: "article" } };
}

function Photo({ image, title, first }: { image: SiteImage; title: string; first?: boolean }) {
  return (
    <figure className={photoClass(image)}>
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt={image.caption || `Photo of ${title}`}
        loading={first ? "eager" : "lazy"}
      />
      {image.caption && <figcaption>{image.caption}</figcaption>}
    </figure>
  );
}

export default async function ProjectPage(props: Props) {
  const { site, project, next } = await load(props);
  const style = withLook(site.style, project.look);
  // A photo header on a project shows that project.
  const banner = project.look.header === "photo" ? (project.images[0] ?? site.banner) : site.banner;
  const facts = [
    ["Status", project.inProgress && site.style.status !== "hide" ? "In progress" : ""],
    ["Year", project.year],
    ["Role", project.role],
    ["Tools", project.tools],
  ].filter(([, value]) => value);

  return (
    <Shell site={site} style={style} banner={banner}>
      <header className={styles.band} data-part="header">
        <div className={`${styles.inner} ${styles.projectHero}`}>
          <nav className={styles.back}>
            <Link href="/">{site.name}</Link>
          </nav>
          <h1 className={styles.name} data-part="name">{project.title}</h1>
          {project.summary && <p className={styles.intro} data-part="intro">{project.summary}</p>}
          <Links links={project.links} />
        </div>
      </header>

      <main className={`${styles.inner} ${styles.main}`}>
        <div className={styles.projectBody}>
          {(project.model || project.images.length > 0) && (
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

            {project.images.length > 0 && (
              <div className={styles.photos}>
                {project.images.map((image, i) => (
                  <Photo key={image.src} image={image} title={project.title} first={i === 0} />
                ))}
              </div>
            )}
            </div>
          )}
          {(facts.length > 0 || project.body) && (
            <div className={styles.words}>
            {facts.length > 0 && (
              <dl className={styles.facts}>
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
            <Link href={`/projects/${next.slug}`}>{next.title}</Link>
          </nav>
        )}
        {site.footer && <footer className={styles.footer}><Rich text={site.footer} /></footer>}
      </main>
    </Shell>
  );
}
