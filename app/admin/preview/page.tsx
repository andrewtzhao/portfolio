import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { PreviewPage } from "./preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/** An empty page the editor fills with whatever it wants to show. */
export default async function Preview() {
  if (!(await isAdmin())) notFound();
  return <PreviewPage />;
}
