import type { CSSProperties } from "react";
import { newTab } from "@/lib/new-tab";
import { isVideoFile } from "@/lib/embed";
import { plainText } from "@/lib/rich";
import type { SiteImage, SiteLink } from "@/lib/types";
import { Clip, Video } from "./video";
import { Rich } from "./writeup";
import styles from "./site.module.css";

const ICONS: [test: RegExp, path: string][] = [
  [
    /^https?:\/\/([\w-]+\.)*github\.com/,
    "M12 .3a12 12 0 0 0-3.8 23.38c.6.12.82-.26.82-.57l-.01-2.04c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.83 1.24 1.83 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.41-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.46-2.38 1.23-3.22-.12-.3-.53-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.2.69.82.57A12 12 0 0 0 12 .3Z",
  ],
  [
    /^https?:\/\/([\w-]+\.)*linkedin\.com/,
    "M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13Zm1.78 13.02H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z",
  ],
  [
    /^https?:\/\/(([\w-]+\.)*youtube\.com|youtu\.be)/,
    "M23.5 6.2a3 3 0 0 0-2.12-2.13C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3 3 0 0 0 .5 6.2C0 8.07 0 12 0 12s0 3.93.5 5.8a3 3 0 0 0 2.12 2.14c1.87.5 9.38.5 9.38.5s7.5 0 9.38-.5a3 3 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.8ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z",
  ],
  [
    /^mailto:|^[^\s@/:]+@[^\s@/:]+$/,
    "M2 4h20a2 2 0 0 1 2 2v.4l-12 7.2L0 6.4V6a2 2 0 0 1 2-2Zm22 4.7V18a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V8.7l12 7.2 12-7.2Z",
  ],
  [
    /\.pdf($|[?#])|^\/resume$/i,
    "M5 0h9v7h7v15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2Zm11 0 5 5h-5V0ZM7 11v2h10v-2H7Zm0 5v2h7v-2H7Z",
  ],
];

const EARTH =
  "M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24Zm8.9 11h-4a18 18 0 0 0-1.75-7.46A10 10 0 0 1 20.9 11ZM12 2.4c1.1 1.3 2.6 4.4 2.86 8.6H9.14C9.4 6.8 10.9 3.7 12 2.4ZM8.85 3.54A18 18 0 0 0 7.1 11h-4a10 10 0 0 1 5.75-7.46ZM3.1 13h4c.13 3 .8 5.6 1.75 7.46A10 10 0 0 1 3.1 13ZM12 21.6c-1.1-1.3-2.6-4.4-2.86-8.6h5.72c-.26 4.2-1.76 7.3-2.86 8.6Zm3.15-1.14A18 18 0 0 0 16.9 13h4a10 10 0 0 1-5.75 7.46Z";

export function LinkIcon({ url }: { url: string }) {
  const known = ICONS.find(([test]) => test.test(url.trim().replace(/^(?=[\w-]+(\.[\w-]+)+(\/|$))/, "https://")));
  return (
    <svg className={styles.linkIcon} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={known ? known[1] : EARTH} />
    </svg>
  );
}

/** Upright photos sit two to a row, unless you chose a size. */
export const photoClass = ({ size, width, height }: SiteImage) =>
  size === "wide" ? styles.full : size === "half" ? styles.half : height > width ? styles.tall : styles.wide;

/** A project's picture on the home page. A video plays on top of it. */
export function Cover({ image, play, eager }: { image: SiteImage; play: "hover" | "loop" | "off"; eager?: boolean }) {
  if (image.video && isVideoFile(image.video) && play !== "off")
    return <Clip src={image.video} poster={image.src} when={play === "loop" ? "visible" : "hover"} />;
  return <img src={image.src} alt="" loading={eager ? "eager" : "lazy"} />;
}

/** A project's cover before its title, the same size on every project. */
export function ProjectCover({ image, title }: { image: SiteImage; title: string }) {
  return (
    <figure className={styles.projectCover} data-part="project-cover">
      <span className={styles.cover}>
        <img src={image.src} alt={plainText(image.caption) || `Photo of ${title}`} />
      </span>
      {image.caption && !image.video && <figcaption><Rich text={image.caption} /></figcaption>}
    </figure>
  );
}

/** Photos and videos, in rows. */
export function Photos({ images, title, loop }: { images: SiteImage[]; title: string; loop?: boolean }) {
  return (
    <div className={styles.photos} data-part="photos">
      {images.map((image, i) => (
        <figure key={image.src} className={photoClass(image)}>
          {image.video ? (
            <Video src={image.video} poster={image.src} title={image.caption || title} loop={loop} />
          ) : (
            <img
              src={image.src}
              width={image.width}
              height={image.height}
              alt={plainText(image.caption) || `Photo of ${title}`}
              loading={i === 0 ? "eager" : "lazy"}
            />
          )}
          {image.caption && <figcaption><Rich text={image.caption} /></figcaption>}
        </figure>
      ))}
    </div>
  );
}

export function Links({ links }: { links: SiteLink[] }) {
  if (!links.length) return null;
  return (
    <ul className={styles.links} data-part="links">
      {links.map((link) => (
        <li key={link.label + link.url}>
          <a href={link.url} {...newTab(link.url)} className={styles.link}>
            <LinkIcon url={link.url} />
            <span className={styles.linkLabel}>{link.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Logo({ src, name }: { src: string; name: string }) {
  if (src)
    return (
      <span className={styles.logo}>
        <img src={src} alt="" loading="lazy" />
      </span>
    );
  return (
    <span className={`${styles.logo} ${styles.letter}`} aria-hidden="true">
      {[...name.trim()][0]?.toUpperCase() ?? ""}
    </span>
  );
}

export function Tools({ tools }: { tools: string }) {
  const names = tools.split(",").map((t) => t.trim()).filter(Boolean);
  if (!names.length) return null;
  return (
    <span className={styles.tools}>
      {names.map((name, i) => (
        <span key={i}>{name}</span>
      ))}
    </span>
  );
}

/** A half-filled ring for in progress, a check for completed. */
export function StatusIcon({ done }: { done: boolean }) {
  return (
    <svg className={done ? styles.statusDone : styles.statusOpen} viewBox="0 0 14 14" aria-hidden="true">
      {done ? (
        <>
          <circle cx="7" cy="7" r="7" fill="currentColor" />
          <path d="M4 7.2l2.1 2.1L10 5.4" fill="none" stroke="var(--page)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M7 3.5a3.5 3.5 0 0 1 0 7z" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

/** How many columns and rows a bento tile takes up. */
export const tileSpan = ({ w, h }: { w: number; h: number }) => ({ "--w": w, "--h": h }) as CSSProperties;
