# Christ Academy International School — School Management System

A complete, production-ready school platform that keeps the original Christ
Academy International School website design and adds a real backend: a
PostgreSQL database, secure session authentication, role-based access control
and three working portals for **administrators**, **teachers** and
**parents/guardians**.

- **Frontend:** React 19, Vite 8, React Router 7, hand-written CSS (existing navy/white/gold design preserved)
- **Backend:** Node.js + Express 5, Zod validation, REST API
- **Database:** PostgreSQL + Prisma ORM (37 models, migrations, seed)
- **Auth:** server-side sessions in an `HttpOnly` cookie, bcrypt hashes, password reset, lockout, RBAC (46 permissions)

Everything in the portals reads from and writes to the database — there is no
fake data, no browser `localStorage` database and no button that does nothing.

---

## Contents

- [Features](#features)
- [Quick start (local development)](#quick-start-local-development)
- [Demo accounts](#demo-accounts)
- [Production build and deployment](#production-build-and-deployment)
- [Environment variables](#environment-variables)
- [Available scripts](#available-scripts)
- [Automated tests](#automated-tests)
- [CSV data imports](#csv-data-imports)
- [Rebranding for another school](#rebranding-for-another-school)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Notes and known limitations](#notes-and-known-limitations)

---

## Features

### Public website (original design preserved)

- Home, About, Academics, Admissions, Student Life, News (with article pages),
  Contact and 404 pages.
- **Enquiry** and **contact forms** submit to the API and are stored in the
  database with a reference number; the school office reads them in
  **Admin → Inbox**.

### Parent portal — `/portal/login`

| Section | What parents can do |
| --- | --- |
| Overview | Children's attendance, academic summary, outstanding fees, recent assignments, announcements and upcoming events |
| My Children | All children linked to one account, profiles, admission numbers, class, class teacher, guardians |
| Attendance | Daily records, monthly summaries and history for each child |
| Academic Results | Published subject results with CA, exam, total, grade, teacher remark, average, printable termly report card |
| School Fees | Fee breakdown, amount paid, outstanding balance, payment history and printable receipts |
| Assignments | Subject, teacher, deadline and submission status |
| Announcements / Calendar | Parent-audience announcements, notices and upcoming events |

Parents only ever receive records for children linked to their own account.

### Teacher portal — `/teacher/login`

| Section | What teachers can do |
| --- | --- |
| Overview | Assigned classes, today's timetable, student statistics, open assignments, submissions to grade, announcements |
| My Classes | Assigned classes and subjects, student lists, student profiles |
| Student Lists | Search and open profiles of students in assigned classes |
| Attendance | Take the daily register (present / absent / late / excused), edit it, view monthly report |
| Results Management | Enter CA and exam scores for assigned class + subject + term, automatic totals/grades/remarks, save drafts, submit for approval, edit while draft or returned |
| Assignments | Create, update, publish and delete assignments; monitor and grade submissions |
| My Timetable | Weekly teaching timetable |
| Announcements / Calendar | Teacher-audience announcements and academic calendar |

Teachers can only open classes and subjects they are assigned to (class
teacher or subject teacher).

### Administration portal — `/admin/login`

| Section | What administrators can do |
| --- | --- |
| Overview | Real-time totals (students, teachers, parents, classes), attendance statistics, fee collection summary and trend, recent activity |
| Students | Register students with automatic admission numbers, edit profiles, place in classes, manage enrolment status, search/filter/paginate, delete with confirmation |
| Teachers | Register teachers with optional portal accounts, assign subjects/classes, edit profiles, activate/deactivate accounts |
| Parents | Register parents, link/unlink children (multiple children per account), manage contacts and accounts |
| Classes | Create/edit classes, assign class teachers, assign subjects and subject teachers, view student lists |
| Academics | Academic sessions, terms, subjects, grading systems (CA/exam maxima and grade bands), assessments |
| Results Review | Queue of submitted results; review board with averages/pass rate; approve, return with a note, publish |
| Attendance | School-wide attendance statistics, class registers, monthly class reports and trends |
| Fee Management | Fee structures with line items per class and term (invoices generated for enrolled students), invoices, balances, status filters |
| Payments | Record payments, issue receipts, print receipts, reverse payments with a reason, payment history |
| Announcements / Calendar & Events | Create drafts, publish/unpublish announcements by audience (all, teachers, parents); manage school events |
| Inbox | Public enquiries and contact messages with status handling |
| Timetable | Manage the weekly timetable for classes, subjects and teachers |
| System | Create user accounts, assign roles, reset passwords, deactivate/reactivate accounts, unlock locked accounts, view roles and permissions, read the activity (audit) log |
| Import Data | CSV import wizard (dry run, validation report, commit) and import history |

### Automated checks and security

- Session authentication with `HttpOnly`, `SameSite=Lax` cookies (`Secure` in production); only the SHA-256 hash of each session token is stored.
- Passwords hashed with bcrypt (12 rounds); forced password change for new accounts; password reset by emailed single-use token (60 minutes).
- Account lockout after 5 failed sign-ins for 15 minutes, plus rate limits on sign-in, password reset and public forms.
- CSRF hardening (`X-Requested-With` header + `SameSite` cookie), Helmet security headers with CSP, HSTS in production, closed CORS by default.
- Zod validation on every endpoint; Prisma parameterised queries; row-level access rules; audit logging of administrative actions.
- New-account temporary passwords and reset tokens are returned once and never stored in plain text or written to logs/history.

---

## Quick start (local development)

### Requirements

- **Node.js 24 LTS** (minimum 22.9)
- **PostgreSQL 15+** running locally (or any PostgreSQL connection string)

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Create the database (example with a local PostgreSQL superuser)
createdb cais
#    …or with psql:
#    CREATE USER cais WITH PASSWORD 'your-password';
#    CREATE DATABASE cais OWNER cais;

# 3. Configure the environment
cp .env.example .env
#    Edit .env — at least DATABASE_URL and SEED_ADMIN_PASSWORD
#    (wrap passwords containing # in double quotes, e.g. "Admin#2026")

# 4. Create the tables and seed roles, permissions, grading system and the admin
npx prisma migrate deploy
npm run db:seed

# 5. Start the API (port 4000) and the Vite dev server (port 5173)
npm run dev
```

Open **http://localhost:5173**. Portal entry points:

- Parent portal: `http://localhost:5173/portal/login`
- Teacher portal: `http://localhost:5173/teacher/login`
- Admin portal: `http://localhost:5173/admin/login`

To start with sample data (classes, teachers, parents, students, attendance,
timetable, assignments, fees, results, announcements), set
`SEED_DEMO_DATA=true` in `.env` before running `npm run db:seed` (or reset the
database with `npm run db:reset`, which re-runs the seed).

Useful commands while developing:

```bash
npx prisma studio        # browse the database
npm run db:migrate       # create a migration after editing server/prisma/schema.prisma
npm run db:reset         # drop, migrate and re-seed the development database (destructive)
```

---

## Demo accounts

Created only when `SEED_DEMO_DATA=true`. Do not use demo accounts or passwords
in production.

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@school.test` (or `SEED_ADMIN_EMAIL`) | `SEED_ADMIN_PASSWORD` from `.env` |
| Teachers | `teacher1@school.test` … `teacher4@school.test` | `Teacher#2026` |
| Parents | `parent1@school.test` … `parent3@school.test` | `Parent#2026` |

Accounts created through the admin portal or CSV import receive a one-time
temporary password and are asked to choose a new password at first sign-in.

---

## Production build and deployment

```bash
npm ci
npx prisma migrate deploy   # apply migrations
npm run build               # prisma generate && vite build → dist/
npm run db:seed             # once: roles, permissions, grading system, administrator
NODE_ENV=production npm start
```

In production the Express server serves both the API (`/api/*`) and the built
React app (`dist/`) on `PORT` (default `4000`), with SPA history fallback,
security headers and HSTS. It refuses to start in production unless
`DATABASE_URL` is set, `COOKIE_SECURE=true` and `CORS_ORIGINS` does not contain
`*`.

- **Docker Compose (quickest):** `cp .env.example .env`, set the values, then
  `docker compose up -d --build` → app on `http://localhost:8080`.
- **VPS / Node host:** Node 24 + PostgreSQL + Nginx + Certbot with a systemd
  service — step-by-step in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
- **Managed platforms** (Render, Railway, Fly.io, etc.): build
  `npm ci && npm run build`, start
  `npx prisma migrate deploy && node server/src/index.js`, health check
  `/api/health`.

Full deployment guidance — env reference, HTTPS, migrations, backups/restore,
logging, SMTP, security checklist and verification steps — is in
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

**Backups:** `npm run backup` (`scripts/backup-db.sh`) writes a compressed
`pg_dump` file to `backups/` and keeps the newest 14;
`scripts/restore-db.sh <file>` restores one (with confirmation). A cron example
and Docker equivalents are in the deployment guide.

---

## Environment variables

Copy [`.env.example`](.env.example) to `.env`. The most important variables:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development` or `production` |
| `PORT` | API/app port (default `4000`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `APP_URL` | Public address used in password-reset links (e.g. `https://portal.yourschool.org`) |
| `COOKIE_SECURE` | `true` when served over HTTPS (required in production) |
| `TRUST_PROXY` | Number of reverse proxies in front of the app (default `1`) |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_FIRST_NAME`, `SEED_ADMIN_LAST_NAME` | First administrator created by the seed |
| `SEED_DEMO_DATA` | `true` to add sample data; `false` for production |
| `EXPOSE_RESET_LINK` | Development-only helper that returns the reset link when SMTP is not configured; ignored in production |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Email delivery for password-reset links |
| `CORS_ORIGINS` | Extra allowed origins if frontend and API are on different origins; leave empty otherwise |
| `LOG_LEVEL` | `info` (default), `warn`, `error`, `silent` … |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `APP_PORT` | Used only by `docker-compose.yml` |

Never commit `.env`. Passwords that contain `#` must be quoted.

---

## Available scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | API with file watching + Vite dev server together |
| `npm run dev:server` / `npm run dev:client` | Run just the API / just Vite |
| `npm run build` | Generate the Prisma client and build the production frontend into `dist/` |
| `npm start` | Start the production server (serves API + `dist/`) |
| `npm run preview` | Preview the built frontend with Vite (development only) |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:migrate` | Create/apply a development migration |
| `npm run db:deploy` | Apply committed migrations (`prisma migrate deploy`) |
| `npm run db:seed` | Seed roles, permissions, grading system, administrator (and demo data if enabled) |
| `npm run db:reset` | Drop, re-migrate and re-seed the development database (**destructive**) |
| `npm run backup` | Back up the database with `scripts/backup-db.sh` |
| `npm test` | Reset the dedicated **test** database and run the API test suite |
| `npm run test:prepare` / `npm run test:api` | Reset/seed the test database / run tests without resetting |

---

## Automated tests

The suite uses Node's built-in test runner with `supertest` against a **real
PostgreSQL database** (no mocks).

```bash
cp .env.test.example .env.test
# Edit DATABASE_URL in .env.test to point at a dedicated EMPTY database whose
# name contains "test" (for example cais_test). Quote passwords containing #.
npm test
```

`npm test` first runs `server/tests/setup-test-db.js`, which **drops and
recreates everything** in the `.env.test` database, applies migrations and seeds
the admin/roles/grading system. It refuses to run unless `NODE_ENV=test` and
the database name looks like a test database — never point `.env.test` at
development or production data.

The 20 tests in `server/tests/api.test.js` cover:

1. Administrator sign-in, session cookie flags, admin dashboard data
2. Academic setup (session, term, subjects, classes) and student registration
3. Teacher account creation, temporary password, forced password change, subject assignment
4. Parent account creation (including one parent with two children), temporary passwords
5. Parent sign-in and viewing only their own child's information
6. Teacher sign-in and access limited to assigned classes
7. Attendance: future dates rejected, register saved, edited and reported, parent view
8. Results: score validation, drafts with automatic grades, submit for approval, lock
9. Admin review: publish blocked before approval, approve, publish, duplicate publish blocked
10. Parents view published results only after publishing; other parents' children hidden
11. Fee structure → invoices → partial payment → full payment → receipts → reversal → balances
12. Announcements: drafts, audience targeting (parents vs teachers), publish/unpublish, events
13. Permission isolation across all three roles and unassigned classes/children
14. Deactivating/reactivating an account (session revoked, login blocked)
15. Lockout after 5 failed sign-ins and full password-reset flow
16. Audit log contains key actions and no passwords or hashes
17. CSV import: templates, missing columns, dry run (no writes), commit, duplicate rows reported, temporary passwords never stored in history
18. Logout revokes the session; changing a password signs out other sessions

Last result in the development environment: **20 tests, 20 passed**.

Excel files are not required: save them as CSV (see below).

---

## CSV data imports

**Admin → Import Data** (permission `imports.run`) supports:

| Type | Creates |
| --- | --- |
| `students` | Student records, optionally placed in a class by `className` |
| `teachers` | Teacher profiles; rows with an email also get a Teacher Portal account |
| `parents` | Parent profiles linked to students by admission numbers, with Parent Portal accounts |
| `classes` | Classes, optional class teacher (staff number) and subjects (codes) |
| `attendance` | Daily attendance by admission number and date |
| `results` | CA and exam scores as draft results for administrator review |
| `payments` | Payments against existing invoices (receipts generated) |

Workflow:

1. Download the CSV template for the type.
2. Paste the CSV rows into the box or attach a `.csv` file (UTF-8, up to 2 MB / 2,000 rows).
3. **Dry run** — validates every row against the database inside a transaction that is rolled back, so nothing is saved. The report lists how many rows are ready and every error with its row number and reason (invalid values, unknown class/subject, duplicate admission number, capacity, etc.).
4. **Import** — valid rows are created; invalid and duplicate rows are reported, never silently skipped.
5. Review the result and the **import history** (each import is stored with its report; temporary passwords are shown once and never stored).

Excel files must first be saved as **CSV UTF-8**; an `.xlsx` file is rejected
with a clear message.

---

## Rebranding for another school

| What to change | Where |
| --- | --- |
| School name, short name, crest initials, address, phone/email, motto, footer, copyright | `src/config/school.js` |
| Public page copy (home, about, academics, admissions, student life, news, contact) | `src/data/site.js` |
| Colours (navy, gold, neutrals) | CSS variables at the top of `src/styles/globals.css` |
| Browser title and meta description | `index.html` |
| Images/logo files | `public/` |
| Email sender | `MAIL_FROM` environment variable |
| Seed administrator name | `SEED_ADMIN_FIRST_NAME`, `SEED_ADMIN_LAST_NAME` |

Rebuild (`npm run build`) after changes. No database changes are needed.

---

## Project structure

```
christ-academy-school/
├── src/                      React frontend (public site + three portals)
│   ├── config/school.js      Branding configuration
│   ├── data/site.js          Public website content
│   ├── auth/                 Auth context and protected routes
│   ├── lib/                  API client, formatting helpers, hooks
│   ├── components/site/      Public website components and forms
│   ├── components/portals/   Portal shell, login, parent/teacher dashboards
│   │   └── admin/            Admin portal sections
│   └── styles/               globals.css, site.css, portal.css
├── server/
│   ├── prisma/               schema.prisma, migrations/, seed.js
│   ├── src/                  Express app, routes, middleware, lib, services
│   └── tests/                setup-test-db.js, api.test.js
├── scripts/                  backup-db.sh, restore-db.sh
├── docs/                     DEPLOYMENT.md, ARCHITECTURE.md
├── Dockerfile, docker-compose.yml, .dockerignore
├── .env.example, .env.test.example
└── package.json
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the data model, auth
design, permission catalogue, result/fee/import workflows and request
lifecycle.

---

## Documentation

- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — deployment options (Docker Compose, VPS with Nginx + HTTPS, managed platforms), environment reference, migrations, backups and restore, logging, SMTP, security checklist, rebranding, post-deployment verification, troubleshooting.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — stack, directory layout, database schema, auth/RBAC, workflows, tests.
- [`server/prisma/schema.prisma`](server/prisma/schema.prisma) — the database schema (tables, relations, indexes, enums).
- [`.env.example`](.env.example) and [`.env.test.example`](.env.test.example) — environment templates.

---

## Notes and known limitations

These are the boundaries of what is implemented, stated plainly:

- **Email delivery** needs SMTP credentials. With `SMTP_HOST` set, password-reset
  links are emailed. Without it, the link is written to the server log (and, in
  non-production with `EXPOSE_RESET_LINK=true`, returned to the page so the
  flow can be tested without an email server). In production the reset link is
  never returned by the API. An administrator can always issue a new temporary
  password in **Admin → System → Users**.
- **Online payments** are not integrated with a payment gateway. The school
  office records cash, transfer, POS, cheque or online payments against
  invoices in **Admin → Payments**, and the system issues numbered receipts;
  payments can also be imported from CSV. Parents see balances, payment history
  and receipts.
- **Roles and permissions:** the three roles and the 46-permission catalogue
  are defined in `server/src/lib/permissions.js` and seeded into the database.
  The admin portal shows the catalogue per role (read-only) and lets admins
  create accounts, assign roles, deactivate/unlock accounts and reset
  passwords. Changing which permissions a role has is done by editing the
  catalogue and re-running `npm run db:seed` — there is no in-browser
  permission-matrix editor.
- **Examinations:** there is no separate exam-scheduling module. An assessment
  (class + subject + term) is created automatically when a teacher first saves
  scores for it, and administrators monitor assessments under Academics and
  Results Review.
- **File uploads:** only CSV imports are accepted; photos/documents are not
  uploaded (no file storage is required — all records live in PostgreSQL).
- **Notifications** are delivered in the portal (bell menu) for announcements,
  invoices, payments and results. Push or SMS notifications are not sent.
- **Excel:** `.xlsx` is not parsed directly; save as CSV and use the templates.
- **Docker:** the `Dockerfile` and `docker-compose.yml` follow the tested
  commands, but Docker was not available in the development sandbox, so the
  container build itself has not been executed here. Run
  `docker compose up --build` once on your host before relying on it.
- **HTTPS:** TLS is terminated by your reverse proxy or platform (Nginx +
  Certbot instructions are included); the app is HTTPS-ready through
  `COOKIE_SECURE`, `TRUST_PROXY`, HSTS and `APP_URL`, but certificates are not
  provisioned by the app itself.
