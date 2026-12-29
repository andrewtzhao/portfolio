import type { Snippet } from "@/lib/types";
import type { IconName } from "./ui";

/*
 * Ready-made code for the Code tab. A line such as
 *   const speed = 0.3; // Speed: 0 to 1
 * becomes a slider above the code. "text", true/false and "#color" values work too,
 * and in CSS:  --size: 20px; / * Size: 0 to 60 * /
 */
type Ready = Pick<Snippet, "name" | "kind" | "code"> & { group: string; icon: IconName; where?: Snippet["where"]; words?: string };

const js = (group: string, icon: IconName, name: string, code: string, more: Partial<Ready> = {}): Ready => ({ group, icon, name, kind: "js", code: code.trim(), ...more });
const SCROLL = "Scrolling animations";
const MOVE = "Mouse and keyboard";
const EXTRA = "Extras";
const LOOKS = "Looks";

export const READY: Ready[] = [
  js(SCROLL, "lift", "Things rise into view", `
const distance = 28; // Distance: 0 to 120
const duration = 700; // Time in ms: 100 to 2000
const stagger = 70; // Delay between neighbors: 0 to 300

const things = page.querySelectorAll("[data-part=project], [data-part=job], [data-part=photos] figure, [data-part=writing] > *");
const watch = new IntersectionObserver((entries) => {
  entries.filter((e) => e.isIntersecting).forEach((e, i) => {
    watch.unobserve(e.target);
    e.target.animate(
      [{ opacity: 0, translate: "0 " + distance + "px" }, { opacity: 1, translate: "0 0" }],
      { duration, delay: Math.min(i, 5) * stagger, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" },
    );
  });
}, { rootMargin: "0px 0px -8% 0px" });
if (!calm) things.forEach((el) => el.getBoundingClientRect().top > innerHeight && watch.observe(el));
signal.addEventListener("abort", () => watch.disconnect());`, { words: "reveal fade in appear" }),
  js(SCROLL, "photo", "Photos drift as you scroll", `
const strength = 40; // Strength: 0 to 120

const photos = page.querySelectorAll("[data-part=cover] :is(img, video)");
const move = () => photos.forEach((img) => {
  const box = img.parentElement.getBoundingClientRect();
  const at = (box.top + box.height / 2 - innerHeight / 2) / innerHeight; // -0.5 to 0.5 on screen
  img.style.scale = 1 + (strength * 2) / Math.max(box.height, 1);
  img.style.translate = "0 " + Math.max(-1, Math.min(1, at * 2)) * -strength + "px";
});
if (!calm) {
  addEventListener("scroll", move, { signal, passive: true });
  move();
}`, { words: "parallax depth" }),
  js(SCROLL, "cube", "3D models turn as you scroll", `
const turns = 1; // Turns: 0.1 to 4
const takeApart = false; // Take apart too

const models = page.querySelectorAll("[data-part=model]");
const move = () => models.forEach((el) => {
  const box = el.getBoundingClientRect();
  const at = 1 - (box.top + box.height) / (innerHeight + box.height); // 0 coming in, 1 going out
  if (at < 0 || at > 1) return;
  el.dispatchEvent(new CustomEvent("model-set", {
    detail: { turn: at * turns * Math.PI * 2, apart: takeApart ? Math.max(0, Math.sin(at * Math.PI)) : undefined },
  }));
});
addEventListener("scroll", move, { signal, passive: true });`, { where: "projects", words: "rotate cad explode" }),
  js(SCROLL, "divider", "Progress bar at the top", `
const height = 2; // Height: 1 to 10

const bar = document.createElement("div");
bar.style.cssText = "position:fixed;inset:0 0 auto;z-index:9;transform-origin:0 0;background:var(--ink);height:" + height + "px";
page.append(bar);
const move = () => {
  const total = document.documentElement.scrollHeight - innerHeight;
  bar.style.transform = "scaleX(" + (total > 0 ? scrollY / total : 0) + ")";
};
addEventListener("scroll", move, { signal, passive: true });
addEventListener("resize", move, { signal });
move();`, { words: "reading" }),
  js(SCROLL, "header", "Header fades as you leave", `
const drift = 60; // Drift: 0 to 200

const header = page.querySelector("[data-part=header]");
const move = () => {
  const at = Math.min(1, scrollY / Math.max(header.offsetHeight, 1));
  header.style.opacity = 1 - at;
  header.style.translate = "0 " + at * drift + "px";
};
if (header && !calm) addEventListener("scroll", move, { signal, passive: true });`, { words: "hero parallax" }),
  js(SCROLL, "numbers", "Numbers count up", `
const duration = 1200; // Time in ms: 200 to 4000

const watch = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  watch.unobserve(e.target);
  const text = e.target.textContent;
  const [found] = text.match(/[\\d,]*\\.?\\d+/) ?? [];
  if (!found) return;
  const end = parseFloat(found.replace(/,/g, "")), places = (found.split(".")[1] ?? "").length;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const n = end * (1 - (1 - t) ** 3);
    const shown = found.includes(",") ? n.toLocaleString("en", { minimumFractionDigits: places, maximumFractionDigits: places }) : n.toFixed(places);
    e.target.textContent = t < 1 ? text.replace(found, shown) : text;
    if (t < 1 && !signal.aborted) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}));
if (!calm) page.querySelectorAll("[data-part=number]").forEach((el) => watch.observe(el));
signal.addEventListener("abort", () => watch.disconnect());`, { where: "home", words: "stats counter" }),
  js(MOVE, "zoom", "Click photos to enlarge", `
const dialog = document.createElement("dialog");
dialog.style.cssText = "margin:auto;padding:0;border:0;background:none;max-width:94vw;max-height:94vh;overflow:hidden";
dialog.innerHTML = '<img alt="" style="display:block;max-width:94vw;max-height:94vh;border-radius:8px;cursor:zoom-out">';
page.append(dialog);
dialog.onclick = () => dialog.close();
page.querySelectorAll("[data-part=photos] img, [data-part=writing] figure > img").forEach((img) => {
  img.style.cursor = "zoom-in";
  img.addEventListener("click", () => {
    dialog.firstChild.src = img.src;
    dialog.showModal();
    if (!calm) dialog.animate([{ opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1 }], { duration: 180, easing: "ease-out" });
  }, { signal });
});`, { where: "projects", words: "lightbox zoom" }),
  js(MOVE, "search", "Command menu (Cmd+K)", `
// Press Cmd+K or Ctrl+K to jump anywhere
const links = [
  ["Home", "/"], ["Resume", "/resume"],
  ...[...page.querySelectorAll("a[data-part=project]")].map((a) => [a.querySelector("h3").textContent, a.href]),
  ...[...page.querySelectorAll("[data-part=links] a")].map((a) => [a.textContent, a.href]),
];
const dialog = document.createElement("dialog");
dialog.style.cssText = "margin:14vh auto auto;width:min(480px,92vw);padding:8px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);box-shadow:0 20px 60px rgb(0 0 0/.25)";
dialog.innerHTML = '<input placeholder="Go to" aria-label="Go to" style="width:100%;padding:10px;border:0;outline:0;background:none;color:inherit;font:inherit"><div></div>';
page.append(dialog);
const [input, list] = dialog.children;
const draw = () => {
  const found = links.filter(([name]) => name.toLowerCase().includes(input.value.toLowerCase())).slice(0, 8);
  list.replaceChildren(...found.map(([name, href], i) => {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = name;
    a.style.cssText = "display:block;padding:8px 10px;border-radius:7px;text-decoration:none;" + (i ? "" : "background:var(--raised)");
    return a;
  }));
};
input.oninput = draw;
input.onkeydown = (e) => e.key === "Enter" && list.firstChild?.click();
dialog.onclick = (e) => (e.target === dialog || e.target.closest("a")) && dialog.close();
addEventListener("keydown", (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "k") return;
  e.preventDefault();
  input.value = "";
  draw();
  dialog.showModal();
}, { signal });`, { words: "palette shortcut jump" }),
  js(MOVE, "size", "Drafting crosshair", `
const strength = 0.18; // Strength: 0.05 to 1

// Two thin lines follow the mouse, with its position, like in CAD
if (matchMedia("(hover: hover)").matches) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9;opacity:0;transition:opacity .2s;font:11px ui-monospace,monospace";
  box.innerHTML = "<i></i><i></i><span></span>";
  const [across, down, label] = box.children;
  across.style.cssText = "position:absolute;background:currentColor;left:0;right:0;height:1px;opacity:" + strength;
  down.style.cssText = "position:absolute;background:currentColor;top:0;bottom:0;width:1px;opacity:" + strength;
  label.style.cssText = "position:absolute;padding:6px 8px;opacity:.6";
  page.append(box);
  addEventListener("pointermove", (e) => {
    box.style.opacity = 1;
    across.style.top = label.style.top = e.clientY + "px";
    down.style.left = label.style.left = e.clientX + "px";
    label.textContent = Math.round(e.clientX) + ", " + Math.round(e.clientY + scrollY);
  }, { signal });
  document.documentElement.addEventListener("pointerleave", () => (box.style.opacity = 0), { signal });
}`, { words: "cursor cad lines" }),
  js(EXTRA, "moon", "Light and dark button", `
const button = document.createElement("button");
button.setAttribute("aria-label", "Switch between light and dark");
button.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:9;width:38px;height:38px;border:1px solid var(--line);border-radius:50%;background:var(--bg);color:var(--ink);cursor:pointer;font-size:16px;line-height:1";
const root = document.documentElement;
const set = (mode) => {
  root.style.colorScheme = mode;
  button.textContent = mode === "dark" ? "☀" : "☾";
};
set(localStorage.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
button.onclick = () => set((localStorage.theme = root.style.colorScheme === "dark" ? "light" : "dark"));
page.append(button);`, { words: "theme toggle" }),
  js(EXTRA, "outline", "Contents list on project pages", `
const headings = [...page.querySelectorAll("[data-part=writing] > h2")];
if (headings.length > 1 && innerWidth > 1240) {
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "On this page");
  nav.style.cssText = "position:fixed;left:32px;top:30vh;max-width:180px;display:grid;gap:8px;font-size:13px;color:var(--muted)";
  const links = headings.map((h, i) => {
    h.id ||= "part-" + (i + 1);
    h.style.scrollMarginTop = "40px";
    const a = document.createElement("a");
    a.href = "#" + h.id;
    a.textContent = h.textContent;
    a.style.cssText = "text-decoration:none;transition:color .2s";
    return a;
  });
  nav.append(...links);
  page.append(nav);
  const move = () => {
    const now = headings.findLastIndex((h) => h.getBoundingClientRect().top < innerHeight * 0.4);
    links.forEach((a, i) => (a.style.color = i === now ? "var(--ink)" : ""));
  };
  addEventListener("scroll", move, { signal, passive: true });
  move();
}`, { where: "projects", words: "table of contents toc" }),
  js(EXTRA, "copy", "Click your email to copy it", `
page.querySelectorAll('[data-part=links] a[href^="mailto:"]').forEach((a) => {
  const label = a.querySelector("span") ?? a;
  const text = label.textContent;
  a.addEventListener("click", async (e) => {
    e.preventDefault();
    await navigator.clipboard.writeText(a.href.replace("mailto:", ""));
    label.textContent = "Copied";
    setTimeout(() => (label.textContent = text), 1400);
  }, { signal });
});`),
  { group: LOOKS, icon: "forward", name: "Smooth page changes", kind: "css", where: "all", words: "transition view", code: `@view-transition { navigation: auto; }
::view-transition-old(root), ::view-transition-new(root) { animation-duration: 0.25s; }
html { scroll-behavior: smooth; }` },
  { group: LOOKS, icon: "link", name: "Links draw their underline", kind: "css", where: "all", words: "hover", code: `[data-part=writing] a:not([data-part=button] a), [data-part=intro] a {
  text-decoration: none;
  background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat;
  transition: background-size 0.3s;
}
[data-part=writing] a:hover, [data-part=intro] a:hover { background-size: 100% 1px; }` },
];

