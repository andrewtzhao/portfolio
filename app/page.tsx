import type { Metadata } from "next";
import Link from "next/link";
import { hasPage, withSlugs } from "@/lib/projects";
import { readSite } from "@/lib/store";
import { styleProps } from "@/lib/style";
import { Links, Logo, Tools } from "./parts";
import styles from "./site.module.css";

// Built once and served as a static page. Saving in /admin rebuilds it.
export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const { name, intro } = await readSite();
  const description = intro.split(/\n\s*\n/)[0];
  return { title: name, description, openGraph: { title: name, description, type: "website" } };
}

export default async function Home() {
  const site = await readSite();
  const { name, intro, photo, style, links, projects, experience } = site;

  const work = projects.length > 0 && (
    <section key="projects" aria-label={site.projectsTitle || "Projects"}>
      {site.projectsTitle && <h2 className={styles.heading}>{site.projectsTitle}</h2>}
      <div className={styles.projects}>
        {withSlugs(projects).map((p, i) => {
          const cover = p.images[0];
          const content = (
            <>
              {cover && (
                <span className={styles.cover}>
                  <img src={cover.src} alt="" loading={i === 0 ? "eager" : "lazy"} />
                </span>
              )}
              <span className={styles.info}>
                <span className={styles.row}>
                  <h3 className={styles.title}>{p.title}</h3>
                  {p.year && <span className={styles.date}>{p.year}</span>}
                </span>
                {p.summary && <span className={styles.text}>{p.summary}</span>}
                {style.tools === "show" && <Tools tools={p.tools} />}
              </span>
            </>
          );
          return hasPage(p) ? (
            <Link key={p.id} href={`/projects/${p.slug}`} className={styles.project}>
              {content}
            </Link>
          ) : (
            <div key={p.id} className={styles.project}>
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );

  const jobs = experience.length > 0 && (
    <section key="experience" aria-label={site.experienceTitle || "Experience"}>
      {site.experienceTitle && <h2 className={styles.heading}>{site.experienceTitle}</h2>}
      <div className={styles.jobs}>
        {experience.map((e) => (
          <article key={e.id} className={styles.job}>
            <Logo src={e.logo} name={e.company || e.role} />
            <div className={styles.info}>
              <div className={styles.row}>
                <h3 className={styles.title}>
                  {e.url ? <a href={e.url}>{e.company || e.role}</a> : e.company || e.role}
                </h3>
                {e.dates && <span className={styles.date}>{e.dates}</span>}
              </div>
              {e.company && e.role && <p>{e.role}</p>}
              {e.description && <p className={styles.text}>{e.description}</p>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );

  return (
    <div className={styles.frame} {...styleProps(style, site.banner)}>
      <header className={styles.band}>
        <div className={`${styles.inner} ${styles.hero}`}>
          <div className={styles.heroText}>
            <h1 className={styles.name}>{name}</h1>
            {intro && <p className={styles.intro}>{intro}</p>}
            <Links links={links} />
          </div>
          {photo && (
            <img className={styles.portrait} src={photo.src} width={photo.width} height={photo.height} alt={name} />
          )}
        </div>
      </header>

      <main className={`${styles.inner} ${styles.main} ${styles.sections}`}>
        {style.order === "experience" ? [jobs, work] : [work, jobs]}
        {site.footer && <footer className={styles.footer}>{site.footer}</footer>}
      </main>
    </div>
  );
}
