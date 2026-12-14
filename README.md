# Fashion Fusion

A personal stylist that runs entirely in your browser. It builds outfits for your mood and occasion, reads photos of your clothes into a digital wardrobe, works out your Style DNA, explains fashion styles, shows which styles people are reading about, and answers style questions in a chat.

There is no API key, no cloud AI and no account server. Accounts, profiles and wardrobe photos are stored in your browser (IndexedDB). Every answer comes from a model that runs on your device, a real dataset, or a written rule.

## What each feature uses

| Feature | How it works now |
|---|---|
| **AI Stylist** (outfits for a mood and occasion) | A rule-based planner picks slots for the occasion (top, bottom or dress, shoes, layer, accessory), then scores real catalogue items, or your own wardrobe, on occasion fit, the mood (sentence embeddings matched to 7 style archetypes, plus weather, colour and occasion words), your Style DNA palette, your body type and your profile answers (see "How your answers change your looks"). It tries the top 5 per slot in every combination and keeps the best, with colour harmony counted double. Same output as before: a name, a description, 3 to 5 items with descriptions and shop links. |
| **Outfit picture** | No image generation. A moodboard is drawn from the real product photos of the chosen pieces (or your own photos when they come from your wardrobe). |
| **Digital Wardrobe** (photo to name, category, colour) | A frozen DINOv2-small image model with two small classifiers trained here (category and garment type), plus a colour reader. If you correct an item, the correction is saved and can be exported to retrain the classifier. |
| **Style DNA quiz** | 5 questions drawn from a bank of 10. Each answer points to one of 7 archetypes; the top two give the title ("Polished Romantic"), summary, traits and a 5-colour palette. |
| **Fashion Library** | 37 styles with Wikipedia descriptions. Search by name, alias, or a description ("hiking clothes worn in the city" finds Gorpcore). A starter look is built from the catalogue. If nothing matches by name it says which style is the closest match. |
| **Trend Pulse** | Ranked from Wikipedia page views of 10 style articles over the last 12 months, with the source links. |
| **FusionBot** (chat) | Outfit requests go to the stylist, wardrobe and Style DNA questions are answered from your profile, "what is X" from the library, and everything else from 53 written style notes found by sentence similarity. Off-topic questions get a polite "not my area". Optionally, a small local language model (Qwen2.5-0.5B-Instruct) can reword the notes into a reply; it is slower and less accurate than the notes, so it is not installed by default. |
| **Accounts, onboarding, profile, admin** | Local accounts with an email and a display name (PBKDF2-hashed passwords), or guest mode. After sign-up, optional questions (collection, age range, region, styles, colours, sizes and fit, budget, brands, occasions, climate) shape the home screen and the looks. Every answer can be skipped and changed later in Profile. Looks can be saved with one tap, the last 12 looks you opened are kept, and Profile lets you download your data, clear your answers, or delete your account and everything stored for it. The admin view lists the accounts on this device and exports wardrobe corrections. |

## Screens

| Screen | Address | What it does |
|---|---|---|
| Welcome | `/` (signed out) | What the app does in three steps, with sign up, log in and guest buttons |
| Sign up, log in | `/signup`, `/login` | Email, display name and password, with an error under the field that needs fixing. Log in with your email (older accounts can use their name). There is no password recovery: accounts live in this browser only. |
| Onboarding | `/onboarding` | One question group per screen with Back, Skip and Continue, a progress bar, and "Skip setup". Ends with an offer to take the Style DNA quiz. |
| Home | `/` | A greeting, "Style me now", two looks built from your answers (rebuilt when you change an answer), your saved looks, recently viewed looks, your Style DNA, shortcuts and pieces from brands you picked |
| Stylist | `/stylist` | Outfit for a mood and occasion, from the catalogue or your wardrobe. Save any look; every look shown here goes to "Recently viewed" |
| Saved looks | `/saved` | Every look you saved with its photos, newest first. Open one in the Stylist again or remove it |
| Wardrobe | `/wardrobe` | Add photos of your clothes; edit or remove each item |
| FusionBot | `/bot` | Style questions in a chat |
| Style library | `/library` | Look up a style and get a starter look |
| Trend Pulse | `/trends` | Styles ranked by how much people read about them |
| Style DNA quiz | `/quiz` | Five questions, a style name and a palette |
| Profile | `/profile` | Every onboarding answer, editable in place, plus body shape, account, Style DNA and "Your data": download my data (JSON), clear my answers, delete my account (guests: clear guest data) |
| More | `/more` | On phones: saved looks and the other screens that are not in the bottom tab bar, theme and log out |
| Admin | `/admin` | Accounts on this device and wardrobe corrections export (admin account only) |

