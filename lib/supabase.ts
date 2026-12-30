import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

export function settings() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

/** Connects as the signed-in person. The database decides what that person may see. */
export async function database() {
  const found = settings();
  if (!found) return null;
  const store = await cookies();
  return createServerClient(found.url, found.key, {
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages cannot write cookies while drawing. proxy.ts has already renewed the session.
        }
      },
    },
  });
}
