# Security

## Reporting a problem

Please report security problems privately, not in a public issue. Use GitHub's private vulnerability reporting on this repository (Security > Report a vulnerability); if that is not available, contact the maintainer through their GitHub profile and ask for a private channel before sharing details. Include what you found, how to reproduce it and what it affects. You should get an answer within a week. This is a personal project, so there is no bug bounty.

Only the latest code on `main` (and `dev`) is maintained.

## What is implemented

Fashion Fusion is guest-only since V3.0: no accounts, no passwords, no server and no API. Each browser has one guest space in IndexedDB.

- **Nothing leaves the browser.** Answers, wardrobe photos, looks, likes, corrections and the FusionBot chat stay in the browser's IndexedDB and localStorage. The live Worker serves static files only and answers `/api/*` with 404.
- **No credentials stored.** The schema 7 upgrade moves the data of old local accounts into the guest space and deletes the `accounts` table (names, emails, PBKDF2 salts and hashes), so no password hash is left in the browser.
- **Your data** (`/your-data`): download everything as JSON, or delete everything after a confirmation.
- **Headers:** the Worker and the web image send a CSP that allows only the site's own origin plus WebAssembly for the on-device models, `nosniff`, `frame-ancestors 'none'`, and HSTS over HTTPS.
- **Supply chain:** `npm audit --omit=dev` in CI, a Trivy scan of the web image (fails on fixable HIGH or CRITICAL), a non-root image, a pinned scanner image, weekly Dependabot updates, least-privilege workflow permissions.

## What is not claimed

- **No encryption at rest.** Data in the browser is readable by anyone who uses the same browser profile.
- **No separation between people on one browser.** Everyone who uses the same browser profile shares the one guest space.
- **No recovery.** Clearing the site's data in the browser deletes everything; download it first to keep a copy.
- **No external audit or penetration test** has been done.
