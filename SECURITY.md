# Security

## Reporting a problem

Please report security problems privately, not in a public issue. Use GitHub's private vulnerability reporting on this repository (Security > Report a vulnerability); if that is not available, contact the maintainer through their GitHub profile and ask for a private channel before sharing details. Include what you found, how to reproduce it and what it affects. You should get an answer within a week. This is a personal project, so there is no bug bounty.

Only the latest code on `main` (and `dev`) is maintained.

## What is implemented

Details and the reasons behind them are in the README's "Security" section and in [docs/deploy.md](docs/deploy.md).

- **Device first.** Guests and device accounts never send anything to a server. Device account passwords are hashed with PBKDF2 in the browser.
- **Passwords** on the server: argon2id (19 MiB, 2 passes), at least 8 characters; unknown emails and wrong passwords take as long and get the same answer.
- **Sessions:** a random 256-bit token in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production); Redis stores only its SHA-256. Login rotates the token; logout, sign out of all devices, password reset and account deletion revoke sessions.
- **Reset and verification tokens:** random, stored hashed, single use, expiring (60 minutes, 48 hours). Using one reset link cancels the others.
- **CSRF:** double-submit token on every write, plus an `Origin` check against the app's origin. CORS allows only the app's origin.
- **Limits:** request body limits and Redis-backed rate limits on login, sign-up, password reset, account deletion and cloud AI.
- **Uploads:** format read from the bytes (JPEG, PNG, WebP only), size and pixel limits, re-encoded with EXIF, GPS and other metadata dropped, stored under random names and served only after an ownership check.
- **Authorization:** every data route takes the account from the session and looks documents up by account.
- **Headers:** helmet on the API (CSP `default-src 'none'`), and on the web image a CSP that allows only its own origin plus WebAssembly for the on-device models, `nosniff`, `frame-ancestors 'none'`, HSTS over HTTPS.
- **Logs and audit:** JSON logs with request ids and cookies redacted; an audit log of security events.
- **Supply chain:** `npm audit` for the app and the server in CI, Trivy scans of both images (fails on fixable HIGH or CRITICAL), non-root images, pinned scanner image, weekly Dependabot updates, least-privilege workflow permissions.
- **Cloud AI** is off without `GEMINI_API_KEY`; the key stays on the server, and Gemini only receives what the on-device engine already found.

## What is not claimed

- **No end-to-end encryption.** The server can read what it stores. Encryption in transit is the deployment's job (HTTPS in front, `TRUST_PROXY=true`, `COOKIE_SECURE` on); encryption at rest relies on the disk, managed database and bucket the server runs on.
- **No external audit or penetration test** has been done.
- **No multi-factor authentication** and no account lockout beyond rate limits.
- **Device accounts can't be recovered**: they live in the browser, and clearing site data deletes them.
- **Gemini has not been called with a real key**; the cloud AI path is tested with a mock.