/* Settings read from the code itself */

export type Knob = { at: number; end: number; name: string; value: string; kind: "number" | "text" | "color" | "switch"; min?: number; max?: number; unit: string };

const JS_LINE = /^(\s*const \w+ = )(-?[\d.]+|"[^"\n]*"|true|false)(; *\/\/ *)([^:\n]+?)(?:: *(-?[\d.]+) to (-?[\d.]+))?\s*$/gm;
const CSS_LINE = /^(\s*--[\w-]+: )(-?[\d.]+)([a-z%]*)(; *\/\* *)([^:\n]+?): *(-?[\d.]+) to (-?[\d.]+) *\*\/\s*$/gm;

export function readKnobs(code: string, kind: Snippet["kind"]): Knob[] {
  if (kind === "css")
    return [...code.matchAll(CSS_LINE)].map((m) => {
      const at = m.index + m[1].length;
      return { at, end: at + m[2].length, name: m[5], value: m[2], kind: "number", min: Number(m[6]), max: Number(m[7]), unit: m[3] };
    });
  if (kind !== "js") return [];
  return [...code.matchAll(JS_LINE)].flatMap((m): Knob[] => {
    const at = m.index + m[1].length;
    const base = { at, end: at + m[2].length, name: m[4], value: m[2], unit: "" };
    if (m[2] === "true" || m[2] === "false") return [{ ...base, kind: "switch" }];
    if (m[2].startsWith('"')) return [{ ...base, value: m[2].slice(1, -1), kind: /^"#[0-9a-f]{6}"$/i.test(m[2]) ? "color" : "text" }];
    return m[5] === undefined ? [] : [{ ...base, kind: "number", min: Number(m[5]), max: Number(m[6]) }];
  });
}

export const setKnob = (code: string, k: Knob, value: string) =>
  code.slice(0, k.at) + (k.kind === "text" || k.kind === "color" ? `"${value.replace(/["\\\n]/g, "")}"` : value) + code.slice(k.end);
