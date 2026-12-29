import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectPage, projectPages } from "@/app/project";
import { plainText } from "@/lib/rich";
import { readPublicSite } from "@/lib/store";

export const dynamic = "force-static";

type Props = { params: Promise<{ slug: string }> };

async function load({ params }: Props) {
  const { slug } = await params;
  const site = await readPublicSite();
  return { site, project: projectPages(site).find((p) => p.slug === slug) ?? notFound() };
}

export async function generateStaticParams() {
  return projectPages(await readPublicSite()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { site, project } = await load(props);
  const title = `${project.title} | ${site.name}`;
  const description = plainText(project.summary);
  return { title, description, openGraph: { title, description, type: "article" } };
}

export default async function Page(props: Props) {
  return <ProjectPage {...await load(props)} run />;
}
