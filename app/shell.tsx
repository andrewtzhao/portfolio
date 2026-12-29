import type { ReactNode } from "react";
import { sectionOrder } from "@/lib/projects";
import { styleProps, type Style } from "@/lib/style";
import type { Site, SiteImage } from "@/lib/types";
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

/** What every public page shares: the style, the menu and your own code. */
export function Shell({
  site,
  style = site.style,
  banner = site.banner,
  children,
}: {
  site: Site;
  style?: Style;
  banner?: SiteImage | null;
  children: ReactNode;
}) {
  const { css, js } = site.code;
  return (
    <div className={styles.frame} {...styleProps(style, banner)}>
      {css && <style dangerouslySetInnerHTML={{ __html: css.replace(/<\/(?=style)/gi, "<\\/") }} />}
      {style.nav === "show" && (
        <nav className={styles.nav} aria-label="Menu" data-part="nav">
          <div className={styles.inner}>
            <a href="/">{site.name}</a>
            <ul>
              {sectionNames(site).map((s) => (
                <li key={s.id}>
                  <a href={`/#${s.id}`}>{s.name}</a>
                </li>
              ))}
              <li>
                <a href="/resume">Resume</a>
              </li>
            </ul>
          </div>
        </nav>
      )}
      {children}
      {js && <CustomCode js={js} />}
    </div>
  );
}
