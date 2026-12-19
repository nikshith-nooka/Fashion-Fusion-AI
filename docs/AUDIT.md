# Audit: Fashion Fusion

Audited 19 December 2026 against `main` at `9e1d51e`. Every status has the evidence next to it.
Labels: ✅ VERIFIED · ⚠️ PARTIAL · ❌ BROKEN/MISSING · ❓ NOT VERIFIED.

## a. Claimed vs actual

| Claim | Actual | Status |
|---|---|---|
| Wardrobe photos are read by "two small classifiers trained here" on DINOv2 features | Real. `public/models/garment-heads.json` (297 KB) holds a 6-class category head and a 35-class type head; `ml/train_garments.py` trains them (scaled multinomial logistic regression, seed 42, C chosen on val by macro-F1); `ml/reports/garments.json` has per-class test metrics and confusion matrices. Committed 2026-12-14 with the training script | ✅ |
| Trained on licensed data | Fashion Product Images 384x512 re-export (MIT, pinned HF revision `2bb740f…`, SHA-256 per shard in `ml/data_manifest.json`) and the Clothing dataset (CC0, pinned commit `7ed86a9…`). Grouped 70/15/15 splits so near-copies never straddle splits | ✅ (re-run: see h) |
| Test results: category accuracy 0.975, macro-F1 0.936, type accuracy 0.901 (both test sets) | Matches `ml/reports/garments.json`. **No baseline** (majority class or a simpler model) is reported, so the numbers can't be judged against anything | ⚠️ |
| "Every answer comes from a model that runs on your device, a real dataset, or a written rule" | True for the live site: the bundle contains no API key and no Gemini endpoint (checked 2026-12-19). Gemini is used only by the optional server (`server/src/ai.ts`), which is not deployed | ✅ |
| The app says which of those an answer came from | Partly. Discover, Shop, Trend Pulse and the landing page name the catalogue, written rules or Wikipedia. **FusionBot replies carry no source** (`services/chat.ts:99`, `Reply = { text, looks }`), though they come from five different places (rules over the catalogue, the style library, style notes by sentence similarity, an optional local LLM, optional cloud AI). The wardrobe "Check what we read" dialog doesn't say a trained classifier read the photo | ⚠️ |
| Accounts | Local accounts in IndexedDB (PBKDF2) plus guest mode, as the README says. The optional server (Fastify, MongoDB, Redis, argon2id, sync) is real and tested in CI, but **not deployed**, which the README states | ✅ |
| CI green | Latest `main` run: `check`, `server` and `e2e` jobs all success ([run 49961878464](https://github.com/nikshith-nooka/Fashion-Fusion-AI/actions/runs/49961878464)). The "Deploy" workflow also shows success, but it is a skipped Fly.io job (no `FLY_API_TOKEN`), so it deploys nothing | ✅ / note |

## b. How the AI works

| Feature | What answers | Trained here? |
|---|---|---|
| Digital Wardrobe (photo to category, type, colour) | `facebook/dinov2-small` int8 ONNX in the browser (transformers.js), frozen, then the two logistic-regression heads; colour by k-means in CIELAB over 32 named colours | Heads: **yes**. DINOv2: pretrained, Apache-2.0. Colour: written rule |
| AI Stylist, Discover, Shop, gap finder | Rule-based ranking over 1,904 catalogue items (Fashion Product Images, MIT), with MiniLM sentence embeddings to match a mood to 7 archetypes | No (rules + pretrained embeddings) |
| FusionBot | Intent rules → stylist engine / profile / library; otherwise 53 written style notes found by MiniLM similarity; optionally a local Qwen2.5 model rephrases; optionally cloud Gemini via the server | No |
| Style DNA quiz, Trend Pulse, Fashion Library | Written rules; Wikipedia page views and introductions (CC0 / CC BY-SA) | No |

## c. Stack

React 18.3 + Vite 6 + React Router 7 (data stored in IndexedDB through Dexie), Tailwind 3, framer-motion, PWA (vite-plugin-pwa). Live as static files on a Cloudflare Worker (`nikshith-fashion`, `cloudflare/prepare.mjs`). Optional server: Fastify 5, zod, MongoDB, Redis, BullMQ, argon2id, sharp. ML: Python 3.12, scikit-learn 1.10, features extracted in Node with the same transformers.js code the app uses.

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
| Admin screen | Granted to any local account whose **username is "nikki"** (`App.tsx:57`). It lists **every account stored in this browser** (`AdminStats.tsx:24`, `getAllUsers()`), so on a shared computer anyone who signs up as "nikki" sees the other people's accounts. Local only (the server has no admin route) | ❌ |
| Optional server | argon2id, opaque cookie sessions in Redis, CSRF token, rate limits, zod validation, CORS to one origin; tested in CI. Not deployed, so not exposed | ✅ (not live) |

## g. Deployment

https://fashion.nikshith.cv is the Cloudflare Worker `nikshith-fashion` (deployed 2026-12-16), static files only. The old Netlify copy `nikshith-fashion.netlify.app` was deleted on 2026-12-19 and returns 404. Deploy is manual: `npm run deploy` (no CI deploy).

**Accounts on D1: not needed.** The app is complete without a server: local accounts or guest mode, with saved looks, wishlist and wardrobe in the browser. Its "history" (saved looks) is per device by design. Moving the optional server's sync (profiles, saved looks, wishlist, wardrobe photos) onto D1 would be a large port for a feature nobody uses yet. Revisit if cross-device sync is wanted.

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
| 8 | P2 | Shared design system (after the theme is chosen) | L | waiting for the theme pick |

## Live check (19 December 2026, after deploy `9fbe4488`)

Real browser on https://fashion.nikshith.cv: `/wardrobe` logged out → `/login?next=%2Fwardrobe` → sign up (device-only account, the server isn't deployed) → skip setup → `/wardrobe`, titled "Wardrobe · Fashion Fusion". A catalogue photo of black jeans was read in the browser in 7.9 s (first photo loads the model) as **Bottoms**, and the dialog says the classifier trained here read it. FusionBot "what is cottagecore" → "Source: Style library (Wikipedia)". `/about` shows 97.5 % / 93.6 % / 90.1 % / 87.8 % for the heads and the two baselines below. The live `garment-heads.json` has the same SHA-256 as the reproduced file. CI on `8489953`: check, server and e2e all success. The one console line is `/api/health` → 404: the reachability check for the optional server, which this site doesn't run (unchanged behaviour).
