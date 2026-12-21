# Changelog

What changed in each release, from the git history and tags. V2.6, V3.0 and V3.1 are on `main` and not tagged yet.

## V3.1 (untagged): guest only

- **One guest space per browser.** No login, sign-up, log-out or accounts. `/login`, `/signup` and `/admin` are 404s from the Worker and show the not-found page.
- **Migration.** On the first visit after the update, IndexedDB schema 7 moves every local account's wardrobe, photos, predictions, corrections, recently viewed and saved looks, likes and wishlist into the guest space (nothing dropped; a look or piece both had is kept once), keeps the profile that finished setup with gaps filled from the others, joins old FusionBot chats, then deletes the accounts (with their password hashes) and the sync outbox. Unit tested with two accounts and a guest.
- **Your data** at `/your-data`, linked from the landing masthead and footer, More, Profile and About: what is stored where, counts, a JSON download, and "Delete everything" behind a confirmation. In the sitemap.
- **Landing.** Shown at `/` until setup is done or skipped; "Discover your style" opens setup.
- **Removed.** The optional server (`server/`: Fastify, MongoDB, Redis, sync, password reset, cloud AI), the API client and its `/api/health` probe (a 404 in the console on every load of the live site), the server's CI job, image, compose services and Fly app. The e2e suite runs against the build alone and checks a fresh visit makes no `/api` request and logs no console error.

## Unreleased: fixes

- **Sync.** A wardrobe photo whose upload failed once was never sent, and the next pull removed it from the device too; it is now sent again and kept. A photo that arrives after another device pulled the piece now reaches that device.
- **Server.** Using a reset link cancels the others, account deletion limits password tries, and a damaged photo or an odd CSRF token gets a clear refusal instead of a 500. `APP_ORIGIN` defaults to the dev server's port (3000), so signing up works in development.
- **Cloudflare.** A missing file is a 404 instead of the app's page. Takes effect at the next `npm run deploy`.
- **Docs.** The diagrams show what is live and what is optional.

## V3.0 (untagged): end-to-end tests and docs

- **End-to-end tests.** Playwright (Chromium) runs 9 journeys against the production build and the built API, 12 runs counting the Pixel 7 viewport: guest browsing to a product page and wishlist; sign-up, onboarding, Home, and open, replace, compare and save in the Studio; a wardrobe piece from a photo styled into looks; a second browser seeing the saved look, wishlist and wardrobe piece; an offline change that waits and then syncs; password reset through the Mailpit email, signing out the old session; account deletion; sign-up falling back to "This device only" when the API is down; FusionBot answering a suggested prompt on the device.
- **CI.** A new `e2e` job with MongoDB, Redis and Mailpit service containers, cached Chromium and the Playwright report uploaded on failure.
- **Fixed.** On a phone, opening "Replace" or "Change colour" on a look let the options rail widen the page, so the whole look page zoomed out and controls sat under other content. The look grid now has a single shrinkable column below the desktop breakpoint.
- **Docs.** Fresh screenshots of the redesign (1440 and 390 px, light and dark), a Testing section, the architecture redrawn with Nginx, the email worker, GHCR and Fly.io, and this changelog, `SECURITY.md` and `CONTRIBUTING.md`.

## V2.6 (untagged): production images and the atelier redesign

- **Deploy.** A non-root multi-stage API image with a health check; a web image with the Vite build on unprivileged Nginx (SPA fallback for routes only, `/api` proxy, CSP, precompressed files); a production-like `docker-compose.yml`; Fly.io configs for a public web app and a private API app.
- **CI.** Both images are built and scanned with Trivy on every push and PR, and pushed to GHCR only from `main`. A Fly deploy workflow that does nothing until `FLY_API_TOKEN` is set. Weekly Dependabot updates.
- **Design.** The editorial "atelier" redesign: ivory and charcoal themes, Bodoni Moda display type, an editorial landing page and split sign-up, onboarding with style cards and a live palette, a living Home (outfit of the day, trends, seasonal edit), the Outfit Studio with compatibility scores, accessories and side-by-side comparison of up to three looks, Discover with a filter drawer on phones, a product gallery led by the product's own photo, FusionBot with suggested prompts that return looks inline, code-split routes and page transitions, and guest browsing of Discover, Shop and product pages.

## V2.5 (tag v2.5): optional server

- A Fastify API in `server/` with MongoDB and Redis: argon2id accounts, rotating cookie sessions, CSRF, rate limits, password reset and email verification through a BullMQ email queue and SMTP, photo uploads re-encoded with metadata dropped, sync push and pull with idempotency keys and last write wins, account deletion, an OpenAPI document and optional Gemini phrasing grounded in the engine's results.
- The app uses server accounts when the API is reachable and says "This device only" when it is not; Profile gains the account and sync card; FusionBot shows whether cloud AI or the device is answering.
- 52 server tests, run in CI with MongoDB and Redis services.

## V2.4 (tag v2.4): offline and install

- A Progressive Web App: the app shell is precached, catalogue photos and the on-device models are cached on first use, and Profile > Offline downloads everything at once and shows storage use. An offline indicator, a new-version prompt that waits for Refresh, and app icons.
- Links to other sites say "(needs internet)" when offline.
- Schema v6 adds an outbox that queues every change, drained through a pluggable transport with retries and last write wins.

## V2.3 (tag v2.3): shop, wishlist and wardrobe

- Shop: catalogue search, filters, sort and a product page with "Style this piece" and similar pieces. A wishlist.
- The wardrobe moves to its own table with Blob photos (schema v5), with manual add, editing, availability, search and bulk delete; outfits from your wardrobe and the "What's missing" gap finder.

## V2.2 (tag v2.2): ranked looks and Discover

- A 1,904-item catalogue with brands. The engine returns a ranked, varied list of looks with swaps and colour changes; likes, dislikes and "not interested" feed a decaying preference model (schema v4).
- Discover with 13 categories and filters, and an offline evaluation of the engine (`scripts/eval_engine.ts`).

## V2.1 (tag v2.1): saved looks and your data

- Saved and recently viewed looks (schema v3); onboarding answers shape the engine's taste; Profile can download your data, clear answers or delete the account.

## V2.0 (tag v2.0): onboarding and a new shell

- Email sign-in (schema v2), step-by-step onboarding with skip, a personalised Home, the desktop sidebar and phone tab bar, shared UI components and the Archivo typeface.

## V1.0 (tag v1.0): offline app

- A stylist that runs entirely in the browser with no API key or account server: a rule-based outfit planner over real catalogue items, a wardrobe photo reader (DINOv2-small with classifiers trained here), the Style DNA quiz, the fashion library, Trend Pulse from Wikipedia page views, FusionBot from written style notes with an optional local chat model, and CI for type check, tests, build and audit.
