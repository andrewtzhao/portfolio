import type { Metadata } from "next";
import { isAdmin, passwordMissing } from "@/lib/auth";
import { readDraft, readSite, usesBlob } from "@/lib/store";
import styles from "./admin.module.css";
import { Editor } from "./editor";
import { Login } from "./login";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit site",
  robots: { index: false, follow: false },
};

export default async function Admin() {
  if (passwordMissing()) {
    return (
      <main className={styles.gate}>
        <h1 className={styles.gateTitle}>Set a password first</h1>
        <p className={styles.note}>
          Add an environment variable named <code>ADMIN_PASSWORD</code> with a long password. In
          Vercel it goes under your project&apos;s Settings, Environment Variables. Then redeploy
          and come back here.
        </p>
      </main>
    );
  }
  if (!(await isAdmin())) return <Login />;
  const [live, draft] = await Promise.all([readSite(), readDraft()]);
  return <Editor initial={live} initialDraft={draft} direct={usesBlob()} />;
}
