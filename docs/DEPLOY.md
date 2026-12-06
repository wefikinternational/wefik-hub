# Deploying WEFIK Hub (free tiers)

| Part | Where | Address |
|---|---|---|
| API (`backend/`) | Render free web service | `api.wefik.in` |
| HR app (`frontend/`) | Vercel Hobby | `hr.wefik.in` |
| LMS app (`lms/`) | Vercel Hobby | `lms.wefik.in` |
| Database | Supabase Postgres (free) | — |
| Private files (documents, receipts, certificates) | Supabase Storage, private bucket | — |
| Profile photos | Cloudinary (free) | — |
| Email | Resend (free, 3,000/month) | — |
| Scheduled jobs + keep-awake | cron-job.org | — |
| DNS | Cloudflare | `wefik.in` |
| Backups | GitHub Actions (`.github/workflows/db-backup.yml`) | — |

Pick **Singapore** for both Supabase and Render so the API sits next to its database.

> Never commit a real secret. Every value below is pasted into the service's dashboard,
> not into a file in this repo.

---

## 1. GitHub
1. Create a **private** repository and push this code.
2. Create the branches the services deploy from: `main` (backups run from here) and `production` (Render deploys this).

## 2. Supabase (database + private files)
1. New project, region **Southeast Asia (Singapore)**. Save the database password in your password manager.
2. **Turn off the Data API.** Project Settings → Data API → disable it (or remove `public` from the exposed schemas). The app talks to Postgres directly. Leaving the Data API on would expose every table through Supabase's REST API.
3. Connect → **Session pooler** → copy the URI. It looks like
   `postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`. You get two values from it:
   - `DATABASE_URL` = the URI exactly as copied (no `sslmode`; `DB_SSL=true` handles encryption).
   - `MIGRATE_DATABASE_URL` = the same URI + `?sslmode=require`.
4. Storage → New bucket `wefik-files`, **Public: off**.
5. Project Settings → Storage → **S3 connection**:
   - note the endpoint (`https://<ref>.supabase.co/storage/v1/s3`) and the region;
   - create an access key pair: `S3_ACCESS_KEY`, `S3_SECRET_KEY`.

Free-tier notes:
- Supabase pauses a project after 7 idle days. The 10-minute `auto-clock-out` job queries the database, so the project stays active.
- The free plan has 500 MB of database and 1 GB of file storage, which is plenty for 15 people.

## 3. Cloudinary (profile photos)
1. Sign up (free).
2. Dashboard → **API environment variable** → copy `cloudinary://<key>:<secret>@<cloud>`. This becomes `CLOUDINARY_URL`.

Only profile photos (JPG/PNG/WEBP/GIF) go to Cloudinary. Documents, receipts and certificates stay in the private Supabase bucket.

## 4. Resend (email) — optional
Email is **off** by default (`ENABLE_EMAILS=false` in `render.yaml`). Without it, HR sees each temporary password once (new employee, password reset, import CSV) and hands it over; the employee sets their own password at first sign-in. Do this section only when you want emails (needs your own domain), then set `ENABLE_EMAILS=true`, `SMTP_PASS` and `SMTP_FROM` on Render.

1. Sign up.
2. Domains → add `wefik.in`.
3. Add the DNS records Resend shows (SPF/DKIM) in Cloudflare, then wait for "Verified".
4. API Keys → create one with **Sending access**. This becomes `SMTP_PASS`.
5. `SMTP_FROM` = `WEFIK Hub <noreply@wefik.in>`.

## 5. Render (API)
1. New → **Blueprint** → choose the repo. Render reads `render.yaml`.
2. Fill in the values it asks for:

| Key | Value |
|---|---|
| `DATABASE_URL` | Supabase session pooler URI (step 2.3) |
| `MIGRATE_DATABASE_URL` | the same URI + `?sslmode=require` |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | from step 2.5 |
| `S3_BUCKET` | `wefik-files` |
| `CLOUDINARY_URL` | step 3 |
| `SMTP_PASS`, `SMTP_FROM` | step 4 |
| `API_URL`, `BACKEND_URL` | `https://api.wefik.in` |
| `FRONTEND_URL` | `https://hr.wefik.in` |

   Render generates `JWT_SECRET`, `SETUP_KEY` and `CRON_SECRET` itself; you can read them on the service's Environment page.
