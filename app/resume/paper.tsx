import type { ReactNode } from "react";
import { newTab } from "@/lib/new-tab";
import { parseBlocks } from "@/lib/blocks";
import { cleanUrl } from "@/lib/clean";
import { sectionOrder } from "@/lib/projects";
import type { Site } from "@/lib/types";
import { Blocks, Rich } from "../writeup";
import styles from "./resume.module.css";

/** "https://www.github.com/me/" is printed as "github.com/me". */
const plainUrl = (url: string) => url.replace(/^(mailto:|https?:\/\/(www\.)?)/, "").replace(/\/$/, "");

/** These have nothing to print. */
const SCREEN_ONLY = ["photo", "video", "audio", "file", "embed", "model", "button", "compare", "gallery", "live", "code", "divider"] as const;

type Show = (id: string, name: string) => ReactNode;

/**
 * The resume, in the classic LaTeX layout. The editor passes `tool`, which adds a
 * show or hide button to each entry and keeps the hidden ones in view.
 */
export function Paper({ site, tool, summary }: { site: Site; tool?: Show; summary?: ReactNode }) {
  const { hidden } = site.resume;
  const shown = <T extends { id: string }>(entries: T[]) => (tool ? entries : entries.filter((e) => !hidden.includes(e.id)));
  const off = (id: string) => (hidden.includes(id) ? "" : undefined);
  const links = site.links.map((l) => cleanUrl(l.url)).filter((url) => /^(https?|mailto):/.test(url) && !/\.pdf$/i.test(url));
  const text = site.resume.summary || site.intro;

  const section = (id: string) => {
    if (id !== "projects" && id !== "experience") {
      const s = site.sections.find((x) => x.id === id);
      if (!s || (!tool && hidden.includes(id))) return null;
      if (s.kind === "photos" || s.kind === "quotes" || s.kind === "numbers") return null;
      if (s.kind === "text" && !parseBlocks(s.text).some((b) => b.text.trim() && !SCREEN_ONLY.some((t) => t === b.type))) return null;
      if (s.kind !== "text" && !s.items.length) return null;
      return (
        <section key={id} data-off={off(id)}>
          <h2>{s.title}{tool?.(id, s.title || "this section")}</h2>
          {s.kind === "text" && <div className={styles.points}><Blocks text={s.text} skip={[...SCREEN_ONLY]} /></div>}
          {s.kind === "skills" && (
            <div className={styles.skills}>
              {s.items.map((i) => (
                <p key={i.id}>
                  {i.title && <strong>{i.title}: </strong>}
                  <Rich text={i.detail} />
                </p>
              ))}
            </div>
          )}
          {s.kind === "list" &&
            shown(s.items).map((i) => (
              <article key={i.id} data-off={off(i.id)}>
                <div className={styles.row}>
                  <h3>{i.url ? <a href={cleanUrl(i.url) || undefined} {...newTab(cleanUrl(i.url))}>{i.title}</a> : i.title}</h3>
                  <span>{i.date}{tool?.(i.id, i.title)}</span>
                </div>
                {i.detail && <div className={styles.points}><Blocks text={i.detail} /></div>}
              </article>
            ))}
        </section>
      );
    }
    if (id === "experience") {
      const jobs = shown(site.experience);
      if (!jobs.length) return null;
      return (
        <section key={id}>
          <h2>{site.experienceTitle || "Experience"}</h2>
          {jobs.map((e) => (
            <article key={e.id} data-off={off(e.id)}>
              <div className={styles.row}>
                <h3>{e.role || e.company}</h3>
                <span>{e.dates}{tool?.(e.id, e.company || e.role)}</span>
              </div>
              {e.role && e.company && <p className={styles.place}>{e.company}</p>}
              {e.description && <div className={styles.points}><Blocks text={e.description} /></div>}
            </article>
          ))}
        </section>
      );
    }
    const projects = shown(site.projects);
    if (!projects.length) return null;
    return (
      <section key={id}>
        <h2>{site.projectsTitle || "Projects"}</h2>
        {projects.map((p) => (
          <article key={p.id} data-off={off(p.id)}>
            <div className={styles.row}>
              <h3>
                {p.title}
                {p.tools && <em> | {p.tools}</em>}
              </h3>
              <span>
                {[p.inProgress && site.style.status !== "hide" && "In progress", p.year].filter(Boolean).join(", ")}
                {tool?.(p.id, p.title)}
              </span>
            </div>
            {p.summary && <div className={styles.points}><ul><li><Rich text={p.summary} /></li></ul></div>}
          </article>
        ))}
      </section>
    );
  };

  return (
    <div className={styles.paper}>
      <header>
        <h1>{site.name}</h1>
        {links.length > 0 && (
          <p className={styles.contact}>
            {links.map((url) => (
              <a key={url} href={url} {...newTab(url)}>{plainUrl(url)}</a>
            ))}
          </p>
        )}
        {summary ?? (text && <p className={styles.summary}><Rich text={text} /></p>)}
      </header>
      {sectionOrder(site).map(section)}
    </div>
  );
}
