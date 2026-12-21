# Fashion Fusion

A personal stylist that runs entirely in your browser. It builds ranked lists of outfits for your mood and occasion, lets you browse looks by style in Discover, lets you search the catalogue and style any piece in it, reads photos of your clothes into a digital wardrobe, finds the pieces your wardrobe is missing, works out your Style DNA, explains fashion styles, shows which styles people are reading about, and answers style questions in a chat.

There are no accounts and no server: each browser has one guest space, and your answers, wardrobe photos and looks are stored in it (IndexedDB) and never leave it. Every answer comes from a model that runs on your device, a real dataset, or a written rule. It installs as an app and works offline (see "Offline and install"). [Your data](https://fashion.nikshith.cv/your-data) shows what is stored and lets you download it or delete all of it.

An earlier Fastify + MongoDB server was removed in 49392f7; see git history.

**Live site:** https://fashion.nikshith.cv, as static files on Cloudflare.

## Screenshots

The editorial "atelier" design, in light and dark, on a 1440 px desktop and a 390 px phone. Taken from the production build (`docs/screenshots/`).

| | Light | Dark |
|---|---|---|
| Landing | ![Landing page, light](docs/screenshots/landing-1440-light.webp) | ![Landing page, dark](docs/screenshots/landing-1440-dark.webp) |
| Home | ![Home with curated looks, light](docs/screenshots/home-1440-light.webp) | ![Home with curated looks, dark](docs/screenshots/home-1440-dark.webp) |
| Outfit Studio | ![A look open in the Outfit Studio with its compatibility score, light](docs/screenshots/studio-1440-light.webp) | ![A look open in the Outfit Studio, dark](docs/screenshots/studio-1440-dark.webp) |
| Discover | ![Discover, Smart Casual looks, light](docs/screenshots/discover-1440-light.webp) | ![Discover, Smart Casual looks, dark](docs/screenshots/discover-1440-dark.webp) |

On a phone:

| Landing | Home | Studio | Discover |
|---|---|---|---|
| <img src="docs/screenshots/landing-390-light.webp" alt="Landing on a phone, light" width="180"> | <img src="docs/screenshots/home-390-light.webp" alt="Home on a phone, light" width="180"> | <img src="docs/screenshots/studio-390-light.webp" alt="A look in the Studio on a phone, light" width="180"> | <img src="docs/screenshots/discover-390-light.webp" alt="Discover on a phone, light" width="180"> |
| <img src="docs/screenshots/landing-390-dark.webp" alt="Landing on a phone, dark" width="180"> | <img src="docs/screenshots/home-390-dark.webp" alt="Home on a phone, dark" width="180"> | <img src="docs/screenshots/studio-390-dark.webp" alt="A look in the Studio on a phone, dark" width="180"> | <img src="docs/screenshots/discover-390-dark.webp" alt="Discover on a phone, dark" width="180"> |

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

## Design system

The interface is an editorial "atelier": warm ivory paper in light mode, charcoal in dark mode, a high-contrast Didone serif for display type and a plain grotesque for everything else. No gradients, no glass, no all-caps labels.

- **Tokens** (`index.css`, `tailwind.config.js`): colours as RGB variables per theme (`bg`, `surface`, `sunk`, `tile`, `line`, `ink`, `ink-2`, `ink-3`, `accent`, `camel`, `selvedge`, `ok`, `danger`); the Ledger theme shared by all my projects (cool neutrals, IBM Plex Sans for text and Plex Mono for numbers, one accent per app; Fashion Fusion's is oxblood `#8E2C3E` / `#CE6175`), with Bodoni Moda (variable, optical sizes) kept for headings and titles only; fonts bundled with Fontsource; radii of 0.5rem (cards) and 0.375rem (controls); hairline borders; `max-w-page` 88rem; `coarse:` and `can-hover:` variants so touch targets grow to 44px and hover effects stay on real pointers. Text contrast is at least 4.6:1 in both themes. Errors always show an alert icon with words, never colour alone, and the error red is clearly different from the oxblood (CIEDE2000 15). The checks live in `frontend/scripts/ledger_contrast.py` in the Smart Snack repo.
- **Components** (`components/ui.tsx`, `components/OutfitCard.tsx`, `components/Compare.tsx`, `components/Sidebar.tsx`): Button, IconButton, Chip, Field, Switch, ProductImage, EditorialImage (AVIF and WebP `srcset` with a JPEG fallback, lazy, revealed once on scroll), PageHeader, SectionHead, Rail (swipeable, scroll-snapped), Skeleton, EmptyState, ErrorNote, PriceNote, ShopNote, ConfirmDialog and Drawer (native `<dialog>`, a side panel on desktop and a bottom sheet on phones), LookCollage, LookCard, SaveLookButton, Swatches, CompareTray and CompareDrawer, TopBar and BottomTabs.
- **Motion** (`components/motion.ts`, framer-motion): shared easings, durations and springs; page transitions, image reveals, piece swaps with a short blur crossfade, the save and wishlist pop, drawers and dialogs, skeletons. `MotionConfig reducedMotion="user"` and a CSS block turn movement off for people who ask for reduced motion.
- **Routes** are code-split with `React.lazy`, so each screen loads on first visit.

### Compatibility score

The number on each look is the engine's own look score (pieces, colour harmony, occasion, style, season, your taste and your likes) relative to the best look in the same list: `round(100 x total / best total)`, so the top look is 100 and the rest show how close they come. Its parts are the engine's colour, occasion and style scores as percentages. It compares looks within one list; it is not an absolute grade (`services/studio.ts`, tested in `tests/studio.test.ts`).

### Photography

Six editorial photos from Wikimedia Commons, all CC0 or CC BY, stored in `public/editorial/` in two or three widths as AVIF and WebP with a JPEG fallback (3.2 MB in all). Product photos everywhere else are the real catalogue photos.

| Photo | Author | Licence | Source |
|---|---|---|---|
| City at night (landing) | kishjar? from Moscow, Russia (Flickr username) | CC BY 2.0 | [Moscow girl (53171626181).jpg](https://commons.wikimedia.org/wiki/File:Moscow_girl_(53171626181).jpg) |
| Red saree portrait | Biswarup Ganguly | CC BY 3.0 | [Ishita - Kolkata 2014-08-25 7517.JPG](https://commons.wikimedia.org/wiki/File:Ishita_-_Kolkata_2014-08-25_7517.JPG) |
| Street, leather and denim | Billie Grace Ward | CC BY 2.0 | [Leather Pants (25832516650).jpg](https://commons.wikimedia.org/wiki/File:Leather_Pants_(25832516650).jpg) |
| Studio rail and dress form | UNIFORM Studio | CC BY 2.0 | [Clothes rack.jpg](https://commons.wikimedia.org/wiki/File:Clothes_rack.jpg) |
| Crochet panel, Sybil Connolly jacket | Hunt Museum and Eamonn O'Mahony | CC0 | [Gold Short Jacket by Sybil Connolly - Panel Detail.jpg](https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly_-_Panel_Detail.jpg) |
| Gold short jacket by Sybil Connolly | Hunt Museum and Eamonn O'Mahony | CC0 | [Gold Short Jacket by Sybil Connolly.jpg](https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly.jpg) |

The photos are resized and re-encoded; the street photo is shown cropped to a strip and the studio photo is cropped at the bottom. The same credits are on the landing page footer and in [DATASET.md](DATASET.md).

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


## How looks are ranked

`services/outfits.ts`. Every number below is a constant in that file or in `services/feedback.ts`.

1. **Read the request.** The occasion (Stylist) or category (Discover) gives the rules: which catalogue usages fit (the first scores 1, the others 0.6), which garment types are allowed or banned, which seasons, whether a layer or a dress is likely, and garment types that must appear. Filters narrow these rules. The mood text adds style weights (MiniLM sentence embeddings against the 7 archetypes) and colour, garment and weather words.
2. **Score every allowed piece.**

| Signal | Points |
|---|---|
| Catalogue usage fits the occasion | 1 (first usage) or 0.6 |
| Usage named in the mood ("office", "gym") | +1.2 |
| Colour or garment type of a style in the mood | +0.8 x weight, +0.6 x weight |
| Colour or garment type you typed | +1.2, +0.8; a type you want to avoid -3 |
| Your Style DNA palette | +0.5 |
| A garment the category favours (e.g. sweatshirts for Streetwear) | +0.6 |
| Body shape rules | -0.4 to +0.8 |
| Already in your wardrobe | +1.5 |
| Profile answers: colour, brand, climate season, fit | +0.6, +0.6, +0.4, +0.3 |
| Your likes and dislikes | -2.6 to +2.6 (see "Likes, dislikes and not interested") |
| Seeded jitter, so "New looks" differs | 0 to 0.3 |

3. **Build candidate looks.** Every one of the best 16 tops with every one of the best 16 bottoms, plus the best 16 dresses (women's line), each with its 5 best shoes, its 3 best accessories or none, and, when the occasion or weather calls for a layer, its 2 best layers or none. Each look is scored as the sum of its pieces (a dress counts 1.8x) + 2 x colour harmony (the pairing rule below) - 0.8 if top and bottom are the same bright colour, plus a dress bias from the occasion and body shape.
4. **Drop every look that breaks a rule** (`ruleViolations`): one catalogue line only; one top and one bottom, or one dress; exactly one pair of shoes; at most one layer and one accessory; no piece twice; only allowed types; garments in season (shoes and accessories carry an unreliable season tag, so only garments count); no summer and winter pieces together; neutrals only for Minimalist; a required type present (a kurta, saree or salwar for Traditional, a layer for Winterwear); a tie only with a shirt; no sportswear (or sports-brand shoes) where neither sports nor casual wear fits.
5. **Pick a varied list** with maximal marginal relevance: each pick maximises 0.7 x score - 0.3 x likeness to the looks already picked. Likeness is the weighted share of shared pieces (dress 3, top and bottom 2, layer 1.5, shoes 1, accessory 0.5), + 0.4 if the top and bottom (or dress) have the same colours as a picked look, + 0.25 for each of top and bottom in the same colour. A top, bottom or dress is used in at most 2 looks of a list, shoes, accessories and layers in at most 6.
6. **Explain each look from its scores**: how the top and bottom colours work together, the share of pieces made for the occasion, the style staples it uses, the season, your colours or brands, and what you liked before.

The same seed gives the same list. "New looks" uses the next seed and skips every look already shown; "Show similar" adds a bonus for the colours and garment types of the chosen look and skips it. Swap and "another colour" rank pieces for one slot on their own score plus 2 x the colour harmony with the rest of the look; "another colour" keeps the garment type, shows one piece per colour and puts the same design in another colour first. Every offered piece keeps the look valid. The single-look functions (`generateOutfitsForMood`, used by Home, "Style me now" and FusionBot) still work: they rank 4 looks and return one.

### Likes, dislikes and not interested

Each like (+1), dislike (-1) or "not interested" (-1, and hidden) is stored with a time. Its weight halves every 30 days. A rated look gives its full weight to each of its pieces and its style, and shares it among the colours, garment types and brands of its pieces; a rated piece gives its full weight to itself and half to its colour, type and brand. The sums are squashed with tanh into -1 to 1. A piece then scores 1.2 x piece + 0.5 x colour + 0.4 x type + 0.5 x brand, and the style affinity x 0.4 moves that style's weight. Saved looks count as likes. "Not interested" removes the look, or every look with that piece, from lists and alternatives for good. The look view says why when feedback helped ("You've liked olive before.").

Measured over 18 requests (3 occasions x 2 lines x 3 colours, top 12 looks): after liking 3 looks of a colour, pieces in that colour went from 32 to 566 (the liked pieces come back, plus other pieces in that colour); after disliking the top 3 looks, their tops, bottoms and dresses went from 138 appearances to 0. `tests/feedback.test.ts` checks both directions, the half-life, and that hidden pieces and looks never return.

### Discover categories

Each category is a set of rules over the catalogue's usage, season, garment type and colour (`DISCOVER_CATEGORIES`).

| Category | Usages (best first) | Garments | Other rules |
|---|---|---|---|
| Casual | Casual | As Casual Hangout, without kurtas and salwars | |
| Formal | Formal, Smart Casual | Shirts, tops, trousers, skirts, dresses, blazers, formal shoes, heels, flats, watch, belt, tie, handbag | Classic style |
| Business Casual | Smart Casual, Formal, Casual | Shirts, tops, sweaters, trousers, skirts, dresses, blazers, formal and casual shoes, flats, heels, watch, belt, handbag | Classic style |
| Streetwear | Casual, Sports | T-shirts, sweatshirts, shirts, tops, jeans, track pants, shorts, jackets, casual and sports shoes, cap, backpack, sunglasses, watch | Streetwear style, favours sweatshirts, jeans, casual shoes, caps |
| Traditional | Ethnic | Kurtas, sarees, salwars with leggings, trousers or skirts, jackets, sandals, flats, heels, formal or casual shoes, jewellery, scarf, watch, handbag | Needs a kurta, saree or salwar |
| Partywear | Party, Casual, Formal | No sportswear, ethnic wear, sweaters or shorts | Glam style, favours dresses, heels, handbags, jewellery, jackets |
| Sportswear | Sports | Sports garments and shoes only | |
| Minimalist | Casual, Smart Casual, Formal | No ties, ethnic wear, track pants or caps | Neutral colours only |
| Smart Casual | Smart Casual, Casual | Shirts, t-shirts, tops, sweaters, jeans, trousers, skirts, dresses, blazers, jackets, casual and formal shoes, flats, heels, watch, belt, sunglasses, handbag | Favours shirts, jeans, trousers, watches |
| Winterwear | Casual, Smart Casual, Formal | No shorts, sandals, flip-flops, sarees, sunglasses | Autumn and winter garments; needs a jacket, blazer, sweater or sweatshirt |
| Summerwear | Casual | No layers, track pants, ties, scarves or formal shoes | Spring and summer garments |
| Date Night | Party, Casual, Smart Casual | As the Date Night occasion | |
| Wedding & Events | Ethnic, Formal, Party | Kurtas, sarees, salwars, shirts, trousers, blazers, jackets, dresses, formal shoes, heels, flats, sandals, jewellery, watch, handbag, tie, scarf | Needs a kurta, saree, salwar, blazer, dress or shirt; glam style |

Filters: style (adds weight to that archetype), colour (every look has a piece in that colour), occasion (adds that occasion's bans), weather (warm = spring and summer garments, cold = autumn and winter; the dataset tags very few garments with winter alone, so single seasons would leave most categories empty). There is no budget filter because the listings have no prices. A filter combination with no valid look (Winterwear in warm weather) shows "No looks match these filters" and a button to clear them.

## How the gap finder counts

A complete outfit is a top with a bottom (or a dress, for occasions that allow one) plus a pair of shoes, that breaks none of the outfit rules and has no colour pair that clashes (pairing score below 0.5). The finder counts these for each occasion you pick, using only your ready-to-wear pieces in those categories. Then, for each catalogue type and colour you do not own (owned pieces count even when they are not ready to wear), it adds that one piece and counts again. The gain is the difference. One colour per type is shown (the one with the biggest gain), and only gains above zero.

Measured in the browser on a 7-piece men's wardrobe (white shirt, navy blue T-shirt, blue sweater, black trousers, brown casual shoes, black formal shoes, and blue jeans marked "in the wash") for Casual, Office and Date night: **13 complete outfits now** (Casual 3, Date night 6, Office 4). Top suggestions: grey trousers +13 (3 / 6 / 4), navy blue jeans +9, navy blue shorts +9, black sandals +8, black casual shoes +8, brown formal shoes +5. The counts are checked against a brute-force count on a fixture in `tests/gaps.test.ts`.

The finder only knows the catalogue's types and colours and the written rules; it does not know your budget, sizes or what is in stock, and each suggestion is a search on Myntra, not a product page.

## Architecture

A visitor loads the React app and its models from a Cloudflare Worker, and everything else happens in the browser: the style engine and FusionBot use on-device models, and every change goes to IndexedDB. There is no API.

The two diagrams below were drawn for V2.5 and still show the optional account server (Nginx, Fastify, MongoDB, Redis, sync) that V3.0 removed; the browser half is unchanged.

![Architecture as of V2.5. Live: a visitor loads the React app and its models from a Cloudflare Worker, and everything else happens in the browser. The optional account server drawn below it was removed in V3.0.](docs/architecture.svg)

The main request, from a mood to a saved look:

![Sequence. The Outfit Studio sends the mood and occasion to the outfit engine, which turns the mood into an embedding with MiniLM, scores pieces, applies the rules and returns 24 ranked looks. Saving a look writes it to IndexedDB. The outbox and server sync steps drawn after that were removed in V3.0.](docs/outfit-request.svg)

| Path | Contents |
|---|---|
| `features/`, `components/`, `contexts/` | Screens and UI (React 18, TypeScript, Tailwind, framer-motion) |
| `services/outfits.ts` | Outfit engine: piece scores, candidate looks, rules, ranking and variety, explanations, swaps, Discover categories |
| `services/feedback.ts` | Likes, dislikes and not interested: the decayed affinity model |
| `services/styleEngine.ts` | Quiz, Style DNA, library search, trends; re-exports the outfit engine |
| `services/garments.ts`, `services/colour.ts` | Wardrobe photo reader: DINOv2 features, classifier heads, colour rule, pairing rule |
| `services/chat.ts`, `services/localChatModel.ts` | FusionBot: intents, note retrieval, optional local model |
| `services/textModel.ts` | MiniLM sentence embeddings (mood, library search, chat) |
| `services/collage.ts` | Outfit moodboard from real photos |
| `services/shop.ts` | Shop search, filters, sort, product description, similar pieces, Style this piece |
| `services/gaps.ts` | Gap finder: complete-outfit count and the gain from each missing piece |
| `services/dbService.ts` | The guest space: profile, wardrobe pieces and photos (Blobs), wishlist, saved and recent looks, feedback, predictions and corrections in IndexedDB (Dexie); the move from old accounts (schema 7); export and delete everything |
| `features/YourData.tsx` | `/your-data`: what is stored, download, delete everything |
| `cloudflare/` | Prepares the build for the live site: headers, split files, the worker and its list of app routes |
| `deploy/`, `Dockerfile`, `docker-compose.yml` | Nginx and Fly.io settings and the web image (an alternative to Cloudflare) |
| `tests/`, `e2e/` | Unit and end-to-end tests |
| `services/offline.ts`, `components/AppStatus.tsx`, `features/OfflineCard.tsx` | Offline copies of photos and models, storage, the offline indicator, the update prompt, Profile > Offline |
| `services/personalise.ts` | Onboarding choices; turns answers into mood words, home requests and the engine's Taste |
| `data/` | Catalogue (1,904 items), styles, trends, quiz, archetypes, style notes |
| `public/models/` | DINOv2-small and MiniLM (int8 ONNX), the trained heads |
| `ml/`, `scripts/` | Offline pipeline: download, prepare, extract features, train, evaluate, build data |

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

Optional chat model (512 MB download, then offline; see [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md) for why it is off by default):

```bash
npm run fetch-chat-model
```

The models the app needs (about 47 MB) and the catalogue photos (1,904 photos, 14 MB) are in the repository, so nothing else is downloaded from anywhere but the app's own server. Retraining needs Python 3.12 and about 2.5 GB of raw data; see [DATASET.md](DATASET.md).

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

## Offline and install

The app is a Progressive Web App. After one visit online it opens and works with no connection; Chrome, Edge and Android offer to install it (Profile > Offline > Install app), and on iPhone or iPad you can add it with Share > Add to Home Screen.

| What | How it is kept | Size |
|---|---|---|
| App shell: HTML, JS (with the catalogue, styles and trends data), CSS, fonts, icons | Precached when the service worker installs | 1.9 MB |
| Catalogue photos (1,904) | Cache-first on first view; up to 2,500 kept | 13.8 MB |
| Text model (MiniLM) and photo model (DINOv2-small, heads) | Cache-first on first use | 46.2 MB |
| ONNX runtime (WebAssembly) | Cache-first on first use | 25.7 MB |
| Your answers, wardrobe photos, looks | IndexedDB, as before | yours |

**Profile > Offline > Make available offline** downloads every photo and both models at once, with a progress bar, and shows the storage used (92 MB in Chrome after the download, everything included). **Remove offline data** deletes the photo and model copies; the app itself stays installed and still opens. The app also asks the browser to keep its data when space runs low (`navigator.storage.persist()`) and shows the answer as given; Chrome usually says no to a site that is not installed or bookmarked.

**Needs the internet:** only the links to other sites: "Search on Myntra" and the Wikipedia and Wikimedia source links. Offline they say "(needs internet)". Everything else works offline: Stylist, Discover, Shop, product pages, Wardrobe (reading a photo needs the photo model, so download it first or use the wardrobe once online), Saved, Wishlist, FusionBot, the Style library, Trend Pulse (its data is bundled) and Profile. The optional chat model is never cached (512 MB); offline, FusionBot answers with its notes as written.

**Updates:** a new version downloads in the background and waits. A bar says "A new version is ready" with Refresh and Later; nothing reloads by itself in the middle of what you are doing. The app checks on each visit and every hour.

**A first visit with no connection** shows the browser's own offline page: nothing from the app has been downloaded yet, so nothing of the app can run. A browser "hard reload" (Shift+reload) also skips the service worker by design; a normal reload works offline.

| | Cold (not cached, from the local server) | Warm (from the offline cache, network off) |
|---|---|---|
| Text model load | 757 ms (719 ms on a second clean profile) | 350 ms, 360 ms |
| First mood embedding batch | 168 ms | 168 ms |
| Photo model load | | 153 ms |
| Reading one wardrobe photo | | 575 ms |

Cold times here leave out the download itself: from a local server the 72 MB of model and runtime files arrive almost at once. Over a real connection add their download time (about a minute at 10 Mbit/s); the browser's network throttling does not apply to the service worker's requests, so it could not be measured that way. Lighthouse (desktop and mobile): Accessibility 100, Best Practices 100, SEO 100 after adding robots.txt (91 before). Lighthouse no longer has a PWA category. The manifest (name, 192 and 512 px icons, a maskable icon, start URL, standalone display) and a service worker that controls the page meet Chrome's install criteria, but Chrome's install prompt did not fire in the automated test browser, so the Install app button itself is untested. Home page: LCP 226 ms, CLS 0.05.

## No accounts, no server (V3.0)

Up to V2.5 the app had local accounts (PBKDF2 passwords in IndexedDB) and an optional Fastify, MongoDB and Redis server with server accounts, sync, password reset by email and cloud phrasing with Gemini. The server was never deployed. V3.0 removes both: one guest space per browser, no login, sign-up or log-out, and no API (the Worker answers `/api/*` with 404). Old local accounts are moved into the guest space on the first visit (see "Stored data"), and the server's code is in the git history before this change.

## Deploy

### The live site: Cloudflare

The web app alone, as static files with a small worker ([cloudflare/](cloudflare/README.md)). Pushing to GitHub does not publish it; the owner runs `npm run deploy`. To try the same build locally without an account:

```bash
npm run build && node cloudflare/prepare.mjs
npx wrangler@4 dev --config .cloudflare/wrangler.json --local
```

### Docker image

Not deployed today. **web** is unprivileged Nginx serving the build; `/api/` answers 404. Full guide: [docs/deploy.md](docs/deploy.md).

```bash
docker compose up -d --build  # http://localhost:8080
```

- **Nginx** (`deploy/nginx.conf.template`): hashed assets cached for a year and everything else revalidated, so `sw.js` and `index.html` are never stale; SPA fallback for routes only, so missing files are real 404s; precompressed gzip; a CSP that allows only this origin plus WebAssembly for the on-device models.
- **CI** (`.github/workflows/images.yml`): the image is built and scanned with Trivy (fails on fixable HIGH or CRITICAL) on every PR and push. On main it is pushed to GHCR as `:<sha>` and `:latest` from a job that alone has `packages: write`. Dependabot updates npm, Actions and base images weekly.
- **Fly.io** (`deploy/fly.web.toml`, `.github/workflows/deploy.yml`): one web app. Not set up: the deploy workflow does nothing until the `FLY_API_TOKEN` secret is set. The setup steps, backups, monitoring and rollback (redeploy an earlier sha) are in the guide.

## Results

**Wardrobe photo reader**, held-out test sets, scored once. Details in [MODEL_CARD_WARDROBE.md](MODEL_CARD_WARDROBE.md).

| Test set | Photos | Category accuracy | Category macro-F1 | Garment type accuracy |
|---|---|---|---|---|
| Product photos (Myntra) | 1,941 | 0.980 | 0.945 | 0.893 |
| Phone photos of real clothes | 672 | 0.960 | 0.913 | 0.925 |

**Baselines on the same 2,613 test photos** (`ml/train_garments.py`, in [ml/reports/garments.json](ml/reports/garments.json)):

| Model | Category accuracy | Category macro-F1 | Type accuracy | Type macro-F1 |
|---|---|---|---|---|
| Trained heads (the app) | 0.975 | 0.936 | 0.901 | 0.879 |
| Nearest class average of the same DINOv2 features | 0.845 | 0.767 | 0.765 | 0.731 |
| Always the most common class | 0.308 | 0.079 | 0.144 | 0.007 |

The heads beat the features-only baseline by 13 points on category and 14 on type. Re-running the whole pipeline from the pinned data (19 December 2026) gave a `garment-heads.json` byte-identical to the committed one.

Validation (used to choose settings): category macro-F1 0.936, type macro-F1 0.876. Below 0.55 confidence the item is filed as "Unknown"; 99.4 % of test photos get a category, and 97.7 % of those are right.

**Colour reader** (rule): 38.9 % exact colour name and 50.4 % same colour family on 1,906 test photos. This is the weakest part. Dark navy, charcoal and brown are often read as black.

**FusionBot note retrieval**: on 36 reworded style questions, the right note came first 88.9 % of the time and in the top 3 97.2 % of the time. 2 of the 36 were wrongly turned away as off-topic; all 10 off-topic questions were turned away. The questions were written by the same person as the notes, so treat this as a sanity check. Details in [MODEL_CARD_CHAT.md](MODEL_CARD_CHAT.md).

**Outfit engine** (`scripts/eval_engine.ts`, written to [ml/reports/engine.json](ml/reports/engine.json)): 226 requests of 24 looks each. Stylist: the 7 occasions and no occasion x 3 genders (men's, women's, either) x 5 moods (one empty), less the 3 with neither. Discover: 13 categories x 3 genders. Filtered: 70 category and filter pairs. Rules are checked again by the script, independently of the engine. Overlap is the mean Jaccard similarity of the pieces of every pair of looks in the top 12 (0 = nothing shared).

| Requests | Looks per request (min) | Under 12 looks | Distinct top/bottom colour pairs in the top 12 | Overlap in the top 12 | Rule violations |
|---|---|---|---|---|---|
| Stylist (117) | 24.0 (24) | 0 | 10.7 | 0.088 | 0 |
| Discover (39) | 24.0 (24) | 0 | 11.0 | 0.082 | 0 |
| Discover with a filter (70) | 23.0 (0) | 3 | 9.8 | 0.105 | 0 |
| All (226) | 23.7 | 3 | 10.5 | 0.092 | 0 |

5,351 looks, all distinct within their list; the same seed gives the same list for every request. The three short lists are Winterwear in warm weather (0 looks, men's and women's: the filters contradict each other) and Traditional men's in cold weather (2 looks: few ethnic garments are tagged autumn or winter). Swaps: for 673 pieces of the top 3 looks of every 4th request, every piece had at least one alternative; 1,346 swapped looks broke no rule. Another colour: 673 of 673 pieces had another colour, none broke a rule. V2.1 returned one look per press from a 289-item catalogue.

Speed: in Chrome on an Apple Silicon Mac, the first Stylist list takes 0.6 s (including loading the text model), "New looks" 90 to 110 ms, switching a Discover category 100 to 240 ms; one ranked list of 24 takes a median 60 ms and at most 330 ms (both catalogue lines). In Node the median is 54 ms and the 95th percentile 362 ms.

**Speed** (headless Chrome, Apple Silicon Mac): first outfit about 3 s (loading the text model), then well under a second; wardrobe photo about 2 s for the first, 0.45 s after.

## Rules (not models)

- **Colour pairing:** neutrals go with everything (score 1). Same colour family 0.8, neighbouring hues (within 60°) 0.75, complementary hues (150° to 210° apart) 0.65, anything else 0.2. Each bright colour family beyond two costs 0.3.
- **Occasions and categories:** each allows certain catalogue usages and bans some types (no flip-flops or track pants at the office, sportswear only where sports or casual wear fits), and sets how often a dress or a layer is suggested. The full list is under "How looks are ranked".
- **Body type:** a few common styling rules per body shape (for example, Pear: brighter tops, darker bottoms, skirts over leggings).
- **One catalogue line per look:** outfits and starter looks never mix the men's and women's lines. With no gender set, one line is picked per look.
- **Trends:** momentum = mean monthly readers of the last 3 months / the 9 months before; rank = momentum x log10(monthly readers).

## Data sources and licences

- **Fashion Product Images (Small)** by Param Aggarwal, MIT, via the 384x512 re-export by benitomartin. Myntra product listings 2011 to 2017. Used for training and for the 1,904-item catalogue.
- **Clothing dataset** by Alexey Grigorev, CC0 1.0. Used for training and the real-photo test set.
- **Wikipedia** article extracts, CC BY-SA 4.0, credited on each style with a link.
- **Wikimedia page views**, CC0.
- **DINOv2-small** (Meta), Apache-2.0; ONNX export by onnx-community.
- **all-MiniLM-L6-v2** (sentence-transformers), Apache-2.0; ONNX export by Xenova.
- **Editorial photos**: six from Wikimedia Commons, CC0, CC BY 2.0 and CC BY 3.0, credited in "Photography" above.
- **Bodoni Moda**, **IBM Plex Sans** and **IBM Plex Mono** typefaces, SIL Open Font License 1.1, via Fontsource.
- **Qwen2.5-0.5B-Instruct** (Alibaba), Apache-2.0; ONNX export by onnx-community. Not in the repository; downloaded by `npm run fetch-chat-model`.

Versions and checksums: [DATASET.md](DATASET.md) and [ml/data_manifest.json](ml/data_manifest.json).

The screenshots in `docs/screenshots/` are of this app and show catalogue photos from the Fashion Product Images dataset and the editorial photos credited above. The application code has no licence file; the datasets, models, photos and typefaces keep the licences listed here.

See also [CHANGELOG.md](CHANGELOG.md), [SECURITY.md](SECURITY.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

## Limitations

- **Narrower than a large cloud model.** The stylist can only suggest the 1,904 catalogue items or your own clothes, and only the occasions, moods and colours its rules know. FusionBot only knows its 53 notes, the styles and your profile; it cannot discuss a brand, a celebrity look or a current event. A large cloud model could do all of these, and write more varied text.
- **No new pictures.** Outfit images are collages of real product photos, not a styled photo of a person wearing the look.
- **Colour names are often wrong** on dark and very light items (see above), and the classifier knows 35 garment types.
- **Dated catalogue.** Listings are from an Indian retailer, 2011 to 2017. "Search on Myntra" opens a Myntra search for the line, colour and type (for example "men navy blue shirt"); the exact item may no longer be sold.
- **Trends are about attention, not sales.** All 10 tracked style articles were read less this year than earlier, so the ranking shows which styles held attention best.
- **No prices, sizes or stock.** The catalogue has no prices, sizes or stock, so the budget answer is stored but not used, neither Discover nor the Shop has a budget filter, and no screen shows a price or says a piece is available. The only shopping link is "Search on Myntra", a search for similar items; there are no links to Myntra product pages.
- **Thin spots in the catalogue.** Only 6 blazers passed the cleaning (4 men's, 2 women's), few garments are tagged for winter, and men's bottoms are mostly blue or black, so some lists lean on the same colours. Product names and labels in the dataset sometimes disagree; the build drops or corrects the clear cases (see [DATASET.md](DATASET.md)).
- **Your data stays in one browser.** There are no accounts, so nothing syncs between devices, and clearing the browser's site data deletes your answers and wardrobe. Download your data on the Your data page to keep a copy (the file has no photos, and there is no import yet).
- **One space per browser.** People who share a browser profile share one guest space.
- **Build-time audit findings.** `npm audit` reports 4 moderate findings in `glob` and `minimatch`, used by vite-plugin-pwa while building. Nothing shipped to users has known findings (`npm audit --omit=dev` is clean).
- **Offline needs one online visit first,** and reading wardrobe photos offline needs the photo model downloaded (Make available offline, or one photo read online). Browsers may clear offline data when space runs low unless they grant persistent storage.
