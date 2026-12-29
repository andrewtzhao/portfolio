"use client";

import { useActionState } from "react";
import { login } from "./actions";
import styles from "./admin.module.css";

export function Login() {
  const [error, action, pending] = useActionState(login, "");

  return (
    <main className={styles.gate}>
      <h1 className={styles.gateTitle}>Sign in</h1>
      <form action={action} className={styles.gateForm}>
        <div className={styles.field}>
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
          />
        </div>
        <button className={styles.primary} disabled={pending}>
          {pending ? "Signing in" : "Sign in"}
        </button>
        <p className={styles.error} role="alert">
          {!pending && error}
        </p>
      </form>
    </main>
  );
}
