import type { Site, Snippet } from "@/lib/types";
import type { FromPreview, ToPreview } from "./preview/preview";

/* Puts a page's code, or your content, on the clipboard in a form an AI can work with. */

const RULES = `You are writing code for my portfolio site. I paste your answer into its Code tab.

Answer with one fenced code block per script: \`\`\`js, \`\`\`css or \`\`\`html. No build step and no imports from npm.

JavaScript
- It runs in an async function each time a page opens. These are already defined:
  - \`page\`: the element around the whole page. Look things up in it, and append new elements to it.
  - \`signal\`: an AbortSignal that fires when the page closes. Pass it to every addEventListener, and clean up timers, observers and animation loops when it aborts.
  - \`calm\`: true when the visitor prefers less motion. Skip animations then.
- A line like \`const speed = 0.3; // Speed: 0 to 1\` becomes a slider in my editor. \`const name = "text"; // Label\`, \`const color = "#ff0000"; // Label\` and \`const on = true; // Label\` become a text box, a color picker and a switch. Put these at the top.
- 3D models turn with: el.dispatchEvent(new CustomEvent("model-set", { detail: { turn: radians, apart: 0 to 1 } })) on [data-part=model].

CSS
- A line like \`--size: 20px; /* Size: 0 to 60 */\` becomes a slider.
- Colors to use: var(--bg), var(--page), var(--ink), var(--muted), var(--line), var(--raised), var(--accent). They follow light and dark by themselves.

What to select
- Use data-part and data-id. Class names change with every update, so never select them.
- data-part values: page, header, name, intro, links, photo, nav, section, group, project, cover, job, number, model, photos, facts, writing, custom.
- Home page: header, then sections. Project page: header (name, intro, links), then model, photos, facts and writing. Resume: page.
`;

const simple = (name: string) => name.replace(/\b[\w-]*?module__\w+__([\w-]+)/g, "$1").replace(/\b[\w-]+-module__[\w-]+?__([\w-]+)/g, "$1");

function readHtml(root: Element): string {
  const copy = root.cloneNode(true) as Element;
  copy.querySelectorAll("script, style, link, .katex-html").forEach((el) => el.remove());
  copy.querySelectorAll("svg").forEach((el) => el.replaceChildren());
  for (const el of [copy, ...copy.querySelectorAll("*")]) {
    if (el.hasAttribute("class")) el.setAttribute("class", simple(el.getAttribute("class")!));
    for (const name of ["srcset", "sizes", "decoding", "loading", "fetchpriority"]) el.removeAttribute(name);
  }
  return copy.outerHTML.replace(/></g, ">\n<").slice(0, 40000);
}

/** Only the rules that apply to something on the page. */
function readCss(doc: Document, root: Element): string {
  const used = (selector: string) => {
    try {
      const bare = selector.replace(/::?(before|after|hover|focus-visible|focus|active|marker|placeholder|open)\b/g, "") || "*";
      return root.matches(bare) || root.querySelector(bare) !== null;
    } catch {
      return false;
    }
  };
  const read = (rules: CSSRuleList): string[] =>
    [...rules].flatMap((rule) => {
      if ("selectorText" in rule) return used(rule.selectorText as string) || rule.selectorText === ":root" ? [simple(rule.cssText)] : [];
      if (!("cssRules" in rule) || rule.cssText.startsWith("@keyframes")) return [];
      const inner = read(rule.cssRules as CSSRuleList);
      return inner.length ? [`${rule.cssText.slice(0, rule.cssText.indexOf("{"))}{\n${inner.join("\n")}\n}`] : [];
    });
  return [...doc.styleSheets]
    .filter((sheet) => !(sheet.ownerNode as Element | null)?.closest?.("[data-part=custom]"))
    .flatMap((sheet) => read(sheet.cssRules))
    .filter((css) => !css.includes("katex"))
    .join("\n")
    .slice(0, 40000);
}

