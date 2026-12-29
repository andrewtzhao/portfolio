import "server-only";
import { resolveMx } from "node:dns/promises";
import { embedUrl, playerUrl } from "./embed";
import { openPublic, PrivateAddress } from "./web";

/** "embed" also has to be allowed to show inside another page. */
export type LinkKind = "link" | "video" | "embed";
export type LinkResult = { state: "ok" | "broken" | "unsure"; why: string };

const OK: LinkResult = { state: "ok", why: "" };
const broken = (why: string): LinkResult => ({ state: "broken", why });
const unsure = (why: string): LinkResult => ({ state: "unsure", why });

const AGENT = "portfolio-link-check";
const codeOf = (error: unknown): string => {
  const e = error as { code?: string; cause?: unknown } | undefined;
  return e?.code ?? (e?.cause ? codeOf(e.cause) : "");
};

async function checkEmail(address: string): Promise<LinkResult> {
  const domain = decodeURIComponent(address.replace(/^mailto:/i, "").split("?")[0]).match(/^[^\s@]+@([^\s@]+\.[^\s@]+)$/)?.[1];
  if (!domain) return broken("Not an email address");
  try {
    await resolveMx(domain);
  } catch (error) {
    if (codeOf(error) === "ENOTFOUND") return broken(`${domain} doesn't exist`);
  }
  return OK;
}

/** Whether another website may show this page in a frame. */
function canFrame({ headers }: Response) {
  const rule = headers.get("content-security-policy")?.match(/frame-ancestors\s+([^;]+)/i)?.[1].trim();
  if (rule) return rule.split(/\s+/).some((x) => x === "*" || x === "https:");
  return !/deny|sameorigin/i.test(headers.get("x-frame-options") ?? "");
}

export async function checkLink(link: string, kind: LinkKind): Promise<LinkResult> {
  if (/^mailto:/i.test(link)) return checkEmail(link);
  const signal = AbortSignal.timeout(9000);
  try {
    // A removed video still has a normal page, so its site is asked about it instead.
    const player = playerUrl(link);
    if (player) {
      const id = player.split("/").pop();
      const ask = player.includes("youtube")
        ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`
        : `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(link)}`;
      const answer = await openPublic(ask, signal, AGENT);
      await answer?.res.body?.cancel();
      const status = answer?.res.status ?? 0;
      if (status === 400 || status === 404) return broken("This video doesn't exist");
      if (status === 401 || status === 403) return kind === "link" ? unsure("This video may be private") : broken("This video is private, or can't be shown on other sites");
      return status === 200 ? OK : unsure("Could not check this video");
    }

    const page = await openPublic(kind === "embed" ? embedUrl(link) || link : link, signal, AGENT, "text/html,*/*;q=0.8");
    if (!page) return unsure("Keeps redirecting");
    const { res, url } = page;
    await res.body?.cancel();
    const host = new URL(url).hostname;
    if (res.status === 404 || res.status === 410) return broken(host === "github.com" ? "Not found. It may be private" : "Page not found");
    if (host === "accounts.google.com") return broken("Visitors would have to sign in");
    if (res.status >= 500) return unsure(`The website has a problem (${res.status})`);
    if (!res.ok) return unsure("This website blocks checks");
    if (kind === "embed" && !canFrame(res)) return broken("This website can't be shown inside yours");
    return OK;
  } catch (error) {
    if (error instanceof PrivateAddress) return broken("Only opens on a private network");
    const code = codeOf(error);
    if (code === "ENOTFOUND") return broken("This website doesn't exist");
    if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO/.test(code)) return broken("Its security certificate is not valid");
    if (code === "ECONNREFUSED") return broken("This website doesn't answer");
    return unsure(signal.aborted ? "This website took too long" : "Could not open this website");
  }
}
