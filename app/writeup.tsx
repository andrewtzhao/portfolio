import type { ReactNode } from "react";
import { JOINED, parseBlocks, type Block, type BlockType } from "@/lib/blocks";
import { cleanUrl } from "@/lib/clean";
import { Live } from "./live";
import styles from "./site.module.css";

/** Text with **bold**, `code` and [links](https://...). */
export function Rich({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const m of text.matchAll(/\*\*(.+?)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
    const url = m[4] && cleanUrl(m[4]);
    if (m[4] && !url) continue;
    parts.push(text.slice(end, m.index));
    if (m[1]) parts.push(<strong key={m.index}>{m[1]}</strong>);
    else if (m[2]) parts.push(<code key={m.index}>{m[2]}</code>);
    else parts.push(<a key={m.index} href={url}>{m[3]}</a>);
    end = m.index + m[0].length;
  }
  return <>{[...parts, text.slice(end)]}</>;
}

function Video({ url }: { url: string }) {
  const src = cleanUrl(url);
  const youtube = src.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/))([\w-]{6,})/)?.[1];
  const vimeo = src.match(/vimeo\.com\/(\d+)/)?.[1];
  if (/\.(mp4|webm)($|\?)/i.test(src)) return <video className={styles.video} src={src} controls playsInline preload="metadata" />;
  if (!youtube && !vimeo) return src ? <p><a href={src}>{src}</a></p> : null;
  return (
    <iframe
      className={styles.video}
      src={youtube ? `https://www.youtube-nocookie.com/embed/${youtube}` : `https://player.vimeo.com/video/${vimeo}`}
      title="Video"
      loading="lazy"
      allow="fullscreen; picture-in-picture; encrypted-media"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

/** The blocks of a write-up. `skip` leaves some kinds out, such as videos on a printed page. */
export function Blocks({ text, color, skip = [] }: { text: string; color?: string; skip?: BlockType[] }) {
  // Neighboring bullets share one list, and neighboring specs one table.
  const groups: Block[][] = [];
  for (const block of parseBlocks(text)) {
    if (skip.includes(block.type)) continue;
    const last = groups.at(-1);
    if (last && JOINED.includes(block.type) && last[0].type === block.type) last.push(block);
    else groups.push([block]);
  }
  return groups.map((group, i) => {
    const [{ type, text: line }] = group;
    switch (type) {
      case "heading":
        return <h2 key={i}>{line}</h2>;
      case "quote":
        return <blockquote key={i}><Rich text={line} /></blockquote>;
      case "bullet":
        return (
          <ul key={i}>
            {group.map((b, j) => (
              <li key={j}><Rich text={b.text} /></li>
            ))}
          </ul>
        );
      case "spec":
        return (
          <dl key={i} className={styles.specs}>
            {group.map((b, j) => {
              const at = b.text.indexOf(":");
              return (
                <div key={j}>
                  <dt>{at < 0 ? b.text : b.text.slice(0, at)}</dt>
                  <dd>{at < 0 ? "" : <Rich text={b.text.slice(at + 1).trim()} />}</dd>
                </div>
              );
            })}
          </dl>
        );
      case "video":
        return <Video key={i} url={line} />;
      case "code":
        return <pre key={i} tabIndex={0}><code>{line}</code></pre>;
      case "live":
        return <Live key={i} html={line} color={color} />;
      default:
        return <p key={i}><Rich text={line} /></p>;
    }
  });
}

export function Writeup({ text, color }: { text: string; color: string }) {
  return (
    <div className={styles.writeup}>
      <Blocks text={text} color={color} />
    </div>
  );
}
