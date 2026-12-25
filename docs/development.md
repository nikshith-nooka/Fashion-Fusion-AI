# Running, testing and deploying

The full guide to running Fashion Fusion locally, its test suites and the deploy options. The short version is in the [README](../README.md#run-it-locally).

## Run it

Requirements: Node 22.12 or newer (Vitest 5 needs it).

```bash
npm install
npm run dev            # http://localhost:3000
```

```bash
npm test               # Vitest: colour rule, classifier maths, style engine, chat, storage and schema v7 (old accounts into the guest space), offline copies and service worker routes, wardrobe migration and editing, wishlist, shop search and filters, Style this piece, gap finder, onboarding, personalisation, preferences, saved and recent looks, export and delete everything, catalogue, ranked lists, swaps, feedback, Discover categories, the Worker's routes and the sitemap (152 tests)
npm run lint           # TypeScript check
npm run build          # production build in dist/, with the service worker (dist/sw.js)
npx vite preview       # serve the build; the service worker only runs in a build, not in npm run dev
npx vite-node@3 scripts/eval_engine.ts # outfit engine report: ml/reports/engine.json (version 3: newer ones fail on the ?url imports)
```

Optional chat model (512 MB download, then offline; see [MODEL_CARD_CHAT.md](../MODEL_CARD_CHAT.md) for why it is off by default):

```bash
npm run fetch-chat-model
```

The models the app needs (about 47 MB) and the catalogue photos (1,904 photos, 14 MB) are in the repository, so nothing else is downloaded from anywhere but the app's own server. Retraining needs Python 3.12 and about 2.5 GB of raw data; see [DATASET.md](../DATASET.md).

## Testing

| Suite | Command | What it covers |
|---|---|---|
| Unit | `npm test` | 152 Vitest tests over the engine, storage and the guest migration, offline code and routes (list under "Run it") |
| End to end | `npm run e2e` | 14 Playwright journeys in Chromium against the production build, 4 of them also at a phone viewport (18 runs) |
| Types | `npm run lint` | `tsc --noEmit` |

The end-to-end journeys (`e2e/`): a guest goes from the landing page through Discover to a product page that leads with the product's own photo, and wishlists it; a visitor starts from the landing page, answers the setup questions, sees looks on Home, then opens a look in the Studio, replaces a piece, compares two looks and saves one; a piece added from a photo (read by the on-device model) gets looks built around it; the saved look, wishlist piece and wardrobe piece are still there after a reload; offline, the app opens and a wishlist change is kept; Your data shows the counts, downloads a JSON file with the wishlist in it, and deletes everything only after the confirmation; the landing links to Your data; a deep link goes through setup to the page asked for; `/login`, `/signup`, `/admin` and unknown URLs show the not-found page; a fresh visit makes no `/api` request and logs no console error; FusionBot names its source and answers on the device; sitemap and robots; with storage blocked, the error shows its icon and words. The guest, Studio, Your data and not-found journeys also run at a Pixel 7 viewport.

They run against `vite build` plus `vite preview`, because the service worker only exists in a build. Locators are roles and visible text, with no fixed waits, and no retries.

```bash
npm run build
npx playwright install chromium   # once
npm run e2e                       # starts the preview on 5195 (E2E_PORT)
```

CI runs it as the `e2e` job (cached Chromium) and uploads the Playwright report when it fails.

## Deploy

### The live site: Cloudflare

The web app alone, as static files with a small worker ([cloudflare/](../cloudflare/README.md)). Pushing to GitHub does not publish it; the owner runs `npm run deploy`. To try the same build locally without an account:

```bash
npm run build && node cloudflare/prepare.mjs
npx wrangler@4 dev --config .cloudflare/wrangler.json --local
```

### Docker image

Not deployed today. **web** is unprivileged Nginx serving the build; `/api/` answers 404. Full guide: [docs/deploy.md](deploy.md).

```bash
docker compose up -d --build  # http://localhost:8080
```

- **Nginx** (`deploy/nginx.conf.template`): hashed assets cached for a year and everything else revalidated, so `sw.js` and `index.html` are never stale; SPA fallback for routes only, so missing files are real 404s; precompressed gzip; a CSP that allows only this origin plus WebAssembly for the on-device models.
- **CI** (`.github/workflows/images.yml`): the image is built and scanned with Trivy (fails on fixable HIGH or CRITICAL) on every PR and push. On main it is pushed to GHCR as `:<sha>` and `:latest` from a job that alone has `packages: write`. Dependabot updates npm, Actions and base images weekly.
- **Fly.io** (`deploy/fly.web.toml`, `.github/workflows/deploy.yml`): one web app. Not set up: the deploy workflow does nothing until the `FLY_API_TOKEN` secret is set. The setup steps, backups, monitoring and rollback (redeploy an earlier sha) are in the guide.
