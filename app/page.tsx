import type { Metadata } from "next";
import Link from "next/link";
import { hasPage, withSlugs } from "@/lib/projects";
import { readSite } from "@/lib/store";
import styles from "./site.module.css";

// Built once and served as a static page. Saving in /admin rebuilds it.
export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const { name, intro } = await readSite();
  const description = intro.split(/\n\s*\n/)[0];
  return { title: name, description, openGraph: { title: name, description, type: "website" } };
}

export default async function Home() {
  const { name, intro, links, projects, experience } = await readSite();

  return (
    <main className={styles.page}>
      <header>
        <h1 className={styles.name}>{name}</h1>
        {intro && <p className={styles.intro}>{intro}</p>}
        {links.length > 0 && (
          <ul className={styles.links}>
            {links.map((link) => (
              <li key={link.label + link.url}>
                <a href={link.url}>{link.label}</a>
              </li>
            ))}
          </ul>
        )}
      </header>

      {projects.length > 0 && (
        <section className={styles.projects} aria-label="Projects">
          {withSlugs(projects).map((p, i) => {
            const cover = p.images[0];
            const content = (
              <>
                {cover && (
                  <span className={styles.cover}>
                    <img src={cover.src} alt="" loading={i === 0 ? "eager" : "lazy"} />
                  </span>
                )}
                <span className={styles.row}>
                  <h2 className={styles.title}>{p.title}</h2>
                  {p.year && <span className={styles.date}>{p.year}</span>}
                </span>
                {p.summary && <span className={styles.text}>{p.summary}</span>}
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
        </section>
      )}

      {experience.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.heading}>Experience</h2>
          {experience.map((e) => (
            <article key={e.id} className={styles.job}>
              <div className={styles.row}>
                <h3 className={styles.title}>
                  {e.url ? <a href={e.url}>{e.company || e.role}</a> : e.company || e.role}
                </h3>
                {e.dates && <span className={styles.date}>{e.dates}</span>}
              </div>
              {e.company && e.role && <p>{e.role}</p>}
              {e.description && <p className={styles.text}>{e.description}</p>}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
