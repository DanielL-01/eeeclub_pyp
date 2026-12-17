/**
 * Public URL of the EEE Club website (no trailing slash).
 * TODO: replace the placeholder with the real domain, or set NEXT_PUBLIC_CLUB_SITE_URL.
 */
export const CLUB_SITE_URL = (
  process.env.NEXT_PUBLIC_CLUB_SITE_URL ?? "https://eeeclub.example.com"
).replace(/\/$/, "");

/** Where students send papers we're missing (the club site's submission form). */
export const SUBMIT_PAPER_URL = `${CLUB_SITE_URL}/pyp-submission`;
