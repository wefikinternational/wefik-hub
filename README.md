# WefikHR — Enterprise HRMS · Phase 1

Next.js 16 + NestJS + PostgreSQL + Prisma 7 + Tailwind CSS v4

---

## Local Development Setup

> PostgreSQL runs in Docker. API and Frontend run locally.
> **Docker must be installed** (for Postgres only — no need for anything else).

```bash
# 1. Start Postgres in Docker
make db-start

# 2. Install deps + migrate + seed  (run once)
make setup-local

# 3. Start the API  (Terminal 1)
make api-dev       # → http://localhost:3000  |  Swagger: /api/docs

# 4. Start the UI   (Terminal 2)
make fe-dev        # → http://localhost:3001
```

Open **http://localhost:3001** — click any demo credential on the login page.

---

## Production Deployment

For production environments, WefikHR uses **PM2** to manage processes and a unified deployment script to handle builds, migrations, and process restarts.

```bash
# 1. Start Postgres (if not using external DB)
make db-start

# 2. Run the deployment script
bash deploy.sh
```

**What `deploy.sh` does:**
1. Pulls the latest code from the `production` branch (daily work goes to `main`; a release merges `main` into `production`).
2. Installs backend dependencies, runs database migrations, and regenerates Prisma.
3. Installs frontend dependencies and runs a production build (`npm run build`).
4. Starts or restarts the API and Frontend processes via PM2 (`wefikhr-api` and `wefikhr-fe`).
5. Saves the PM2 process list to start automatically on reboot.

**PM2 Commands:**
- `pm2 status` — View running processes
- `pm2 logs` — Tail logs for all apps
- `pm2 restart all` — Restart all processes

---

## Demo Credentials

| Role        | Email                    | Password        |
|-------------|--------------------------|-----------------|
| Super Admin | superadmin@wefikhr.test   | SuperAdmin@123  |
| Org Admin   | admin@acmecorp.com       | Admin@123456    |
| HR Manager  | hr@acmecorp.com          | HRManager@123   |
| Employee    | rahul.v@acmecorp.com     | Employee@123    |

### Super Admin Seeder
If you want to create or update only the Super Admin without seeding other demo data, you can run the standalone Super Admin seeder:

```bash
cd backend
npm run seed:superadmin
```

By default, it uses `superadmin@wefikhr.test` and `SuperAdmin@123`. You can override these by setting the following environment variables in `backend/.env`:
```env
SUPER_ADMIN_EMAIL=your@email.com
SUPER_ADMIN_PASSWORD=your_secure_password
```

---

## All Commands

```
make db-start     Start Postgres container (port 5432)
make db-stop      Stop Postgres container
make setup-local  Install + migrate + seed (run once per clone)
make api-dev      Start NestJS API locally → :3000
make fe-dev       Start Next.js UI locally → :3001
make seed         Re-run the seeder (adds demo data again)
make dev-full     Run everything in Docker (Postgres + API + Frontend)
make clean        Wipe Docker volumes
make logs         Tail Docker logs
```

---

## Tech Notes

### Tailwind CSS v4
This project uses **Tailwind CSS v4**, which changed the setup:
- PostCSS plugin is now `@tailwindcss/postcss` (not `tailwindcss`)
- No `tailwind.config.ts` needed — theme configured in `globals.css` via `@theme {}`
- CSS uses `@import "tailwindcss"` instead of `@tailwind base/components/utilities`

### Prisma 7
- `prisma.config.ts` provides the `datasource.url` to CLI commands
- `datasource db {}` in `schema.prisma` has **no `url` field**
- All CLI commands: `--config prisma.config.ts`

---

## Phase Roadmap

| Phase | Modules | Status |
|-------|---------|--------|
| 1 | Auth · Employees · Departments · Designations · Dashboard | ✅ Done |
| 2 | Attendance · Leave · Shifts · Socket.IO real-time | ✅ Done |
| 3 | Payroll · Reports · PDF Payslips · BullMQ queues | ✅ Done |
| 4 | Bulk Import · Announcements · Audit Logs | ✅ Done (geo fencing for check-in is not built) |
