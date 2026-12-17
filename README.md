# Matchroom Waitlist

Matchroom is being built to introduce Indian business owners seeking funding to Indian investors looking for businesses. This repository contains **only the waitlist website and its backend** (no active user accounts, profiles, matching, discovery, or messaging).

Matchroom is an introduction platform only. It does not invest, handle money, provide investment advice or recommendations, take equity, or guarantee introductions, investment, or funding. Any matching or introductions are planned for after launch and require permission from both sides.

---

## Architecture & Provider Connections

- **Frontend (React + Vite):** Two-step accessible waitlist form (`Business owner` and `Investor`), conditional “Other” fields, skippable Step 2, hidden `bot-field` honeypot, privacy-request form, zero cookies, zero analytics, and system fonts only.
- **Backend (Vercel Node.js ES modules in `/api`):** Configured for Mumbai (`bom1`), enforcing same-origin JSON (`<= 20 KB`), rate limiting via hashed IPs, strict Zod allowlists, signed single-use token hashes, `Cache-Control: no-store`, and generic errors.
- **Database (Supabase PostgreSQL):** Versioned SQL migrations in `supabase/migrations/`. Row Level Security (RLS) is enabled on every table with zero browser policies and all `anon`/`authenticated` privileges revoked. Only server functions use `SUPABASE_SERVICE_ROLE_KEY`.
- **Email (Resend):** Swappable adapter in `lib/email/` sending confirmation links (with `List-Unsubscribe` and `List-Unsubscribe-Post` headers), privacy-request owner alerts, and requester acknowledgements. Failed email sends preserve the signup and flag `pending_retry`.
- **DNS (Cloudflare):** Manages domain DNS while preserving existing records. Do not change DNS, nameservers, or proxy rules without verifying impact first.

> **Important note on data residency:** Configuring Vercel (`bom1`) and Supabase (`ap-south-1` if available on your plan) places primary application compute and database storage in Mumbai, India. **Do not claim that all data stays in India** until you have verified the actual region settings, email routing, edge/CDN logs, and data-processing agreements (DPAs) for Vercel, Supabase, Resend, and Cloudflare.

---

## Local Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Generate local secrets
Never reuse secrets across environments or paste real secrets into chat or Git. Generate strong 64-character hex secrets locally:
```bash
openssl rand -hex 32
```
Run that command three separate times to generate unique values for `IP_HASH_SECRET`, `TOKEN_SIGNING_SECRET`, and `CRON_SECRET`.

### 3. Configure `.env.local`
Copy the example file and fill in your local/dev values:
```bash
cp .env.example .env.local
```

| Variable | Purpose |
| :--- | :--- |
| `SUPABASE_URL` | Your Supabase project URL (server-side only). |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key (server-side only; never expose to the browser). |
| `IP_HASH_SECRET` | 64-char hex HMAC secret for hashing client IPs in `rate_limit_events`. |
| `TOKEN_SIGNING_SECRET` | 64-char hex HMAC secret for signing confirmation and unsubscribe tokens. |
| `CRON_SECRET` | Bearer secret authorizing `GET /api/cron/retention`. |
| `RESEND_API_KEY` | Resend server API key. |
| `RESEND_FROM_EMAIL` | Verified sender address (e.g., `Matchroom <waitlist@example.com>`). |
| `PRIVACY_ALERT_TO` | Owner inbox that receives privacy-request notifications. |
| `SITE_URL` | Exact public origin without trailing slash (e.g., `http://localhost:5173` locally, `https://waitlist.yourdomain.com` in production). |
| `REQUIRE_CONFIRMATION` | Optional (`true` by default). Set `false` only if disabling double opt-in. |
| `RETENTION_DAYS` | Optional (`365` by default) retention window for confirmed signups and privacy requests. |
| `UNCONFIRMED_RETENTION_DAYS` | Optional (`30` by default) retention window for unconfirmed signups. |

### 4. Install the pre-commit secret scanner
Once your repository has `.git` initialized:
```bash
npm run hooks:install
```

### 5. Run development, tests, build, and checks
```bash
npm run dev           # Start Vite frontend
npm run build         # Production static build to dist/
npm test              # Run Vitest suite
npm run lint          # Run ESLint
npm run scan:secrets  # Scan project files and Git history for secrets
npm audit             # Check dependency vulnerabilities
```
*(Note: To test API routes locally end-to-end against `.env.local`, use `vercel dev` after linking your Vercel project.)*

---

## Database Migrations (Supabase)

Apply the versioned SQL files in order against your Supabase PostgreSQL project (using the Supabase CLI `supabase db push` or running each file in the Supabase SQL Editor):

1. `supabase/migrations/001_initial_schema.sql` — Creates `waitlist_signups`, `privacy_requests`, `rate_limit_events`, and `audit_log` with UTC timestamps, length constraints, and a unique index on `lower(email)`.
2. `supabase/migrations/002_functions_and_rls.sql` — Creates `get_waitlist_before_count`, `register_waitlist_signup`, `check_and_record_rate_limit`, and `run_retention_cleanup`; enables/forces RLS on all tables with zero browser policies; revokes all privileges from `PUBLIC`, `anon`, and `authenticated`.

