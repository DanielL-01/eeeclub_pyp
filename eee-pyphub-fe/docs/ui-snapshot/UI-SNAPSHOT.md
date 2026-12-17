# EEE PYP Hub — current UI snapshot (for a UI/UX tidy-up)

Snapshot taken 17 Dec 2026 from the local dev build. Screenshots are in `screenshots/` next to this file and are named `NN-page--variant.png`, where the variant is `desktop-light` (1440×900), `desktop-dark` or `mobile-light` (390×844, iPhone-sized).

> The round **"N" badge in the bottom-left of every screenshot is the Next.js dev-mode indicator**, not part of the app. Ignore it.
>
> The database only has **1 course (EE2101), 1 paper, no tags and no comments**, so several screens look emptier than they will in real use.

---

## 1. What the app is

A past-year-paper library for NTU EEE students, run by the EEE Club.

- **Students** sign in with an NTU email (`@e.ntu.edu.sg`) using a 6-digit email code. They browse courses, open a paper in an in-browser PDF viewer, and discuss it in a comment thread, optionally posting anonymously.
- **Admins** get an Admin area with a stats dashboard, an upload form (PDF + course/year/semester/exam type/tags/"solved by"), and a table of all papers with delete.

## 2. Tech and design system

| | |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript. All pages are client components (`"use client"`) that fetch from a FastAPI backend. |
| Styling | Tailwind CSS v4 (CSS-first config in `app/globals.css`; no `tailwind.config`) |
| Components | shadcn/ui primitives in `components/ui/`: badge, button, card, checkbox, input, label, select, separator, table, textarea |
| Icons | lucide-react |
| Font | Geist Sans (`geist` package) |
| Theme | `next-themes`: light / dark / system, toggled by a sun/moon button in the nav |
| PDF | `pdfjs-dist` renders each page to a canvas; `pdf-lib` compresses large uploads in the browser |

**Colour tokens** are the stock shadcn "Zinc/Neutral" palette in OKLCH (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, etc., with a `.dark` override). There is **no brand colour**. Everything is black, white and greys, and the primary button is near-black in light mode and near-white in dark mode. `--radius: 0.5rem`.

**Layout shell** (`app/layout.tsx`): a sticky 56px top nav, then `<main class="mx-auto max-w-5xl px-4 py-8">`. The paper viewer page breaks out of this with `fixed inset-0 top-14` to fill the screen.

## 3. Routes

| Route | Who | File |
|---|---|---|
| `/login` | public | `app/login/page.tsx` |
| `/` (course list) | signed-in | `app/page.tsx` |
| `/courses/[code]` | signed-in | `app/courses/[code]/page.tsx` |
| `/papers/[id]` | signed-in | `app/papers/[id]/page.tsx` + `app/components/pdf-viewer.tsx` |
| `/admin` | admin | `app/admin/page.tsx` (tabs live in `app/admin/layout.tsx`) |
| `/admin/upload` | admin | `app/admin/upload/page.tsx` |
| `/admin/papers` | admin | `app/admin/papers/page.tsx` |

Shared: `app/components/nav-bar.tsx`, `theme-toggle.tsx`, `sign-out-button.tsx`, `providers.tsx`.

---

## 4. Page by page

### 4.1 Login — `01-login--*`
A centred card titled "EEE PYP Hub" with an email field and a full-width "Send code →" button. It's a 3-step flow in the same card:
1. **Email.** Placeholder `student@e.ntu.edu.sg`.
2. **Code.** 6-digit input (placeholder `000000`), a "Verify →" button, a "Resend in Ns / Resend code" link with a 60s cooldown, and a link to change the email.
3. **Profile** (first sign-in only). Display name, course (EEE / IEM / Others, where Others reveals a free-text field) and year of study.

Only step 1 is in the screenshots. Steps 2 and 3 need a real email code.

Notes: the nav bar still shows above the card, with just the site name and theme toggle. The card sits in the middle of a large empty page, and there's nothing explaining what the site is or who it's for.

### 4.2 Course list (home) — `02-home-courses--*`
Heading "Courses", subtitle "Browse past year papers by course.", a search input (`max-w-md`, searches as you type with a 200ms delay), then a bordered list. Each row shows **code** — title on the left and "N papers" on the right.

Notes: no visual hierarchy beyond bold code text; no grouping (e.g. by year of study); no recently-added or popular section; rows have no chevron or other sign they're clickable apart from a hover tint. The empty state is a single grey sentence.

### 4.3 Course detail — `03-course-detail--*`
"← Courses" back link, heading `EE2101 — Circuit Analysis`, an optional "Filter by tag" row of toggleable badges (hidden when the course has no tags, as here), then a list of papers. Each row shows `2024/2025 · Sem 2 · Final` in bold, then tag badges, then "Solved by <name>" if set.

Notes: the row doesn't show the paper's title, size, page count or comment count. Nothing marks a row as clickable. Papers aren't grouped or sorted visibly by year. With one paper, the page is mostly empty.

