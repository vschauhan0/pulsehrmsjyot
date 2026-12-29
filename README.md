# PulseHR – HRMS Attendance & Monthly Payroll-Lock Platform

PulseHR is a human resource management system for companies with several departments:

- **Employees** punch IN and OUT (multiple sessions a day) and track their own hours.
- **Managers** monitor their department, detect missing punches and regularize (correct) attendance. Every correction is fully audited.
- **HR administrators** manage people and departments, generate monthly attendance summaries and **lock payroll periods**. A locked period is permanent: nobody can change it through the application, and a database trigger blocks writes from any other path too.

> Demo password for every seeded account: `PulseHR@123`. See [Demo accounts](#demo-accounts).

---

## Contents
1. [Features](#features)
2. [Technology stack](#technology-stack)
3. [Architecture](#architecture)
4. [Quick start (local)](#quick-start-local)
5. [Environment variables](#environment-variables)
6. [npm scripts](#npm-scripts)
7. [Attendance and payroll policies](#attendance-and-payroll-policies)
8. [REST API](#rest-api)
9. [Security](#security)
10. [Testing](#testing)
11. [Deployment (Neon + Vercel)](#deployment-neon--vercel)
12. [Demo accounts](#demo-accounts)
13. [Known limitations](#known-limitations)
14. [Documentation](#documentation)

---

## Features

| Area | What is implemented |
|---|---|
| Authentication | Sign in with email **or** employee ID, show/hide password, "keep me signed in" (30 days), logout, change password, login rate limiting (5 failures / 15 min), deactivated accounts refused and their sessions revoked. |
| Navigation | Sidebar with only the pages your role can use, mobile drawer, breadcrumb, employee search (HR/manager), notification bell, user menu showing name, employee ID and role. |
| Employee | Dashboard with welcome card, live status, Punch IN / Punch OUT, today's sessions, monthly cards (days present, total and average hours, incomplete days), payroll-lock status, incomplete-attendance warning, history with month, date-range and status filters, monthly report and CSV. |
| Manager | Department dashboard (employees, present today, no punch today, incomplete, department hours), 30-day trend chart, employee-hours chart, today's team status, missing-punch detection, department attendance log with filters, **Regularize** dialog, regularization history, department employees, monthly report and CSV. |
| HR admin | Organization dashboard with 4 Recharts analytics, employee management (create, edit, assign department / manager / designation / role, activate / deactivate, view attendance), department CRUD (deletion blocked while employees are assigned), organization-wide attendance and regularization, **Payroll Lock** (generate, review, confirm, lock, view immutable snapshot, lock history), 5 CSV reports, audit-log viewer with before/after JSON. |
| Integrity | Server timestamps; per-employee advisory locks; payroll row-level SHARE/UPDATE locks; CHECK constraints; partial unique index (one open session per employee); triggers that block locked-period writes, make snapshots immutable and the audit log append-only. |

## Technology stack

| Layer | Technology (version) |
|---|---|
| Framework | Next.js 15.5.31 (App Router, Route Handlers), React 19.1.0, TypeScript 5.9.3 |
| UI | Tailwind CSS 4.3.5, shadcn/ui (radix-nova preset, Radix UI 1.10.1), Lucide React 1.96, Recharts 3.11.3, Sonner 2.0.8 |
| Forms & validation | React Hook Form 7.94, Zod 4.6.7 (shared by client forms and server APIs) |
| Data | PostgreSQL (tested on 18; Neon in production), Prisma ORM 6.19.3 |
| Auth | Own database-backed session authentication: opaque random token in an HTTP-only cookie, HMAC-SHA256 hash stored server-side; bcryptjs 3.0.3 (cost 12) |
| Dates | date-fns-tz 3.2.0 (one configurable business timezone) |
| Testing | Vitest 3.2.7 (unit + integration against a real PostgreSQL database), API smoke-test script |
| Hosting | Vercel (app + API) and Neon (PostgreSQL) |

**Why not Auth.js?** The brief allows "Auth.js or an equivalent secure session-based implementation". The app only needs credential logins, so a small server-side session store (`auth_sessions` table) was simpler. It allows instant revocation when a user is deactivated and avoids a beta dependency (Auth.js v5 is still in beta).

## Architecture

```
Browser ──► middleware.ts (cookie present? else → /login)          ← a fast gate only, no authorization
        ──► Server Components (pages)   ─┐
        ──► REST Route Handlers (/api/*) ─┤  requirePageUser / handler({ roles }) → session lookup in DB + role check
                                          ▼
                                  src/services/*   ← all business rules and department scoping (Actor-aware)
                                          ▼
                                  Prisma ─► PostgreSQL (constraints + triggers = last line of defence)
```

- **Pages** are server-rendered. Filters live in the URL as plain GET forms, so results can be shared and reloaded. Every page checks the role itself; layouts check it as well.
- **Mutations** go through REST endpoints (`fetch` from client components), then `router.refresh()`.
- **Services** receive an `Actor` (`id`, `role`, `departmentId`) and enforce scope themselves. A manager cannot widen access by passing another department's `employeeId`.

```
pulsehr/
├── prisma/            schema.prisma, migrations/ (3), seed.ts
├── src/
│   ├── app/
│   │   ├── login/                 sign-in page
│   │   ├── (app)/employee|manager|hr/…   role areas (each with a server-side role gate)
│   │   ├── (app)/settings/        profile & password
│   │   └── api/                   29 REST route handlers
│   ├── components/  ui/ (shadcn), layout/, attendance/, dashboard/, hr/, reports/, shared/
│   ├── lib/         auth/, validation/, attendance-calc.ts, time.ts, api.ts, errors.ts, prisma.ts, config.ts
│   ├── services/    attendance, regularization, payroll, employee, department, dashboard, report, audit, auth
│   ├── types/
│   └── middleware.ts
├── tests/           unit/ (3 files), integration/ (4 files)
├── scripts/         smoke-test.mjs, admin-recovery.ts
├── docs/            PDFs, AI_Tools_Usage.md, ER diagram (.mmd + .svg), HTML sources
├── database.sql     full schema SQL (reference)
└── .env.example
```

## Quick start (local)

Requirements: **Node.js ≥ 20.9**, **PostgreSQL ≥ 14**, Git. Full instructions: [`docs/Local_Setup_Guide.pdf`](docs/Local_Setup_Guide.pdf).

```bash
git clone <repository-url> pulsehr && cd pulsehr
npm install                       # also runs prisma generate
cp .env.example .env              # set DATABASE_URL, DIRECT_URL, AUTH_SECRET (32+ chars)
npx prisma migrate deploy         # tables, constraints, triggers
npm run db:seed                   # demo org + ~3 months of attendance
npm run dev                       # http://localhost:3000
```

With npm 11+, dependency install scripts must be approved. They are listed under `allowScripts` in `package.json` (Prisma engines and esbuild). If `prisma generate` was skipped, run `npm install-scripts approve prisma @prisma/client @prisma/engines esbuild && npm rebuild`.

## Environment variables

| Variable | Local | Vercel | Description |
|---|---|---|---|
| `DATABASE_URL` | required | required | Runtime connection. Neon: **pooled** URL with `sslmode=require`. |
| `DIRECT_URL` | required (same as above) | required | Direct (non-pooled) URL for `prisma migrate`. |
| `AUTH_SECRET` | required | required | ≥ 32 random chars; HMAC key for session tokens. |
| `APP_TIMEZONE` | optional (default `Asia/Kolkata`) | recommended | Business timezone for attendance dates and display. Baked in at build time for the client too, so redeploy after changing it. |
| `APP_URL` | optional | optional | Public base URL (informational). |
| `NODE_ENV` | `development` | set by Vercel | Enables `Secure` cookies in production. |
| `SEED_RESET`, `SEED_ALLOW_PRODUCTION` | optional | only when seeding | Seed guards (see `prisma/seed.ts`). |

The brief lists `NEXTAUTH_URL`. It is **not needed** because Auth.js is not used. `.env`, `.env.test` and every other `.env*` file except `.env.example` are git-ignored.

## npm scripts

| Script | Purpose |
|---|---|
| `dev` / `build` / `start` | Next.js dev server / `prisma generate && next build` / serve the build |
| `typecheck`, `lint` | `tsc --noEmit`, ESLint |
| `db:migrate` | `prisma migrate dev` (development) |
| `db:deploy` | `prisma migrate deploy` (CI / production) |
| `db:seed` | Seed an empty database (skips if users exist) |
| `db:reset-demo` | **Wipes all data** and reseeds |
| `test`, `test:unit`, `test:integration` | Vitest |

## Attendance and payroll policies

These rules are implemented in `src/lib/attendance-calc.ts`, `src/services/*` and the migration triggers. They are stated here rather than left as hidden assumptions:

- **Timezone.** Punch times are always taken from the server clock and stored as UTC `timestamptz`. The **attendance date** is the date of the punch-IN in `APP_TIMEZONE`. All displayed times use that timezone.
- **Multiple sessions.** You can only punch IN when you have no open session, and only punch OUT when you have one. Duplicate or concurrent requests are serialized by a per-employee advisory lock, with a partial unique index as backstop.
- **Worked hours** are the sum of COMPLETED and REGULARIZED sessions. An open or incomplete session counts 0 minutes.
- **Overnight sessions** count entirely towards the date they started.
- **Missed punch-out.** A session still open after **16 h** is treated as INCOMPLETE (`MISSING_OUT`). It is converted on the employee's next punch, or when its month is locked, and shown as incomplete everywhere in the meantime. The employee can punch IN again straight away.
- **Long sessions.** Completed sessions longer than **12 h** are flagged `LONG_SESSION` and the day becomes **Pending Review**.
- **Day status:** In Progress, Incomplete, Pending Review, Regularized or Complete. **Presence** (at least one counted session) and **completeness** are tracked separately: a day can be present and incomplete at the same time.
- **Absence** is never inferred, because there is no working-day or leave calendar. "Absent today" on the dashboards means active employees with no punch today.
- **Who punches.** Only users with the EMPLOYEE role record attendance. Managers and HR accounts are supervisory.
- **Regularization.** Managers can correct their own department; HR can correct any department; nobody can correct their own attendance. Eligible sessions are INCOMPLETE ones, overdue OPEN ones, and flagged long sessions. The corrected IN must be on the session's date, OUT must be after IN and not in the future, the session can be at most 16 h, and it must not overlap the employee's other sessions. A reason and a remark of 10+ characters are mandatory. The original values are kept in `attendance_regularizations` and the audit log.
- **Department changes** during an open period take effect immediately: managers see employees by their *current* department. The payroll snapshot records the department name at lock time.
- **Deactivated employees** can't log in or punch. Their records stay, and they still appear in summaries for months in which they have attendance.
- **Payroll lock.** Only HR can lock, and only a month that has already ended. Locking is one transaction: `FOR UPDATE` on the period row, convert any still-open sessions to INCOMPLETE, snapshot every employee, set status LOCKED with the locker and timestamp, write an audit entry. Attendance writes take `FOR SHARE` on the same row, so they either finish before the lock (and appear in the snapshot) or wait and are rejected with **HTTP 423**. Locked periods and snapshots can't be changed or reopened, and triggers enforce this in the database. The only exception is the audited out-of-band script [`scripts/admin-recovery.ts`](scripts/admin-recovery.ts).
- **Summary generation** is idempotent: the period row is unique on (year, month). Generating a locked month returns its snapshot.

## REST API

All responses use the envelope `{ "success": true, "data": …, "meta"?: … }` or `{ "success": false, "error": { "code", "message", "details"? } }`.
Status codes: 400 validation, 401 unauthenticated, 403 forbidden, 404, 409 conflict, 422 business-rule violation, **423 payroll period locked**, 429 rate limited.
List endpoints accept `page` and `pageSize` plus filters (`q`, `from`, `to`, `month`, `year`, `status`, `employeeId`, `departmentId`).

| Method & path | Roles | Purpose |
|---|---|---|
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` · `POST /api/auth/change-password` | public / any | Session management |
| `GET,POST /api/employees` · `GET,PUT /api/employees/:id` · `PATCH /api/employees/:id/status` | HR (GET also manager, own dept) | Employee management |
| `GET,POST /api/departments` · `PUT,DELETE /api/departments/:id` | HR (GET also manager) | Department CRUD |
| `POST /api/attendance/punch-in` · `POST /api/attendance/punch-out` | Employee | Punching (server time) |
| `GET /api/attendance/today` · `/my-history` · `/summary` | Employee | Own attendance |
| `GET /api/attendance/day?employeeId&date` | any (scoped) | Session detail for one employee-day |
| `GET /api/manager/attendance` · `/missing-punches` · `/dashboard` | Manager (missing-punches also HR) | Department monitoring |
| `GET,POST /api/manager/regularizations` | Manager, HR | Regularization history / create |
| `GET /api/hr/dashboard` · `/attendance` · `/audit-logs` | HR | Organization data |
| `POST /api/hr/payroll/generate` · `GET /api/hr/payroll` · `GET /api/hr/payroll/:id` · `POST /api/hr/payroll/:id/lock` (`{"confirm":true}`) | HR | Payroll periods and lock |
| `GET /api/reports/export?type=monthly\|department\|incomplete\|hours\|payroll-history&month&year` | any (scoped; payroll-history HR only) | CSV export |
| `GET /api/notifications` · `GET /api/health` | any / public | Bell items, health check |

## Security

- Passwords are hashed with bcrypt (cost 12). Comparing against a dummy hash when the user doesn't exist keeps response timing uniform. Login failures return one generic message.
- The session cookie `pulsehr_session` is HTTP-only, `SameSite=Lax`, and `Secure` in production. The database stores only an HMAC of the token, and sessions are revoked on logout and on deactivation.
- Every API route and page authorizes on the server (`handler({ roles })`, `requirePageUser([...])`). Services apply department scoping again from the actor's identity.
- State-changing requests with a foreign `Origin` are rejected, on top of SameSite cookies.
- Inputs are validated with Zod and control characters are stripped. Query parameters are whitelisted. Prisma parameterizes all SQL, including the raw locking queries.
- Security headers are set (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS) and `x-powered-by` is disabled.
- CSV cells are escaped and protected against formula injection.
- No secrets are committed. The seed refuses to run in production unless `SEED_ALLOW_PRODUCTION=true` is set.

## Testing

```bash
cp .env.test.example .env.test     # must point at a database whose name contains "test"
npm test
```

**53 tests in 7 files, all passing** on the last run (Vitest 3.2.7, PostgreSQL 18):

- **Unit tests:** day and month calculation, overlap detection, timezone, month-end and year-end boundaries, validation schemas, CSV escaping.
- **Integration tests** (against a real database):
  - Punching: IN/OUT, multiple sessions, duplicate IN, OUT without IN, **6 concurrent punch-ins → exactly 1 succeeds**, stale-session flagging, overnight attribution, long-session flag, inactive users and non-employees blocked, role scoping of listings.
  - Regularization: valid correction with audit trail and preserved originals, department restrictions, HR override, complete or already-regularized sessions rejected, invalid timestamps, overlaps.
  - Payroll: summary calculation, idempotent generation, lock and snapshot, punches, manager regularization and HR regularization blocked after lock, direct SQL update/delete blocked by the trigger, reopening blocked, snapshot immutability and preserved names, lock only after month end and only by HR, open sessions converted on lock, **concurrent lock vs regularization stays consistent**.
  - Authentication: valid and invalid login, inactive account, rate limiting, HR-only employee management, deactivation revokes sessions, department delete protection.

End-to-end API smoke test against any running instance (22 checks, all passing locally):

```bash
BASE_URL=http://localhost:3000 node scripts/smoke-test.mjs
```

## Deployment (Neon + Vercel)

1. **GitHub:** push this repository (no `.env` files; they are git-ignored).
2. **Neon:** create a project and database. Copy the **pooled** connection string (`…-pooler…/neondb?sslmode=require`) and the **direct** one.
3. **Migrate and seed** from your machine against Neon:
   ```bash
   DATABASE_URL="<pooled>" DIRECT_URL="<direct>" npx prisma migrate deploy
   DATABASE_URL="<pooled>" DIRECT_URL="<direct>" AUTH_SECRET="<secret>" npm run db:seed
   ```
   (PowerShell: set `$env:DATABASE_URL=…` etc. first.)
4. **Vercel:** *Add New → Project → Import* the GitHub repository. The framework preset (Next.js) is detected automatically; the build command `npm run build` runs `prisma generate`. Under **Environment Variables** add `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET` and `APP_TIMEZONE`, then deploy.
   CLI alternative: `npx vercel link`, then `npx vercel env add …`, then `npx vercel --prod`.
5. **Verify:** `BASE_URL=https://<your-app>.vercel.app node scripts/smoke-test.mjs`, then sign in as each demo role. Punch IN/OUT, regularize an incomplete day as the manager, and generate and lock last month as HR. Confirm that locked attendance can't be modified (the smoke test checks for HTTP 423).

Live URL: **not deployed yet** (see the completion report). Deployment needs the repository owner's Vercel and Neon accounts.

## Demo accounts

| Role | Email | Employee ID | Password |
|---|---|---|---|
| HR_ADMIN | hr@pulsehr.demo | HR001 | PulseHR@123 |
| MANAGER (Engineering) | manager@pulsehr.demo | MGR001 | PulseHR@123 |
| EMPLOYEE (Engineering) | employee@pulsehr.demo | EMP001 | PulseHR@123 |

Other seeded accounts (same password):
- Managers: neha.kapoor@pulsehr.demo (Sales & Marketing) and rahul.verma@pulsehr.demo (Operations).
- Employees EMP002–EMP011. EMP012 is deactivated.

The seed builds about three months of history relative to the day it runs. The month two months back is **locked**; the previous and current months are open and contain incomplete, flagged and regularized days. The demo employee is not punched in, so you can try Punch IN straight away.

## Known limitations

- **No leave, holiday or shift calendar.** Absences are not computed, and "Absent today" means "no punch today".
- **Regularization corrects existing sessions only.** A manager can't create a session for a day with no punch at all, and there is no employee-initiated correction request or approval step.
- **Only the EMPLOYEE role records attendance.** Each manager manages exactly one department.
- **Day-level aggregation runs in application memory.** This is fine for hundreds of employees; a large organization would need SQL-side aggregation or materialized summaries.
- **Notifications are in-app only** (the bell), with no email.
- **Login rate limiting is per identifier.** Repeated wrong passwords lock a demo account for 15 minutes.
- **UI checks were server-side only during development.** Every page was rendered for each role and checked server-side, but the browser automation could not reach the local server, so no visual pass was done in a real browser. Please review the UI on desktop and mobile.

## Documentation

| File | Content |
|---|---|
| [`docs/Database_Schema_Explanation.pdf`](docs/Database_Schema_Explanation.pdf) | Tables, fields, keys, relationships, indexes, constraints, triggers, lock design, ER diagram |
| [`docs/PulseHR_SRS.pdf`](docs/PulseHR_SRS.pdf) | 2-page software requirements specification |
| [`docs/Local_Setup_Guide.pdf`](docs/Local_Setup_Guide.pdf) | Step-by-step local setup and troubleshooting |
| [`docs/AI_Tools_Usage.md`](docs/AI_Tools_Usage.md) | How AI tools were used and what was verified |
| [`docs/er-diagram.mmd`](docs/er-diagram.mmd), [`docs/ER_Diagram.svg`](docs/ER_Diagram.svg) | ER diagram source and rendering |
| [`database.sql`](database.sql) | Full schema SQL (concatenated migrations) |

The PDFs are generated from `docs/src/*.html` with headless Chrome, for example `chrome --headless=new --print-to-pdf=docs/PulseHR_SRS.pdf docs/src/srs.html`.
