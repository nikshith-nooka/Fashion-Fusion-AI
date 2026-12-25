# Features and screens

What each feature of Fashion Fusion uses, every screen and its address, the screenshot gallery, and what is stored in the browser. The short version is in the [README](../README.md).

A personal stylist that runs entirely in your browser. It builds ranked lists of outfits for your mood and occasion, lets you browse looks by style in Discover, lets you search the catalogue and style any piece in it, reads photos of your clothes into a digital wardrobe, finds the pieces your wardrobe is missing, works out your Style DNA, explains fashion styles, shows which styles people are reading about, and answers style questions in a chat.

There are no accounts and no server: each browser has one guest space, and your answers, wardrobe photos and looks are stored in it (IndexedDB) and never leave it. Every answer comes from a model that runs on your device, a real dataset, or a written rule. It installs as an app and works offline (see "Offline and install"). [Your data](https://fashion.nikshith.cv/your-data) shows what is stored and lets you download it or delete all of it.

An earlier Fastify + MongoDB server was removed in 49392f7; see git history.

## What each feature uses

| Feature | How it works now |
|---|---|
| **AI Stylist** (outfits for a mood and occasion) | A rule-based engine scores 1,904 real catalogue items, or your own wardrobe, on occasion fit, the mood (sentence embeddings matched to 7 style archetypes, plus weather, colour and occasion words), your Style DNA palette, your body type, your profile answers and your likes and dislikes. It builds every valid combination of the best pieces, scores each look (pieces plus colour harmony), and returns a ranked, varied list of up to 24 looks (see "How looks are ranked"). Each look has its photos, colour palette, style, occasion, season, a "why it works" list and shop links. Open one to swap a piece, try a piece in another colour, like, dislike, save or hide it. |
| **Discover** | 13 categories (Casual, Formal, Business Casual, Streetwear, Traditional, Partywear, Sportswear, Minimalist, Smart Casual, Winterwear, Summerwear, Date Night, Wedding & Events), each a set of catalogue rules, with filters for style, colour, occasion and weather and a "use my wardrobe" switch. Same engine and look view as the Stylist. |
| **Shop** (search the catalogue) | Text search over name, brand, type and colour (every word you type must start a word in one of them; a type or colour match ranks above a brand or name match), filters for line, category, type, colour, brand, use and season, each showing how many pieces it would leave, sort by best match or name, 24 pieces at a time with lazy-loaded photos. The catalogue is a sample of Myntra listings from 2011 to 2017, and the screen says so. |
| **Product page** | The photo and every field the catalogue has (brand, category, type, colour, line, use, season), a plain description written only from those fields, "Add to wishlist", "Search on Myntra", "Style this piece" (ranked looks built around the piece, with the piece in every look) and "Similar pieces" (same line and type, same colour first, then colours of the same family, then brand, use and season). Every catalogue piece in a look links here. |
| **Wishlist** | Pieces you want to remember, stored in this browser (IndexedDB). |
| **Outfit picture** | No image generation. A moodboard is drawn from the real product photos of the chosen pieces (or your own photos when they come from your wardrobe). |
| **Digital Wardrobe** (photo to name, category, colour) | A frozen DINOv2-small image model with two small classifiers trained here (category and garment type), plus a colour reader. After a photo is read you check the category, type and colour; any change is saved as a correction that can be exported to retrain the classifier. You can also add a piece without a photo. Each piece has category, type, colour, size, brand, seasons, notes, a favourite mark and a "ready to wear" switch: pieces that are not ready (in the wash, lent out) are left out of every look. Search, filter, select and delete in bulk. |
| **Outfits from my wardrobe** | The same engine with only your ready-to-wear pieces, per occasion. "Complete with shop pieces" fills the slots your wardrobe cannot. Looks made only of your pieces are labelled "Your wardrobe" and can be saved; Saved looks can show only those. |
| **What's missing** (gap finder) | Counts the complete outfits your ready-to-wear pieces make for the occasions you pick, then tries every catalogue type and colour you do not own yet and reports how many new complete outfits each would add, with catalogue examples and "Search on Myntra". See "How the gap finder counts". |
| **Style DNA quiz** | 5 questions drawn from a bank of 10. Each answer points to one of 7 archetypes; the top two give the title ("Polished Romantic"), summary, traits and a 5-colour palette. |
| **Fashion Library** | 37 styles with Wikipedia descriptions. Search by name, alias, or a description ("hiking clothes worn in the city" finds Gorpcore). A starter look is built from the catalogue. If nothing matches by name it says which style is the closest match. |
| **Trend Pulse** | Ranked from Wikipedia page views of 10 style articles over the last 12 months, with the source links. |
| **FusionBot** (chat) | Outfit requests go to the stylist, wardrobe and Style DNA questions are answered from your profile, "what is X" from the library, and everything else from 53 written style notes found by sentence similarity. Off-topic questions get a polite "not my area". Optionally, a small local language model (Qwen2.5-0.5B-Instruct) can reword the notes into a reply; it is slower and less accurate than the notes, so it is not installed by default. |
| **Guest space, onboarding, profile** | No accounts and no sign-up: one guest space per browser. Optional setup questions (collection, age range, region, styles, colours, sizes and fit, budget, brands, occasions, climate) shape the home screen and the looks. Every answer can be skipped and changed later in Profile. Looks can be saved with one tap, the last 12 looks you opened are kept, Profile clears your answers or likes, and Your data downloads or deletes everything. Your wardrobe photo corrections can be exported (More, Photo corrections) to retrain the classifier. |

## Screens

| Screen | Address | What it does |
|---|---|---|
| Landing | `/` (until setup is done or skipped) | An editorial front page: "Style isn't found. It's created.", "Discover your style" (the setup questions) and "Explore collections" (Discover, Shop and product pages open without setup). Below: featured collections, trending combinations and a seasonal edit (live engine output), how personal styling works, explore by occasion, Wikipedia-ranked trend stories, popular styles from the style library, the stylist chat, and a footer with photo credits |
| Onboarding | `/onboarding` | A welcome screen, then one question group per screen (collection, about you, large style cards for the 7 archetypes the engine knows, colours with a live palette, sizes and fit, budget and brands, occasions and weather) with Back, Skip and Continue. Ends with "Your style profile is ready.": a summary of your answers and the first look built from them, then home or the Style DNA quiz. |
| Home | `/` | A greeting and "Style me now", then: Curated for you (two looks from your answers), Outfit of the day (the engine's top look for your first occasion, seeded by the date, so it is the same all day), Today's inspiration (one style from the library per day), Your style universe (Style DNA, styles, colours, occasions), Trending this week (Wikipedia page views), the seasonal edit (Winterwear October to February, otherwise Summerwear), Discover's 13 edits, Recently viewed, your saved collection and pieces from brands you picked |
| Outfit Studio | `/stylist`, `/stylist?piece=<wardrobe id>` | A ranked list of looks for a mood and occasion, from the catalogue or your wardrobe, 9 per page with style, colour and season filters and a compatibility number on each. Open a look for the Studio: the pieces separately or together as a moodboard, palette, style, occasion, season, the compatibility score with its parts, "why it works", replace any piece, change a piece's colour, add or remove an accessory, similar looks, regenerate, like, dislike, save. Pick up to three looks to compare side by side. `?piece=` builds every look around one of your own pieces ("Style this piece" in Wardrobe). No prices: the sample catalogue has none, and the Studio says so |
| Discover | `/discover?c=casual` | The 13 categories, filters (inline on wide screens, in a drawer on phones), 24 ranked looks per category with compatibility numbers, comparison and the same Studio view. Open to guests |
| Saved looks | `/saved` | Every look you saved with its photos, newest first. Open one in the Stylist again or remove it |
| Shop | `/shop?q=navy+shirt&line=Men` | Search, seven filters, sort, "Show 24 more". Search and filters live in the address, so a search can be bookmarked |
| Product | `/shop/14780` | One catalogue piece: a gallery of the photo and the first three looks built around it, brand and name, the colours the same design has in the catalogue, details, description, wishlist, Search on Myntra, matching outfits, similar pieces. No prices, sizes or stock |
| Wishlist | `/wishlist` | Saved pieces with Search on Myntra and Remove |
| Wardrobe | `/wardrobe`, `?tab=looks`, `?tab=missing` | My pieces (add from a photo or without one, edit, favourite, ready to wear, search, filter, arrange by newest, colour or category, "Style this piece" on each, bulk delete), My outfits, What's missing |
| FusionBot | `/bot` | Style questions in a chat, with suggested prompts (what to wear today, a college event, match these trousers, five combinations from my wardrobe, a minimal wardrobe) that return real looks inline, a photo button that reads one piece with the wardrobe reader and styles it, history kept in this browser, and a status line: "Answering on this device: nothing you ask is sent anywhere." |
| Style library | `/library` | Look up a style and get a starter look |
| Trend Pulse | `/trends` | Styles ranked by how much people read about them |
| Style DNA quiz | `/quiz` | Five questions, a style name and a palette |
| Profile | `/profile` | Every onboarding answer, editable in place, plus body shape, Style DNA, "Start over" (clear my answers, clear likes and hidden looks, a link to Your data) and "Offline" (download photos and models, storage used, Install app) |
| Your data | `/your-data` (open before setup too) | Where Fashion Fusion stores things in this browser, how many of each are stored now, "Download my data (JSON)", and "Delete everything" behind a confirmation dialog |
| More | `/more` | On phones: shop, wishlist, saved looks, FusionBot and the other screens that are not in the bottom tab bar, Your data, About and the theme |
| Photo corrections | `/corrections` | Your own wardrobe photo corrections, exported as JSON to retrain the classifier |
| About | `/about` (open before setup too) | What answers each part of the app, the wardrobe classifier's test results next to two baselines, data and licences, limits |
| Not found | any other address, including the old `/login`, `/signup` and `/admin` | "There's nothing on this page"; the site answers these with HTTP 404 |

On a first visit, an app address (say `/wardrobe`) opens the setup questions first, and finishing or skipping them lands on that page. Every page has its own title. `sitemap.xml` lists the public pages (`/`, `/about`, `/your-data`).

On phones and tablets the main screens (Home, Discover, Studio, Wardrobe, Chat, More) sit in a bottom tab bar; on wide screens they are in a top bar. Light and dark themes follow the system setting and can be switched in the app. Product photos are the real catalogue photos; shop links say "Search on Myntra" and open a search, because the listings are from 2011 to 2017 and prices or stock are not known.

**Stored data.** The IndexedDB schema is at version 7. Version 2 gave profiles `preferences` (the onboarding answers) and `onboarding` (done or skipped). Version 3 adds `saved` (looks you saved, one per set of pieces) and `recent` (the last 12 looks you opened). Version 4 adds `feedback`: one row per like, dislike or "not interested". Version 5 moves the wardrobe out of the profile into its own `wardrobe` table (the photo stored as a JPEG `Blob`, decoded byte for byte from the old data URL, the piece id kept so predictions, corrections and saved looks still find it) and adds `wishlist`. Version 6 added a sync outbox for the old optional server.

**Version 7 (V3.0): guest only.** Earlier versions had local accounts with PBKDF2-hashed passwords. On the first visit after the update, the upgrade (one transaction, before the app reads anything) moves every account's wardrobe pieces and photos, predictions, photo corrections, recently viewed looks, likes, saved looks and wishlist into the guest space. Nothing is dropped: wardrobe ids are unique across the table, so two accounts' pieces never clash; a saved look or wishlist piece that both had is the same look or piece (same key) and is kept once. The profile that finished setup is kept, and its empty answers are filled from the others. Old accounts' FusionBot chats are joined to the guest's. Then the `accounts` table (names, emails, salts and hashes) and the `outbox` are deleted, and the old sign-in and sync keys are removed from localStorage. `tests/dbService.test.ts` checks it with two accounts and a guest: every item ends up in the guest space and no account or hash record is left in IndexedDB.

**Your data** (`/your-data`). "Download my data (JSON)" saves your profile and answers, Style DNA, wardrobe details (every field you filled in; not the photos), wishlist, saved and recently viewed looks, likes, dislikes and hidden looks, photo corrections and the FusionBot chat. "Delete everything" (after a confirmation) empties every table, removes the app's keys from localStorage, the theme included, and opens the app fresh. The offline copy of the app's files is not your data; Profile > Offline removes it.

## Screenshots

The editorial "atelier" design, in light and dark, on a 1440 px desktop and a 390 px phone. Taken from the production build (`docs/screenshots/`).

| | Light | Dark |
|---|---|---|
| Landing | ![Landing page, light](screenshots/landing-1440-light.webp) | ![Landing page, dark](screenshots/landing-1440-dark.webp) |
| Home | ![Home with curated looks, light](screenshots/home-1440-light.webp) | ![Home with curated looks, dark](screenshots/home-1440-dark.webp) |
| Outfit Studio | ![A look open in the Outfit Studio with its compatibility score, light](screenshots/studio-1440-light.webp) | ![A look open in the Outfit Studio, dark](screenshots/studio-1440-dark.webp) |
| Discover | ![Discover, Smart Casual looks, light](screenshots/discover-1440-light.webp) | ![Discover, Smart Casual looks, dark](screenshots/discover-1440-dark.webp) |

On a phone:

| Landing | Home | Studio | Discover |
|---|---|---|---|
| <img src="screenshots/landing-390-light.webp" alt="Landing on a phone, light" width="180"> | <img src="screenshots/home-390-light.webp" alt="Home on a phone, light" width="180"> | <img src="screenshots/studio-390-light.webp" alt="A look in the Studio on a phone, light" width="180"> | <img src="screenshots/discover-390-light.webp" alt="Discover on a phone, light" width="180"> |
| <img src="screenshots/landing-390-dark.webp" alt="Landing on a phone, dark" width="180"> | <img src="screenshots/home-390-dark.webp" alt="Home on a phone, dark" width="180"> | <img src="screenshots/studio-390-dark.webp" alt="A look in the Studio on a phone, dark" width="180"> | <img src="screenshots/discover-390-dark.webp" alt="Discover on a phone, dark" width="180"> |

## No accounts, no server (V3.0)

Up to V2.5 the app had local accounts (PBKDF2 passwords in IndexedDB) and an optional Fastify, MongoDB and Redis server with server accounts, sync, password reset by email and cloud phrasing with Gemini. The server was never deployed. V3.0 removes both: one guest space per browser, no login, sign-up or log-out, and no API (the Worker answers `/api/*` with 404). Old local accounts are moved into the guest space on the first visit (see "Stored data"), and the server's code is in the git history before this change.
