import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "admin";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const password = () => process.env.ADMIN_PASSWORD ?? "";

/** No password is needed under `npm run dev` unless you set one. */
const openLocally = () => process.env.NODE_ENV === "development" && !password();

export const passwordMissing = () => !password() && !openLocally();

const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

// Signed with the password, so changing the password signs everyone out.
const sign = (expires: string) =>
  createHmac("sha256", password()).update(`admin:${expires}`).digest("hex");

export async function isAdmin(): Promise<boolean> {
  if (openLocally()) return true;
  if (!password()) return false;
  const [expires, signature] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!expires || !signature) return false;
  return same(signature, sign(expires)) && Number(expires) > Date.now();
}

export async function signIn(attempt: string): Promise<boolean> {
  if (!password() || !same(attempt, password())) {
    await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
    return false;
  }
  const expires = String(Date.now() + MAX_AGE * 1000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: MAX_AGE,
  });
  return true;
}

export async function signOut(): Promise<void> {
  (await cookies()).delete({ name: COOKIE, path: "/admin" });
}
