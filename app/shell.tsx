import type { ReactNode } from "react";
import { newTab } from "@/lib/new-tab";
import { sectionOrder } from "@/lib/projects";
import { fontFaces, styleProps, type Style } from "@/lib/style";
import type { Site, SiteImage, Snippet } from "@/lib/types";
import { CustomCode } from "./custom-code";
import styles from "./site.module.css";

/** The sections that have something in them, with the name to show for each. */
export function sectionNames(site: Site): { id: string; name: string }[] {
  return sectionOrder(site).flatMap((id) => {
    if (id === "projects") return site.projects.length ? [{ id, name: site.projectsTitle || "Projects" }] : [];
    if (id === "experience") return site.experience.length ? [{ id, name: site.experienceTitle || "Experience" }] : [];
    const name = site.sections.find((s) => s.id === id)?.title;
    return name ? [{ id, name }] : [];
  });
}

/** Your own code for one kind of page. Styles and HTML always show, scripts only when `run` is on. */
export function OwnCode({ code, page, run }: { code: Snippet[]; page: Exclude<Snippet["where"], "all">; run?: boolean }) {
  const here = code.filter((s) => s.on && s.code.trim() && (s.where === "all" || s.where === page));
  return here.map((s) => {
    if (s.kind === "css") return <style key={s.id} dangerouslySetInnerHTML={{ __html: s.code.replace(/<\/(?=style)/gi, "<\\/") }} />;
    if (s.kind === "html") return <div key={s.id} data-part="custom" dangerouslySetInnerHTML={{ __html: s.code }} />;
    return run ? <CustomCode key={s.id} id={s.id} name={s.name} js={s.code} /> : null;
  });
}

/** What every public page shares: the style, the menu and your own code. */
export function Shell({
  site,
  style = site.style,
  banner = site.banner,
  page,
  run,
  children,
}: {
  site: Site;
  style?: Style;
  banner?: SiteImage | null;
  page: "home" | "projects";
  run?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.frame} data-part="page" {...styleProps(style, banner)}>
      {site.fonts.length > 0 && <style dangerouslySetInnerHTML={{ __html: fontFaces(site.fonts) }} />}
      {style.nav === "show" && (
        <nav className={styles.nav} aria-label="Menu" data-part="nav">
          <div className={styles.inner}>
            <a href="/" {...(page === "home" ? {} : newTab("/"))}>{site.name}</a>
            <ul>
              {sectionNames(site).map((s) => (
                <li key={s.id}>
                  <a href={`/#${s.id}`} {...(page === "home" ? {} : newTab("/"))}>{s.name}</a>
                </li>
              ))}
              <li>
                <a href="/resume" {...newTab("/resume")}>Resume</a>
              </li>
            </ul>
          </div>
        </nav>
      )}
      {children}
      <OwnCode code={site.code} page={page} run={run} />
    </div>
  );
}
