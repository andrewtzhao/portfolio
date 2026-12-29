"use client";

import { useMemo, useState } from "react";
import { MAX_CODE } from "@/lib/clean";
import { hasPage } from "@/lib/projects";
import type { Site, Snippet } from "@/lib/types";
import styles from "./admin.module.css";
import { CodeBox } from "./code-box";
import { copyPage, readAnswer } from "./copy-ai";
import { MenuButton, type MenuItem } from "./menu";
import { PreviewFrame, PreviewTools, type Size, type Theme } from "./preview-frame";
import { READY, readKnobs, setKnob } from "./scripts";
import { cx, Icon, IconButton, moveTo, useUi, type IconName } from "./ui";

type EditSite = (change: (now: Site) => Site) => void;

const KINDS: Record<Snippet["kind"], [string, IconName]> = { js: ["JavaScript", "code"], css: ["CSS", "style"], html: ["HTML", "embed"] };
const WHERE: Record<Snippet["where"], string> = { all: "Every page", home: "Home page", projects: "Project pages", resume: "Resume" };

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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

/** The menu that adds code: ready-made ones first, then an empty one. */
export const codeItems = (add: (s: Omit<Snippet, "id" | "on">) => void, onPaste?: () => void): MenuItem[] => [
  ...(onPaste ? [{ name: "Paste from an AI", icon: "ai" as const, group: "Your own", words: "clipboard chatgpt claude", run: onPaste }] : []),
  ...(Object.keys(KINDS) as Snippet["kind"][]).map((kind) => ({
    name: `Empty ${KINDS[kind][0]}`,
    icon: KINDS[kind][1],
    group: "Your own",
    run: () => add({ name: `My ${KINDS[kind][0]}`, kind, where: "all", code: "" }),
  })),
  ...READY.map((r) => ({ name: r.name, icon: r.icon, group: r.group, words: r.words, run: () => add({ name: r.name, kind: r.kind, where: r.where ?? "all", code: r.code }) })),
];

