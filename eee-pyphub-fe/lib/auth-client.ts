/**
 * Client-side session helpers.
 *
 * The backend JWT is stored in a plain (non-HttpOnly) cookie so the Edge
 * middleware can check its presence and client JS can read/write it. The JWT
 * itself is validated by the backend on every API call — the cookie is only a
 * transport mechanism.
 *
 * Production note: add "; Secure" to the cookie string once behind HTTPS.
 */

const COOKIE_NAME = "pyphub_session";
const MAX_AGE = 30 * 24 * 60 * 60; // 30 days in seconds (matches APP_JWT_TTL)

/** Read the session token from the cookie jar. Returns null if absent. */
export function getToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]*)`)
  );
  return match ? decodeURIComponent(match[1]) : null;
}

/** Persist the session token as a browser cookie (30 days, SameSite=Strict).
 *  The Secure flag is added automatically on HTTPS (i.e. production). */
export function setSession(token: string): void {
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie =
    `${COOKIE_NAME}=${encodeURIComponent(token)}` +
    `; max-age=${MAX_AGE}; path=/; SameSite=Strict${secure}`;
}

/**
 * Clear the session cookie and redirect to /login.
 * Skips the redirect when already on the login page (prevents infinite loops).
 */
export function clearSession(): void {
  document.cookie = `${COOKIE_NAME}=; max-age=0; path=/; SameSite=Strict`;
  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.href = "/login";
  }
}
