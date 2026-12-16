# Admin Dashboard — Multi-Section Redesign

## Problem Statement

The current admin interface (`/admin`) is a single, cluttered page that mixes a stats-free landing, an upload form, and a full paper table into one long scroll. Admins have no at-a-glance visibility into key site metrics, and the lack of navigation makes the panel feel unorganized and hard to use as the paper library grows.

## Goals

- Split the admin area into three focused sub-pages with a shared tab bar
- Add a dashboard home with 4 stat cards (students, courses, papers, comments)
- Keep upload and paper management on their own dedicated pages
- Add a `GET /admin/stats` backend endpoint that returns the 4 counts in a single request

## Non-Goals

- No changes to the upload flow logic itself (presign → R2 PUT → create paper)
- No per-student management UI (listing individual users, editing profiles)
- No pagination on the papers list (out of scope for now)
- No chart or graph visualizations — stat cards only

---

## Proposed Solution

Add a shared `app/admin/layout.tsx` that renders a tab bar linking to `/admin`, `/admin/upload`, and `/admin/papers`. Each tab is a separate Next.js App Router page. A new backend endpoint `GET /admin/stats` returns aggregate counts used by the dashboard home.

---

## User-Facing Behavior

### Tab bar (all admin pages)

A horizontal tab bar renders below the main site nav on every `/admin/*` page. Active tab is visually distinguished. Tabs:

| Label | Route |
|---|---|
| Dashboard | `/admin` |
| Upload Paper | `/admin/upload` |
| All Papers | `/admin/papers` |

### Dashboard (`/admin`)

Four stat cards in a responsive grid (2 columns on mobile, 4 on desktop):

| Card | Value |
|---|---|
| Students | Count of `users` where `is_admin = false` |
| Courses | Count of `courses` |
| Papers | Count of `papers` |
| Comments | Count of non-deleted `comments` (where `is_deleted = false`) |

Each card shows a large number and a label. No chart or sparkline.

### Upload Paper (`/admin/upload`)

The existing upload form, extracted from `app/admin/page.tsx` into its own page. One intentional behavior change: the current page calls `loadPapers()` after a successful upload to refresh the paper table in the same view. Since the paper table now lives on a separate page, that cross-page refresh is dropped. The natural replacement is mount-based: when the admin navigates to "All Papers" after uploading, the page fetches a fresh list on mount. No explicit cross-page state coordination is needed.

### All Papers (`/admin/papers`)

The existing paper table with delete buttons, extracted into its own page. No functional changes.

---

## Technical Approach

### Backend — new endpoint

**`GET /admin/stats`** in `app/routers/admin.py`, gated by `require_admin`:

```python
@router.get("/stats", response_model=AdminStatsOut)
def admin_stats(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return AdminStatsOut(
        total_students=db.query(func.count(User.id)).filter(User.is_admin == False).scalar() or 0,
        total_courses=db.query(func.count(Course.id)).scalar() or 0,
        total_papers=db.query(func.count(Paper.id)).scalar() or 0,
        total_comments=db.query(func.count(Comment.id)).filter(Comment.is_deleted == False).scalar() or 0,
    )
```

**New schema** in `app/schemas.py`:
```python
class AdminStatsOut(BaseModel):
    total_students: int
    total_courses: int
    total_papers: int
    total_comments: int
```

Required imports to add to `admin.py`: `Comment` from `app.models`, `func` from `sqlalchemy`.

### Frontend — file changes

| File | Change | Client? |
|---|---|---|
| `app/admin/layout.tsx` | **New** — fetches `/me`; renders tab bar + guards non-admins; wraps `{children}` | `"use client"` |
| `app/admin/page.tsx` | **Rewrite** — dashboard stats page only; fetches `GET /admin/stats`; renders 4 stat cards | `"use client"` |
| `app/admin/upload/page.tsx` | **New** — upload form extracted from current `app/admin/page.tsx` | `"use client"` |
| `app/admin/papers/page.tsx` | **New** — paper table extracted from current `app/admin/page.tsx` | `"use client"` |
| `lib/types.ts` | Add `AdminStats` interface | — |

### Frontend — `app/admin/layout.tsx`

