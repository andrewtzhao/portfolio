import { readPublicSite } from "@/lib/store";

// What visitors can already see, as data, so a copy of the site can be built somewhere else.
export const dynamic = "force-static";

export async function GET() {
  const site = await readPublicSite();
  const shown = { ...site, code: site.code.filter((s) => s.on) };
  // `from` is the whole photo a cropped one was cut from. That stays private.
  const json = JSON.stringify(shown, (key, value) => (key === "from" && value?.src ? undefined : value));
  return new Response(json, { headers: { "Content-Type": "application/json" } });
}
