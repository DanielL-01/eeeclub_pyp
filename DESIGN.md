# Past Year Paper Hub — Design

An NTU-only platform where students sign in with a one-time code emailed to their
`@e.ntu.edu.sg` address, browse courses and past-year exam papers (PDFs), and
discuss them in threaded comments. Admins upload and manage papers.

This document is the single source of truth for the architecture. It was
produced from a full design review — every decision below is deliberate.

> **Note on auth:** the original design used Microsoft Entra SSO. NTU IT would not
> approve a third-party multi-tenant app, so login was replaced with an email OTP
> flow (see [`docs/email-otp-auth.md`](docs/email-otp-auth.md) for the spec). This
> document reflects the OTP design as implemented.

---

## 1. Architecture

```
                    ┌─────────────────────────────────┐
   NTU student ────►│  Next.js app (Vercel)           │
   @e.ntu.edu.sg    │  • student browse/search/view   │
                    │  • /admin section (role-gated)  │
                    │  • Email-OTP login UI           │
                    └──────┬───────────────────┬───────┘
                           │ Bearer(session JWT)│ presigned PUT/GET
                           ▼                   ▼
                    ┌──────────────┐    ┌──────────────┐
                    │ Python API   │    │ Cloudflare R2│
                    │ FastAPI+Mangum    │ PDFs         │
                    │ on AWS Lambda│    │ $0 egress    │
                    │ (via SAM)    │    └──────────────┘
                    │ validates JWT│
                    └───┬──────┬───┘
                        │      └──────► Resend (emails OTP codes)
                        ▼
                    ┌──────────────┐
                    │ Neon Postgres│  (pooled conn string)
                    └──────────────┘
```

Repos:
- `eee-pyphub-fe/` — Next.js frontend (student app + role-gated `/admin`)
- `eee-pyphub-be/` — Python FastAPI backend on AWS Lambda

---

## 2. Stack

| Layer          | Choice                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------ |
| Frontend       | **Next.js** (frontend-only) on **Vercel** (Hobby tier)                                      |
| Auth           | **Email OTP** (6-digit code via **Resend**), gated to `@e.ntu.edu.sg`; app issues its own session JWT |
| Backend        | **Python FastAPI + Mangum** on **AWS Lambda**, deployed with **AWS SAM**                    |
| Database       | **Neon Postgres** (serverless, scale-to-zero, **pooled** connection string)                |
| ORM/migrations | SQLAlchemy + Alembic                                                                        |
| Storage        | **Cloudflare R2** (S3-compatible), presigned URLs, `$0` egress                              |
| Admin          | Role-gated `/admin` inside the same Next.js app; `is_admin` seeded manually                 |
| Search         | Plain Postgres `ILIKE` (no external search engine)                                          |

### Why these choices (the short version)

- **R2 over S3**: R2 has zero egress fees forever, so the "S3 egress cost"
  concern disappears permanently. S3-compatible, so minimal lock-in.
- **Lambda over ECS**: the app is idle ~44 weeks/year and busy ~8. Lambda scales
  to zero (`$0` idle); ECS/Fargate would bill ~`$110–180/yr` for idle containers.
- **Neon over RDS**: RDS free tier is only 12 months and never scales to zero
  (~`$15/mo` forever after). Neon scales to zero and the DB is metadata-only
  (<50 MB), so it stays on the free tier.
- **`@e.ntu.edu.sg` filter**: NTU students are `@e.ntu.edu.sg` and staff are
  `@ntu.edu.sg`, so this domain filter naturally restricts to students.
- **Email OTP over Microsoft SSO**: being able to receive mail at an
  `@e.ntu.edu.sg` address is the proof of identity, and it needs no approval from
  NTU IT (SSO required NTU to consent to a third-party app).

---

## 3. Data model

