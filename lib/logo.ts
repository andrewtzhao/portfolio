import "server-only";
import { openPublic } from "./web";

const MAX_BYTES = 2_000_000;

async function get(address: string, signal: AbortSignal): Promise<{ data: Buffer; url: string } | null> {
  const page = await openPublic(address, signal, "portfolio-logo", "text/html,image/*");
  if (!page?.res.ok || !page.res.body) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of page.res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return { data: Buffer.concat(chunks), url: page.url };
}

/** Yields the site's own icons, biggest first. The caller checks what each file really is. */
export async function* fetchLogo(site: string): AsyncGenerator<Buffer> {
  const signal = AbortSignal.timeout(9000);
  const page = await get(site, signal).catch(() => null);
  const base = page?.url ?? site;
  const icons: { href: string; size: number }[] = [];

  for (const [tag] of (page?.data.toString("utf8") ?? "").matchAll(/<link\b[^>]*>/gi)) {
    const attr = (name: string) => {
      const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
      return (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").replaceAll("&amp;", "&");
    };
    const rel = attr("rel").toLowerCase();
    const href = attr("href");
    if (!/(^|[\s-])icon/.test(rel) || rel.includes("mask") || !href) continue;
    // .ico files are often tiny, so they come last.
    const guess = rel.includes("apple") ? 180 : 16;
    icons.push({ href, size: /\.ico($|\?)/i.test(href) ? 0 : parseInt(attr("sizes")) || guess });
  }
  icons.sort((a, b) => b.size - a.size);

  const tried = new Set<string>();
  for (const { href } of [...icons.slice(0, 6), { href: "/apple-touch-icon.png" }, { href: "/favicon.ico" }]) {
    if (!URL.canParse(href, base)) continue;
    const url = new URL(href, base).href;
    if (tried.has(url)) continue;
    tried.add(url);
    const icon = await get(url, signal).catch(() => null);
    if (icon) yield icon.data;
  }
}
