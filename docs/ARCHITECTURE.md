# Architecture

A short tour of how the School Management System is put together.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, React Router 7, Lucide icons, hand-written CSS with variables (`src/styles/`) |
| Backend | Node.js (ES modules), Express 5, Zod validation |
| Database | PostgreSQL + Prisma ORM (37 models, 2 migrations) |
| Auth | Server-side sessions: random token in an `HttpOnly` cookie, SHA-256 hash stored in `sessions` |
| Security | Helmet, CORS allow-list, rate limiting, CSRF client header, bcrypt (12 rounds), audit log |
| Logging | pino / pino-http (JSON logs to stdout) |
| Email | nodemailer (optional SMTP; falls back to logging the reset link in development) |
| Tests | `node:test` + supertest against a real PostgreSQL test database |

## Directory layout

```
christ-academy-school/
├── index.html                 Vite HTML shell
├── vite.config.js             Dev server + /api proxy
├── src/                       React frontend
│   ├── config/school.js       School branding (name, address, contacts, motto…)
│   ├── data/site.js           Public website copy (programmes, FAQs, etc.)
│   ├── lib/                   api.js (fetch wrapper), format.js, hooks.js
│   ├── auth/                  AuthContext (session state, login/logout)
│   ├── components/
│   │   ├── site/              Public website (header, footer, sections, forms)
│   │   ├── portals/           PortalShell, PortalLogin, shared controls
│   │   │   ├── ParentDashboard.jsx
│   │   │   ├── TeacherDashboard.jsx
│   │   │   ├── AdminDashboard.jsx
│   │   │   └── admin/         16 admin sections (students, people, finance…)
│   │   └── ui/                ErrorBoundary and shared UI
│   └── styles/                globals.css, site.css, portal.css
├── server/
│   ├── prisma/
│   │   ├── schema.prisma      Database schema
│   │   ├── migrations/        SQL migrations (init, user_names)
│   │   └── seed.js            Roles, permissions, grading system, admin, demo data
│   ├── src/
│   │   ├── index.js           Entry point: connect DB, ensure sequences, listen
│   │   ├── app.js             Express app factory (API + SPA hosting + errors)
│   │   ├── config.js          Environment configuration + production checks
│   │   ├── lib/               auth, crypto, validation, permissions, grading,
│   │   │                      audit, mailer, notifications, pagination, csv, sequences
│   │   ├── middleware/        security.js (rate limits, CSRF header, CORS)
│   │   ├── routes/            auth, public, notifications, parent, teacher, admin/*
│   │   └── services/          summaries, teacher scoping, importer
│   └── tests/                 setup-test-db.js, api.test.js
├── scripts/                   backup-db.sh, restore-db.sh
├── docs/                      DEPLOYMENT.md, ARCHITECTURE.md
├── Dockerfile, docker-compose.yml
└── .env.example, .env.test.example
```

## Request lifecycle

1. Static files and the SPA fallback are served by Express from `dist/` in
   production; during development Vite serves the frontend and proxies `/api`
   to the Express port.
2. Every `/api` request passes Helmet, CORS, JSON parsing, then
   `requireClientHeader` (non-GET requests need `X-Requested-With: cais-web`)
   and a general rate limiter.