/** Your own scripts and styles, next to the page they run on. */
export function CodeView({ draft, edit, picked, onPick }: { draft: Site; edit: EditSite; picked: string; onPick: (id: string) => void }) {
  const { focus } = useUi();
  const code = draft.code;
  const now = code.find((s) => s.id === picked) ?? code[0];
  const [page, setPage] = useState<string | null>(null); // null follows where the code runs
  const [size, setSize] = useState<Size>("full");
  const [theme, setTheme] = useState<Theme>("");
  // Scripts run as they were when Run was pressed, so half-typed code never does.
  const [ran, setRan] = useState<{ count: number; code: Record<string, string> }>({ count: 0, code: {} });
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const change = (to: (all: Snippet[]) => Snippet[]) => edit((s) => ({ ...s, code: to(s.code) }));
  const run = (all: Snippet[] = code) => {
    setError("");
    setRan((r) => ({ count: r.count + 1, code: Object.fromEntries(all.filter((s) => s.kind === "js").map((s) => [s.id, s.code])) }));
  };
  const patch = (id: string, to: Partial<Snippet>, again?: boolean) => {
    const next = code.map((s) => (s.id === id ? { ...s, ...to } : s));
    change((all) => all.map((s) => (s.id === id ? { ...s, ...to } : s)));
    if (again && (ran.count || next.find((s) => s.id === id)?.kind === "js")) run(next);
  };
  const add = (list: Omit<Snippet, "id" | "on">[]) => {
    const made = list.map((s): Snippet => ({ ...s, id: newId(), on: true }));
    change((all) => [...all, ...made]);
    onPick(made.at(-1)!.id);
    setPage(null);
    return made;
  };
  const paste = async (into?: Snippet) => {
    setNote("");
    let found: ReturnType<typeof readAnswer> = [];
    try {
      found = readAnswer(await navigator.clipboard.readText());
    } catch {
      return setNote("Your browser blocked the clipboard. Add an empty script and paste into it instead.");
    }
    if (!found.length) return setNote("There is nothing to paste yet.");
    if (found.some((f) => f.code.length > MAX_CODE)) return setNote("This code is too long.");
    const same = into && found.find((f) => f.kind === into.kind);
    if (same) patch(into.id, { code: same.code });
    else add(found.map((f) => ({ ...f, name: `Pasted ${KINDS[f.kind][0]}`, where: "all" })));
  };
  const copy = (snippet?: Snippet) => {
    setNote("Copying");
    copyPage(draft, view, { snippet }).then(
      () => setNote("Copied. Paste it into your AI and say what you want."),
      (e) => setNote(e instanceof Error && e.name !== "NotAllowedError" ? e.message : "Your browser blocked copying. Try again."),
    );
  };

  const project = draft.projects.find((p) => !p.hidden && hasPage(p));
  const own = now?.where === "resume" ? "resume" : now?.where === "projects" ? (project?.id ?? "") : "";
  const view = page ?? own;
  const shown = useMemo(
    () => ({ ...draft, code: code.flatMap((s) => (s.kind !== "js" ? [s] : s.id in ran.code ? [{ ...s, code: ran.code[s.id] }] : [])) }),
    [draft, code, ran],
  );
  const stale = code.some((s) => s.on && s.kind === "js" && s.code.trim() && ran.code[s.id] !== s.code);
  const problem = now?.kind === "js" ? scriptProblem(now.code) : "";
  const knobs = now ? readKnobs(now.code, now.kind) : [];

  return (
    <main className={styles.codeView}>
      <aside className={styles.codeList} aria-label="Your code">
        <div className={styles.codeListHead}>
          <MenuButton id="add-code" label="Add code" text="Add code" icon="plus" search="Find an animation or effect" wide items={() => codeItems((s) => void run([...code, ...add([s])]), () => paste())} />
        </div>
        <ul>
          {code.map((s) => (
            <li key={s.id} data-on={s.id === now?.id || undefined}>
              <button
                type="button"
                aria-current={s.id === now?.id || undefined}
                onClick={() => {
                  onPick(s.id);
                  setPage(null);
                }}
              >
                <Icon name={KINDS[s.kind][1]} />
                <span>
                  {s.name}
                  <small>{WHERE[s.where]}</small>
                </span>
              </button>
              <input type="checkbox" role="switch" className={styles.switch} aria-label={`${s.name} is on`} checked={s.on} onChange={(e) => patch(s.id, { on: e.target.checked }, true)} />
            </li>
          ))}
        </ul>
      </aside>

      <section className={styles.codeMain} aria-label="Code">
        {now ? (
          <>
            <div className={styles.codeHead}>
              <input
                id={`snippet-${now.id}`}
                className={styles.codeName}
                aria-label="Name"
                maxLength={80}
                value={now.name}
                onChange={(e) => patch(now.id, { name: e.target.value })}
              />
              <select aria-label="Where it runs" value={now.where} onChange={(e) => patch(now.id, { where: e.target.value as Snippet["where"] }, true)}>
                {Object.entries(WHERE).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <MenuButton
                label={`Options for ${now.name}`}
                icon="more"
                items={() => {
                  const i = code.indexOf(now);
                  return [
                    { name: "Replace with copied code", icon: "ai", run: () => paste(now) },
                    { name: "Duplicate", icon: "copy", run: () => void add([{ name: `${now.name} copy`, kind: now.kind, where: now.where, code: now.code }]) },
                    { name: "Run earlier", icon: "up", disabled: i === 0, run: () => change((all) => moveTo(all, (s) => s.id, now.id, code[i - 1].id)) },
                    { name: "Run later", icon: "down", disabled: i === code.length - 1, run: () => change((all) => moveTo(all, (s) => s.id, now.id, code[i + 1].id)) },
                    {
                      name: "Delete",
                      icon: "trash",
                      danger: true,
                      run: () => {
                        const rest = code.filter((s) => s.id !== now.id);
                        change((all) => all.filter((s) => s.id !== now.id));
                        if (ran.count) run(rest);
                        onPick("");
                        focus("add-code");
                      },
                    },
                  ];
                }}
              />
            </div>
            {knobs.length > 0 && (
              <div className={styles.knobs}>
                {knobs.map((k, i) => {
                  const set = (value: string) => patch(now.id, { code: setKnob(now.code, k, value) }, true);
                  const id = `knob-${i}`;
                  return (
                    <div key={`${k.name}-${i}`} className={styles.line}>
                      <label htmlFor={id}>{k.name}</label>
                      {k.kind === "number" && (
                        <>
                          <input id={id} type="range" min={k.min} max={k.max} step={(k.max! - k.min!) / 100 >= 1 ? 1 : 0.01} value={Number(k.value)} onChange={(e) => set(e.target.value)} />
                          <output>{`${k.value}${k.unit}`}</output>
                        </>
                      )}
                      {k.kind === "switch" && <input id={id} type="checkbox" role="switch" className={styles.switch} checked={k.value === "true"} onChange={(e) => set(String(e.target.checked))} />}
                      {k.kind === "color" && <input id={id} type="color" className={styles.colorDot} value={k.value} onChange={(e) => set(e.target.value)} />}
                      {k.kind === "text" && <input id={id} value={k.value} onChange={(e) => set(e.target.value)} />}
                    </div>
                  );
                })}
              </div>
            )}
            <CodeBox key={now.id} id={`code-${now.id}`} label={now.name} language={now.kind} value={now.code} onChange={(c) => patch(now.id, { code: c })} />
            <p className={styles.error} role="alert">
              {problem}
            </p>
          </>
        ) : (
          <div className={styles.codeEmpty}>
            <h2>Scrolling animations, effects or your own code</h2>
            <MenuButton label="Add code" text="Add code" icon="plus" search="Find an animation or effect" wide items={() => codeItems((s) => void run([...code, ...add([s])]), () => paste())} />
          </div>
        )}
        <div className={styles.codeFoot}>
          <button type="button" className={styles.button} onClick={() => copy(now)}>
            <Icon name="ai" />
            Copy for AI
          </button>
          <p role="status">{note}</p>
        </div>
      </section>

      <section className={styles.codePreview} aria-label="Preview">
        <div className={styles.previewBar}>
          <button type="button" className={cx(styles.button, stale && styles.stale)} disabled={Boolean(problem)} onClick={() => run()}>
            <Icon name="play" />
            Run
          </button>
          <select aria-label="Page to show" value={view} onChange={(e) => setPage(e.target.value)}>
            <option value="">Home page</option>
            {draft.projects.filter((p) => !p.hidden && hasPage(p)).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
            <option value="resume">Resume</option>
          </select>
          <span className={styles.push} />
          <PreviewTools size={size} theme={theme} onSize={setSize} onTheme={setTheme} />
        </div>
        <p className={styles.error} role="alert">
          {error}
        </p>
        <PreviewFrame site={shown} view={view} run={ran.count} theme={theme} size={size} title="Preview" onView={setPage} onError={setError} />
      </section>
    </main>
  );
}
