import { parseBlocks } from "@/lib/blocks";
import styles from "../../site.module.css";

export function Writeup({ text }: { text: string }) {
  // Neighboring bullets share one list.
  const groups: { type: string; lines: string[] }[] = [];
  for (const { type, text: line } of parseBlocks(text)) {
    const last = groups.at(-1);
    if (type === "bullet" && last?.type === "bullet") last.lines.push(line);
    else groups.push({ type, lines: [line] });
  }

  return (
    <div className={styles.writeup}>
      {groups.map(({ type, lines }, i) => {
        if (type === "heading") return <h2 key={i}>{lines[0]}</h2>;
        if (type === "text") return <p key={i}>{lines[0]}</p>;
        return (
          <ul key={i}>
            {lines.map((line, j) => (
              <li key={j}>{line}</li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
