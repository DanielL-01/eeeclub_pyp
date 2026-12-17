import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Protect every route except /login by checking for the pyphub_session cookie.
 * The middleware only checks cookie presence — JWT validation happens on the
 * backend for every API call. An expired/tampered cookie causes the first API
 * call to 401, which lib/api.ts handles by clearing the cookie and redirecting.
 */
export function middleware(req: NextRequest) {
  const token = req.cookies.get("pyphub_session")?.value;
  if (!token) {
    const url = new URL("/login", req.nextUrl);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Protect everything except /login, static assets, and Next.js internals.
    // Files served from public/ (logo, pdf worker) must stay reachable without a
    // session, otherwise next/image's server-side fetch gets redirected to /login.
    "/((?!login|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|mjs)$).*)",
  ],
};