On phones the main screens sit in a bottom tab bar; on wider screens they are in a sidebar. Light and dark themes follow the system setting and can be switched in the app. Product photos are the real catalogue photos; shop links say "Search on Myntra" and open a search, because the listings are from 2011 to 2017 and prices or stock are not known.

**Stored data.** The IndexedDB schema is at version 3. Version 2 gave accounts an optional unique email and profiles `email`, `preferences` (the onboarding answers) and `onboarding` (done or skipped). Version 3 adds two tables: `saved` (looks you saved, one per account and set of pieces) and `recent` (the last 12 looks you opened). Each row keeps the account id, the look (name, description, pieces, moodboard picture) and a time. Upgrading from version 1 or 2 keeps every account, profile, wardrobe item, prediction and correction.

**Your data.** "Download my data" saves a JSON file with your account name and email, profile, answers, Style DNA, wardrobe details (name, category, colour; not the photos), saved looks and recently viewed looks. It never contains the password hash or any photo. "Delete my account" removes the account, profile, saved and recent looks, wardrobe predictions and corrections for that account only, then signs you out. Guests get "Clear guest data", which does the same for the guest profile.

## How your answers change your looks

Answers reach the engine as mood words and an occasion (what you could type in the Stylist) and as small score nudges on every look, on Home, in the Stylist and in FusionBot. The nudges are smaller than words you type, so a typed mood still decides the look. Measured in `tests/preferences.test.ts`: 40 seeded casual looks with and without the answer, counting matching pieces.

