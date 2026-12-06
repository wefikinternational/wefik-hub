# WEFIK Hub — LMS plan (handoff)

WEFIK Hub = the existing WefikHR HRMS (this repo, formerly VantaHR) + a new Learning Management System.

- `hr.wefik.in`  → existing WefikHR frontend (`frontend/`), plus a new **Learning** admin section.
- `lms.wefik.in` → new Next.js app (`lms/`) for employees: dashboard, course player, quizzes, exams, certificates.
- Both talk to **one** NestJS API (`backend/`) and **one** PostgreSQL database. No second backend, no sync.

Status (2026-12-05): **Phase 1 built** — backend module, migration, HR admin pages and the `lms/` learner app (details in CLAUDE.md §8f). Not yet deployed; see the gaps listed there. Source was copied from a ZIP download of VantaHR (now renamed WefikHR) on 2026-12-05 (no git history). If the original repository is found, prefer working from a clone of it.

## 1. Architecture

```
hr.wefik.in  (frontend/)                       lms.wefik.in  (lms/, NEW)
  + "Learning" admin section                     employee dashboard, player,
    courses, rules, progress, grading            quizzes, exams, certificates
              \                                   /
               └──── WefikHR NestJS API ─────────┘
                     + backend/src/modules/learning (NEW)
                     PostgreSQL (Prisma)
```

### Reuse from WefikHR (do not rebuild)
| LMS need | Existing piece |
|---|---|
| Accounts, login, invites, password reset | `User`, `auth` module |
| Employee, department, job role, level | `Employee`, `Department`, `Designation`, `Level` |
| Roles & permissions | `Role` enum + custom roles (`common/rbac/permissions.config.ts`) |
| Exit / deactivate | `EmployeeStatus`, `User.active` |
| In-app + email notifications | `notifications` (Socket.IO), `email` |
| Uploads (assignment submissions) | `storage` module |
| Audit log, reports | `audit`, `reports` |

"Job role" in the LMS concept = `Designation` in WefikHR.

### Rules
- Every new table has `orgId` and every query filters by it (see CLAUDE.md "Multi-tenancy").
- New permissions in `permissions.config.ts`: `learning:view`, `learning:manage`, `learning:grade`, `learning:reports`. Add a `TRAINER` preset. Remember the custom-role → effective-role mapping is duplicated in 4 places (CLAUDE.md §4).
- Add `RolesGuard`/`PermissionsGuard` and `AuditInterceptor` explicitly on every learning controller — they are not global.
- `CORS_ORIGINS` must include the LMS origin.

## 2. Login across hr. and lms.
Tokens live in `localStorage` (per origin), so they are not shared between subdomains.
- **Phase 1:** `lms/` has its own login page calling the same `/api/v1/auth/login`. HR app gets an "Open LMS" button: API issues a single-use code (≈60 s, stored hashed), LMS exchanges it for tokens → no second login.
- **Later:** move the refresh token to an httpOnly cookie on `.wefik.in`.
- LMS access requires `User.active` and `Employee.status` not EXITED/SEPARATED.

## 3. Data model (Prisma, new tables)
All with `id`, `orgId`, timestamps.
- `Course` — title, description, thumbnail, category, status (DRAFT/PUBLISHED/ARCHIVED), estimatedMinutes, sequential (bool), createdBy.
- `CourseModule` — courseId, title, sortOrder.
- `Lesson` — moduleId, title, type (YOUTUBE / DRIVE / UDEMY / EXTERNAL_LINK / TEXT / FILE), url or providerId, content, durationSec, completionRule (VIDEO_WATCHED_90 / OPENED / ACKNOWLEDGED / SELF_REPORT_WITH_PROOF), sortOrder.
- `LearningPath` + `LearningPathCourse` — ordered course bundles (e.g. "Frontend onboarding").
- `AssignmentRule` — targetType (ALL / DEPARTMENT / DESIGNATION / LEVEL / EMPLOYEE), targetId, courseId or pathId, mandatory, dueInDays, active. Allow-only (no deny rules) in v1.
- `Enrollment` — employeeId, courseId, source (RULE / MANUAL), ruleId?, assignedById?, dueAt, status (NOT_STARTED / IN_PROGRESS / COMPLETED / OVERDUE / REVOKED), progressPct, startedAt, completedAt. Unique (employeeId, courseId).
- `LessonProgress` — enrollmentId, lessonId, watchedSegments JSON, lastPositionSec, status, completedAt, proofFileKey?, approvedById?.
- `Quiz`, `Question` (MCQ_SINGLE / MCQ_MULTI / TRUE_FALSE / SHORT), `QuizAttempt` — attached to a lesson or course; passMark, timeLimitSec, maxAttempts, shuffle; unlock mode (AUTO_AFTER_PREREQS / MANUAL).
- `CourseAssignment` + `Submission` — practical tasks, file/link submissions, trainer grading & feedback.
- `Exam` (reuses Quiz engine with question bank, server-side timer) — phase 2.
- `LiveSession` + `LiveSessionAttendance` — phase 3.
- `Certificate` — enrollmentId, number, issuedAt, fileKey.

