"use client";

import "@fontsource/cmu-serif/index.css";
import "@fontsource/cmu-serif/latin-italic.css";
import "@fontsource/cmu-serif/700.css";
import { useEffect, useRef, useState } from "react";
import { Paper } from "@/app/resume/paper";
import { MAX_CODE } from "@/lib/clean";
import { withoutHidden } from "@/lib/projects";
import type { Site } from "@/lib/types";
import styles from "./admin.module.css";
import { JS_STARTERS } from "./starters";
import { Edit, IconButton } from "./ui";

type EditSite = (change: (now: Site) => Site) => void;

/* The resume: the same paper visitors get, with a button to leave each entry off. */

const PAGE = 10 * 96; // the height of a letter page inside its margins

export function ResumeView({ draft, edit }: { draft: Site; edit: EditSite }) {
  const box = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(0);
  const { hidden } = draft.resume;

  useEffect(() => {
    const paper = box.current?.firstElementChild;
    if (!paper) return;
    const measure = () => {
      const css = getComputedStyle(paper);
      const off = [...paper.querySelectorAll<HTMLElement>("[data-off]")].reduce((n, el) => n + el.offsetHeight, 0);
      const height = paper.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - off;
      // Only a full-width paper breaks its lines where the PDF will.
      setPages(paper.clientWidth > 780 ? Math.max(1, Math.ceil(height / PAGE)) : 0);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(paper);
    measure();
    return () => watch.disconnect();
  }, [draft]);

  return (
    <main className={styles.resumeDesk}>
      <div className={styles.resumeBar}>
        <span>{pages > 0 && (pages === 1 ? "Fits on 1 page" : `About ${pages} pages`)}</span>
        <a href="/resume" target="_blank" rel="noopener" className={styles.button}>
          Open the live resume
        </a>
      </div>
      <div ref={box}>
        <Paper
          site={withoutHidden(draft)}
          summary={
            <div className={styles.resumeSummary}>
              <Edit
                id="resume-summary"
                label="Resume summary"
                placeholder={draft.intro || "One or two sentences about you"}
                multiline
                value={draft.resume.summary}
                onChange={(summary) => edit((s) => ({ ...s, resume: { ...s.resume, summary } }))}
              />
            </div>
          }
          tool={(id, name) => {
            const off = hidden.includes(id);
            return (
              <span className={styles.resumeTool}>
                <IconButton
                  icon={off ? "hidden" : "shown"}
                  label={off ? `Put ${name} on the resume` : `Leave ${name} off the resume`}
                  data-tip={off ? "Put it back" : "Leave it off"}
                  onClick={() =>
                    edit((s) => ({
                      ...s,
                      resume: { ...s.resume, hidden: off ? s.resume.hidden.filter((x) => x !== id) : [...s.resume.hidden, id] },
                    }))
                  }
                />
              </span>
            );
          }}
        />
      </div>
    </main>
  );
}

/* Your own CSS and JavaScript */

const AsyncFunction = (async () => {}).constructor as new (code: string) => unknown;

/** Reads the script without running it, to catch typos before they go live. */
function scriptProblem(js: string): string {
  try {
    new AsyncFunction(js);
    return "";
  } catch (e) {
    return e instanceof Error ? e.message : "This script has a mistake in it.";
  }
}

export function CodeView({ code, onChange }: { code: Site["code"]; onChange: (patch: Partial<Site["code"]>) => void }) {
  const problem = scriptProblem(code.js);
  const field = (key: "css" | "js", label: string, placeholder: string) => (
    <div className={styles.codeField}>
      <label htmlFor={`code-${key}`}>{label}</label>
      <textarea
        id={`code-${key}`}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        maxLength={MAX_CODE}
        placeholder={placeholder}
        value={code[key]}
        onChange={(e) => onChange({ [key]: e.target.value })}
        onKeyDown={(e) => {
          // Tab indents. Escape first, then Tab, leaves the box.
          if (e.key === "Escape") return e.currentTarget.blur();
          if (e.key !== "Tab" || e.shiftKey) return;
          e.preventDefault();
          e.currentTarget.setRangeText("  ", e.currentTarget.selectionStart, e.currentTarget.selectionEnd, "end");
          onChange({ [key]: e.currentTarget.value });
        }}
      />
    </div>
  );

  return (
    <main className={styles.codeView}>
      {field("js", "JavaScript", 'document.querySelector("[data-part=name]").textContent')}
      <p className={styles.error} role="alert">
        {problem}
      </p>
      <div className={styles.starters}>
        {JS_STARTERS.map((s) => (
          <button
            key={s.name}
            type="button"
            className={styles.button}
            onClick={() => onChange({ js: code.js.trim() ? `${code.js.trimEnd()}\n\n${s.code}` : s.code })}
          >
            Add {s.name.toLowerCase()}
          </button>
        ))}
      </div>
      {field("css", "CSS", "[data-part=name] { font-size: 80px }")}
      <p className={styles.hint}>
        Runs on every public page after you save, but not in this editor. Only paste code you trust. Parts you can target with{" "}
        <code>data-part</code>: header, name, intro, links, photo, nav, section, project, cover, job, model.
      </p>
    </main>
  );
}
