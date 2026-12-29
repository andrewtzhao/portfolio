"use client";

import { useEffect, useRef } from "react";
import type { EditorView } from "@codemirror/view";
import { MAX_CODE } from "@/lib/clean";
import styles from "./admin.module.css";

export type Language = "js" | "css" | "html";

/** A code editor with colors, line numbers, search and undo. It loads the first time one is shown. */
export function CodeBox({ id, label, value, language, onChange, small }: {
  id: string;
  label: string;
  value: string;
  language: Language;
  onChange: (code: string) => void;
  small?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef({ value, onChange });
  useEffect(() => void (latest.current = { value, onChange }));

  useEffect(() => {
    let gone = false;
    (async () => {
      const [{ basicSetup }, { EditorView, keymap }, { EditorState }, { indentWithTab }, { HighlightStyle, syntaxHighlighting }, { tags: t }] = await Promise.all([
        import("codemirror"),
        import("@codemirror/view"),
        import("@codemirror/state"),
        import("@codemirror/commands"),
        import("@codemirror/language"),
        import("@lezer/highlight"),
      ]);
      const lang =
        language === "css" ? (await import("@codemirror/lang-css")).css()
          : language === "html" ? (await import("@codemirror/lang-html")).html()
            : (await import("@codemirror/lang-javascript")).javascript();
      if (gone || !box.current) return;
      const colors = HighlightStyle.define([
        { tag: [t.keyword, t.operatorKeyword, t.modifier, t.tagName], color: "light-dark(#8250b5,#c4a1f0)" },
        { tag: [t.string, t.special(t.string), t.regexp, t.attributeValue], color: "light-dark(#1d7548,#7fcf9f)" },
        { tag: [t.number, t.bool, t.null, t.unit, t.color], color: "light-dark(#b0520a,#f0b070)" },
        { tag: [t.comment, t.meta], color: "var(--muted)" },
        { tag: [t.propertyName, t.attributeName, t.function(t.variableName)], color: "light-dark(#1f5fae,#8dbbf2)" },
        { tag: t.invalid, color: "var(--danger)" },
      ]);
      view.current = new EditorView({
        parent: box.current,
        state: EditorState.create({
          doc: latest.current.value,
          extensions: [
            basicSetup,
            keymap.of([indentWithTab]),
            lang,
            syntaxHighlighting(colors),
            EditorView.contentAttributes.of({ "aria-label": label, id }),
            EditorState.changeFilter.of((tr) => tr.newDoc.length <= MAX_CODE),
            EditorView.updateListener.of((u) => {
              if (!u.docChanged) return;
              const code = u.state.doc.toString();
              if (code !== latest.current.value) latest.current.onChange(code);
            }),
          ],
        }),
      });
      box.current.dataset.ready = "";
    })().catch(console.error);
    return () => {
      gone = true;
      view.current?.destroy();
      view.current = null;
    };
  }, [language, label, id]);

  // An undo, a setting or a pasted answer changed the code.
  useEffect(() => {
    const v = view.current;
    const now = v?.state.doc.toString();
    if (v && now !== undefined && now !== value) v.dispatch({ changes: { from: 0, to: now.length, insert: value } });
  }, [value]);

  return <div ref={box} className={styles.codeBox} data-small={small || undefined} data-typing />;
}