3. The first deploy builds the code and runs every migration (`prisma migrate deploy`). Then open `https://<service>.onrender.com/health`, which should return `"status":"UP"`.
4. Settings → Custom Domains → add `api.wefik.in` (DNS record in step 7).

## 6. Vercel (HR app and LMS app)
Create **two** projects from the same repo:

| Project | Root Directory | Environment variables |
|---|---|---|
| `wefik-hr` | `frontend` | `NEXT_PUBLIC_API_URL=https://api.wefik.in` |
| `wefik-lms` | `lms` | `NEXT_PUBLIC_API_URL=https://api.wefik.in`, `NEXT_PUBLIC_HR_URL=https://hr.wefik.in` |

For both projects:
- Framework preset: Next.js. Build command: leave the default (`npm run build`).
- Production branch: `production`.
- Domains: add `hr.wefik.in` or `lms.wefik.in`.

## 7. Cloudflare DNS
| Name | Type | Target | Proxy |
|---|---|---|---|
| `api` | CNAME | `<service>.onrender.com` | **DNS only** (grey cloud) |
| `hr` | CNAME | `cname.vercel-dns.com` | **DNS only** |
| `lms` | CNAME | `cname.vercel-dns.com` | **DNS only** |
| Resend records | as shown by Resend | | DNS only |

Use "DNS only" because Render and Vercel issue their own HTTPS certificates. Putting Cloudflare's proxy in front of them breaks that.

## 8. cron-job.org (scheduled jobs)
Create one job per row. For each job:
- Method **POST**.
- Header `x-cron-secret: <CRON_SECRET from Render>`.
- Timezone **Asia/Kolkata**.

| URL | Schedule |
|---|---|
| `https://api.wefik.in/api/v1/jobs/auto-clock-out` | every 10 minutes (this also keeps the free API awake) |
| `https://api.wefik.in/api/v1/jobs/birthdays` | daily 08:00 |
| `https://api.wefik.in/api/v1/jobs/overtime-evaluation` | daily 12:00 |
| `https://api.wefik.in/api/v1/jobs/leave-carry-forward` | 1 January 00:05 |

A good call answers `202 {"job":"…","started":true}`. A missing or wrong secret gets `401`.

Render free gives 750 hours a month, which is enough for one service awake all month.

## 9. First super admin
The setup endpoint works once. It needs the `SETUP_KEY` from Render and refuses once a super admin exists.

```bash
curl -X POST https://api.wefik.in/api/v1/auth/setup/super-admin \
  -H "Content-Type: application/json" \
  -d '{"email":"<you>","password":"<12+ chars>","setupKey":"<SETUP_KEY>"}'
```

Then sign in at `https://hr.wefik.in` and create the organization. **Do not** run the demo seed (`prisma/seed.ts`) against production.

## 10. Backups (GitHub Actions)
1. Repo → Settings → Secrets and variables → Actions. Add:
   - `BACKUP_DATABASE_URL`: the `MIGRATE_DATABASE_URL` value.
   - `BACKUP_PASSPHRASE`: a long random passphrase. **Keep a copy outside GitHub**: without it the backups cannot be opened.
2. Actions → "Daily database backup" → **Run workflow** once to test it.
3. After that it runs every night at 02:00 IST and keeps 30 days of backups. Scheduled workflows only run from the default branch (`main`).

To restore:
```bash
gpg -d wefik-<date>.dump.gpg > wefik.dump
pg_restore --no-owner -d "<database url>" wefik.dump
```

## Deploying updates
Merge into `production`. Render rebuilds and migrates, and Vercel rebuilds both apps.

If a migration fails, Render keeps the old version running. Fix the migration and push again. Migrations are never rolled back automatically, so take a manual backup (step 10, Run workflow) before risky ones.

## Before real employees use it
Fix the security items in `docs/LMS-PLAN.md` §6 / `CLAUDE.md` §11, especially Known issues 4, 5, 6, 7, 9 and 3.
