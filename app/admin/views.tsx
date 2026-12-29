"use client";

import "@fontsource/cmu-serif/index.css";
import "@fontsource/cmu-serif/latin-italic.css";
import "@fontsource/cmu-serif/700.css";
import { useEffect, useRef, useState } from "react";
import { Paper } from "@/app/resume/paper";
import { withoutHidden } from "@/lib/projects";
import { plainText } from "@/lib/rich";
import type { Site } from "@/lib/types";
import styles from "./admin.module.css";
import { RichEdit } from "./rich-edit";
import { IconButton } from "./ui";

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
              <RichEdit
                id="resume-summary"
                label="Resume summary"
                placeholder={plainText(draft.intro) || "One or two sentences about you"}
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
