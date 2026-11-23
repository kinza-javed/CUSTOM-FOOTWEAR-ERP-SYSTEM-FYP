# Security

| Area | Measure |
|---|---|
| Authentication | E-mail + password; JWT access tokens (30 min) and rotating refresh tokens (7 days); refresh tokens blacklisted on logout, rotation and password change |
| Brute force | Login and refresh limited to 10 requests/minute per client; generic "Invalid email or password" message |
| Passwords | Minimum 10 characters, not common, not all digits, not similar to the user's details (Django validators); stored with Django's PBKDF2 hashing |
| Authorisation | Every business endpoint requires role OWNER or ADMIN (`IsManagement`), checked on the server for web and mobile |
| Privilege escalation | Users cannot change their own role or deactivate themselves; only ADMIN can create or modify ADMIN accounts |
| Data integrity | Database transactions with row locks for stock, payments and ledgers; validation prevents negative stock, overpayment and over-consuming uppers |
| History | Soft delete / void with a reason; append-only audit log with user, IP, before/after values; financial tables read-only in the Django admin |
| Containers | API and web app run as non-root users; PostgreSQL is not published outside the Docker network; health checks gate start-up order |
| Secrets | No secrets in the repository; production refuses to start without `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS` and a PostgreSQL `DATABASE_URL`; development generates a random key in a git-ignored file |
| Transport | HTTPS with HSTS, secure cookies and SSL redirect when `DJANGO_HTTPS=True`; CORS restricted to configured origins |
| Headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy`; behind nginx, nginx is the single source (upstream copies are removed so values are never duplicated); Next.js and Django also send them when run directly |
| Uploads | JPG/PNG/WebP only, maximum 5 MB; nginx serves only image types from `/media/` with a restrictive Content-Security-Policy |
| Exports | Spreadsheet cells starting with `= + - @` are escaped to stop formula (CSV) injection; PDF text is escaped |
| Mobile | Tokens in Android Keystore / iOS Keychain via expo-secure-store (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`); Android backup disabled; only the INTERNET permission (storage and overlay permissions removed); production builds block unencrypted `http://` traffic — only the test (`preview`) profile allows it for a local server |
| Web | Tokens in browser storage (cleared on sign-out); React escapes all rendered data; no `dangerouslySetInnerHTML` |

## Known limitations

- The web app keeps JWTs in `localStorage`. This is common for SPAs, but an XSS flaw could expose them; moving to
  HttpOnly cookies would remove that risk.
- HTTPS must be configured by the operator (see DEPLOYMENT.md); the compose file listens on HTTP by default.
- There is no two-factor authentication yet.

## Reporting a vulnerability

Please contact the project team privately instead of opening a public issue.

## Dependency advisories

`pip-audit` (API) and `npm audit` (web app) report no known vulnerabilities. The mobile project reports no high
or critical advisories; CI fails if one appears. Two moderate advisories remain in development and build tooling:

| Package | Advisory | Where it is used | Why it does not affect the app |
|---|---|---|---|
| glob 10–13 | [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) — AbortSignal timeout can be bypassed | Jest (test runner, coverage) | Runs only on developer/CI machines over the project's own files; not shipped in the app |
| minimatch 7–11.0.0 | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) — slow matching of crafted patterns | Jest and Expo's build fingerprinting | Patterns come only from the project's configuration, never from users; not shipped in the app |

Both are fixed only in major versions that Jest 30 and Expo SDK 58 do not support yet; forcing them breaks
`npm ci`. Upgrade when Jest/Expo adopt the fixed versions.