```
users        (id, email UNIQUE, name, is_admin=false,
              course?, year_of_study?, created_at)
courses      (id, code UNIQUE, title, created_by, created_at)
papers       (id, course_id→courses, academic_year, semester,
              exam_type='Final', title?, solved_by?, r2_key, file_size,
              uploaded_by→users, uploaded_at)
tags         (id, name UNIQUE)
paper_tags   (paper_id→papers, tag_id→tags)            -- many-to-many
comments     (id, paper_id→papers, parent_comment_id→comments?,  -- 2 levels
              user_id→users, is_anonymous, body,
              is_deleted, created_at, deleted_at)
otp_codes    (id, email, code_hash, expires_at, attempts, created_at)
                                                       -- temporary, deleted on success
```

Notes:
- `papers.solved_by` optionally credits who wrote the worked solutions
  (`NULL` = anonymous).
- `otp_codes` stores only a SHA-256 hash of the code, never the code itself.
- `courses` are created on the fly by admins at upload time (no catalog import).
- `tags` are free-form but normalized (one row per name, matched
  case-insensitively, original casing preserved) so the filter list stays
  clean; students filter with **AND** logic (e.g. `IEM` + `Year 1`).
- `comments.parent_comment_id` allows nesting; the app enforces a **2-level**
  cap (top-level comment + one layer of replies).
- Comments are **delete-only** (no edit). Delete is **soft** (`is_deleted`), so
  replies under a deleted comment survive as `[deleted]`.
- `is_anonymous` hides the name from peers but `user_id` is **always stored** so
  admins can moderate.

---

## 4. Key flows

### Auth — email OTP → our own session

Receiving an email at an `@e.ntu.edu.sg` address proves identity **once**; after
that the app trusts **its own** session token. Full spec:
[`docs/email-otp-auth.md`](docs/email-otp-auth.md).

1. Student enters their email. `POST /auth/otp/request` rejects any address not
   ending `@e.ntu.edu.sg`, rate-limits to one request per 60 s per email,
   generates a 6-digit code, stores only its SHA-256 hash (10-minute TTL), and
   emails the code through Resend. If the email fails to send, the OTP row is
   rolled back so the rate limit doesn't punish a retry.
2. Student enters the code. `POST /auth/otp/verify` allows **5 attempts** per
   code, compares hashes in constant time, and deletes the code on success.
   - Existing user → returns a **session JWT** (HS256, signed with
     `APP_JWT_SECRET`, `sub = user_id`, 30-day expiry).
   - New user → returns a short-lived (15 min) **registration token**
     (`sub = email`, `type = registration`).
3. New users submit name, course and year of study with the registration token to
   `POST /auth/register`, which creates the user and returns a session JWT.
   (Idempotent: a double-submit returns a session for the existing account.)
4. Frontend stores the session token in the `pyphub_session` cookie
   (`SameSite=Strict`, `Secure` on HTTPS, 30 days) and sends it as
   `Authorization: Bearer <jwt>` on every API call. The cookie is deliberately
   **not HttpOnly** so client JS can attach the header; the Next.js middleware only
   checks that it exists, and the backend does the real validation.
5. **Backend validates the token locally** and loads the user from the DB, so
   `is_admin` is always fresh — admin revocation takes effect immediately (the
   token carries only `user_id`, never a stale role). Registration tokens are
   rejected as session tokens.

### Upload (admin → R2)
1. Admin fills metadata (course, year, semester, tags) and picks a PDF.
2. Frontend asks backend for a presigned **PUT** URL. Backend checks `is_admin`,
   enforces `Content-Type: application/pdf` and **≤ 7 MB**, mints key
   `papers/<uuid>.pdf`. (The admin UI first compresses PDFs over 5 MB in the
   browser — pages are re-rendered at 150 DPI as 75 % JPEGs — so large scans
   fit under the limit. This is lossy: text becomes raster.)
3. Browser uploads the file **directly to R2** (never through Lambda — avoids the
   6 MB Lambda / 10 MB API Gateway body limits).
