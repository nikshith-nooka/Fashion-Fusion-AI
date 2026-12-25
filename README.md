# Fashion Fusion

Fashion Fusion is a personal stylist that runs entirely in your browser: it builds ranked outfits for your mood and occasion, reads photos of your clothes into a digital wardrobe, and answers style questions in a chat.

[Live site](https://fashion.nikshith.cv) · [![CI](https://github.com/nikshith-nooka/Fashion-Fusion-AI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nikshith-nooka/Fashion-Fusion-AI/actions/workflows/ci.yml)

![Home with curated looks, light](docs/screenshots/home-1440-light.webp)

## What it does

- **Builds outfits for a mood and occasion.** The Stylist returns a ranked, varied list of up to 24 looks from 1,904 real catalogue items or from your own wardrobe. Each look says why it works. You can swap a piece, try another colour, like, dislike, save or hide it.
- **Lets you browse and search.** Discover has 13 categories of looks. Shop searches the catalogue, and every piece has a page with "Style this piece" and similar pieces.
- **Reads your clothes from photos.** A photo becomes a wardrobe piece with a category, garment type and colour that you can correct. The gap finder then shows which missing piece would add the most complete outfits.
- **Works out your Style DNA** from a five-question quiz, explains 37 fashion styles, and shows which styles people are reading about on Wikipedia.
- **Answers style questions in a chat** (FusionBot) from written style notes, your profile and the style library.
- **Keeps everything on your device.** There are no accounts and no server. Your answers, wardrobe photos and looks are stored in the browser (IndexedDB) and never leave it. The app installs and works offline after one visit. [Your data](https://fashion.nikshith.cv/your-data) shows what is stored and lets you download or delete it.

Every answer comes from a model that runs on your device, a real dataset, or a written rule. The catalogue is a sample of Myntra listings from 2011 to 2017, so the app shows no prices, sizes or stock.

Every feature and screen is described in [docs/features.md](docs/features.md).

## How it works

| Part | What runs |
|---|---|
| App | React 18, TypeScript, Vite, Tailwind and framer-motion, as a Progressive Web App |
| Outfit engine | Written rules and scores over the catalogue (`services/outfits.ts`). The mood text is matched to 7 style archetypes with MiniLM sentence embeddings |
| Wardrobe photo reader | A frozen DINOv2-small image model with two small classifier heads trained in this repository, plus a colour rule (`services/garments.ts`, `services/colour.ts`) |
| Chat | Intent rules and retrieval over 53 written style notes by sentence similarity. An optional local language model (Qwen2.5-0.5B-Instruct) can reword the notes; it is not installed by default |
| Models | int8 ONNX files in `public/models/`, run in the browser with `@huggingface/transformers` |
| Storage | IndexedDB through Dexie. No API |
| Live hosting | Static files on Cloudflare with a small Worker (`cloudflare/`). Published by hand with `npm run deploy` |

```mermaid
flowchart LR
  V["Visitor's browser"] -->|loads once| W["Cloudflare Worker<br/>static app, models, photos"]
  V --> E["Outfit engine<br/>rules + MiniLM embeddings"]
  V --> G["Wardrobe reader<br/>DINOv2-small + trained heads"]
  V --> C["FusionBot<br/>notes + MiniLM retrieval"]
  E --> D[("IndexedDB<br/>profile, wardrobe, looks")]
  G --> D
  C --> D
```

More detail: [docs/engine.md](docs/engine.md) (how looks are scored and ranked), [docs/architecture.md](docs/architecture.md) (diagrams and a file map), [docs/offline.md](docs/offline.md) (what is cached and how big it is).

## Results

All numbers are recorded in the repository. The method, the full tables and the caveats are in [docs/results.md](docs/results.md) and the model cards.

| What | Result | Source |
|---|---|---|
| Wardrobe reader, product photos (1,941 held-out) | Category accuracy 0.980, garment type accuracy 0.893 | [MODEL_CARD_WARDROBE.md](MODEL_CARD_WARDROBE.md) |
| Wardrobe reader, phone photos of real clothes (672 held-out) | Category accuracy 0.960, garment type accuracy 0.925 | [MODEL_CARD_WARDROBE.md](MODEL_CARD_WARDROBE.md) |
| Trained heads against the nearest-class-average baseline, same 2,613 photos | Category 0.975 vs 0.845, type 0.901 vs 0.765 | [ml/reports/garments.json](ml/reports/garments.json) |
| Colour reader (a rule) on 1,906 test photos | 38.9 % exact colour name, 50.4 % same colour family. This is the weakest part | [docs/results.md](docs/results.md) |
| FusionBot note retrieval, 36 reworded questions | Right note first 88.9 %, in the top 3 97.2 % | [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md) |
| Outfit engine, 226 requests | 0 rule violations in 5,351 looks; 3 filtered requests returned fewer than 12 looks | [ml/reports/engine.json](ml/reports/engine.json) |
| Lighthouse, desktop and mobile | Accessibility 100, Best Practices 100, SEO 100 | [docs/offline.md](docs/offline.md) |

Caveats that matter:

- The chat questions were written by the same person as the notes, so treat that number as a sanity check.
- Dark navy, charcoal and brown are often read as black by the colour reader.
- The engine's rules are checked by a script that is separate from the engine, but they are the project's own written rules, not a human judgement of style.

## Run it locally

Requirements: Node 22.12 or newer.

```bash
npm install
npm run dev            # http://localhost:3000
```

```bash
npm test               # Vitest unit tests
npm run lint           # TypeScript check
npm run build          # production build in dist/, with the service worker
npx vite preview       # serve the build; the service worker only runs in a build
```

End-to-end tests run against the production build:

```bash
npm run build
npx playwright install chromium   # once
npm run e2e
```

Docker (unprivileged Nginx serving the build):

```bash
docker compose up -d --build  # http://localhost:8080
```

The models the app needs (about 47 MB) and the catalogue photos (1,904 photos, 14 MB) are in the repository, so nothing else is downloaded. Retraining needs Python 3.12 and about 2.5 GB of raw data; see [DATASET.md](DATASET.md). The optional chat model, what each test suite covers and the deploy options are in [docs/development.md](docs/development.md) and [docs/deploy.md](docs/deploy.md).

## Project layout

```text
features/, components/, contexts/   screens and UI
services/                           outfit engine, feedback, wardrobe reader, chat, shop search, gap finder, storage, offline
data/                               catalogue (1,904 items), styles, trends, quiz, archetypes, style notes
public/models/                      DINOv2-small and MiniLM (int8 ONNX), the trained heads
public/catalog/, public/editorial/  catalogue photos and editorial photos
ml/, scripts/                       offline pipeline: download, prepare, train, evaluate (reports in ml/reports/)
tests/, e2e/                        Vitest unit tests and Playwright journeys
cloudflare/                         prepares the build for the live site, and the Worker
deploy/, Dockerfile                 Nginx and Fly.io settings and the web image (an alternative to Cloudflare)
docs/                               the guides listed below, diagrams and screenshots
```

## More documentation

| File | Contents |
|---|---|
| [docs/features.md](docs/features.md) | What each feature uses, every screen, the screenshot gallery, stored data, the move to guest-only |
| [docs/engine.md](docs/engine.md) | How answers change looks, piece and look scoring, likes and dislikes, Discover categories, the gap finder, the rules |
| [docs/design.md](docs/design.md) | Design tokens, components, motion, the compatibility score, photo credits |
| [docs/architecture.md](docs/architecture.md) | Architecture diagrams and the file map |
| [docs/offline.md](docs/offline.md) | Offline behaviour, cache sizes, load times |
| [docs/development.md](docs/development.md) | Full run guide, test suites, deploy options |
| [docs/results.md](docs/results.md) | All measured results with methods and caveats |
| [docs/limitations.md](docs/limitations.md) | Full list of limitations |
| [docs/deploy.md](docs/deploy.md), [docs/AUDIT.md](docs/AUDIT.md) | Deploy guide, audit |
| [DATASET.md](DATASET.md), [MODEL_CARD_WARDROBE.md](MODEL_CARD_WARDROBE.md), [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md) | Dataset sheet and model cards |

## Data and licences

- **Fashion Product Images (Small)** by Param Aggarwal, MIT, via the 384x512 re-export by benitomartin. Myntra product listings 2011 to 2017. Used for training and for the 1,904-item catalogue.
- **Clothing dataset** by Alexey Grigorev, CC0 1.0. Used for training and the real-photo test set.
- **Wikipedia** article extracts, CC BY-SA 4.0, credited on each style with a link.
- **Wikimedia page views**, CC0.
- **DINOv2-small** (Meta), Apache-2.0; ONNX export by onnx-community.
- **all-MiniLM-L6-v2** (sentence-transformers), Apache-2.0; ONNX export by Xenova.
- **Editorial photos**: six from Wikimedia Commons, CC0, CC BY 2.0 and CC BY 3.0, credited in [Photography](docs/design.md#photography).
- **Bodoni Moda**, **IBM Plex Sans** and **IBM Plex Mono** typefaces, SIL Open Font License 1.1, via Fontsource.
- **Qwen2.5-0.5B-Instruct** (Alibaba), Apache-2.0; ONNX export by onnx-community. Not in the repository; downloaded by `npm run fetch-chat-model`.

Versions and checksums: [DATASET.md](DATASET.md) and [ml/data_manifest.json](ml/data_manifest.json).

The screenshots in `docs/screenshots/` are of this app and show catalogue photos from the Fashion Product Images dataset and the editorial photos credited above. The application code has no licence file; the datasets, models, photos and typefaces keep the licences listed here.

See also [CHANGELOG.md](CHANGELOG.md), [SECURITY.md](SECURITY.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

## Limitations

- **Narrower than a large cloud model.** The stylist can only suggest the 1,904 catalogue items or your own clothes, and only the occasions, moods and colours its rules know. FusionBot only knows its 53 notes, the styles and your profile.
- **No new pictures.** Outfit images are collages of real product photos, not a styled photo of a person wearing the look.
- **Colour names are often wrong** on dark and very light items, and the classifier knows 35 garment types.
- **Dated catalogue.** Listings are from an Indian retailer, 2011 to 2017. "Search on Myntra" opens a search; the exact item may no longer be sold.
- **No prices, sizes or stock.** The budget answer is stored but not used.
- **Your data stays in one browser.** Nothing syncs between devices, and clearing the browser's site data deletes your answers and wardrobe.
- **Offline needs one online visit first.**

The full list is in [docs/limitations.md](docs/limitations.md).

## Licence

The application code has no licence file. The datasets, models, photos and typefaces keep the licences listed under [Data and licences](#data-and-licences).
