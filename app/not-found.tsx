import Link from "next/link";
import styles from "./site.module.css";

export default function NotFound() {
  return (
    <main className={styles.page}>
      <h1 className={styles.name}>Page not found</h1>
      <p className={styles.intro}>It may have been renamed or removed.</p>
      <p className={styles.links}>
        <Link href="/">Go to the home page</Link>
      </p>
    </main>
  );
}
