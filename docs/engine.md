# How looks are built and ranked

The outfit engine in full: how setup answers change looks, how pieces and looks are scored, the Discover categories, the gap finder and the written rules.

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

## Rules (not models)

- **Colour pairing:** neutrals go with everything (score 1). Same colour family 0.8, neighbouring hues (within 60°) 0.75, complementary hues (150° to 210° apart) 0.65, anything else 0.2. Each bright colour family beyond two costs 0.3.
- **Occasions and categories:** each allows certain catalogue usages and bans some types (no flip-flops or track pants at the office, sportswear only where sports or casual wear fits), and sets how often a dress or a layer is suggested. The full list is under "How looks are ranked".
- **Body type:** a few common styling rules per body shape (for example, Pear: brighter tops, darker bottoms, skirts over leggings).
- **One catalogue line per look:** outfits and starter looks never mix the men's and women's lines. With no gender set, one line is picked per look.
- **Trends:** momentum = mean monthly readers of the last 3 months / the 9 months before; rank = momentum x log10(monthly readers).