4. Browser tells backend "done" with the key + metadata → backend inserts the
   `papers` row. Orphaned files (rare: step 3 ok, step 4 fails) are accepted for
   MVP and can be cleaned up later.

### View (student → R2)
1. Student clicks a paper → backend confirms they are a logged-in NTU student and
   mints a presigned **GET** URL with **~15 min TTL** and
   `Content-Disposition: inline`.
2. Browser opens the PDF in its built-in viewer.

Why a short TTL: a presigned URL is a bearer token that bypasses auth — anyone
holding the link can download until it expires. A short TTL shrinks the blast
radius of a leaked link. It costs nothing in UX because the browser already has
the file loaded once the fetch completes.

Leak expectations: signed URLs stop hotlinking / public (Google) access, but
cannot stop a logged-in student from re-sharing the file itself. Per-viewer
watermarking is the only real deterrent and is explicitly **out of scope** for
MVP.

---

## 5. Cost

- **Idle (~44 weeks/yr): ~`$0/month`** — every component scales to zero.
- **Peak season: a few dollars.** Worst realistic case ~`$19` for a busy month if
  Neon free compute is exceeded (downgradeable afterward).
- **R2 egress: `$0`, always.**
- Comfortably under the `$40/season` ceiling.

The real budget risks are NOT egress — they are accidentally leaving always-on
resources running (NAT Gateway, RDS, Fargate). This design has none.

---

## 6. Build order — do the risky thing FIRST

1. **Prove login works with ONE real `@e.ntu.edu.sg` account.** The original plan
   (Microsoft Entra SSO) was blocked by NTU's tenant requiring admin approval,
   which is why login became email OTP. The remaining risk to check early: that
   your Resend sender domain is verified and that mail actually reaches
   `@e.ntu.edu.sg` inboxes (not spam).
2. Provision Neon (copy the **pooled** connection string) + create the R2 bucket.
   Run the schema migrations (`alembic upgrade head`).
3. Backend: FastAPI app, OTP + session-JWT auth, endpoints, presigned-URL
   minting.
4. Frontend: OTP login, course browse/search, paper view, threaded comments.
5. Admin `/admin`: dashboard, upload flow, paper management.
6. Deploy: SAM (backend) + Vercel (frontend). Seed your own account
   `is_admin = true` (`python -m scripts.init_db --make-admin <email>`, or
   directly in Neon).

---

## 6b. Known limitations / future work

- No automated tests yet.
- No per-IP rate limiting on `/auth/otp/*` (only a per-email 60 s limit and the
  5-attempt cap per code).
- Orphaned R2 files are possible if an upload succeeds but saving the paper (or
  deleting it from R2) fails.
- The session cookie is readable by client JS (not HttpOnly) — see §4.
- No pagination on course or paper lists.

---

## 7. Environment variables

### Backend (`eee-pyphub-be/.env` — see `.env.example`)
- `DATABASE_URL` — Neon **pooled** connection string (`...-pooler...`)
- `ALLOWED_EMAIL_DOMAIN` — `e.ntu.edu.sg`
- `APP_JWT_SECRET` — backend-only secret used to sign our session tokens
- `APP_JWT_TTL` — `2592000` (30 days)
- `OTP_TTL` — `600` (10 min)
- `REGISTRATION_TOKEN_TTL` — `900` (15 min)
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` — email delivery for OTP codes
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`
- `MAX_UPLOAD_BYTES` — `7340032` (7 MB)
- `PRESIGNED_GET_TTL` — `900` (15 min)
- `PRESIGNED_PUT_TTL` — `300` (5 min)
- `FRONTEND_ORIGINS` — comma-separated CORS origins (the deployed Next.js URL)

### Frontend (`eee-pyphub-fe/.env.local` — see `.env.example`)
- `NEXT_PUBLIC_API_BASE_URL` — the deployed backend API base URL
