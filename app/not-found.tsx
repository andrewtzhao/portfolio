import Link from "next/link";
import { newTab } from "@/lib/new-tab";
import { DEFAULT_STYLE, styleProps } from "@/lib/style";
import styles from "./site.module.css";

export default function NotFound() {
  return (
    <main className={styles.frame} {...styleProps({ ...DEFAULT_STYLE, header: "plain" }, null)}>
      <div className={`${styles.inner} ${styles.hero}`}>
        <div>
          <h1 className={styles.name}>Page not found</h1>
          <p className={styles.intro}>It may have been renamed or removed.</p>
          <p className={styles.links}>
            <Link href="/" {...newTab("/")} className={styles.link}>
              Go to the home page
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
