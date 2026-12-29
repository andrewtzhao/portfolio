import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIPv6 } from "node:net";

const MAX_BYTES = 2_000_000;

// Only public websites. Addresses inside a private network are refused.
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["224.0.0.0", 3],
] as const)
  blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 127],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(net, bits, "ipv6");

async function get(address: string, signal: AbortSignal): Promise<{ data: Buffer; url: string } | null> {
  let url = new URL(address);
  for (let hop = 0; hop < 5; hop++) {
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const found = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
    if (found.some((a) => blocked.check(a.address, isIPv6(a.address) ? "ipv6" : "ipv4"))) return null;

    const res = await fetch(url, {
      signal,
      redirect: "manual",
      cache: "no-store",
      headers: { "user-agent": "Mozilla/5.0 (compatible; portfolio-logo)", accept: "text/html,image/*" },
    });
    const next = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (next) {
      url = new URL(next, url);
      continue;
    }
    if (!res.ok || !res.body) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > MAX_BYTES) return null;
      chunks.push(chunk);
    }
    return { data: Buffer.concat(chunks), url: url.href };
  }
  return null;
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
