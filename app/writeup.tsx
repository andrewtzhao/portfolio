import katex from "katex";
import { newTab } from "@/lib/new-tab";
import "katex/dist/katex.min.css";
import type { ReactNode } from "react";
import { JOINED, parseBlocks, readGallery, readMedia, readMore, toLines, type Block, type BlockType } from "@/lib/blocks";
import { cleanUrl } from "@/lib/clean";
import { embedShape, embedUrl } from "@/lib/embed";
import { parseRich, plainText } from "@/lib/rich";
import { Compare } from "./compare";
import { Gallery } from "./gallery";
import { Live } from "./live";
import { ModelViewer } from "./model-viewer";
import { Pdf } from "./pdf";
import { Video } from "./video";
import styles from "./site.module.css";

/** LaTeX, turned into HTML ahead of time. A mistake in it shows as the source in red. */
export function Equation({ tex, block }: { tex: string; block?: boolean }) {
  const html = katex.renderToString(tex, { displayMode: block, throwOnError: false, errorColor: "var(--danger)", strict: false });
  return block ? <div className={styles.equation} dangerouslySetInnerHTML={{ __html: html }} /> : <span dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Text with bold, links and so on. `flat` leaves links as words, for text that is inside a link already. */
export function Rich({ text, flat }: { text: string; flat?: boolean }) {
  return parseRich(text).map(({ text: words, marks: m }, i) => {
    let node: ReactNode = m.math ? <Equation tex={words} /> : words;
    if (m.code) node = <code>{node}</code>;
    if (m.sub) node = <sub>{node}</sub>;
    if (m.sup) node = <sup>{node}</sup>;
    if (m.s) node = <s>{node}</s>;
    if (m.u) node = <u>{node}</u>;
    if (m.i) node = <em>{node}</em>;
    if (m.b) node = <strong>{node}</strong>;
    if (m.mark) node = <mark>{node}</mark>;
    if (m.c) node = <span className={styles.tinted} style={{ "--tint": m.c } as React.CSSProperties}>{node}</span>;
    if (m.a && !flat) node = <a href={m.a} {...newTab(m.a)}>{node}</a>;
    return <span key={i} style={{ display: "contents" }}>{node}</span>;
  });
}

function Caption({ text }: { text: string }) {
  return text ? <figcaption><Rich text={text} /></figcaption> : null;
}

const fileName = (url: string) => decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() ?? "File");