3. `requireAuth` loads the session by hashing the cookie token, checks
   expiry/revocation and that the user is still active, and attaches
   `req.user` + `req.permissions` (the role's permission set).
4. Routers apply `requireRole("ADMIN" | "TEACHER" | "PARENT")` and
   `requirePermission("…")`, then validate the payload with Zod.
5. Handlers enforce **row-level** access (a parent can only load students
   linked in `parent_students`; a teacher only classes where they are the
   class teacher or teach a subject).
6. Errors are normalised by one handler: `{ message, code, fields? }` with
   appropriate status codes (400/401/403/404/409/413/422/423/429/500/503).

## Data model

Defined in [`server/prisma/schema.prisma`](../server/prisma/schema.prisma).

- **Identity & access:** `User`, `Role`, `Permission`, `RolePermission`,
  `Session`, `PasswordResetToken`.
- **People:** `Student`, `Teacher`, `Parent`, `ParentStudent` (many-to-many
  guardian links with relationship and primary flag).
- **Academics:** `AcademicSession`, `Term`, `Subject`, `SchoolClass`,
  `ClassSubject` (class ↔ subject ↔ teacher), `Enrollment` (student ↔ class ↔
  session with status), `TimetableEntry`.
- **Attendance:** `Attendance` — unique per `(student, date)`; statuses
  `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`.
- **Results:** `GradingSystem` + `GradeBand`, `Assessment` (unique per class +
  subject + term, with `caMax`/`examMax`), `Result` (unique per assessment +
  student) with `caScore`, `examScore`, `total`, `grade`, `remark`,
  `teacherRemark`, `status`, `reviewNote`, timestamps.
- **Work:** `Assignment`, `AssignmentSubmission`.
- **Finance:** `FeeStructure` (unique per term + class) → `FeeItem`;
  `Invoice` (one per student per structure); `Payment` (linked to invoice)
  → `Receipt` (unique receipt number, linked to payment, student, issuer).
- **Communication:** `Announcement` (audience ALL/TEACHERS/PARENTS, DRAFT/
  PUBLISHED), `Event`, `Notification`, `Enquiry`, `ContactMessage`.
- **Operations:** `AuditLog`, `ImportBatch`.

Constraints and indexes: unique admission/staff/invoice/payment/receipt
numbers, unique emails, foreign keys with appropriate `onDelete` rules, indexes
on foreign keys and common filters (date, status, class, session). Money is
stored as `Decimal(12, 2)`; dates that represent a calendar day are stored as
`@db.Date` at UTC midnight.

Reference numbers (`ADM-2026-00001`, `STF-…`, `INV-…`, `PAY-…`, `RCT-…`,
`CAIS-ENQ-…`, `CAIS-MSG-…`) come from PostgreSQL sequences (`ensureSequences()`
at startup, incremented atomically by `nextReference()`), so concurrent
requests cannot produce duplicates.

## Role and permission model

- `server/src/lib/permissions.js` defines a 46-key permission catalogue
  (e.g. `students.read`, `students.write`, `results.review`, `fees.write`,
  `payments.reverse`, `imports.run`, `audit.read`, `portal.admin`,
  `portal.teacher`, `portal.parent`) and the grant set for each of the three
  roles: `ADMIN`, `TEACHER`, `PARENT`.
- Roles and permissions are seeded into `roles`, `permissions`,
  `role_permissions`; the session payload carries the user's permission keys so
  the frontend hides sections the user cannot use, while the API enforces the
  same keys on every endpoint.
- To change what a role can do, edit `ROLE_DEFINITIONS` in
  `server/src/lib/permissions.js` and run `npm run db:seed` (the seed replaces
  role grants with the catalogue).

## Key workflows

### Results: DRAFT → SUBMITTED → APPROVED → PUBLISHED

1. A teacher assigned to a class + subject opens Results Management, enters CA
   and exam scores (limited to the active grading system's maxima), and saves.
   Totals, grades and remarks are calculated server-side (`lib/grading.js`) and
   stored as `DRAFT`.
2. The teacher submits the assessment for approval; results become `SUBMITTED`
   and locked for the teacher.
3. An administrator reviews the board (entries, average, pass rate) and either
   **returns** it with a note (`RETURNED` → editable by the teacher again) or
   **approves** it (`APPROVED`).
4. The administrator **publishes** approved results (`PUBLISHED`). Only then
   do they appear in the Parent Portal and report card, and parents receive a
   notification. Publishing before approval, or publishing twice, is rejected
   with a clear message.
5. Administrators can correct an individual mark on an assessment they own the
   review for; changes are audited.

### Attendance

- The teacher's register lists the current class roster for a date (defaults
  to today; future dates are rejected). Saving creates records; saving the same
  date again updates them.
- Attendance rate = `(present + late) / recorded days`.
- Parents see only their child's records, monthly summaries and history.
  Administrators see school-wide statistics, per-class reports and trends.

### Fees

- A fee structure has a title, term, class, due date and line items. Creating
  it generates one invoice per actively enrolled student in that class for the
  session.
- Payments are recorded by administrators against an invoice (method, date,
  reference, notes). Each payment issues a numbered receipt. Overpayment,
  payment on a paid invoice and future payment dates are rejected.
- Invoice status (`UNPAID`/`PARTIAL`/`PAID`) is derived from completed
  payments. A mistaken payment can be **reversed** with a reason (permission
  `payments.reverse`); the invoice balance and status update and the receipt
  remains on record, marked reversed.
- Parents view fee breakdowns, payments and printable receipts for their own
  children.

### Announcements & events

- Announcements are saved as drafts or published immediately, with an audience
  of `ALL`, `TEACHERS` or `PARENTS`. Publishing/unpublishing changes
  visibility at once. Parents and teachers only receive announcements for
  their audience; drafts never reach them. Published announcements notify the
  audience in the portal notification bell.

### CSV imports

- Supported types: `students`, `teachers`, `parents`, `classes`, `attendance`,
  `results`, `payments`, each with a downloadable template.
- Steps: download template → paste or upload CSV → **dry run** → review the
  report → **commit**.
- Validation is per row. Valid rows are created (each in its own transaction
  for real imports) and every invalid or duplicate row is listed with its row
  number and reason — nothing is silently dropped.
- A dry run executes inside one transaction that is always rolled back, so the
  report reflects real database checks (duplicates, missing classes, subject
  codes, capacities) without saving anything.
- New teacher/parent accounts get temporary passwords returned once in the
  import report; import history stores the report **without** those passwords.
- Every import is recorded in `import_batches` and the audit log.

## Frontend structure

- **Public site** (`src/components/site/`): the original school website,
  rebrandable through `src/config/school.js`, `src/data/site.js` and CSS
  variables. Enquiry and contact forms post to `/api/public/*` and show a
  reference number stored in the database.
- **Portals:** `/portal/login` (parents), `/teacher/login`, `/admin/login`,
  plus `/forgot-password` and `/reset-password`. `AuthProvider` loads the
  session from `/api/auth/me` on start; `ProtectedRoute` guards each portal by
  role and redirects to the matching login.
- **API client** (`src/lib/api.js`) sends `credentials: "include"` and the
  `X-Requested-With` header, parses `{message, code, fields}` errors and throws
  a typed `ApiError`; forms display field errors and toasts; lists share
  `usePagedList` (search, filters, pagination) and `PortalControls`
  (dialogs, confirmations, pagination, empty/loading/error states).
- **No database in the browser:** `localStorage` is not used for application
  data; everything is read from and written to the API.
- A top-level `ErrorBoundary` shows a recovery panel if a render error occurs.

## Tests

`server/tests/api.test.js` (20 tests) starts the real Express app against a
dedicated PostgreSQL test database and covers the 13 required flows plus
account lockout, password reset, session revocation, audit logging, CSV import
dry-run/commit/duplicates and permission isolation. Run `npm test` — see the
README for setup and safety notes.
