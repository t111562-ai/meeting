import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/* One shared code opens the site. It is checked on the server before every read or save. */

const COOKIE = "access";
export const MIN_CODE = 10;

const code = () => process.env.SITE_CODE?.trim() ?? "";
/** The cookie holds a signature, never the code. Changing the code signs every device out. */
const sign = (value: string) => createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "").update(`access:${value}`).digest();

/** A published copy never opens without a code. On the development computer the code is optional. */
export const codeMissing = () => process.env.NODE_ENV === "production" && code().length < MIN_CODE;

export async function hasAccess() {
  if (codeMissing()) return false;
  if (!code()) return true;
  const given = Buffer.from((await cookies()).get(COOKIE)?.value ?? "", "hex");
  const wanted = sign(code());
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

export async function openWith(given: string) {
  if (codeMissing() || !code()) return false;
  if (!timingSafeEqual(sign(given.trim()), sign(code()))) {
    // Slows down guessing.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return false;
  }
  (await cookies()).set(COOKIE, sign(code()).toString("hex"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 90,
  });
  return true;
}