/** One picture, video, sound, file, frame, 3D model or button. `bare` leaves out a file's name, for the editor's own field. */
export function Media({ type, text, bare }: { type: BlockType; text: string; bare?: boolean }) {
  if (type === "gallery") {
    const { look, photos, caption } = readGallery(text);
    const shown = photos.map((p) => ({ ...p, src: cleanUrl(p.src) })).filter((p) => p.src);
    if (!shown.length) return null;
    return (
      <figure className={styles.inline}>
        <Gallery look={look} photos={shown} title={plainText(caption)} />
        <Caption text={caption} />
      </figure>
    );
  }
  const { urls, caption, width } = readMedia(type, text);
  const [url = "", other = ""] = urls.map(cleanUrl);
  if (!url || (type === "compare" && !other)) return null;
  if (type === "button")
    return <p className={styles.action} data-part="button"><a href={url} {...newTab(url)}>{caption || url.replace(/^(mailto:|https?:\/\/(www\.)?)/, "")}</a></p>;
  if (type === "file") {
    const name = bare ? "" : plainText(caption) || fileName(url);
    if (/\.pdf($|\?)/i.test(url)) return <div className={styles.file}><Pdf src={url} title={plainText(caption) || "PDF"} name={name} /></div>;
    // Google Slides has its own way to click through.
    if (!/^https:\/\/docs\.google\.com\/presentation\//.test(url))
      return <div className={styles.file}>{!bare && <a href={url} target="_blank" rel="noopener">{name}</a>}</div>;
    type = "embed";
  }
  return (
    <figure className={styles.inline} data-sized={width ? "" : undefined} style={width ? { width: `${width}%` } : undefined}>
      {type === "photo" && <img src={url} alt={caption} loading="lazy" />}
      {type === "video" && <Video src={url} title={caption} />}
      {type === "audio" && <audio src={url} controls preload="metadata" />}
      {type === "embed" && (
        <iframe
          className={styles.embed}
          data-shape={embedShape(embedUrl(url))}
          src={embedUrl(url)}
          title={caption || "Embedded page"}
          loading="lazy"
          allow="fullscreen; clipboard-write; encrypted-media; picture-in-picture"
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation"
        />
      )}
      {type === "model" && <ModelViewer src={url} unit="mm" title={caption || "this part"} look="drawing" sizes spin={false} />}
      {type === "compare" && <Compare before={url} after={other} />}
      <Caption text={caption} />
    </figure>
  );
}

/** The blocks of a write-up. `skip` leaves some kinds out, such as videos on a printed page. */
export function Blocks({ text, color, skip = [] }: { text: string; color?: string; skip?: BlockType[] }) {
  const lines = toLines(parseBlocks(text))
    .map((line) => line.map((column) => column.filter((b) => !skip.includes(b.type))).filter((column) => column.length))
    .filter((line) => line.length);
  const parts: Block[][][] = []; // everything between two side by side lines is one part
  let plain = false;
  for (const line of lines) {
    if (line.length > 1) parts.push(line);
    else if (plain) parts.at(-1)![0].push(...line[0]);
    else parts.push([[...line[0]]]);
    plain = line.length === 1;
  }
  return parts.map((columns, i) =>
    columns.length > 1 ? (
      <div key={i} className={styles.columns} data-part="columns">
        {columns.map((blocks, j) => (
          <div key={j}><Pieces blocks={blocks} color={color} /></div>
        ))}
      </div>
    ) : (
      <Pieces key={i} blocks={columns[0]} color={color} />
    ),
  );
}

function Pieces({ blocks, color }: { blocks: Block[]; color?: string }) {
  // Neighboring bullets share one list, and neighboring specs one table.
  const groups: Block[][] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    if (last && JOINED.includes(block.type) && last[0].type === block.type) last.push(block);
    else groups.push([block]);
  }
  return groups.map((group, i) => {
    const [{ type, text: line }] = group;
    switch (type) {
      case "heading":
        return <h2 key={i}><Rich text={line} /></h2>;
      case "quote":
        return <blockquote key={i}><Rich text={line} /></blockquote>;
      case "bullet":
      case "step": {
        const List = type === "step" ? "ol" : "ul";
        return (
          <List key={i}>
            {group.map((b, j) => (
              <li key={j}><Rich text={b.text} /></li>
            ))}
          </List>
        );
      }
      case "note":
        return <p key={i} className={styles.noteBox}><Rich text={line} /></p>;
      case "divider":
        return <hr key={i} />;
      case "math":
        return <Equation key={i} tex={line} block />;
      case "more": {
        const more = readMore(line);
        return (
          <details key={i} className={styles.more}>
            <summary><Rich text={more.title} /></summary>
            <p><Rich text={more.text} /></p>
          </details>
        );
      }
      case "spec":
        return (
          <dl key={i} className={styles.specs}>
            {group.map((b, j) => {
              const at = b.text.indexOf(":");
              return (
                <div key={j}>
                  <dt><Rich text={at < 0 ? b.text : b.text.slice(0, at)} /></dt>
                  <dd>{at < 0 ? "" : <Rich text={b.text.slice(at + 1).trim()} />}</dd>
                </div>
              );
            })}
          </dl>
        );
      case "code":
        return <pre key={i} tabIndex={0}><code>{line}</code></pre>;
      case "live":
        return <Live key={i} html={line} color={color} />;
      case "text":
        return <p key={i}><Rich text={line} /></p>;
      default:
        return <Media key={i} type={type} text={line} />;
    }
  });
}

export function Writeup({ text, color }: { text: string; color: string }) {
  return (
    <div className={styles.writeup} data-part="writing">
      <Blocks text={text} color={color} />
    </div>
  );
}
