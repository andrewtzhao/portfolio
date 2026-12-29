import type { Metadata } from "next";
import { plainText } from "@/lib/rich";
import { readPublicSite } from "@/lib/store";
import { HomePage } from "./home";

// Built once and served as a static page. Saving in /admin rebuilds it.
export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const { name, intro } = await readPublicSite();
  const description = plainText(intro.split(/\n\s*\n/)[0]);
  return { title: name, description, openGraph: { title: name, description, type: "website" } };
}

export default async function Home() {
  return <HomePage site={await readPublicSite()} run />;
}