| Answer | What it does | Measured effect (with vs without) |
|---|---|---|
| Collection | Picks the men's or women's catalogue line | Only that line, every look |
| Styles | First two become mood words; every chosen style adds 0.3 (split) to its archetype weight | Streetwear types: 138 vs 110 |
| Colours | First two become mood words; every favourite colour scores +0.6 and the piece says "Red is one of your colours." | Red pieces: 98 vs 16. Home looks for a red profile: 124 vs 11 red pieces over 40 looks |
| Brands | Pieces from your brands score +0.6 and say "From Nike, a brand you like." Home also shows picks from them | Nike pieces: 136 vs 77 (Nike is already common in the men's line) |
| Occasions | Home builds its two looks for your first two occasions; "Style me now" uses the first; the Stylist lists yours first | Gym first: the first home look is a training kit |
| Climate | One climate adds its weather word (summer, rainy, winter); every climate favours catalogue seasons (hot: Summer; mild: Spring, Fall; cold: Winter, Fall) at +0.4 | Winter and Fall pieces: 101 vs 32 |
| Fit | The catalogue has no fit data, so fit leans on garment types: Relaxed +0.3 for sweatshirts, sweaters, kurtas, track pants, shorts, jumpsuits; Slim +0.3 for shirts, blazers, trousers, leggings; Regular changes nothing | Relaxed types: 64 vs 6. Slim types (creative day): 74 vs 18 |
| Body shape (Profile) | Existing styling rules per shape and a fit tip | Unchanged from V2.0 |
| Sizes, height | Stored and shown in Profile; the catalogue has no sizes or lengths | None |
| Budget | Stored only. The catalogue has no prices, so nothing is priced or filtered; this waits for a real product source | None |
| Age range, region | Stored for later (region could pick a local shop once one is connected) | None |


## Architecture

![Architecture: the React app in the browser calls the style engine, the wardrobe reader and FusionBot, which use MiniLM embeddings, the bundled data and IndexedDB. An offline ML pipeline on the developer machine downloads open datasets, trains the classifier and ships the heads and catalogue; exported wardrobe corrections feed back into it.](docs/architecture.svg)

| Path | Contents |
|---|---|
| `features/`, `components/`, `contexts/` | Screens and UI (React 18, TypeScript, Tailwind, framer-motion) |
| `services/styleEngine.ts` | Outfits, quiz, Style DNA, library search, trends |
| `services/garments.ts`, `services/colour.ts` | Wardrobe photo reader: DINOv2 features, classifier heads, colour rule, pairing rule |
| `services/chat.ts`, `services/localChatModel.ts` | FusionBot: intents, note retrieval, optional local model |
| `services/textModel.ts` | MiniLM sentence embeddings (mood, library search, chat) |
| `services/collage.ts` | Outfit moodboard from real photos |
| `services/dbService.ts` | Accounts, profiles, wardrobe photos, saved and recent looks, predictions and corrections in IndexedDB (Dexie); export and delete |
| `services/personalise.ts` | Onboarding choices; turns answers into mood words, home requests and the engine's Taste |
| `data/` | Catalogue (289 items), styles, trends, quiz, archetypes, style notes |
| `public/models/` | DINOv2-small and MiniLM (int8 ONNX), the trained heads |
| `ml/`, `scripts/` | Offline pipeline: download, prepare, extract features, train, evaluate, build data |

## Run it

Requirements: Node 20+.

```bash
npm install
npm run dev            # http://localhost:3000
```

```bash
npm test               # Vitest: colour rule, classifier maths, style engine, chat, storage, onboarding, personalisation, preferences, saved and recent looks, export and delete (70 tests)
npm run lint           # TypeScript check
npm run build          # production build in dist/
```

Optional chat model (512 MB download, then offline; see [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md) for why it is off by default):

```bash
npm run fetch-chat-model
```

The models the app needs (about 47 MB) and the catalogue photos (2.6 MB) are in the repository, so nothing else is downloaded. Retraining needs Python 3.12 and about 2.5 GB of raw data; see [DATASET.md](DATASET.md).

## Results

**Wardrobe photo reader**, held-out test sets, scored once. Details in [MODEL_CARD_WARDROBE.md](MODEL_CARD_WARDROBE.md).

| Test set | Photos | Category accuracy | Category macro-F1 | Garment type accuracy |
|---|---|---|---|---|
| Product photos (Myntra) | 1,941 | 0.980 | 0.945 | 0.893 |
| Phone photos of real clothes | 672 | 0.960 | 0.913 | 0.925 |

Validation (used to choose settings): category macro-F1 0.936, type macro-F1 0.876. Below 0.55 confidence the item is filed as "Unknown"; 99.4 % of test photos get a category, and 97.7 % of those are right.

**Colour reader** (rule): 38.9 % exact colour name and 50.4 % same colour family on 1,906 test photos. This is the weakest part. Dark navy, charcoal and brown are often read as black.

**FusionBot note retrieval**: on 36 reworded style questions, the right note came first 88.9 % of the time and in the top 3 97.2 % of the time. 2 of the 36 were wrongly turned away as off-topic; all 10 off-topic questions were turned away. The questions were written by the same person as the notes, so treat this as a sanity check. Details in [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md).

**Speed** (headless Chrome, Apple Silicon Mac): first outfit about 3 s (loading the text model), then well under a second; wardrobe photo about 2 s for the first, 0.45 s after.

## Rules (not models)

- **Colour pairing:** neutrals go with everything (score 1). Same colour family 0.8, neighbouring hues (within 60°) 0.75, complementary hues (150° to 210° apart) 0.65, anything else 0.2. Each bright colour family beyond two costs 0.3.
- **Occasions:** each occasion allows certain catalogue usages and bans some types (no flip-flops or track pants at the office, sportswear only at the gym), and sets how often a dress or a layer is suggested.
- **Body type:** a few common styling rules per body shape (for example, Pear: brighter tops, darker bottoms, skirts over leggings).
- **One catalogue line per look:** outfits and starter looks never mix the men's and women's lines. With no gender set, one line is picked per look.
- **Trends:** momentum = mean monthly readers of the last 3 months / the 9 months before; rank = momentum x log10(monthly readers).

## Data sources and licences

- **Fashion Product Images (Small)** by Param Aggarwal, MIT, via the 384x512 re-export by benitomartin. Myntra product listings 2011 to 2017. Used for training and for the 289-item catalogue.
- **Clothing dataset** by Alexey Grigorev, CC0 1.0. Used for training and the real-photo test set.
- **Wikipedia** article extracts, CC BY-SA 4.0, credited on each style with a link.
- **Wikimedia page views**, CC0.
- **DINOv2-small** (Meta), Apache-2.0; ONNX export by onnx-community.
- **all-MiniLM-L6-v2** (sentence-transformers), Apache-2.0; ONNX export by Xenova.
- **Qwen2.5-0.5B-Instruct** (Alibaba), Apache-2.0; ONNX export by onnx-community. Not in the repository; downloaded by `npm run fetch-chat-model`.

Versions and checksums: [DATASET.md](DATASET.md) and [ml/data_manifest.json](ml/data_manifest.json).

## Limitations

- **Narrower than a large cloud model.** The stylist can only suggest the 289 catalogue items or your own clothes, and only the occasions, moods and colours its rules know. FusionBot only knows its 53 notes, the styles and your profile; it cannot discuss a brand, a celebrity look or a current event. A large cloud model could do all of these, and write more varied text.
- **No new pictures.** Outfit images are collages of real product photos, not a styled photo of a person wearing the look.
- **Colour names are often wrong** on dark and very light items (see above), and the classifier knows 35 garment types.
- **Dated catalogue.** Listings are from an Indian retailer, 2011 to 2017. "Search on Myntra" opens a Myntra search for the product name; the exact item may no longer be sold.
- **Trends are about attention, not sales.** All 10 tracked style articles were read less this year than earlier, so the ranking shows which styles held attention best.
- **No prices.** The catalogue has no prices, so the budget answer is stored but not used.
- **Data stays on one device.** There is no sync between devices, and clearing the browser's site data deletes accounts and wardrobes.
