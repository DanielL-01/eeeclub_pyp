# UI Redesign — shadcn/ui + Tailwind + Geist + Dark Mode

## Problem Statement

Every page in the frontend uses raw inline `style={{...}}` objects, resulting in an inconsistent, dated visual appearance with no typography system, no dark mode, and no reusable component primitives. The "Admin" nav link is visible to all authenticated users, causing a confusing 403 experience for non-admins.

## Goals

- Install Tailwind CSS and shadcn/ui as the design system foundation
- Use Geist as the display font via the `geist` npm package + `next/font/local`
- Implement light/dark mode with a persistent toggle in the nav
- Redesign all 5 pages (login, home, course detail, paper detail, admin) with the new system
- Hide the "Admin" nav link from non-admin users; the route itself still 403s non-admins who navigate directly
- Preserve all existing functionality exactly — this is a visual-only change

## Non-Goals

- No backend changes
- No new routes or pages
- No mobile-specific layout (responsive basics only)
- No animations or transitions beyond shadcn defaults

---

## Proposed Solution

Add Tailwind CSS + shadcn/ui to the existing Next.js 15 project. Set up `next-themes` (≥ 0.4 for React 19 compatibility) for theme management. Replace all inline style objects with Tailwind utility classes and shadcn component primitives. Create a client-side `NavBar` component that fetches `/me` to conditionally render the Admin link.

---

## Technical Approach

### 1 — Dependency installation (run once)

```bash
cd eee-pyphub-fe

# Geist font (Vercel typeface — NOT on Google Fonts; use the npm package)
npm install geist

# Tailwind
npm install tailwindcss postcss autoprefixer
npx tailwindcss init -p

# shadcn (interactive init — choose: TypeScript, app router, @/* alias, Neutral colour)
npx shadcn@latest init

# next-themes — pin to ^0.4.0 for React 19 / Next 15 compatibility
npm install next-themes@^0.4.0

# shadcn components used across the redesign
npx shadcn@latest add button input textarea select label badge card table separator checkbox
```

### 2 — Tailwind configuration (`tailwind.config.ts`)

```ts
import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",   // next-themes adds class="dark" to <html>
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.ts",
  ],
  // shadcn init extends theme.extend here automatically
};
export default config;
```

### 3 — Geist font setup in `app/layout.tsx`

Use `next/font/local` via the `geist` package (the correct approach — Geist is a Vercel typeface not hosted on Google Fonts):

```tsx
import { GeistSans } from "geist/font/sans";

// Apply to <html>:
<html lang="en" className={GeistSans.className}>
```

### 4 — Global CSS (`app/globals.css`)

shadcn init creates this file with the full set of CSS custom properties for light and dark themes (Neutral palette). Import it at the top of `app/layout.tsx`:

```tsx
import "./globals.css";
```

No manual font `@import` needed — Geist is loaded via `next/font/local` above.

### 5 — Files changed / created

| File | Change |
|---|---|
| `tailwind.config.ts` | Created (see Section 2) |
| `postcss.config.mjs` | Created by `tailwindcss init -p` |
| `app/globals.css` | Created by shadcn init |
| `app/layout.tsx` | Import globals.css + GeistSans, add Providers, replace inline styles, use NavBar |
| `app/components/providers.tsx` | **New** — client component wrapping `ThemeProvider` from next-themes |
| `app/components/nav-bar.tsx` | **New** — client component; fetches `/me`; renders nav with conditional Admin link + theme toggle |
| `app/components/theme-toggle.tsx` | **New** — uses `Sun` / `Moon` icons from `lucide-react` (installed by shadcn) |
| `app/components/sign-out-button.tsx` | Rewrite with shadcn `Button` variant="ghost" |
| `app/login/page.tsx` | Rewrite with Card, Input, Button, Label, Select — keep existing local `post()` helper (not `api()`) |
| `app/page.tsx` | Rewrite with Input, styled list rows |
| `app/courses/[code]/page.tsx` | Rewrite with Badge toggle for tags, styled paper list |
| `app/papers/[id]/page.tsx` | Rewrite with Textarea, Button, Checkbox, styled comment tree |
| `app/admin/page.tsx` | Rewrite form with Label/Input/Button + native `<select>` (Tailwind-styled); keep `/me` guard; Table for paper list |
| `components/ui/` | **New** — auto-generated shadcn component files (do not edit manually) |

### 6 — Theme system

`app/components/providers.tsx` (client component):
```tsx
"use client";
import { ThemeProvider } from "next-themes";
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      {children}
    </ThemeProvider>
  );
}
```

`app/layout.tsx` wraps `<body>` children in `<Providers>`. The `attribute="class"` setting means next-themes adds `class="dark"` to `<html>` in dark mode, matching Tailwind's `darkMode: "class"`.

`app/components/theme-toggle.tsx` (client component):
```tsx
"use client";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
      <Sun className="h-4 w-4 rotate-0 scale-100 dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-4 w-4 rotate-90 scale-0 dark:rotate-0 dark:scale-100" />
    </Button>
  );
}
```

### 7 — NavBar and the Admin link

`app/components/nav-bar.tsx` (client component):

- State: `const [me, setMe] = useState<Me | undefined>(undefined)`
- On mount: calls `api<Me>("/me").then(setMe).catch(() => {})`. Two important details:
  - **401 case:** `api()` does not throw on 401 — it calls `clearSession()` internally and returns `undefined`. The `.then(setMe)` sets `me` to `undefined`, so `me?.is_admin` is `undefined` (falsy). The Admin link does not render.
  - **Non-401 errors** (network failure, 500, etc.): `api()` _does_ throw. The `.catch(() => {})` swallows these silently, leaving `me` as `undefined`. The Admin link does not render. This is the correct silent-failure behavior for a nav component.