/** Draws a page out of sight, with the edits that are not saved yet, and reads it. */
function readPage(site: Site, view: string, part: string): Promise<{ html: string; css: string }> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.src = "/admin/preview";
    frame.tabIndex = -1;
    frame.ariaHidden = "true";
    frame.style.cssText = "position:fixed;left:-3000px;top:0;width:1280px;height:900px;visibility:hidden";
    let reading: ReturnType<typeof setTimeout> | undefined;
    const end = () => {
      removeEventListener("message", onMessage);
      clearTimeout(timer);
      frame.remove();
    };
    const timer = setTimeout(() => {
      end();
      reject(new Error("The page took too long to load."));
    }, 15000);
    const onMessage = (e: MessageEvent) => {
      const m = e.data?.preview as FromPreview | undefined;
      if (e.source !== frame.contentWindow || !m?.ready) return;
      const show: ToPreview = { site, view, run: 0, theme: "", marks: [] };
      frame.contentWindow!.postMessage({ show }, location.origin);
      clearTimeout(reading);
      reading = setTimeout(() => {
        const doc = frame.contentDocument!;
        const root = doc.querySelector(part) ?? doc.querySelector("[data-part=page]") ?? doc.body;
        const found = { html: readHtml(root), css: readCss(doc, root) };
        end();
        resolve(found);
      }, 500);
    };
    addEventListener("message", onMessage);
    document.body.append(frame);
  });
}

async function put(text: Promise<string>) {
  // Safari only allows copying later when the promise itself is handed over right away.
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write)
    return navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
  return navigator.clipboard.writeText(await text);
}

const pageName = (site: Site, view: string) => (view === "resume" ? "the resume" : view ? `the page of "${site.projects.find((p) => p.id === view)?.title}"` : "the home page");

/** `part` limits it to one part of the page. `snippet` adds the code being worked on. */
export function copyPage(site: Site, view: string, { part = "[data-part=page]", snippet }: { part?: string; snippet?: Snippet } = {}) {
  return put(
    readPage(site, view, part).then(({ html, css }) => {
      const mine = snippet ? `\nThe code I'm working on, "${snippet.name}", runs on ${{ all: "every page", home: "the home page", projects: "project pages", resume: "the resume" }[snippet.where]}:\n\`\`\`${snippet.kind}\n${snippet.code}\n\`\`\`\n` : "";
      const others = site.code.filter((c) => c.on && c.id !== snippet?.id).map((c) => `- ${c.name} (${c.kind})`);
      return `${RULES}${mine}${others.length ? `\nOther scripts that are on:\n${others.join("\n")}\n` : ""}\nThis is ${pageName(site, view)}:\n\`\`\`html\n${html}\n\`\`\`\n\nThe site's own styles for it:\n\`\`\`css\n${css}\n\`\`\`\n\nWhat I want:\n`;
    }),
  );
}

export function copyContent(site: Site) {
  const { name, intro, links, projects, experience, sections, resume, footer } = site;
  const words = {
    name, intro, links, footer, resume: resume.summary,
    projects: projects.map(({ title, year, role, tools, inProgress, summary, body }) => ({ title, year, role, tools, status: inProgress ? "in progress" : "completed", summary, writeup: body })),
    experience: experience.map(({ company, role, dates, description }) => ({ company, role, dates, description })),
    sections: sections.map((s) => ({ title: s.title, text: s.text || undefined, items: s.items.map(({ title, detail, date }) => ({ title, detail, date })) })),
  };
  return put(
    Promise.resolve(
      `This is everything written on my portfolio. Formatting: **bold**, <i>italic</i>, [text](link). In write-ups, "## " starts a heading, "- " a list item, "1. " a step, "> " a quote and "! " a note, with an empty line between blocks. I can paste write-ups back as they are.\n\n\`\`\`json\n${JSON.stringify(words, null, 2)}\n\`\`\`\n\nWhat I want:\n`,
    ),
  );
}

/** Finds the code in an AI's answer. Text without a code block counts as one piece of code. */
export function readAnswer(text: string): Pick<Snippet, "kind" | "code">[] {
  const kindOf = (lang: string, code: string): Snippet["kind"] => {
    if (/^css|scss/i.test(lang)) return "css";
    if (/^html|svg/i.test(lang)) return "html";
    if (/^(js|javascript|ts|mjs)/i.test(lang)) return "js";
    return /^\s*</.test(code) ? "html" : /^[^=()]*\{[^{}]*:[^{}]*\}/.test(code.replace(/\/\*[\s\S]*?\*\//g, "").trim()) ? "css" : "js";
  };
  const blocks = [...text.matchAll(/```([\w-]*)[^\n]*\n([\s\S]*?)```/g)].map((m) => ({ kind: kindOf(m[1], m[2]), code: m[2].trim() }));
  if (blocks.length) return blocks.filter((b) => b.code);
  return text.trim() ? [{ kind: kindOf("", text), code: text.trim() }] : [];
}