To verify `anon` access denial against a live Supabase project, run tests with `SUPABASE_URL` and `SUPABASE_ANON_KEY` set in your shell environment (do not commit keys).

---

## Deployment (Vercel & Cloudflare)

### Vercel
1. Connect the repository to a Vercel project.
2. Confirm `vercel.json` sets `"regions": ["bom1"]` (Mumbai, India) and `Cache-Control: no-store` on `/api/(.*)`.
3. Add all environment variables from `.env.example` in **Vercel Project Settings → Environment Variables** (keep `SUPABASE_SERVICE_ROLE_KEY` and all secrets marked encrypted/sensitive; never prefix any secret with `VITE_`).
4. Verify `SITE_URL` matches your exact production origin (`https://...`).
5. Confirm Vercel Cron is active for `/api/cron/retention`. Note: Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` when `CRON_SECRET` is configured in Vercel environment variables.

### Cloudflare DNS
- Preserve all existing DNS records when adding your waitlist domain or subdomain.
- Start with Cloudflare **DNS only** (grey cloud) pointing to Vercel’s recommended DNS target (`CNAME` or `A` record shown in Vercel Domains) until verified.
- **If enabling Cloudflare proxying (orange cloud) or WAF rules later:**
  - Verify `CF-Connecting-IP` handling (`lib/security.js` reads `cf-connecting-ip` first) so rate limiting uses the real visitor IP rather than Cloudflare edge IPs.
  - Ensure Cloudflare **never caches** `/api/*` responses (add a Cache Rule bypassing cache for `/api/*`, respecting `Cache-Control: no-store`).
  - Confirm Cloudflare Bot Fight / WAF rules do not block legitimate `POST /api/waitlist`, `POST /api/privacy-request`, or email-client one-click `POST /api/unsubscribe` requests.

---

## Resend Setup & Email DNS Records

1. Add your sending domain (prefer a dedicated subdomain such as `mail.yourdomain.com`) in **Resend → Domains**. Choose a region supported by your Resend account.
2. Add the DNS records Resend provides in Cloudflare (DNS only, never proxied):
   - **SPF (`TXT` record)** authorizing Resend’s mail servers on the return-path subdomain.
   - **DKIM (`TXT` record(s))** provided by Resend for cryptographic message signing.
   - **Return-Path / Bounce (`MX` record)** if requested by Resend for your subdomain.
   - **DMARC (`TXT` record at `_dmarc.yourdomain.com`)** starting with monitoring (`v=DMARC1; p=none; ...`) and tightening to `p=quarantine` or `p=reject` once verified.
3. Verify the domain in Resend before switching `RESEND_FROM_EMAIL` away from placeholder values.

---

## Backups, Privacy Requests, and Retention

### Backups
- Enable automated daily backups (or Point-in-Time Recovery) in Supabase before collecting real user signups.
- Test restoring a backup to a staging project to verify recovery works.

### Handling Privacy Requests
Users can submit access, export, correction, deletion, or withdrawal requests from the website (`POST /api/privacy-request`).
1. **Export one person’s data locally:**
   ```bash
   npm run person:export -- --email person@example.com --out exports/person.json
   ```
   (`exports/` is gitignored; securely share the file and delete the local copy afterward.)
2. **Delete one person’s data from Supabase:**
   ```bash
   npm run person:delete -- --email person@example.com --confirm
   ```
3. **Manual email-provider deletion step:** After running `person:delete`, sign in to your Resend dashboard, check email delivery logs and suppression lists for that email address, and delete/purge any retained entries according to Resend’s data-retention controls.

### Automated Retention
- `GET /api/cron/retention` (authenticated via `Authorization: Bearer <CRON_SECRET>`) runs `run_retention_cleanup`:
  - Hard-deletes expired rows in `waitlist_signups` and `privacy_requests`.
  - Deletes `rate_limit_events` older than 7 days.
  - Clears expired `confirm_token_hash` and `unsubscribe_token_hash` values.
  - Writes **counts only** to `audit_log` (no PII, emails, IPs, or tokens).

---

## Secret Rotation Guide

If a secret may have been exposed or during scheduled rotation:
1. **`IP_HASH_SECRET`:** Generate a new 64-char hex value, update Vercel env vars, and clear old rows in `rate_limit_events` if needed. Existing signups are unaffected.
2. **`TOKEN_SIGNING_SECRET`:** Generate a new 64-char hex value and update Vercel env vars. Outstanding unclicked confirmation/unsubscribe links signed by the old key will fail verification cleanly.
3. **`CRON_SECRET`:** Generate a new 64-char hex value and update Vercel env vars.
4. **`RESEND_API_KEY`:** Create a new API key in Resend, update Vercel env vars, test `/api/waitlist`, and revoke the old key in Resend.
5. **`SUPABASE_SERVICE_ROLE_KEY`:** Rotate in Supabase Project Settings → API, update Vercel env vars immediately, and redeploy.

---

## Privacy Policy Disclosures Required

Before collecting real user data, publish Privacy Policy, Terms of Use, and Grievance Officer contact details (reviewed by qualified counsel, including Indian DPDP Act readiness). Your Privacy Policy must accurately disclose:
- What waitlist data is collected (role, name, email, optional city/phone, role preferences, expectations, consent timestamp/version, marketing preference).
- Why it is collected (waitlist registration, email confirmation, understanding demand before launch, and optional updates if opted in) and that Matchroom is an introduction platform only.
- Retention windows (unconfirmed vs. confirmed durations) and how to request access, export, correction, deletion, or withdrawal.
- Service providers / processors actually enabled: **Vercel** (hosting/serverless compute), **Supabase** (PostgreSQL database), **Resend** (transactional email delivery), and **Cloudflare** (DNS / network routing if enabled), along with accurate data-transfer disclosures matching your configured account regions and DPAs.

---

## Security Self-Audit

| Threat | Protection | Supporting Test or Check |
| :--- | :--- | :--- |
| Browser reading or tampering with waitlist database | RLS enabled & forced on all 4 tables; zero policies; `anon`/`authenticated` revoked; no Supabase client in `src/` | `supabase/migrations/002_functions_and_rls.sql`; `tests/security.test.js` (live `anon` check when creds supplied + secret/env scan) |
| Cross-site request forgery / unauthorized origin | `isSameOriginRequest` checks `Origin` / `Referer` / `Sec-Fetch-Site` against `SITE_URL` | `tests/api.test.js` (`bad origin` -> `403`) |
| Oversized payload / JSON DoS | `readJsonBody` enforces `application/json` and strict `20 KB` limit on headers, pre-parsed objects, and raw streams | `tests/api.test.js` (`413`, `415`, `400` invalid JSON) |
| Automated bot spam & credential stuffing | Hidden `bot-field` honeypot + atomic per-IP hourly/daily and global hourly rate limits with HMAC-hashed IPs | `tests/api.test.js` (honeypot rejected without DB/email; `429` after limit) |
| Unexpected fields / cross-role injection / XSS | Zod `strictObject` allowlists, role-specific field filtering, conditional `"Other"` stripping, plain-text sanitization, strict CSP | `tests/validation.test.js`; `vercel.json` CSP |
| Email enumeration on duplicate or concurrent submits | Unique index on `lower(email)` + atomic `register_waitlist_signup` returning identical `{ ok: true, before }` response | `tests/api.test.js` (concurrent & duplicate submits) |
| Token forgery, expiry bypass, or replay attacks | HMAC-SHA256 signed expiring tokens; only SHA-256 hash stored; `timingSafeEqual` check; atomic hash clearing on first use | `tests/api.test.js` (valid, expired, replayed, tampered tokens) |
| Unauthenticated retention cron trigger | `GET /api/cron/retention` requires `Bearer <CRON_SECRET>` compared in constant time | `tests/api.test.js` (`401` on missing/wrong secret) |
| Secret leakage in code, build, logs, or error messages | Generic error responses, zero PII/token logging, `.gitignore` rules, `scan-secrets.mjs` + pre-commit hook | `tests/security.test.js`; `npm run scan:secrets`; `tests/api.test.js` (503 hides env names) |

---

## Pre-Launch Checklist (“Things Only You Can Do”)

- [ ] **Create provider accounts & projects:** Create Supabase, Vercel, Resend, and Cloudflare accounts/projects; select Mumbai (`bom1` / `ap-south-1`) where supported and verify actual region & DPA terms.
- [ ] **Enable Two-Factor Authentication (2FA):** Turn on hardware/app 2FA on GitHub, Vercel, Supabase, Resend, Cloudflare, and your domain registrar.
- [ ] **Run database migrations:** Execute `001_initial_schema.sql` and `002_functions_and_rls.sql` in Supabase, then run the live `anon` denial test.
- [ ] **Generate & set secrets:** Generate `IP_HASH_SECRET`, `TOKEN_SIGNING_SECRET`, and `CRON_SECRET` locally with `openssl rand -hex 32` and add all environment variables in Vercel (never commit `.env.local`).
- [ ] **Configure domain & email DNS in Cloudflare:** Point your domain to Vercel without breaking existing DNS records, and add Resend’s SPF, DKIM, return-path, and DMARC records.
- [ ] **Set real sender & alert addresses:** Configure verified `RESEND_FROM_EMAIL`, `PRIVACY_ALERT_TO`, and `SITE_URL` in Vercel.
- [ ] **Enable database backups:** Turn on automated backups/PITR in Supabase and test a restore.
- [ ] **Publish legal & grievance pages:** Have a qualified lawyer review and finalize your Privacy Policy, Terms of Use, consent wording, and Grievance Officer contact details, and link them in the footer.
- [ ] **Complete a security review before collecting real users’ data:** Verify `/api/health`, test end-to-end signup/confirm/unsubscribe/privacy-request flows on staging, check response headers (`Cache-Control: no-store`, CSP), and review provider logs before opening the waitlist publicly.
