# Deployment Guide

This guide covers running the School Management System in production. The
application is a single Node.js service: the Express API also serves the built
React frontend, so you deploy one process and one PostgreSQL database.

- [1. What you need](#1-what-you-need)
- [2. Environment variables](#2-environment-variables)
- [3. Option A — Docker Compose (quickest)](#3-option-a--docker-compose-quickest)
- [4. Option B — VPS / Node host with Nginx and HTTPS](#4-option-b--vps--node-host-with-nginx-and-https)
- [5. Option C — Managed app platform](#5-option-c--managed-app-platform)
- [6. Database migrations](#6-database-migrations)
- [7. Backups and restore](#7-backups-and-restore)
- [8. Logging and monitoring](#8-logging-and-monitoring)
- [9. Email (SMTP) and password resets](#9-email-smtp-and-password-resets)
- [10. HTTPS and security checklist](#10-https-and-security-checklist)
- [11. Rebranding for another school](#11-rebranding-for-another-school)
- [12. Post-deployment verification](#12-post-deployment-verification)
- [13. Troubleshooting](#13-troubleshooting)

---

## 1. What you need

- **Node.js 24 LTS** (minimum 22.9, because the start scripts use `--env-file-if-exists`).
- **PostgreSQL 15+** (developed and tested on PostgreSQL 17).
- A domain name and HTTPS termination (Nginx, Caddy, a cloud load balancer or
  your hosting provider's automatic TLS).
- Outbound SMTP access if you want password-reset emails (optional — see section 9).

The Express server listens on `PORT` (default `4000`). In production it serves:

| Path | Content |
| --- | --- |
| `/api/*` | REST API (JSON) |
| `/api/health` | Health check for load balancers and uptime monitors |
| everything else | The built React single-page app (`dist/`), with history fallback |

The browser only needs to reach this one port. The database is never exposed
to the internet.

---

## 2. Environment variables

All settings are environment variables; see [`.env.example`](../.env.example).
Never commit a real `.env` file.

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes (prod) | `production` in production. Enables secure cookies, HSTS and the SPA build check. |
| `PORT` | No | Port the server listens on (default `4000`). |
| `DATABASE_URL` | Yes | PostgreSQL connection string, e.g. `postgresql://user:pass@host:5432/cais?schema=public`. Managed providers may need `?sslmode=require`. |
| `APP_URL` | Yes | Public HTTPS address of the app, e.g. `https://portal.yourschool.org`. Used in password-reset links. No trailing slash. |
| `COOKIE_SECURE` | Yes (prod) | Must be `true` in production. The server refuses to start in production if it is not. |
| `TRUST_PROXY` | No | Number of proxies in front of the app (default `1`; set `0` if the Node server is exposed directly). |
| `CORS_ORIGINS` | No | Comma-separated extra origins allowed to call the API. Leave empty when the frontend and API share one origin. |
| `SESSION_COOKIE_NAME` | No | Default `cais_session`. |
| `SESSION_TTL_HOURS` | No | Session lifetime without "remember me" (default `8`). |
| `SESSION_REMEMBER_DAYS` | No | Session lifetime with "remember me" (default `30`). |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Yes (seed) | First administrator created by `npm run db:seed`. Use a strong unique password. |
| `SEED_ADMIN_FIRST_NAME` / `SEED_ADMIN_LAST_NAME` | No | Administrator name (defaults `School Administrator`). |
| `SEED_DEMO_DATA` | No | `true` adds sample classes, staff, families, fees and results. **Keep `false` in production** unless you are evaluating the system. |
| `EXPOSE_RESET_LINK` | No | Development convenience only. Ignored when `NODE_ENV=production`. Never enable in production. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | No | Email delivery for password-reset links. See section 9. |
| `LOG_LEVEL` | No | `fatal`/`error`/`warn`/`info`/`debug`/`silent` (default `info`). |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `APP_PORT` | Compose only | Used by `docker-compose.yml` to create the database container and the published port. |

> **Passwords containing `#`:** wrap the value in double quotes, e.g.
> `SEED_ADMIN_PASSWORD="Admin#2026"`. Without quotes, Node's env-file parser
> and many shells treat `#` as the start of a comment.

---

## 3. Option A — Docker Compose (quickest)

Files: [`Dockerfile`](../Dockerfile), [`docker-compose.yml`](../docker-compose.yml).

```bash
cp .env.example .env
# Edit .env:
#   POSTGRES_PASSWORD=<strong database password>
#   SEED_ADMIN_PASSWORD=<strong admin password>
#   APP_URL=http://localhost:8080        (or your HTTPS URL)
#   COOKIE_SECURE=false                  (true once you serve over HTTPS)
#   SEED_DEMO_DATA=false

docker compose up -d --build
docker compose logs -f app
```

On start the `app` container:

1. waits for PostgreSQL to be healthy,
2. runs `npx prisma migrate deploy` (creates/updates all tables),
3. runs the idempotent seed (roles, 46 permissions, grading system, first
   administrator — existing records are not duplicated),
4. starts the Express server on container port `4000`, published on
   `APP_PORT` (default `8080`).

Open `http://localhost:8080/admin/login` and sign in with the seeded
administrator.

To put this behind HTTPS in production, place Nginx, Caddy, Traefik or a cloud
load balancer in front of `APP_PORT`, set `APP_URL=https://...`,
`COOKIE_SECURE=true`, then `docker compose up -d` again.

> The Docker build was validated by review on this machine; Docker itself was
> not available in the development sandbox, so run `docker compose up --build`
> once on your host before going live.

---

## 4. Option B — VPS / Node host with Nginx and HTTPS

Tested target: Ubuntu 24.04, Node.js 24, PostgreSQL 17, Nginx, Certbot.

### 4.1 Install prerequisites

```bash
# Node.js 24 LTS (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs

# PostgreSQL
sudo apt-get install -y postgresql postgresql-contrib nginx certbot python3-certbot-nginx
```

### 4.2 Create the database and user

```bash
sudo -u postgres psql <<'SQL'
CREATE USER cais WITH ENCRYPTED PASSWORD 'replace-with-a-strong-password';
CREATE DATABASE cais OWNER cais;
SQL
```

### 4.3 Deploy the application

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin cais
sudo mkdir -p /opt/cais && sudo chown cais:cais /opt/cais
# Copy the project (without node_modules, dist or .env) into /opt/cais, then:
cd /opt/cais
sudo -u cais npm ci
```

Create `/opt/cais/.env` (owner `cais`, mode `600`):

```dotenv
NODE_ENV=production
PORT=4000
DATABASE_URL=postgresql://cais:replace-with-a-strong-password@127.0.0.1:5432/cais?schema=public
APP_URL=https://portal.yourschool.example
COOKIE_SECURE=true
TRUST_PROXY=1
SEED_ADMIN_EMAIL=admin@yourschool.example
SEED_ADMIN_PASSWORD="replace-with-a-strong-admin-password"
SEED_ADMIN_FIRST_NAME=School
SEED_ADMIN_LAST_NAME=Administrator
SEED_DEMO_DATA=false
LOG_LEVEL=info
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
MAIL_FROM="Your School <no-reply@yourschool.example>"
```

Build, migrate and seed once:

```bash
sudo -u cais npx prisma migrate deploy
sudo -u cais npm run build          # prisma generate && vite build
sudo -u cais npm run db:seed        # roles, permissions, grading system, administrator
```

### 4.4 Run as a systemd service

`/etc/systemd/system/cais.service`:

```ini
[Unit]
Description=School Management System
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=cais
Group=cais
WorkingDirectory=/opt/cais
ExecStart=/usr/bin/node --env-file-if-exists=.env server/src/index.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production
# Hardening
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cais
sudo systemctl status cais
curl -fsS http://127.0.0.1:4000/api/health
```

Updating later: copy the new code, then

```bash
sudo -u cais npm ci
sudo -u cais npx prisma migrate deploy
sudo -u cais npm run build
sudo systemctl restart cais
```

### 4.5 Nginx reverse proxy and HTTPS

`/etc/nginx/sites-available/cais`:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name portal.yourschool.example;

    client_max_body_size 3m;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/cais /etc/nginx/sites-enabled/cais
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d portal.yourschool.example   # obtains TLS and redirects HTTP → HTTPS
```

The application sends HSTS, a strict Content-Security-Policy and other
security headers via Helmet once `NODE_ENV=production`. `COOKIE_SECURE=true`
makes the session cookie HTTPS-only, so HTTPS must already be working before
you enable it.

Firewall: allow only 22, 80 and 443. PostgreSQL listens on `127.0.0.1` only.

---

## 5. Option C — Managed app platform

Render, Railway, Fly.io, Azure App Service and similar platforms work with the
same repository.

| Setting | Value |
| --- | --- |
| Build command | `npm ci && npm run build` |
| Start command | `npx prisma migrate deploy && node server/src/index.js` |
| Health check path | `/api/health` |
| Node version | 24 (or 22.9+) |

1. Create a PostgreSQL instance (platform database or an external provider such
   as Neon, Supabase, Railway or RDS) and copy its connection string into
   `DATABASE_URL`. Add `?sslmode=require` if the provider requires TLS.
2. Set all variables from section 2, with `NODE_ENV=production`,
   `COOKIE_SECURE=true` and `APP_URL` set to your HTTPS URL.
3. Deploy, then run the seed once from the platform's shell/console:
   `npm run db:seed` (or `node server/prisma/seed.js`). It is idempotent.
4. Remove or rotate `SEED_ADMIN_PASSWORD` after the administrator exists and
   change the password at first sign-in (Profile → Change password).

Platforms that run a build step without dev dependencies: `prisma` CLI is a
devDependency, so keep dev dependencies installed for the build command, or
run `npx prisma migrate deploy` in a release phase that has them.

---

## 6. Database migrations

Migrations live in `server/prisma/migrations` and are committed to source
control.

| Task | Command |
| --- | --- |
| Create a migration during development | `npm run db:migrate` (after editing `server/prisma/schema.prisma`) |
| Apply pending migrations in production | `npx prisma migrate deploy` |
| Generate the Prisma client only | `npm run db:generate` |
| Seed roles, permissions, grading, administrator | `npm run db:seed` |
| Inspect data in a GUI | `npx prisma studio` (local development only) |

Always run `prisma migrate deploy` before starting the new version of the
server. Never use `prisma migrate reset` against production — it deletes data.

---

## 7. Backups and restore

### 7.1 Backup script

`scripts/backup-db.sh` (also `npm run backup`) creates a compressed,
custom-format dump in `backups/` and keeps the newest `BACKUP_KEEP` files
(default 14).

```bash
# Requires PostgreSQL client tools (pg_dump) on the machine.
DATABASE_URL="postgresql://cais:...@127.0.0.1:5432/cais" npm run backup
# or simply, when .env is present:
npm run backup
```

Options: `BACKUP_DIR` (default `backups`), `BACKUP_KEEP` (default `14`, `0`
disables pruning).

### 7.2 Scheduled backups with cron

```cron
# Every night at 02:15, run as the application user
15 2 * * * cd /opt/cais && BACKUP_DIR=/var/backups/cais /opt/cais/scripts/backup-db.sh >> /var/log/cais-backup.log 2>&1
```

Keep a copy off the server (object storage, another region, or your backup
provider). A backup on the same disk does not survive disk loss.

Docker Compose equivalent:

```bash
docker compose exec -T db pg_dump -U cais -d cais -Fc > backups/cais-backup-$(date +%F-%H%M%S).dump
```

### 7.3 Restore

```bash
# Stop the app first so no writes happen during the restore.
sudo systemctl stop cais           # or: docker compose stop app

scripts/restore-db.sh backups/cais-backup-20261223-021500.dump
# (prompts for confirmation; add --yes for non-interactive use)

sudo systemctl start cais
npx prisma migrate deploy          # in case the backup is older than the code
```

`pg_restore --clean --if-exists --single-transaction` replaces existing objects
in one transaction: if anything fails, nothing is changed.

### 7.4 What else to back up

- `.env` (stored securely, not with the code).
- Any custom branding edits (`src/config/school.js`, `src/data/site.js`,
  `src/styles/globals.css`) — these are part of the source tree.
- Uploaded files are not stored on disk: CSV imports and all records live in
  PostgreSQL, so the database dump is a complete backup of school data.

Test a restore into a scratch database at least once per term.

---

## 8. Logging and monitoring

- The API logs structured JSON through **pino**. Each request is logged with
  method, URL, status code and response time; errors log the stack and request
  context. Request bodies, passwords and cookies are never logged.
- In Docker and systemd, logs go to stdout/stderr. Ship them with your
  platform's log viewer, `journalctl -u cais`, or a collector (Loki, Datadog,
  CloudWatch, Better Stack).
- Set `LOG_LEVEL=warn` to reduce volume, or `info` (default) for request logs.
- **Health check:** `GET /api/health` returns `{"status":"ok","time":"..."}`
  without touching the database, suitable for load balancers and uptime
  monitors. Also monitor the database (connections, disk, slow queries) and
  `backups/` age.
- Every administrative action (registrations, payments, fee changes, result
  approvals/publications, account changes, imports, sign-in failures) is
  stored in the `audit_logs` table and visible in **Admin → System → Activity
  log**.

---

## 9. Email (SMTP) and password resets

Password reset links are emailed with **nodemailer** when SMTP is configured:

```dotenv
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_SECURE=false          # true for port 465
SMTP_USER=apikey-or-username
SMTP_PASS=your-smtp-password
MAIL_FROM="Your School <no-reply@yourschool.example>"
```

- If `SMTP_HOST` is empty, the reset link is written to the server log instead
  of being emailed (the API response never includes it in production).
  Whoever reads the log can use the link; the token is single-use and expires
  after 60 minutes.
- Without email delivery, a parent or teacher who forgets a password contacts
  the school office. An administrator can issue a new temporary password in
  **Admin → System → Users → Reset password**, which revokes existing sessions.
- The public contact form stores messages in the database (Admin → Inbox) and
  does not require SMTP.

---

## 10. HTTPS and security checklist

Before going live:

- [ ] `NODE_ENV=production`, `COOKIE_SECURE=true`, `APP_URL` is the HTTPS URL.
- [ ] `TRUST_PROXY` matches the number of proxies (usually `1`; `0` if direct).
- [ ] TLS certificate installed and HTTP redirects to HTTPS (Certbot does both).
- [ ] `SEED_ADMIN_PASSWORD` was strong and the seeded password has been changed
      after first sign-in, or the admin was created with a unique password.
- [ ] `SEED_DEMO_DATA=false` and the seed was run once against production.
- [ ] `EXPOSE_RESET_LINK` is not enabled in production (it is ignored there, but
      keep it out of the production `.env`).
- [ ] PostgreSQL is private: not reachable from the internet, strong password,
      TLS if the database is on another host.
- [ ] Firewall allows only 22/80/443; the Node port is behind the proxy.
- [ ] Backups run on a schedule and one restore has been tested.
- [ ] SMTP is configured, or staff know the administrator resets passwords.
- [ ] `LOG_LEVEL` and log retention/alerting are set.
- [ ] Dependencies updated (`npm audit`, `npm outdated`) and the test suite
      passes (`npm test`, run against a dedicated test database).

Application protections built in:

- **Passwords:** bcrypt hashes (12 rounds), strength rule enforced, never
  returned by any API.
- **Sessions:** random 256-bit tokens in an `HttpOnly`, `SameSite=Lax`
  cookie (`Secure` in production); only the SHA-256 hash is stored in the
  database; sessions are revoked on logout, deactivation, password change/reset
  and can be ended per user by an administrator.
- **Sign-in protection:** rate limits on sign-in/reset/public forms, generic
  "email or password is incorrect" message, dummy hash comparison for unknown
  emails, and a 15-minute lockout after 5 failed attempts.
- **CSRF hardening:** every non-GET `/api` request must carry
  `X-Requested-With: cais-web` and the session cookie is `SameSite=Lax`; CORS
  is closed unless `CORS_ORIGINS` lists an origin (never `*`).
- **Input validation:** every endpoint validates payloads with Zod; Prisma
  parameterises all queries (no SQL injection); raw SQL is limited to fixed
  sequence names.
- **Access control:** role guard plus a 46-key permission catalogue and
  row-level checks — parents can only load their own children, teachers only
  their assigned classes/subjects, administrators the admin portal.
- **Headers:** Helmet with a strict Content-Security-Policy, HSTS in
  production, `X-Frame-Options`, no `X-Powered-By`.
- **Uploads:** CSV only, 2 MB limit, in-memory, parsed and validated row by row.
- **Audit:** administrative actions recorded in `audit_logs`; temporary
  passwords are never stored in import history or audit metadata.

---

## 11. Rebranding for another school

No rebuild of logic is needed; branding is configuration:

| What | Where |
| --- | --- |
| School name, short name, initials, address, phone/email, motto, footer, copyright | `src/config/school.js` |
| Colours (navy, gold, neutrals) | CSS variables at the top of `src/styles/globals.css` |
| Public website copy (home, about, academics, admissions, contact) | `src/data/site.js` |
| Page title and meta description in the HTML shell | `index.html` |
| Portal branding and footer | read from `src/config/school.js` and `src/data/site.js` |
| Logo/crest images | `public/` and references in the header/logo component |
| Email sender name | `MAIL_FROM` |
| Seed administrator name | `SEED_ADMIN_FIRST_NAME`, `SEED_ADMIN_LAST_NAME` |

After editing, run `npm run build` and restart the server. Rebranding does not
touch the database, so existing records are safe.

---

## 12. Post-deployment verification

Run through this list after the first deployment and after every upgrade:

1. `curl -fsS https://your-domain/api/health` returns `{"status":"ok",...}`.
2. `https://your-domain/` loads the public website over HTTPS with a valid
   certificate.
3. `/admin/login`, `/teacher/login`, `/portal/login` all load; a hard refresh
   on each works (SPA fallback).
4. Sign in as administrator, confirm dashboard counts match the database, then
   sign out.
5. Create a test teacher and parent account; sign in as each and confirm the
   correct portal loads and the password-change prompt appears for temporary
   passwords.
6. Submit the public enquiry/contact forms; confirm the records appear under
   Admin → Inbox.
7. Run a **dry run** CSV import with a template, confirm validation errors are
   shown, then import a single test row and delete it if needed.
8. Confirm the session cookie has `Secure`, `HttpOnly` and `SameSite=Lax` in
   the browser developer tools.
9. Confirm a backup file is produced by the scheduled job.

---

## 13. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Server exits at start with "Invalid production configuration" | In production `DATABASE_URL` must be set, `COOKIE_SECURE=true` and `CORS_ORIGINS` must not contain `*`. |
| 503 "Frontend build not found" on `/` | Run `npm run build` before starting in production, or check that `dist/` was copied into the image. |
| Login succeeds but the next request is 401 | The cookie is `Secure` but you are on HTTP, or `APP_URL`/domain mismatch. Serve over HTTPS and set `COOKIE_SECURE=true`, or set `false` for local HTTP testing. Behind a proxy, make sure `TRUST_PROXY` is correct and the proxy sends `X-Forwarded-Proto`. |
| "Too many requests" / account locked | Rate limits and the 5-failure lockout are working. Wait 15 minutes, or an administrator can unlock the account in **System → Users** (or the lock clears on password reset). |
| Password reset link does not arrive by email | Set `SMTP_*` variables and check the logs for the mailer warning; without SMTP the link is in the server log. |
| `prisma migrate deploy` fails to connect | Check `DATABASE_URL`, database firewall/SSL settings (`?sslmode=require`), and that the database exists. |
| CSV import rejects a file | Only `.csv` is accepted — in Excel use *Save As → CSV UTF-8*. Download the template from **Admin → Import** to see exact column names. |
| Health check fails in Docker | The container's `PORT` must match the health check; the image reads `PORT` (default `4000`). Allow ~25 s on first start while migrations run. |
