import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasPage, withSlugs } from "@/lib/projects";
import { readSite } from "@/lib/store";
import type { SiteImage } from "@/lib/types";
import styles from "../../site.module.css";
import { Writeup } from "./writeup";

export const dynamic = "force-static";

type Props = { params: Promise<{ slug: string }> };

async function load({ params }: Props) {
  const { slug } = await params;
  const site = await readSite();
  const projects = withSlugs(site.projects).filter(hasPage);
  const index = projects.findIndex((p) => p.slug === slug);
  if (index === -1) notFound();
  const next = projects.length > 1 ? projects[(index + 1) % projects.length] : null;
  return { name: site.name, project: projects[index], next };
}

export async function generateStaticParams() {
  const { projects } = await readSite();
  return withSlugs(projects).filter(hasPage).map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { name, project } = await load(props);
  const title = `${project.title} | ${name}`;
  const description = project.summary;
  return { title, description, openGraph: { title, description, type: "article" } };
}

function Photo({ image, title, first }: { image: SiteImage; title: string; first?: boolean }) {
  return (
    <figure className={image.height > image.width ? styles.tall : styles.wide}>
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
  const { name, project, next } = await load(props);
  const facts = [
    ["Year", project.year],
    ["Role", project.role],
    ["Tools", project.tools],
  ].filter(([, value]) => value);

  return (
    <main className={styles.page}>
      <nav className={styles.back}>
        <Link href="/">{name}</Link>
      </nav>

      <header>
        <h1 className={styles.name}>{project.title}</h1>
        {project.summary && <p className={styles.intro}>{project.summary}</p>}
        {project.links.length > 0 && (
          <ul className={styles.links}>
            {project.links.map((link) => (
              <li key={link.label + link.url}>
                <a href={link.url}>{link.label}</a>
              </li>
            ))}
          </ul>
        )}
      </header>

      {project.images.length > 0 && (
        <div className={styles.photos}>
          {project.images.map((image, i) => (
            <Photo key={image.src} image={image} title={project.title} first={i === 0} />
          ))}
        </div>
      )}

      {facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {project.body && <Writeup text={project.body} />}

      {next && (
        <nav className={styles.next}>
          <span>Next project</span>
          <Link href={`/projects/${next.slug}`}>{next.title}</Link>
        </nav>
      )}
    </main>
  );
}
