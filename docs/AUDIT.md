# Audit: Fashion Fusion

Audited 19 December 2026 against `main` at `9e1d51e`. Every status has the evidence next to it.
Labels: ✅ VERIFIED · ⚠️ PARTIAL · ❌ BROKEN/MISSING · ❓ NOT VERIFIED.

## a. Claimed vs actual

| Claim | Actual | Status |
|---|---|---|
| Wardrobe photos are read by "two small classifiers trained here" on DINOv2 features | Real. `public/models/garment-heads.json` (297 KB) holds a 6-class category head and a 35-class type head; `ml/train_garments.py` trains them (scaled multinomial logistic regression, seed 42, C chosen on val by macro-F1); `ml/reports/garments.json` has per-class test metrics and confusion matrices. Committed 2026-12-14 with the training script | ✅ |
| Trained on licensed data | Fashion Product Images 384x512 re-export (MIT, pinned HF revision `2bb740f…`, SHA-256 per shard in `ml/data_manifest.json`) and the Clothing dataset (CC0, pinned commit `7ed86a9…`). Grouped 70/15/15 splits so near-copies never straddle splits | ✅ (re-run: see h) |
| Test results: category accuracy 0.975, macro-F1 0.936, type accuracy 0.901 (both test sets) | Matches `ml/reports/garments.json`. **No baseline** (majority class or a simpler model) is reported, so the numbers can't be judged against anything | ⚠️ |
| "Every answer comes from a model that runs on your device, a real dataset, or a written rule" | True for the live site: the bundle contains no API key and no Gemini endpoint (checked 2026-12-19). The optional server that could call Gemini was removed in V3.1 (guest only) | ✅ |
| The app says which of those an answer came from | Partly. Discover, Shop, Trend Pulse and the landing page name the catalogue, written rules or Wikipedia. **FusionBot replies carry no source** (`services/chat.ts:99`, `Reply = { text, looks }`), though they come from five different places (rules over the catalogue, the style library, style notes by sentence similarity, an optional local LLM, optional cloud AI). The wardrobe "Check what we read" dialog doesn't say a trained classifier read the photo | ⚠️ |
| Accounts | **None since V3.1 (21 Dec 2026): guest only.** One guest space per browser; no login, sign-up or log-out. IndexedDB schema 7 moves every old local account's data into the guest space and deletes the `accounts` table (names, emails, PBKDF2 salts and hashes) and the sync outbox (`services/dbService.ts`, `mergeIntoGuest`; unit test with two accounts and a guest). The optional server (Fastify, MongoDB, Redis, sync) was never deployed and is removed from the repository | ✅ |
| CI green | CI on `db3bc84` (guest only): `check` and `e2e` jobs success ([run 50714186581](https://github.com/nikshith-nooka/Fashion-Fusion-AI/actions/runs/50714186581)); the `server` job is gone with the server. The separate **Images** workflow fails its Trivy scan (6 HIGH, e.g. busybox CVE-2026-124747 in the nginx Alpine base, fixed upstream in 1.37.0-r35), as it already did on every `main` push since 19 Dec; it publishes nothing and the live site does not use the image. "Deploy" is a skipped Fly.io job (no `FLY_API_TOKEN`) | ✅ CI / ❌ Images |

## b. How the AI works

| Feature | What answers | Trained here? |
|---|---|---|
| Digital Wardrobe (photo to category, type, colour) | `facebook/dinov2-small` int8 ONNX in the browser (transformers.js), frozen, then the two logistic-regression heads; colour by k-means in CIELAB over 32 named colours | Heads: **yes**. DINOv2: pretrained, Apache-2.0. Colour: written rule |
| AI Stylist, Discover, Shop, gap finder | Rule-based ranking over 1,904 catalogue items (Fashion Product Images, MIT), with MiniLM sentence embeddings to match a mood to 7 archetypes | No (rules + pretrained embeddings) |
| FusionBot | Intent rules → stylist engine / profile / library; otherwise 53 written style notes found by MiniLM similarity; optionally a local Qwen2.5 model rephrases (own copy of the code only) | No |
| Style DNA quiz, Trend Pulse, Fashion Library | Written rules; Wikipedia page views and introductions (CC0 / CC BY-SA) | No |

## c. Stack

React 18.3 + Vite 6 + React Router 7 (data stored in IndexedDB through Dexie), Tailwind 3, framer-motion, PWA (vite-plugin-pwa). Live as static files on a Cloudflare Worker (`nikshith-fashion`, `cloudflare/prepare.mjs`). No server or API since V3.1. ML: Python 3.12, scikit-learn 1.10, features extracted in Node with the same transformers.js code the app uses.

## d. Routes (production, checked 2026-12-19)

| URL | HTTP | What the visitor gets | Status |
|---|---|---|---|
| `/`, `/discover`, `/shop`, `/shop/<id>`, `/library` … | 200 | Logged out: the sign-in/landing screen at that URL | ✅ |
| Log in from a deep link (e.g. `/wardrobe`) | — | `features/Auth.tsx:387` always navigates to `/` (or `/onboarding` after sign-up), so the page asked for is lost | ❌ |
| `/no-such-page`, `/about` | 200 | No 404 page: the app redirects unknown paths to `/` (`App.tsx:62`), and the HTTP status is 200 | ❌ |
| `/about` | 200 | No About page (model, data, metrics, limitations live only in the README) | ❌ |
| `/sitemap.xml` | **404** | Missing | ❌ |
| `/robots.txt` | 200 | `Allow: /`, no sitemap line | ⚠️ |
| Page titles | — | Every screen is titled "Fashion Fusion" | ⚠️ |

## e. Bugs

1. Log in from a deep link drops you on `/` (`Auth.tsx:387`).
2. Unknown URLs silently become `/` instead of a 404 page; the Worker answers 200 for them.
3. One `<title>` and description for every screen.

## f. Security

| Check | Result | Status |
|---|---|---|
| Secrets on `main` HEAD | None found (P0 scan, 2026-12-18) | ✅ |
| Secrets in history | Firebase key `…jqqE` in `firebase.ts` (99fc806, removed a18801f): **dead**, Google answers 400 invalid | ✅ (no action) |
| Live bundle | No API keys, no Gemini endpoint | ✅ |
| `npm audit --omit=dev` (app) | 0 vulnerabilities | ✅ |
| Admin screen | **Gone.** Until `b882af7` it was granted to any local account named "nikki" and listed every account in the browser. That commit removed it (and `/admin` is a 404 since then); V3.1 removes accounts altogether, so there is no per-user admin or account listing left. `/corrections` shows only the guest's own photo corrections | ✅ |
| Password hashes in the browser | V3.1's schema 7 deletes the `accounts` table after moving its data, so no salt or hash is left in IndexedDB (unit test checks the object stores and every row) | ✅ |

## g. Deployment

https://fashion.nikshith.cv is the Cloudflare Worker `nikshith-fashion` (deployed 2026-12-16), static files only. The old Netlify copy `nikshith-fashion.netlify.app` was deleted on 2026-12-19 and returns 404. Deploy is manual: `npm run deploy` (no CI deploy).

**Accounts: removed (V3.1, guest only).** The app is complete without a server: one guest space per browser with saved looks, wishlist and wardrobe, and `/your-data` to download or delete all of it. No D1 or other account store is planned; revisit only if cross-device sync is wanted.

## h. Fix plan

| # | Pri | Fix | Size | Status |
|---|---|---|---|---|
| 1 | P0 | Admin: no privilege from a username; the screen shows only the signed-in account's own corrections (export kept) | S | ✅ VERIFIED: unit test (another account sees none of your corrections); e2e `/admin` is a 404 |
| 2 | P0 | Log in returns to the page asked for | S | ✅ VERIFIED: e2e `routing.spec.ts` (deep link → log in → setup → `/wardrobe`; `?next=//evil.example` stays on site) |
| 3 | P0 | Real 404 page for unknown URLs, and status 404 from the Worker | S | ✅ VERIFIED live 2026-12-19: `/no-such-page`, `/admin`, `/shop/abc` → 404 with the not-found page; app pages 200 |
| 4 | P1 | Baselines for the wardrobe classifier on the same test split (majority class, nearest class centroid on the same features), in `ml/reports/garments.json`; re-run training from the pinned data to confirm the published numbers | M | ✅ VERIFIED: full re-run byte-identical; heads 0.975 / 0.901 vs nearest centroid 0.845 / 0.765 vs majority 0.308 / 0.144 |
| 5 | P1 | `/about` page: the model, data, licences, metrics and baselines, checked against `garments.json` by a test | S | ✅ VERIFIED: e2e; `tests/about.test.ts` checks the numbers against the report |
| 6 | P1 | Source labels: FusionBot replies name where the answer came from; the wardrobe check dialog says the trained classifier read the photo and that colour is a rule | S | ✅ VERIFIED: unit test per source; e2e "Source: Style library (Wikipedia)" |
| 7 | P1 | Per-screen `<title>` and description; `sitemap.xml`; robots `Sitemap:` line | S | ✅ VERIFIED live 2026-12-19 (titles in a real browser; sitemap 200, 4 URLs; robots line) |
| 8 | P2 | Shared design system (after the theme is chosen) | L | done in `7bca71f` (Ledger theme) |
| 9 | P0 | Guest only: migrate old accounts into one guest space and delete the account records; remove login, sign-up, log-out and the optional server; `/login`, `/signup`, `/admin` real 404s; `/your-data` page (download JSON, delete everything); no `/api/health` probe | M | see "Guest-only check" below |

## Live check (19 December 2026, after deploy `9fbe4488`)

Real browser on https://fashion.nikshith.cv: `/wardrobe` logged out → `/login?next=%2Fwardrobe` → sign up (device-only account, the server isn't deployed) → skip setup → `/wardrobe`, titled "Wardrobe · Fashion Fusion". A catalogue photo of black jeans was read in the browser in 7.9 s (first photo loads the model) as **Bottoms**, and the dialog says the classifier trained here read it. FusionBot "what is cottagecore" → "Source: Style library (Wikipedia)". `/about` shows 97.5 % / 93.6 % / 90.1 % / 87.8 % for the heads and the two baselines below. The live `garment-heads.json` has the same SHA-256 as the reproduced file. CI on `8489953`: check, server and e2e all success. The one console line was `/api/health` → 404: the reachability check for the optional server; V3.1 removed it (see below).

## Guest-only check (21 December 2026, after deploy `db3bc84`)

Commits `488cdf9` (migration), `770647f` (no `/health` probe), `70030c6` (no login UI, `/your-data`, route 404s), `49392f7` (server removed), `e00df60` (e2e), `db3bc84` (docs). Deployed with `npm run deploy`; `wrangler deployments list` shows version `912131db` with message `commit db3bc84`.

- **Tests:** `npm run lint` clean; `npm test` 152 of 152 (19 files); `npm run build`; `npm run e2e` 18 of 18 (14 journeys, 4 also on a phone), no retries.
- **curl on https://fashion.nikshith.cv:** `/` 200, `/your-data` 200, `/corrections` 200, `/about` 200, `/sitemap.xml` 200 (lists `/`, `/about`, `/your-data`); `/login` 404, `/signup` 404, `/admin` 404, `/api/x` 404, `/api/health` 404, `/missing.js` 404.
- **Chrome 159, fresh profile, `/`:** 20 requests, none to `/health` or `/api/`; no console error or warning and no response of 400 or above.
- **Migration in Chrome on the live site:** a schema-6 database written by hand with two accounts (salts and hashes), a sync outbox and old chats, then the new app opened. Home greets "Asha" (the account that finished setup); `/your-data` counts 2 wardrobe pieces, 2 wishlist pieces (the piece both accounts had, kept once, plus Ravi's), 1 photo correction, 2 chat messages, 3 of 7 answer groups (Asha's plus Ravi's brands); IndexedDB is at version 70 with stores `corrections, feedback, predictions, profiles, recent, saved, wardrobe, wishlist` (no `accounts`, no `outbox`), every row's uid is `guest`, no `hash` or `salt` anywhere; localStorage keeps only `ff-chat:guest` and `theme`. The JSON download has both wardrobe pieces, both wishlist pieces, the correction and both chats, and no `account` key. "Delete everything" (after the dialog) leaves every count at 0.

