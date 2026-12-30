import "@fontsource/cmu-serif/index.css";
import { newTab } from "@/lib/new-tab";
import "@fontsource/cmu-serif/latin-italic.css";
import "@fontsource/cmu-serif/700.css";
import type { Metadata } from "next";
import Link from "next/link";
import { readPublicSite } from "@/lib/store";
import { OwnCode } from "../shell";
import { Paper } from "./paper";
import { PrintButton } from "./print";
import styles from "./resume.module.css";

export const dynamic = "force-static";

export async function generateMetadata(): Promise<Metadata> {
  const { name } = await readPublicSite();
  // Browsers suggest the title as the PDF's file name.
  return { title: `${name} Resume`, description: `Resume of ${name}` };
}

export default async function ResumePage() {
  const site = await readPublicSite();
  return (
    <main className={styles.desk} data-part="page">
      <nav className={styles.toolbar}>
        <Link href="/" {...newTab("/")}>{site.name}</Link>
        <PrintButton />
      </nav>
      <Paper site={site} />
      <OwnCode code={site.code} page="resume" run />
    </main>
  );
}
