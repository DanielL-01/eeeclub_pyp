# EEE PYP Hub: UI/UX redesign brief

This is the spec for restyling the PYP Hub frontend to match the EEE Club website. It was written from approved mockups, and everything you need is in this file.

**Hard rules**
- Frontend only. Don't change the API, the data shapes or `lib/api.ts`. Keep fetching through `api<T>(path)`.
- Keep the stack: Next.js 15 App Router, React 19, TypeScript, Tailwind v4 (CSS-first, `app/globals.css`), shadcn/ui, lucide-react, next-themes.
- Light and dark mode must both work on every screen.
- Keep all existing behaviour: the 3-step email-code login, debounced search (200ms), threaded and anonymous comments with reply and delete, PDF zoom/pinch/download, client-side PDF compression on upload, the admin-only nav link, and the 401 redirect to `/login`.
- **Change from the old design:** remove tags from the **course detail page** (both the tag filter row and the tag chips on paper rows). Leave tags in the admin screens for now.
- Use only fields the API already returns. If a field mentioned below (for example a paper's file size) isn't in the response, leave that bit out. Don't invent it or add an endpoint.

---

## 1. Design tokens

### 1.1 Fonts
Replace Geist with the club site's fonts, using `next/font/google` in `app/layout.tsx`:

```tsx
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });
// <html className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
```
Remove the `geist` import and, once nothing else uses it, the package.

### 1.2 Colours
Replace the Zinc/Neutral values in `app/globals.css` with the following. Keep the existing shadcn variable names so the components restyle automatically, and add the new brand variables.

```css
:root {
  --radius: 0.75rem;
  --background: #ffffff;
  --foreground: #152238;
  --card: #ffffff;
  --card-foreground: #152238;
  --popover: #ffffff;
  --popover-foreground: #152238;
  --primary: #285a91;            /* buttons */
  --primary-foreground: #ffffff;
  --secondary: #eaf1fa;          /* chips, icon tiles */
  --secondary-foreground: #1f4a7a;
  --muted: #f7f9fc;              /* page-header bands */
  --muted-foreground: #5b6578;
  --accent: #f4f8fd;             /* row hover */
  --accent-foreground: #122b55;
  --destructive: #b42318;
  --border: #e4eaf2;
  --input: #d3deec;
  --ring: #4d8fd6;
  /* brand additions */
  --brand: #4d8fd6;              /* active underline, eyebrow square, focus, progress */
  --heading: #122b55;
  --link: #285a91;
  --banner: #0c1e3c;             /* navy banner and login panel */
  --banner-foreground: #ffffff;
  --banner-muted: #bfd6f1;
  --paper-bg: #e9eef5;           /* behind PDF pages */
  --destructive-soft: #fdf0ef;
}

.dark {                          /* deep navy, not black */
  --background: #0c1e3c;
  --foreground: #e6eef9;
  --card: #112a52;
  --card-foreground: #e6eef9;
  --popover: #112a52;
  --popover-foreground: #e6eef9;
  --primary: #7fb2ea;
  --primary-foreground: #0c1e3c;
  --secondary: #18355f;
  --secondary-foreground: #cfe0f5;
  --muted: #0a1a35;
  --muted-foreground: #97acc9;
  --accent: #163262;
  --accent-foreground: #ffffff;
  --destructive: #ff9b8f;
  --border: #1f3b67;
  --input: #2b4b7c;
  --ring: #4d8fd6;
  --brand: #4d8fd6;
  --heading: #ffffff;
  --link: #9cc5f2;
  --banner: #081630;
  --banner-foreground: #ffffff;
  --banner-muted: #9fc2ea;
  --paper-bg: #081630;
  --destructive-soft: #3a1c2e;
}
```

In the existing `@theme inline` block, add the following (keep the existing mappings):
```css
--font-sans: var(--font-jakarta), system-ui, sans-serif;
--font-mono: var(--font-jetbrains), ui-monospace, monospace;
--color-brand: var(--brand);
--color-heading: var(--heading);
--color-link: var(--link);
--color-banner: var(--banner);
--color-banner-foreground: var(--banner-foreground);
--color-banner-muted: var(--banner-muted);
--color-paper-bg: var(--paper-bg);
--color-destructive-soft: var(--destructive-soft);
```

Add one utility for the engineering grid used on navy surfaces:
```css
@utility bg-eng-grid {
  background-image:
    linear-gradient(rgb(255 255 255 / 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgb(255 255 255 / 0.05) 1px, transparent 1px);
  background-size: 64px 64px;
}
```

**PDF pages always stay white**, in dark mode too.

### 1.3 Type and shape
- Headings use `font-extrabold`, tracking `-0.03em`, colour `text-heading`. Sizes: page H1 36px (admin), 42px (course), 52px (home banner); 26–34px on phones.
- Body text is 15–16px, `leading-relaxed`. **Comment text is 14px on desktop and 15px on phones** (it was 10–12px).
- **Eyebrow label:** mono, 11–12px, uppercase, tracking `0.2em`, colour `text-link`, with a 7×7px square of `bg-brand` before it. Example: `■ EEE CLUB ACADEMICS`.
- **Breadcrumb:** mono, 12px, uppercase, tracking `0.16em`. Links are `text-link`, separators are `/` in `text-brand`, and the current item is `text-foreground`.
- **Course-code chip:** mono, 12–16px, `bg-secondary text-secondary-foreground`, rounded 7–9px, padding about 4×9px.
- Corners: cards 16px, inputs and buttons 12–14px, chips fully round.
- The primary button has a soft blue glow: `shadow-[0_12px_28px_-12px_rgba(77,143,214,0.7)]`.
- Every tap target is at least 44px on phones (40px is fine for desktop icon buttons).

### 1.4 Logo
Copy `eee-club-logo.png` (attached with this brief, and also in the club site repo at `public/images/eee-club-logo.png`) to `public/eee-club-logo.png`. Render it with `next/image`, round, with `alt="EEE Club logo"`.

---

## 2. Shared components (create in `app/components/brand/`)

| Component | What it does |
|---|---|
| `Eyebrow` | `■ LABEL` as described in 1.3. Props: `children`, optional `className`, optional `tone="onDark"` (uses `text-banner-muted`). |
| `CircuitDivider` | Ring (9px, 1.5px `border-brand`), a 1px line in `bg-border` that fills the remaining width, then a 5px `bg-brand` dot. Used after section eyebrows. |
| `CircuitTrace` | Decorative SVG along the top edge of navy surfaces: `viewBox="0 0 1200 40"`, `preserveAspectRatio="none"`, stroke `#4D8FD6` at 35–40% opacity, path `M0 20H260L280 8H620L640 20H1200`, with small navy dots at the bends. Mark it `aria-hidden`. |
| `Breadcrumbs` | `items: {label, href?}[]` → an `<ol>` styled as in 1.3, wrapped in `<nav aria-label="Breadcrumb">`. The last item gets `aria-current="page"`. |
| `CourseCode` | The mono chip. |
| `EmptyState` | Dashed `border-input` box on `bg-muted`, rounded 20px, centred: a lucide icon in `text-brand`, an 18–20px extrabold title, a 14–15px body, and an optional outline action. |
| `PageHeader` | `bg-muted` band with `border-b`. Inside `max-w-[1280px] mx-auto px-12 pt-7` (`px-5` on phones): an Eyebrow, the H1 (with an optional count chip), a subtitle, and an optional `tabs` slot at the bottom. |

Add any shadcn primitives you need with the CLI: `npx shadcn@latest add sheet switch skeleton sonner dropdown-menu progress toggle-group`. Use the existing `select.tsx` everywhere a dropdown appears. **No native `<select>` or bare file input may stay visible.**

---

## 3. Layout shell and nav

**`app/layout.tsx`:** keep the sticky nav. Change the content wrapper from `max-w-5xl` to `max-w-[1280px] px-5 md:px-12`. Pages that have full-bleed bands (home banner, page headers) need to render them outside the narrow wrapper. The simplest way is to let each page own its own container, with the layout giving only `<main>` with no max-width.

**`nav-bar.tsx`** (64px tall on desktop, 60px on phones; `bg-background/95 backdrop-blur border-b`):
- Left: the logo (38px; 34px on phones) and a two-line wordmark. Line 1 is mono, 10px, tracking `0.2em`, `text-link`: `EEE CLUB`. Line 2 is 17px extrabold `text-heading`: `PYP Hub`. Link to `/`.
- Desktop links: **Courses** and **Admin** (Admin only for admins, as today). Use `usePathname()` to mark the active one. Courses is active on `/`, `/courses/*` and `/papers/*`; Admin is active on `/admin/*`. The active link is `font-bold text-heading` with a 2px `border-brand` bottom border that sits on the nav's bottom edge, plus `aria-current="page"`. Inactive links are `font-semibold text-muted-foreground`.
- Right: the theme toggle (44px square, 12px radius, `border`), a 36px initials avatar (`bg-secondary`), and a text "Sign out" button.
- On phones, the links, avatar and sign out move into a menu button (`DropdownMenu`, 44px, lucide `Menu`) next to the theme toggle.
- **Hide the nav completely on `/login`.** The login page has its own branding.

---

## 4. Student pages

### 4.1 Login (`app/login/page.tsx`)
The behaviour (3 steps, 60s resend cooldown, change email, the profile step on first sign-in) stays the same. Only the layout changes.

- **Desktop (lg+):** two columns, `grid-cols-[640px_1fr]`, full height.
  - **Left panel:** `bg-banner bg-eng-grid`, `CircuitTrace` along the top, padding 48×64, laid out with `justify-between`.
    - Top: the logo (52px, with a thin white ring) next to "EEE Club" (17px extrabold, white) and the mono `PYP HUB` (`text-banner-muted`).
    - Middle: `Eyebrow tone="onDark"` reading "EEE CLUB ACADEMICS", then the H1 "Past year papers, solved together." (54px, white), then the paragraph "Exam papers and student-written solutions for NTU EEE and IEM courses, with a discussion thread on every paper." (17px, `text-banner-muted`, max-width about 470px).
    - Then 3 feature rows, each a 36px rounded icon tile (`bg-brand/15 border-brand/35`) with 15px text: BookOpen "Browse papers by course and year", FileText "Read them in your browser, on any device", MessageSquare "Ask questions on any paper, anonymously if you like".
    - Bottom: the mono 11px line `NTU STUDENTS' EEE CLUB · SINCE 1982`.
  - **Right side:** the theme toggle top-right, and the form centred at width 420px.
- **Phones:** the navy panel shrinks to a compact header (logo, "PYP Hub", one line of copy, about 200px tall), with the form below it.
- **Form, every step:** a 3-segment progress bar on top (4px tall, segments that are done or current are `bg-brand`, the rest `bg-border`), then `STEP N OF 3` in mono `text-link`, a 32px H2, and a 16px helper line.
  - Step 1: H2 "Sign in with your NTU email", helper "We'll email you a 6-digit code. No password needed." Field label "NTU email", placeholder `student@e.ntu.edu.sg`, input 52px tall. Button "Send code →" (52px, full width, primary, glow). Footnote: "Only @e.ntu.edu.sg addresses can sign in. First time here? Signing in creates your account."
  - Step 2: H2 "Check your inbox", helper "We sent a 6-digit code to **{email}**." Then **6 separate digit boxes** (60px tall, mono 24px, auto-advance, backspace goes back, pasting a 6-digit code fills them all, `inputMode="numeric"`, `autoComplete="one-time-code"`). Button "Verify →". Below: "Resend code in Ns" (or a "Resend code" button) on the left and "Use a different email" on the right.
  - Step 3: H2 "Set up your profile", helper "Your name shows on your comments unless you post anonymously." Fields: Display name; Course as a 3-way `ToggleGroup` (EEE / IEM / Others, where Others still reveals the free-text field); Year of study as a `ToggleGroup` (keep the existing options). Button "Start browsing →".

### 4.2 Courses / home (`app/page.tsx`)
- **Navy banner**, full-bleed: `bg-banner bg-eng-grid`, `CircuitTrace`, padding 44px top and bottom. A very large outlined "PYP" sits at the right edge (about 300px, `text-transparent`, `-webkit-text-stroke: 1.5px rgb(191 214 241 / .12)`, `aria-hidden`, hidden below md).
  - Contents: `Eyebrow tone="onDark"` "EEE CLUB ACADEMICS", the H1 "Past year papers" (52px; 34px on phones), and the paragraph "Exam papers and student-written solutions for EEE and IEM courses, curated by EEE Club." (17px; 15px on phones; `text-banner-muted`).
  - **Search box** in the banner: white card surface (`bg-card`), 56px tall (52px on phones), 600px wide on desktop and full width on phones, 14px radius. It has a Search icon and the placeholder "Search by course code or title, e.g. EE2101". On desktop, show a mono `/` key hint on the right and make the `/` key focus the field. Keep the 200ms debounce.
- **Year filter:** pill toggle buttons All / Year 1 / Year 2 / Year 3 / Year 4 (40px tall, `aria-pressed`). Selected is `bg-primary text-primary-foreground`; the rest are outline. On phones the row scrolls sideways.
  - **The year comes from the first digit in the course code** (EE2101 → Year 2) on the client. Courses whose code has no digit go into an "Other" group.
- **Groups:** for each year, a section headed by an Eyebrow ("YEAR 2") followed by a `CircuitDivider`.
  - **Desktop: course cards** in a 3-column grid (2 columns at md). Each card is a `Link` with padding 20×22, radius 16, `border`. Its top row has the `CourseCode` on the left and "N papers" (13px, muted) on the right. Then the title (19px bold, `text-heading`), then "View papers →" (14px bold, `text-link`). On hover the border turns `border-brand` and the card gets a soft blue shadow.
  - **Phones:** one bordered list per group. Each row is at least 64px: CourseCode, then title and count, then a ChevronRight.
- **Empty state** (no courses match the search, or the year filter is empty): `EmptyState` with a BookOpen icon, the title "No Year N courses yet" (or "No courses match '{q}'" for search), the body "EEE Club adds papers every semester. Have one we're missing? Send it in.", and an outline button "Submit a paper ↗" linking to `${CLUB_SITE_URL}/pyp-submission` in a new tab. Put `CLUB_SITE_URL` in `lib/constants.ts`; I'll fill in the real domain.
- **Loading:** a skeleton of the banner text and 6 card skeletons.

### 4.3 Course detail (`app/courses/[code]/page.tsx`)
- **PageHeader:** Breadcrumbs `COURSES / EE2101`, then a large `CourseCode` (16px) next to the H1 course title (42px; 28px on phones, where the chip goes on its own line above the title). Then a meta line (15px): "N papers · M with solutions · Year 2". M counts papers that have `solved_by`; the year comes from the code.
- **Remove the tag filter row and every tag chip on this page.**
- **Papers grouped by academic year**, newest first, with semesters newest first inside each year. Each group gets an Eyebrow "AY 2024/2025" and a 1px line, then a bordered, rounded-16 list.
- **Each row** is a flex container with two separate interactive parts. Never nest one link inside the other.
  1. A main `Link` to `/papers/[id]` that fills the remaining width. It holds a 44px `bg-secondary` tile with a FileText icon, then the text block: title (16px bold `text-heading`, e.g. "Semester 2 Final", or the custom title if one is set), then either a solved line (CircleCheck icon + "Solved by {name}", 13px bold `text-link`) or "Question paper only" (13px muted). Then a ChevronRight that turns `text-brand` on hover. The whole row gets `hover:bg-accent`.
  2. A thin vertical divider, then a **Download button**. On desktop it's an outline button, 40px tall: Download icon, "Download", and the file size in mono 12px muted (if the paper data has a size). Use the same download URL or handler the viewer's download button uses today. Give it `aria-label="Download {title} PDF, {size}"`. **On phones it's a 44px icon-only outline button** with the same aria-label, and the size moves under the title in mono 12px.
- **Empty state** when the course has no papers: `EmptyState` with FileText, "No papers for this course yet", and the same submit link.

### 4.4 Paper viewer (`app/papers/[id]/page.tsx` + `app/components/pdf-viewer.tsx`)
- Below the nav (desktop) there's a 56px sub-bar on `bg-card` with `border-b`:
  - Left: Breadcrumbs `COURSES / EE2101 / AY 2024/25 · SEM 2 FINAL`, linking back to `/` and `/courses/[code]`.
  - Right, in this order: zoom out, the zoom % (mono 13px, 56px wide), zoom in, **fit to width** (Maximize icon), a divider, `Page {current} / {total}` in mono (track the page currently in view with an IntersectionObserver on the canvases), a divider, then an outline "Download" button with an icon.
- PDF area: `bg-paper-bg`, 32px padding, pages centred with a 4px radius and a soft shadow. Pinch-to-zoom stays.
- **Desktop discussion panel:** 400px aside, `bg-card border-l`.
  - Header (56px): "Discussion" (17px extrabold) with a count chip, and a collapse button (lucide `PanelRightClose`, `aria-label="Hide discussion"`). When collapsed, keep the floating "Comments (n)" button, restyled as a primary pill.
  - Composer: a textarea (92px tall, 15px text, placeholder "Ask a question or share a tip about this paper…"), then a row with a `Switch` labelled "Post anonymously" on the left and a primary "Post" button (40px) on the right.
  - Comments: 34px avatar (initials on `bg-secondary`; anonymous comments get an EyeOff icon on `bg-muted`), the name in bold 14px, the time in 12px muted, the text in **14px with 1.55 line height** in `text-foreground/85`, and Reply/Delete as 13px text buttons (Reply in `text-link`, Delete muted). Replies indent with `pl-3.5 border-l-2 border-border` and 30px avatars.
- **Phones (below md):** the discussion panel is **hidden**. Instead:
  - Top bar (60px): back button (ChevronLeft, 44px, goes to the course page), a two-line title ("EE2101 · Semester 2 Final" at 15px bold, with mono 11px "AY 2024/25 · 17 PAGES" under it), and a Download icon button (44px).
  - The PDF fills the screen at fit-to-width with 12px padding.
  - A floating bottom bar, 16px from the sides and 24px from the bottom. On the left, a card pill (52px tall, 16px radius, border, shadow) with −, %, +, a divider and "1 / 17". On the right, a primary pill button "Comments N" with a MessageSquare icon (52px).
  - Tapping the button opens a shadcn `Sheet` with `side="bottom"`: height 75dvh, rounded top 22px, a drag handle, a header ("Discussion" with a count and a close X), the scrollable thread, and the composer **pinned at the bottom** (the anonymous switch, then the input (48px) and Post). The phone composer text is 16px so iOS doesn't zoom in.
- Comment text is never smaller than 14px anywhere.

---

## 5. Admin pages

### 5.1 Admin shell (`app/admin/layout.tsx`)
- `PageHeader` with Eyebrow "ADMIN", the page H1 and a subtitle, and **tabs** at the bottom of the band: Dashboard (LayoutDashboard icon), Upload paper (Upload icon), All papers (List icon).
  - Tabs are `Link`s, 48px tall (44px on phones), 28px apart, inside `<nav aria-label="Admin sections">`. **The active tab** (from `usePathname`) is `font-bold text-heading` with a 2px `border-brand` bottom border that sits on the band's bottom border, plus `aria-current="page"`. Inactive tabs are `font-semibold text-muted-foreground`.
  - On phones the tab row scrolls sideways.

### 5.2 Dashboard (`/admin`)
- Subtitle: "Site overview at a glance."
- 4 stat cards (4 columns on desktop, 2 on phones). Each card: the label (14px muted) with a 36px `bg-secondary` icon tile (Users, BookOpen, FileText, MessageSquare), the number (40px extrabold; 30px on phones), and a 13px bold link. Students: no link. Courses: "Add a course →" to `/admin/upload`. Papers: "View all papers →" to `/admin/papers`. Comments: plain text "Across all papers".
- Below, a 2fr/1fr grid (stacked on phones):
  - **"Latest papers" card:** a header with "View all →". Then the **first 5 items of the existing admin papers list** (no dates, because the API has none). Each row is 56px: CourseCode, "Semester 2 Final · AY 2024/25", then either "Solved by X" in `text-link` or "Question paper only" muted, then the size (mono), then a chevron. Each row links to the paper.
  - **Quick-action card:** `bg-banner bg-eng-grid` with a CircuitTrace, Eyebrow "QUICK ACTION", the H2 "Add a past year paper" (26px, white), the paragraph "Pick the course, year and semester, then drop in the PDF. Large files are compressed in your browser before they upload.", a white button "Upload paper →" (navy text, 48px), and an outline-on-navy button "Manage all papers".

### 5.3 Upload paper (`/admin/upload`)
- Subtitle: "Add a past year paper, with or without a worked solution."
- **Desktop:** `grid-cols-[minmax(0,1fr)_440px]`, gap 24. The form card is on the left; the file card and the preview card are on the right. **Phones:** one column, with the PDF field first and the Upload button at the end.
- **Form card** (padding 28, radius 18):
  - **Course:** shadcn `Select`. Each item shows the CourseCode chip and the title. Below it, a text button "+ Add a new course" that reveals the code and title inputs, as today.
  - A 3-column row:
    - **Academic year:** `Select` in mono. **Default it to the previous academic year** (e.g. 2024/2025 when the current year is 2026/2027), with the helper text "Latest year with exams".
    - **Semester:** a segmented `ToggleGroup` (Sem 1 / Sem 2, keeping the existing values). The selected segment is a raised white pill.
    - **Exam type:** `Select`.
  - **Title** labelled "(optional)", placeholder "Leave blank to use the automatic title". Helper: "Automatic title: `{auto title}`" in mono. **Until a course is picked, show "Pick a course to see the automatic title"** instead of "COURSE Final — …".
  - **Tags:** a token input. Selected tags are chips with an × button (each with an aria-label). Typing and pressing Enter adds a tag. Below it, "Existing:" followed by dashed "+ tag" chips for tags not yet picked.
  - **Solved by:** a `Switch` labelled "Includes a worked solution", which reveals the "Solved by" name input.
- **File card:**
  - Title "PDF file".
  - A **drag-and-drop zone**: dashed 1.5px `border-input` box on `bg-muted`, radius 14. It's a real `<label>` or button that also opens the file picker, accepts drag-over (border turns `border-brand`, background `bg-accent`), and accepts only `application/pdf`.
  - Empty state: an Upload icon tile, "Drop a PDF here or browse" ("Tap to choose a PDF" on phones), and "Large files are compressed in your browser before they upload."
  - With a file chosen: a mono "PDF" tile, the file name (bold), `8.6 MB → 2.4 MB compressed` in mono muted (the original size, and the compressed size once compression finishes), and a "Replace" button.
  - The primary "Upload paper" button (52px, full width). While uploading it's disabled and reads "Uploading…".
  - **Progress:** a shadcn `Progress` bar (8px, `bg-brand`) with "Uploading…" and "x / y MB" above it. Use real progress if the upload code has it; if it uses `fetch` without progress, switch to `XMLHttpRequest` for `upload.onprogress` only. Keep the same endpoint, method and body.
  - **Success:** replace the button with a status box (`role="status"`, `bg-secondary`): a CircleCheck icon, "Paper uploaded", "{title} is now on the course page.", a "View paper →" link to `/papers/{newId}` (if the response includes the id; otherwise link to the course page), and an "Upload another" button that resets the form. Also fire a `sonner` toast.
  - **Errors:** an inline destructive box in the same place, keeping the server's message.
- **Preview card:** Eyebrow "HOW STUDENTS WILL SEE IT", then a live copy of the course-detail row built from the form state, then the line "Listed under **{CODE} › AY {year}**".

### 5.4 All papers (`/admin/papers`)
- The H1 has a count chip. Subtitle: "Every paper in the library. Open one to check it, or delete it."
- **Toolbar:** a search input (44px, 360px wide; matches title, course or tag, filtered on the client), then `Select` filters "All courses", "All years" and "All exam types", then a primary "Upload paper" button pushed to the right.
- **Desktop (md+):** keep the shadcn `Table`, inside a bordered, rounded-16 card with `overflow-x-auto`.
  - Header: mono 11px uppercase with tracking `0.14em`, on `bg-brand/8`.
  - Columns: Course (chip) · Year (mono) · Sem · Type · Title (semibold `text-heading`) · Tags (small outline chips) · Solution ("By X" in `text-link` or "Question only" muted) · Size (right-aligned mono) · Actions.
  - **Client-side sort** on Course, Year and Size, with arrow indicators and `aria-sort`. The default is Year, descending.
  - Actions: an "Open" icon link (ExternalLink, 40px) and a Delete icon button (Trash2, `text-destructive`). Both get aria-labels that name the paper.
  - **Delete asks first.** The row turns `bg-destructive-soft` and the action cell changes to "Cancel" (outline) and "Delete" (`bg-destructive`). Delete only happens on the second click.
  - Footer: "Showing X of Y papers". Add Previous/Next paging (25 per page) only if paging is easy on the client.
- **Phones (below md): stacked cards instead of the table.** Each card (padding 16, radius 16) has:
  - Top row: CourseCode, then mono "AY 24/25 · S2 · Final", then the size on the right.
  - The title (15px bold), then the solution line and the tags.
  - A `border-t` row with two 44px buttons: "Open" (outline) and "Delete" (outline, `text-destructive`).
  - On confirm, the card turns `bg-destructive-soft border-destructive` and shows "Delete "{title}"?", the line "Its comments go with it. This can't be undone." (check that the backend really deletes the comments; if not, drop that sentence), and "Cancel" plus "Delete paper" buttons.
  - The search and a 48px "Filters" icon button sit at the top. Filters opens a bottom `Sheet` holding the 3 selects.
  - A floating primary "+ Upload" pill sits bottom-right.

---

## 6. Loading, empty and error states
- Replace every plain "Loading…" with `Skeleton`s shaped like the real content (cards, rows, PDF page blocks, comment lines).
- Every list gets an `EmptyState`. No more single grey sentences.
- Fetch errors: a destructive-soft box with the message and a "Try again" button.

## 7. Accessibility checklist
- Real `<button>` and `<a>` elements only; no clickable `div`s. Icon-only buttons get an `aria-label`.
- Visible focus everywhere: `focus-visible:ring-2 ring-ring ring-offset-2 ring-offset-background`.
- Contrast is at least 4.5:1 for text. The tokens above pass in both themes, so don't lighten the muted text.
- Toggle chips use `aria-pressed`. Nav, tabs and breadcrumbs use `aria-current="page"`.
- Respect `prefers-reduced-motion` for the sheet and any hover lifts.

---

## 8. Work plan (stop after each phase and summarise what changed)
1. **Foundation:** fonts, tokens, `bg-eng-grid`, logo, brand components, shadcn adds, nav with active states, hiding the nav on login. Check that both themes look right on an existing page.
2. **Paper viewer:** the mobile bottom sheet and toolbar, the desktop sub-bar, breadcrumbs and the restyled discussion panel. This is the highest priority because most students read on phones.
3. **Course list and course detail:** banner, year groups, cards, tag removal, download buttons, empty states.
4. **Login.**
5. **Admin:** shell and tabs, then the papers table and phone cards, then the upload form, then the dashboard.
6. **Polish:** skeletons, error states, an accessibility pass, then `npm run lint` and `npm run build` with no errors.

**Check each page at 390px, 768px and 1440px wide, in light and dark.** Nothing may scroll sideways at 390px except the chip and tab rows that are meant to.