This is a **client component** (`"use client"`) because it needs:
- `usePathname()` to highlight the active tab
- `api<Me>("/me")` fetch to gate access

Behaviour:
- State: `const [me, setMe] = useState<Me | null | undefined>(undefined)`
- On mount: `api<Me>("/me").then((v) => setMe(v ?? null)).catch(() => setMe(null))`
- While `me === undefined`: render a loading state (no flash of tab bar for non-admins)
- If `me === null` or `!me.is_admin`: render "403 — admin only." (no tab bar)
- Otherwise: render the tab bar + `{children}`

Tab bar uses `Link` from `next/link`. The active tab is detected with `usePathname()`:
- `/admin` (exact) → Dashboard active
- `/admin/upload` → Upload Paper active
- `/admin/papers` → All Papers active

### Frontend — `lib/types.ts`

Add:
```ts
export interface AdminStats {
  total_students: number;
  total_courses: number;
  total_papers: number;
  total_comments: number;
}
```

### Frontend — dashboard stat cards

Each stat card: a `Card` component containing a large `text-3xl font-bold` number and a `text-sm text-muted-foreground` label. Use a 4-column grid (`grid grid-cols-2 md:grid-cols-4 gap-4`).

Loading state: show text placeholder "—" inside each card while the fetch is in-flight. There is no `components/ui/skeleton.tsx` installed — use the "—" text approach, not a Skeleton component.
Error state: show an inline error message below the cards if `GET /admin/stats` fails; card values remain "—" rather than 0 (to avoid misleading "0 students" on network error).

### Admin guard consolidation

`app/admin/layout.tsx` is the single place that enforces admin access for all three sub-pages. The new `app/admin/upload/page.tsx` and `app/admin/papers/page.tsx` are brand-new files — do not add per-page `/me` guards to them. They assume the layout has already enforced access.

When rewriting `app/admin/page.tsx` as the dashboard, **remove** the existing `/me` guard (currently lines 30, 45–49, 67–76) — that logic moves to the layout. The dashboard page only needs to call `GET /admin/stats`.

---

## Edge Cases & Error Handling

- **`GET /admin/stats` failure**: Show an error banner on the dashboard. Stat cards display "—" for failed fetches, not 0 (to avoid misleading "0 students" on network error).
- **`usePathname()` for active tab**: `/admin` must match exactly — `startsWith("/admin")` would incorrectly mark Dashboard active on all sub-pages. Use `pathname === "/admin"` for the Dashboard tab and `pathname === "/admin/upload"` / `pathname === "/admin/papers"` for the others.
- **Non-admin direct navigation**: If a non-admin navigates directly to `/admin/upload` or `/admin/papers`, `layout.tsx`'s `/me` check catches it and shows 403. No page-level guard duplication needed.
- **Layout `/me` fetch on 401**: `api()` returns `undefined` on 401 and calls `clearSession()`, which sets `window.location.href = "/login"`. Navigation is queued — `setMe(null)` is still called before the redirect completes, but the component unmounts immediately after, so the 403 state is never visibly rendered. The guard is still needed for authenticated non-admin users (where the 401 path never fires at all).
- **`func` import in `admin.py`**: `func` is already imported in `courses.py` but not in `admin.py`. Must add `from sqlalchemy import func` and import `Comment` from `app.models`.

---

## Testing Plan

1. Backend: `GET /admin/stats` returns `{total_students, total_courses, total_papers, total_comments}` with correct types. Verify counts change after inserting/deleting records.
2. Non-admin user: visiting `/admin`, `/admin/upload`, `/admin/papers` all show "403 — admin only." — tab bar never renders.
3. Unauthenticated user: visiting any `/admin/*` route redirects to `/login` (via `clearSession()`).
4. Admin user — Dashboard tab: 4 stat cards render with numbers. Toggle to dark mode and back; cards remain legible.
5. Admin user — Upload Paper tab: form renders identically to the old `/admin` upload form. A successful upload increments the Papers count on the Dashboard.
6. Admin user — All Papers tab: table renders. Delete a paper; it disappears from the list.
7. Active tab highlighting: navigating between tabs correctly highlights only the current tab.
8. `npm run build` — no TypeScript errors.

---

## Open Questions

- None — all design decisions confirmed by user.