Access resolution: an employee sees a course if they have a non-REVOKED `Enrollment`. Rules create enrollments (on rule create/update, on employee create, on department/designation change). Lessons/quizzes unlock by course `sequential` flag or manual unlock.

## 4. Content providers — what is actually possible
- **YouTube:** embed via IFrame Player API; video must be public/unlisted (anyone with the link can watch it outside the LMS). Some YouTube branding always shows. Track watched segments, complete at ≥90% watched (prevents seeking to the end). Confidential content → Bunny Stream / Cloudflare Stream later.
- **Google Drive:** preview embed; only "opened" can be tracked → OPENED or ACKNOWLEDGED completion. Prefer domain-restricted sharing if WEFIK uses Google Workspace.
- **Udemy:** no embed or tracking (only Udemy Business has an API). One login per learner (sharing accounts breaks Udemy ToS). Use SELF_REPORT_WITH_PROOF: employee uploads certificate, HR approves.
- **Exams:** server-side timer, shuffled questions/options, question bank, tab-switch warnings. Deterrents, not guarantees.

## 5. Build order
1. **Phase 1 (MVP)**
   - Prisma models (course, module, lesson, path, rule, enrollment, lesson progress, quiz/question/attempt) + migration.
   - `backend/src/modules/learning` — admin CRUD, rule engine, enrollment sync hooks in `employees.service` (create, job change, exit), learner endpoints (my courses, lesson progress, quiz attempt), reports endpoint.
   - HR app: sidebar "Learning" → Courses (builder), Paths, Assignment rules, Progress (by employee/department, overdue, not started), plus "My Learning" link for employees.
   - `lms/` app: login + one-time-code handoff, dashboard (assigned / in progress / completed / overdue, overall %, avg score), course page, lesson player (YouTube tracking, Drive, Udemy proof upload, text), quiz taking, results.
2. **Phase 2:** assignments + trainer grading, exams, certificates (PDF), email/in-app reminders (due soon / overdue), learning audit + activity log.
3. **Phase 3:** live sessions + attendance, analytics, learning paths UI polish, mobile/PWA.

## 6. Do before exposing lms.wefik.in to employees
- **Revoke the Gmail app password** that was committed in the original `.env.example` (blanked in this copy, but it exists in the source ZIP / original repo).
- Fix at least the critical items in CLAUDE.md §11 "Known issues", as the LMS shares this API:
  1. public `expenses/receipt` arbitrary file read (path traversal),
  2. documents upload path traversal,
  5. cross-tenant IDOR on employee ids,
  6. controllers missing `RolesGuard`,
  9. unauthenticated logout,
  plus shorten token expiry (currently 365 days).

## 7. Hosting & services (decided 2026-12-05: free tiers only, no credit card)
| Layer | Service | Notes |
|---|---|---|
| Hosting: API | **Render** free web service (no card needed) | Sleeps after ~15 min idle and the filesystem is wiped on restart. cron-job.org (free) calls the API's job endpoints every 10 min, which runs the scheduled jobs and keeps it awake. Single instance. All uploads must go to Supabase Storage / Cloudinary. |
| Hosting: HR app + LMS app | **Vercel** Hobby (free); upgrade to Pro if needed | Two Vercel projects (root dirs `frontend/`, `lms/`); `/api/*` proxied to the Render API. Decided 2026-12-05 knowing Hobby terms are non-commercial only: accepted risk, move to Pro (~$20/mo, card) if Vercel flags it. Netlify free is the fallback. |
| Database | **Supabase** Postgres (free) | Use the *session* pooler URL (IPv4, supports Prisma migrations + advisory locks). Free tier pauses after ~1 week idle and has no automatic backups → add a scheduled `pg_dump`. |
| Private files (documents, receipts, learning proofs) | **Supabase Storage**, private bucket | Through the existing `s3` storage driver (S3-compatible endpoint). |
| Images (photos, logos, course thumbnails) | **Cloudinary** (free) | Needs a new `cloudinary` driver in `StorageService`. Never put ID documents here (public URLs). |
| Email | **Resend** (free, ~100/day) | SMTP (`smtp.resend.com`) → only `.env` changes for nodemailer. Needs a verified sending domain. |
| DNS, HTTPS, protection | **Cloudflare** (free) | hr.wefik.in, lms.wefik.in, api subdomain; optional `cloudflared` tunnel instead of open ports. |
| Cache / queues | none | Redis dropped; the app falls back to in-memory cache. |
| Code | NestJS 11 + Prisma 7 (backend), Next.js 16 + React 19 + Tailwind 4 (HR app and `lms/`) | unchanged |

Not used: Neon (Supabase covers it), Upstash (Redis not needed), Netlify (fallback only), Firebase (maybe later for push notifications).

Go-live code work: **done 2026-12-06** (HTTP job endpoints, Cloudinary driver, Supabase DB/Storage settings, Resend SMTP, `render.yaml`, nightly encrypted backup workflow). Step-by-step setup: [DEPLOY.md](DEPLOY.md).