### 4.4 Paper viewer — `04-paper-viewer--*`
Full-screen split view.
- **Left:** the PDF viewer, with a toolbar holding zoom −/%/+ on the left, the paper title in the centre, and "N pages" plus a download icon on the right. Pages are canvases on a grey background, fitted to the pane's width. Pinch-to-zoom works on a trackpad.
- **Right:** a fixed **320px (`w-80`) comments sidebar** with a header and a collapse button, a comment box with an "Anonymous" checkbox and "Post", and threaded comments (reply and delete, indented by depth). When collapsed, a floating "Comments (n)" button appears bottom-right.

Notes:
- **Mobile is broken** (`04-paper-viewer--mobile-light.png`). The 320px sidebar takes most of the 390px screen, so the PDF is squeezed into a strip about 70px wide, and the toolbar text overlaps ("17 pages", the zoom buttons and "100%" render on top of each other).
- Comment text is very small: 10–12px (`text-[10px]`, `text-[11px]`, `text-xs`).
- There's no link back to the course, and no breadcrumb.

### 4.5 Admin dashboard — `05-admin-dashboard--*`
A tab bar (Dashboard / Upload Paper / All Papers), the heading "Dashboard" with "Site overview at a glance.", and four stat cards: Students, Courses, Papers, Comments. They're in a 4-column grid on desktop and 2 columns on mobile.

Notes: the stat cards are static numbers with no trend, recent activity or shortcuts. The admin tab underline doesn't clearly mark the active tab (see screenshots). "Students" counts non-admin users only, so it shows 0 here.

### 4.6 Admin upload — `06-admin-upload--*`
A single-column form (`max-w-md`-ish) with these fields: Course (native select listing existing courses plus "＋ Add new course", which reveals code and title inputs), Academic year (native select, newest first), Semester and Exam type side by side, Title (optional, with a live preview of the auto-title), Tags (pick from the existing tag chips, or type a new one and click "Add"), Solved by (a checkbox that reveals a name input), a PDF file input, and a full-width "Upload" button. Upload progress and errors appear as one line of status text below the button.

Notes:
- Uses **native `<select>`s and a native file input** styled to look like inputs, so they look different from the shadcn components.
- There's no drag-and-drop area and no PDF preview before upload.
- Academic year defaults to the *current* AY (2026/2027), which usually has no exams yet.
- The title preview reads "COURSE Final — …" until a course is picked.
- Status is plain text, with no progress bar and no success toast or link to the new paper.

### 4.7 Admin — all papers — `07-admin-papers--*`
"All papers" with a count, then a shadcn Table with columns Course, Year, Sem, Type, Title, Tags, Size (right-aligned) and an unlabelled Delete action column.

Notes: on mobile the table **runs off the right edge**, so Title is cut off and Delete is off-screen (`07-admin-papers--mobile-light.png`). There's no search, filter or sort, and no way to edit a paper, only delete it.

---

## 5. Cross-cutting issues seen in the screenshots

1. **Responsive layout.** The paper viewer and the admin table don't work on phones, and most students will open papers on their phones.
2. **No identity.** It's monochrome shadcn defaults with no logo, brand colour or EEE Club identity. The only colour on screen is inside the uploaded PDF, which carries the EEE Club logo in navy (#14284B-ish).
3. **Weak affordances.** List rows don't look clickable, and the nav doesn't show which section you're in. "Admin" isn't highlighted when you're inside admin.
4. **Sparse empty states.** Empty states are a single grey sentence, with no illustration or next step.
5. **Mixed components.** Native `<select>`s and the file input sit next to shadcn inputs. The shadcn `select.tsx` exists but isn't used on the upload page.
6. **Small type in the comments.** Comment text is 10–12px.
7. **Loading states** are plain "Loading…" text, with no skeletons.

## 6. Constraints for any redesign

- Keep the stack: Next.js App Router, Tailwind v4, shadcn/ui, lucide, Geist, next-themes. **Light and dark mode must both keep working.**
- Frontend only: no changes to the API or data shapes. Pages fetch through `api<T>(path)` in `lib/api.ts`, which returns `undefined` on a 401 and redirects to `/login`.
- Keep the existing behaviour: the 3-step login flow, debounced search, tag filtering, threaded and anonymous comments, PDF zoom/pinch/download, client-side PDF compression on upload, and the admin-only nav link.
- Only `@e.ntu.edu.sg` emails can sign in; the backend enforces this.

## 7. Suggested priorities

1. Make the paper viewer usable on mobile: the comments panel becomes a bottom sheet or a tab, and the toolbar works at narrow widths.
2. Make the admin papers table responsive: stacked cards on small screens, or horizontal scroll with the action column pinned.
3. Make rows and the nav clearer: clickable-looking rows, active nav and tab states, and breadcrumbs.
4. Add a light brand layer: an accent colour token (light and dark) and a logo or wordmark in the nav.
5. Unify the upload form's controls, and add drag-and-drop with upload progress.
6. Improve empty and loading states.
