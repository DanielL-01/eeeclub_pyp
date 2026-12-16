# EEE Past Year Paper Hub

An NTU-only web app where students sign in with their `@e.ntu.edu.sg` email,
browse courses, read past-year exam papers (PDFs) in the browser, and discuss
them in threaded comments. Admins upload and manage the papers.

## Features

- **Email OTP login** — a 6-digit code is emailed to the student's NTU address;
  new users complete a short profile (name, course, year of study).
- **Browse & search** courses, filter a course's papers by tags (AND logic).
- **In-browser PDF viewer** (zoom, download) with a side panel for comments.
- **Threaded comments** (one reply level), optional anonymous posting, soft
  delete by author or admin.
- **Admin area** — stats dashboard, paper upload (client-side compression for
  large scans, direct-to-storage upload), paper management.
- Light / dark mode.

## Repository layout

| Path | What it is |
| ---- | ---------- |
| [`eee-pyphub-fe/`](eee-pyphub-fe/README.md) | Next.js frontend (student app + `/admin`) |
| [`eee-pyphub-be/`](eee-pyphub-be/README.md) | FastAPI backend, runs on AWS Lambda |
| [`DESIGN.md`](DESIGN.md) | Architecture, data model, key flows, cost, env vars |
| [`docs/email-otp-auth.md`](docs/email-otp-auth.md) | Spec for the email-OTP login |
| `eee-pyphub-fe/docs/` | Specs for the admin dashboard and UI redesign |

## Architecture

```
Browser (Next.js on Vercel)
   │  Bearer session JWT                 presigned PUT/GET
   ▼                                      ┌────────────────► Cloudflare R2 (PDFs)
FastAPI on AWS Lambda (SAM) ──────────────┘
   ├──► Neon Postgres  (users, courses, papers, tags, comments, OTP codes)
   └──► Resend         (emails OTP codes)
```

PDF bytes never pass through the backend: it only issues short-lived presigned
URLs (5 min to upload, 15 min to view). Every component scales to zero, so the
app costs ~$0 when idle. Details and rationale are in [`DESIGN.md`](DESIGN.md).

## Quick start (local)

You'll need Python 3.12, Node 20+, a Neon Postgres database, a Cloudflare R2
bucket, and a Resend API key (see each `.env.example`).

```bash
# 1. Backend  (http://localhost:8000, docs at /docs)
cd eee-pyphub-be
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                       # fill in real values
alembic upgrade head
python -m scripts.init_db --make-admin you@e.ntu.edu.sg
uvicorn app.main:app --reload

# 2. Frontend (http://localhost:3000)   — in a second terminal
cd eee-pyphub-fe
npm install
cp .env.example .env.local
npm run dev
```

## Deployment

- **Backend:** `sam build && sam deploy --guided` from `eee-pyphub-be/`
  (see its README). Copy the `ApiBaseUrl` output.
- **Frontend:** deploy `eee-pyphub-fe/` to Vercel with
  `NEXT_PUBLIC_API_BASE_URL` set to that URL, then add the Vercel URL to the
  backend's `FrontendOrigins` parameter (CORS).

## Security notes

- Real credentials live only in untracked `.env` / `.env.local` files; commit
  the `.env.example` templates, never the real ones.
- Only OTP hashes are stored; codes expire after 10 minutes and allow 5 attempts.
- Admin status is read from the database on every request, so revoking an admin
  takes effect immediately.

## Known limitations

See [`DESIGN.md` §6b](DESIGN.md) — notably no automated tests yet and no per-IP
rate limiting on the login endpoints.
