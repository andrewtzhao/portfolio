import type { Metadata } from "next";
import Link from "next/link";
import { hasPage, projectGroups, sectionOrder, withSlugs } from "@/lib/projects";
import { readPublicSite } from "@/lib/store";
import type { Section, Site } from "@/lib/types";
import { Links, Logo, StatusIcon, Tools } from "./parts";
import { Shell } from "./shell";
import styles from "./site.module.css";
import { Blocks, Rich, Writeup } from "./writeup";

// Built once and served as a static page. Saving in /admin rebuilds it.
export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const { name, intro } = await readPublicSite();
  const description = intro.split(/\n\s*\n/)[0];
  return { title: name, description, openGraph: { title: name, description, type: "website" } };
}

export default async function Home() {
  const site = await readPublicSite();
  const { name, intro, photo } = site;

  return (
    <Shell site={site}>
      <header className={styles.band} data-part="header">
        <div className={`${styles.inner} ${styles.hero}`}>
          <div className={styles.heroText}>
            <h1 className={styles.name} data-part="name">{name}</h1>
            {intro && <p className={styles.intro} data-part="intro"><Rich text={intro} /></p>}
            <Links links={site.links} />
          </div>
          {photo && (
            <img className={styles.portrait} src={photo.src} width={photo.width} height={photo.height} alt={name} data-part="photo" />
          )}
        </div>
      </header>

      <main className={`${styles.inner} ${styles.main} ${styles.sections}`}>
        {sectionOrder(site).map((id) => {
          if (id === "projects") return <Projects key={id} site={site} />;
          if (id === "experience") return <Experience key={id} site={site} />;
          const section = site.sections.find((s) => s.id === id);
          return section && <Extra key={id} section={section} color={site.style.color} />;
        })}
        {site.footer && <footer className={styles.footer}><Rich text={site.footer} /></footer>}
      </main>
    </Shell>
  );
}

function Projects({ site }: { site: Site }) {
  if (!site.projects.length) return null;
  return (
    <section id="projects" className={styles.section} aria-label={site.projectsTitle || "Projects"} data-part="section">
      {site.projectsTitle && <h2 className={styles.heading}>{site.projectsTitle}</h2>}
      {projectGroups(withSlugs(site.projects), site.style).map((group, g) => {
        const title = { all: "", progress: site.progressTitle, done: site.doneTitle }[group.key];
        return (
          <div key={group.key} className={styles.group} data-part="group">
            {title && (
              <h2 className={styles.groupTitle}>
                <StatusIcon done={group.key === "done"} />
                {title}
              </h2>
            )}
            <div className={styles.projects}>
            {group.projects.map((p, i) => {
              const cover = p.images[0];
              const label = p.inProgress && site.style.status === "label";
              const content = (
                <>
                  {cover && (
                    <span className={styles.cover} data-part="cover">
                      <img src={cover.src} alt="" loading={g === 0 && i === 0 ? "eager" : "lazy"} />
                      {p.model && <span className={styles.has3d}>3D</span>}
                    </span>
                  )}
                  <span className={styles.info}>
                    <span className={styles.row}>
                      <h3 className={styles.title}>{p.title}</h3>
                      {(p.year || label) && (
                        <span className={styles.date}>
                          {label && <span className={styles.status}><StatusIcon done={false} />In progress</span>}
                          {p.year}
                        </span>
                      )}
                    </span>
                    {p.summary && <span className={styles.text}>{p.summary}</span>}
                    {site.style.tools === "show" && <Tools tools={p.tools} />}
                  </span>
                </>
              );
              const shared = { className: styles.project, "data-size": p.size || undefined, "data-part": "project" };
              return hasPage(p) ? (
                <Link key={p.id} href={`/projects/${p.slug}`} {...shared}>
                  {content}
                </Link>
              ) : (
                <div key={p.id} {...shared}>
                  {content}
                </div>
              );
            })}
          </div>
          </div>
        );
      })}
    </section>
  );
}

function Experience({ site }: { site: Site }) {
  if (!site.experience.length) return null;
  return (
    <section id="experience" className={styles.section} aria-label={site.experienceTitle || "Experience"} data-part="section">
      {site.experienceTitle && <h2 className={styles.heading}>{site.experienceTitle}</h2>}
      <div className={styles.jobs}>
        {site.experience.map((e) => (
          <article key={e.id} className={styles.job} data-part="job">
            <Logo src={e.logo} name={e.company || e.role} />
            <div className={styles.info}>
              <div className={styles.row}>
                <h3 className={styles.title}>
                  {e.url ? <a href={e.url}>{e.company || e.role}</a> : e.company || e.role}
                </h3>
                {e.dates && <span className={styles.date}>{e.dates}</span>}
              </div>
              {e.company && e.role && <p>{e.role}</p>}
              {e.description && <div className={styles.text}><Blocks text={e.description} /></div>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Extra({ section: s, color }: { section: Section; color: string }) {
  return (
    <section id={s.id} className={styles.section} aria-label={s.title || undefined} data-part="section">
      {s.title && <h2 className={styles.heading}>{s.title}</h2>}
      {s.kind === "text" && <Writeup text={s.text} color={color} />}
      {s.kind === "skills" && (
        <dl className={styles.skills}>
          {s.items.map((item) => (
            <div key={item.id}>
              <dt>{item.title}</dt>
              <dd><Rich text={item.detail} /></dd>
            </div>
          ))}
        </dl>
      )}
      {s.kind === "list" && (
        <div className={styles.items}>
          {s.items.map((item) => (
            <div key={item.id} className={styles.entry}>
              <div className={styles.row}>
                <h3 className={styles.title}>{item.url ? <a href={item.url}>{item.title || item.url}</a> : item.title}</h3>
                {item.date && <span className={styles.date}>{item.date}</span>}
              </div>
              {item.detail && <div className={styles.text}><Blocks text={item.detail} /></div>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
