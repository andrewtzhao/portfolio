import styles from "../../site.module.css";

/** Shows plain text: blank line = new paragraph, "## " = heading, "- " = bullet. */
export function Writeup({ text }: { text: string }) {
  const blocks: { type: "heading" | "list" | "text"; lines: string[] }[] = [];
  let open = false; // whether the next plain line continues the last block

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (!line) {
      open = false;
    } else if (line.startsWith("## ")) {
      blocks.push({ type: "heading", lines: [line.slice(3)] });
      open = false;
    } else if (line.startsWith("- ")) {
      if (open && last?.type === "list") last.lines.push(line.slice(2));
      else blocks.push({ type: "list", lines: [line.slice(2)] });
      open = true;
    } else {
      if (open && last?.type === "text") last.lines.push(line);
      else blocks.push({ type: "text", lines: [line] });
      open = true;
    }
  }

  return (
    <div className={styles.writeup}>
      {blocks.map(({ type, lines }, i) => {
        if (type === "heading") return <h2 key={i}>{lines[0]}</h2>;
        if (type === "text") return <p key={i}>{lines.join("\n")}</p>;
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
