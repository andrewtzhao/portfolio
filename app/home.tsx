import Link from "next/link";
import { newTab } from "@/lib/new-tab";
import { hasPage, homeTiles, projectGroups, sectionOrder, withSlugs } from "@/lib/projects";
import type { Project, Section, Site } from "@/lib/types";
import { Cover, Links, Logo, Photos, StatusIcon, tileSpan, Tools } from "./parts";
import { PhotoViewer } from "./photo-viewer";
import { Shell } from "./shell";
import styles from "./site.module.css";
import { Blocks, Rich, Writeup } from "./writeup";

/** The home page. The editor's preview draws it too, without your scripts unless `run` is on. */
export function HomePage({ site, run }: { site: Site; run?: boolean }) {
  const { name, intro, photo } = site;
  const bento = site.style.arrange === "bento";
  return (
    <Shell site={site} page="home" run={run}>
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

      <main className={`${styles.inner} ${styles.main} ${bento ? styles.bento : styles.sections}`}>
        {bento ? <Bento site={site} /> : sectionOrder(site).map((id) => {
          if (id === "projects") return <Projects key={id} site={site} />;
          if (id === "experience") return <Experience key={id} site={site} />;
          const section = site.sections.find((s) => s.id === id);
          return section && <Extra key={id} section={section} style={site.style} />;
        })}
        <PhotoViewer />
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
              {group.projects.map((p, i) => (
                <Card key={p.id} project={p} style={site.style} label={p.inProgress && site.style.status === "label"} eager={g === 0 && i === 0} />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function Card({ project: p, style, label, eager }: { project: Project & { slug: string }; style: Site["style"]; label: boolean; eager: boolean }) {
  const cover = p.images[0];
  const content = (
    <>
      {cover && (
        <span className={styles.cover} data-part="cover">
          <Cover image={cover} play={style.coverVideo} eager={eager} />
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
        {p.summary && <span className={styles.text}><Rich text={p.summary} flat={hasPage(p)} /></span>}
        {style.tools === "show" && <Tools tools={p.tools} />}
      </span>
    </>
  );
  const shared = { className: styles.project, "data-size": p.size || undefined, "data-part": "project", "data-id": p.id };
  return hasPage(p) ? (
    <Link href={`/projects/${p.slug}`} {...shared}>
      {content}
    </Link>
  ) : (
    <div {...shared}>{content}</div>
  );
}

/** Everything on one grid, the way it was arranged in the editor. */
function Bento({ site }: { site: Site }) {
  const projects = withSlugs(site.projects);
  const tiles = homeTiles(site).filter((t) => t.id !== "experience" || site.experience.length);
  const first = tiles.find((t) => projects.some((p) => p.id === t.id));
  return tiles.map((t, i) => {
    const project = projects.find((p) => p.id === t.id);
    const section = site.sections.find((s) => s.id === t.id);
    return (
      <div key={t.id} id={t === first ? "projects" : undefined} className={styles.tile} style={tileSpan(t)} data-h={t.h} data-part="tile">
        {project && <Card project={project} style={site.style} label={project.inProgress && site.style.status !== "hide"} eager={i < 2} />}
        {section && <Extra section={section} style={site.style} />}
        {t.id === "experience" && <Experience site={site} />}
      </div>
    );
  });
}

function Experience({ site }: { site: Site }) {
  if (!site.experience.length) return null;
  return (
    <section id="experience" className={styles.section} aria-label={site.experienceTitle || "Experience"} data-part="section">
      {site.experienceTitle && <h2 className={styles.heading}>{site.experienceTitle}</h2>}
      <div className={styles.jobs}>
        {site.experience.map((e) => (
          <article key={e.id} className={styles.job} data-part="job" data-id={e.id}>
            <Logo src={e.logo} name={e.company || e.role} />
            <div className={styles.info}>
              <div className={styles.row}>
                <h3 className={styles.title}>
                  {e.url ? <a href={e.url} {...newTab(e.url)}>{e.company || e.role}</a> : e.company || e.role}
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

function Extra({ section: s, style }: { section: Section; style: Site["style"] }) {
  return (
    <section id={s.id} className={styles.section} aria-label={s.title || undefined} data-part="section" data-id={s.id}>
      {s.title && <h2 className={styles.heading}>{s.title}</h2>}
      {s.kind === "text" && <Writeup text={s.text} color={style.color} />}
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
      {s.kind === "photos" && <Photos images={s.images} title={s.title || "this section"} loop={style.videoPlay === "loop"} />}
      {s.kind === "numbers" && (
        <dl className={styles.numbers}>
          {s.items.map((item) => (
            <div key={item.id}>
              <dt>{item.detail}</dt>
              <dd data-part="number">{item.title}</dd>
            </div>
          ))}
        </dl>
      )}
      {s.kind === "quotes" && (
        <div className={styles.quotes}>
          {s.items.map((item) => (
            <figure key={item.id}>
              <blockquote><Rich text={item.detail} /></blockquote>
              <figcaption>
                {item.url ? <a href={item.url} {...newTab(item.url)}>{item.title}</a> : item.title}
                {item.date && <span>{item.date}</span>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {s.kind === "list" && (
        <div className={styles.items}>
          {s.items.map((item) => (
            <div key={item.id} className={styles.entry}>
              <div className={styles.row}>
                <h3 className={styles.title}>{item.url ? <a href={item.url} {...newTab(item.url)}>{item.title || item.url}</a> : item.title}</h3>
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
