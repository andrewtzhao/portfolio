import "server-only";
import { lookup } from "node:dns/promises";
import { BlockList, isIPv6 } from "node:net";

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

export class PrivateAddress extends Error {}

/** Opens a public website and follows where it leads. Every step is checked. `null` means it kept redirecting. */
export async function openPublic(address: string, signal: AbortSignal, agent: string, accept = "*/*"): Promise<{ res: Response; url: string } | null> {
  let url = new URL(address);
  for (let hop = 0; hop < 8; hop++) {
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new PrivateAddress();
    const found = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
    if (found.some((a) => blocked.check(a.address, isIPv6(a.address) ? "ipv6" : "ipv4"))) throw new PrivateAddress();

    const res = await fetch(url, {
      signal,
      redirect: "manual",
      cache: "no-store",
      headers: { "user-agent": `Mozilla/5.0 (compatible; ${agent})`, accept },
    });
    const next = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!next) return { res, url: url.href };
    await res.body?.cancel();
    url = new URL(next, url);
  }
  return null;
}
