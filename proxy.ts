import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, settings } from "@/lib/supabase";

/** Renews the session and sends anyone who is not signed in to the sign-in page. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let signedIn = false;
  const found = settings();
  if (found) {
    const db = createServerClient(found.url, found.key, {
      cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list, headers) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
        },
      },
    });
    signedIn = !!(await db.auth.getClaims()).data?.claims;
  }
  // The link in a reset email must open whether or not someone is signed in.
  if (request.nextUrl.pathname === "/reset") return response;
  const onLogin = request.nextUrl.pathname === "/login";
  // Saves are answered by the server actions, which check the session themselves.
  if (request.method !== "GET" || signedIn !== onLogin) return response;
  const away = NextResponse.redirect(new URL(onLogin ? "/" : "/login", request.url));
  response.cookies.getAll().forEach((cookie) => away.cookies.set(cookie));
  away.headers.set("Cache-Control", "private, no-store");
  return away;
}

export const config = { matcher: ["/((?!_next/static|_next/image|icon.png|emblem.png|logo.png).*)"] };
