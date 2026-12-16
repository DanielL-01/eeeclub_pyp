# eee-pyphub-fe

Next.js 15 (App Router) frontend for the Past Year Paper Hub — student
browse/view + role-gated `/admin`. Login is a 6-digit code emailed to the
student's `@e.ntu.edu.sg` address. Talks to the Python backend
(`../eee-pyphub-be`). See `../DESIGN.md` for the full design.

Stack: React 19, Tailwind CSS 4, shadcn/ui (Radix), Geist font, next-themes
(dark mode), PDF.js (viewer), pdf-lib (upload compression).

## Local dev

```bash
npm install
cp .env.example .env.local     # set NEXT_PUBLIC_API_BASE_URL
npm run dev
```

Start the backend first (see `../eee-pyphub-be/README.md`; it defaults to
http://localhost:8000). Open http://localhost:3000 — you'll be redirected to
`/login`.

`npm install` also copies the PDF.js worker into `public/` (postinstall script).

## Environment

| Variable                   | Purpose                                      |
| -------------------------- | -------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL` | Backend base URL (SAM `ApiBaseUrl` in prod)  |

## How auth works

1. `/login` collects the email → backend emails a code → user enters it.
2. Returning users get a session JWT; new users complete a short profile form
   (name, course, year) first.
3. The JWT is stored in the `pyphub_session` cookie (`lib/auth-client.ts`).
   `middleware.ts` redirects to `/login` when it's missing; `lib/api.ts` attaches
   it as a Bearer token and clears it on a 401. The backend does the actual
   validation on every request.

## Structure

```
middleware.ts                    redirect to /login if no session cookie
lib/api.ts                       fetch helper (Bearer token, 401 handling)
lib/auth-client.ts               session cookie helpers
lib/types.ts                     API response types
app/login/page.tsx               email → code → profile sign-in
app/page.tsx                     course search
app/courses/[code]/page.tsx      papers list + tag filter (AND)
app/papers/[id]/page.tsx         PDF viewer + threaded comments
app/components/                  nav bar, PDF viewer, theme toggle, sign-out
app/admin/layout.tsx             admin gate (/me → is_admin) + tab bar
app/admin/page.tsx               dashboard stats
app/admin/upload/page.tsx        upload (compress → presign → PUT to R2 → save)
app/admin/papers/page.tsx        all papers table, delete
components/ui/                   shadcn/ui primitives
docs/                            feature specs (admin dashboard, UI redesign)
```

## Scripts

```bash
npm run dev     # dev server
npm run build   # production build
npm run start   # serve the production build
npm run lint
```