- **On the `/login` page** (unauthenticated user): `api("/me")` 401s. `clearSession()` runs inside `api()`, but the redirect is suppressed by `clearSession()`'s own `pathname !== "/login"` guard — not because the cookie is absent. The Admin link and SignOutButton do not render (since `me` is `undefined`). This is correct.
- Renders: Logo | (if `me?.is_admin`) Admin link | ThemeToggle | (if `me !== undefined`) SignOutButton

### 8 — Admin page `/me` guard

The admin page (`app/admin/page.tsx`) has its own independent `/me` fetch and renders "403 — admin only." for non-admins. **Keep this guard.** The NavBar hiding the link is a UX convenience; the page-level guard is the actual access control. Non-admins who navigate directly to `/admin` must still see the 403.

The admin page's `field()` helper spreads `value` and `onChange: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>` onto elements. This is fully compatible with native `<select>` — the incompatibility is only with shadcn Select (Radix `onValueChange`). **Keep native `<select>` elements for `semester` and `exam_type`**; `field()` works with them as-is. Remove the inline `style` property from `field()` and add Tailwind `className` directly to each element instead. The `field()` helper can be simplified to only return `value` and `onChange`.

### 9 — Login page `post()` helper

`app/login/page.tsx` intentionally uses a local `post()` function (not `api()`) because the login flow operates without a Bearer token. When rewriting this page, keep the local `post()` helper unchanged. Do not replace it with `api()`.

### 10 — Design tokens (shadcn Neutral palette)

shadcn Neutral maps directly to black/white in both themes:

| Token | Light | Dark |
|---|---|---|
| `background` | white | near-black (`zinc-950`) |
| `foreground` | near-black | white |
| `muted` | `zinc-100` | `zinc-800` |
| `border` | `zinc-200` | `zinc-800` |
| `primary` | black | white |
| `primary-foreground` | white | black |

Set automatically by shadcn init with the Neutral theme. No custom token overrides needed.

### 11 — Per-page redesign notes

**Login (`/login`):** Centered `Card` with `CardHeader` / `CardContent`. Three steps (email → OTP → profile) unchanged functionally. Use `Label` + `Input` + `Button` + `Select` (shadcn) + free-text `Input` for "Others" course. Keep 60s resend countdown logic.

**Home (`/`):** Full-width `Input` search at top. Course list as `<ul>` with `hover:bg-muted` rows. Course code `font-semibold`, paper count `text-muted-foreground`.

**Course detail (`/courses/[code]`):** Tag filters as `Badge` buttons — default variant unselected, secondary/inverted when selected. Paper list rows: year · sem · exam type in semibold, tags as small `Badge` elements.

**Paper (`/papers/[id]`):** PDF iframe unchanged (full-width, 80 vh). Comment form uses `Textarea` + `Button` + shadcn `Checkbox` (replaces native `<input type="checkbox">`). Comment thread nesting: left-indent uses `style={{ marginLeft: depth * 24 }}` (inline style preserved — the value is dynamic and cannot be expressed as a static Tailwind class) combined with `border-l-2 border-border pl-3` Tailwind classes for the visual line. Author + timestamp `text-sm text-muted-foreground`.

**Admin (`/admin`):** Upload form with `Label` + `Input` + Tailwind-styled native `<select>` + `Button`. Paper list uses shadcn `Table`. Delete button uses `Button` variant="destructive" size="sm". Keep the existing `/me` guard.

---

## Edge Cases & Error Handling

- **Theme flash on load:** `next-themes` with `attribute="class"` suppresses FOUC automatically.
- **NavBar on login page:** `api("/me")` returns `undefined` on 401 (does not throw). `clearSession()` is called inside `api()`, but the redirect is suppressed by `clearSession()`'s `pathname !== "/login"` guard — not because the cookie is absent. `me` stays `undefined`; Admin link and SignOutButton do not render.
- **Admin `field()` + native `<select>`:** shadcn `Select` is incompatible with the spread helper. Keep native `<select>` for `semester` and `exam_type`, styled with Tailwind. Replace `field()` spread with explicit `value`/`onChange` for those two fields.
- **shadcn `Select` portal clipping:** Not used in admin (native select kept). Used in login profile step — Radix portals append to `document.body` and render above any `overflow:hidden` ancestors. The centered login Card layout has no overflow constraints, so this is safe.
- **`next-themes` / React 19 peer deps:** Pin to `next-themes@^0.4.0` which declares React 19 peer compatibility.

---

## Testing Plan

1. `npm run dev` — app starts without errors, no TypeScript or Tailwind compilation errors.
2. Visit `/login` — card is centered, inputs and buttons styled, all 3 steps work (email → OTP → profile). OTP resend countdown functional.
3. Dark mode toggle switches theme; refresh confirms persistence.
4. Visit `/` — course list renders, search debounce works, hover highlights visible in both themes.
5. Visit `/courses/[code]` — tag badges toggle (selected state visible in both themes), paper list updates.
6. Visit `/papers/[id]` — PDF iframe loads, comment form submits, thread renders with correct indentation.
7. Visit `/admin` (as admin) — upload form renders, paper table shows, Delete button styled as destructive.
8. Non-admin account: Admin link absent from nav. Navigate to `/admin` directly → "403 — admin only."
9. Admin account: Admin link visible in nav, admin page fully functional.
10. `npm run build` — no TypeScript or Tailwind errors.

**To obtain an admin account for testing:** run `python -m scripts.dev_token --email <your-email> --admin` in the backend, then set the printed token as the `pyphub_session` cookie in DevTools.

---

## Open Questions

- None — all design decisions confirmed by user.
