# Data

Everything the app shows or learned from comes from the sources below. Raw downloads live in `ml/data/` (git-ignored, about 2.3 GB). What the app needs at runtime is small and committed: `data/*.json`, `public/catalog/*.jpg` and `public/models/`.

## Sources

| Source | Used for | Size used | Licence | Version |
|---|---|---|---|---|
| [Fashion Product Images (Small)](https://www.kaggle.com/datasets/paramaggarwal/fashion-product-images-small), 384x512 re-export [benitomartin/fashion-product-images-small-384x512](https://huggingface.co/datasets/benitomartin/fashion-product-images-small-384x512) | Wardrobe classifier training, the shop catalogue | 44,072 products in the source; 10,759 photos for training; 1,904 in the catalogue | MIT (Param Aggarwal) | revision `2bb740f8dddd4ee43738bb2b6b4ed4dbb07a3bbe` |
| [Clothing dataset (full)](https://github.com/alexeygrigorev/clothing-dataset) | Wardrobe classifier training and a real-photo test set | 5,403 photos in the source; 4,552 used | CC0 1.0 (Alexey Grigorev) | commit `7ed86a9cc56763b6acb35e41cb35184e43a5d218` |
| English Wikipedia article extracts | Fashion Library descriptions, trend blurbs | 35 articles | CC BY-SA 4.0 | fetched 2026-12-14 |
| [Wikimedia page views API](https://wikimedia.org/api/rest_v1/) | Trend Pulse ranking | 10 articles x 12 months (Dec 2025 to Nov 2026) | CC0 | fetched 2026-12-14 |
| Written for this app | Quiz (10 questions), 7 style archetypes, 53 FusionBot style notes, occasion and body-type rules, key elements of each style, descriptions of Grandmillennial and Barbiecore | | same as the code | `data/*.ts`, `services/styleEngine.ts` |

Checksums of every downloaded file are in [ml/data_manifest.json](ml/data_manifest.json), written by `ml/download.py`.

## Fashion Product Images

Real product listings from the Indian retailer Myntra, 2011 to 2017: a studio photo, gender, article type, base colour, season, usage and product name. The 384x512 re-export has the same rows and labels as the original Kaggle dataset at a higher resolution.

**Wardrobe training set** (`ml/prepare.py`):

- 47 article types are mapped to 35 garment types (for example Tunics to Top, Capris to Trousers), and each type to one of 6 categories. Personal care, innerwear and very rare types are dropped.
- At most 350 products per type are kept, chosen at random (seed 42).
- Split 70/15/15 by design: the product name with the colour removed is the group, so "Nike Men Blue T-shirt" and "Nike Men Red T-shirt" always land in the same split.
- Result: 10,759 photos (train 7,272, val 1,546, test 1,941). Accessory 3,660, Footwear 2,450, Tops 1,962, Bottoms 1,693, Dresses 716, Outerwear 278.

**Shop catalogue** (`ml/build_catalog.py`, report in [ml/reports/catalog.json](ml/reports/catalog.json)): 1,904 items, 853 men's and 1,051 women's, from the same download (revision above, MIT). Steps:

1. **Normalise.** 54 article types map to 37 garment types (for example Tunics to Top; Patiala, Salwar, Churidar and "Salwar and Dupatta" to Salwar; Bangle and Bracelet to Bracelet; Mufflers to Scarf). Base colours map to the app's 32 colour names (Grey Melange to Grey, Burgundy to Maroon, Bronze to Brown and so on; "Multi" is dropped). Unisex items are given to one line. When the name says "formal shoes", "casual shoes" or "sports shoes", the name sets the shoe type (the dataset labels "Windsor Men Black Formal Shoes" as casual shoes, for example).
2. **Clean.** Skip listings whose name names a different colour than the label ("Blue Party Jeans" labelled White; 3,953 skipped) or a different garment ("flats" labelled Heels, "sneakers" labelled Formal Shoes; 486), and listings with a usage or colour the app doesn't use (332).
3. **Validate every photo.** It must decode, be at least 200x260 with a portrait aspect ratio of 0.6 to 0.9, and not be blank (grey-level standard deviation of at least 8). 43 blank photos and 2 odd sizes were dropped.
4. **Remove near-duplicates.** Within a line, a product name with the same colour is kept once, whatever the type. Within a line and type, a photo whose 64-bit difference hash is within 3 bits of a kept photo of the same colour is a re-listing and is dropped. On the first full build this dropped about 250 photos and 220 repeated names; later builds keep the existing items, so `catalog.json` counts only what each build dropped.
5. **Pick a balanced set.** A quota per line and garment type (for example 90 men's shirts, 80 dresses, 45 sarees). Items already in the previous catalogue are kept first, so saved looks keep their photos; then the build takes one item per usage in turn, and within a usage the least-used colour first (seed 7). Men's blazers (4 of 15) and women's blazers (2 of 5) are below quota: few blazer listings pass the cleaning.
6. **Brand.** Each item gets a `brand` from its name: the longest leading phrase that is a common brand head in the dataset (at least 20 names), else the words before the gender word ("Peter England Men Blue Shirt" gives Peter England). 201 brands; the most common are Nike, Fabindia, Adidas, Puma and United Colors of Benetton.
7. **Photos** are resized to 240x320 JPEG (quality 80), 7.4 kB on average, 14 MB in total. Photos no longer in the catalogue are deleted.

| | Count |
|---|---|
| Categories | Tops 585, Bottoms 420, Footwear 361, Accessory 320, Dresses 137, Outerwear 81 |
| Usage | Casual 1,010, Ethnic 320, Sports 305, Formal 221, Smart Casual 32, Party 16 |
| Season | Summer 926, Fall 696, Winter 242, Spring 40 |
| Most common colours | Black 220, Blue 156, Brown 128, Grey 127, Navy Blue 113, White 106, Red 93 (32 colours in all) |

Per-type counts for each line are in the report. "Search on Myntra" links open a Myntra search for the item's colour and type. The listings have no prices.

Known issues: the catalogue is dated (2011 to 2017 listings), Indian-market, and one product photo per item. The base colour describes the whole product, so a print or a two-tone item has one colour label. The season tag is when the listing ran, not what the garment is for; very few garments are tagged Winter, so the app pairs seasons (warm, cold). Usage labels are sometimes off (sports-brand sandals labelled Casual), which is why the engine also treats shoes from sports brands as sportswear.

## Clothing dataset

Phone photos of real clothes, sent in by volunteers and labelled by hand into 20 classes. 15 classes are used. Kids' clothes and the classes Body, Other, Skip, Not sure and Undershirt are dropped. "Pants", "Shoes" and "Outwear" are too broad for a type and only train the category. Split 70/15/15 by sender, so one person's photos stay together. Result: 4,552 photos (train 3,211, val 669, test 672). Tops 2,290, Bottoms 1,037, Outerwear 384, Footwear 371, Dresses 309, Accessory 161.

This is the closer match to what people upload, so it has its own row in the test results.

## Wikipedia and page views

`ml/build_styles.py` builds `data/styles.json` with 37 styles. For 35 of them the description is the lead of the English Wikipedia article (CC BY-SA 4.0; each style links its article as the source). The Grandmillennial and Barbiecore descriptions are written for this app, because Wikipedia has no article on the fashion sense. Aliases, key elements, colours and garment types are written for this app.

`ml/fetch_trends.py` downloads monthly page views (human readers, all platforms) for the 10 styles marked as trends. Momentum is the mean of the last 3 months divided by the mean of the 9 months before. The app ranks by momentum times log10(monthly readers) and shows the top 5. All 10 styles have momentum below 1 in this window: general readership of these articles fell. The ranking is about relative interest, not proof that a style is growing.

## Editorial photographs

Six photos for the landing page, onboarding and empty states, downloaded on 2026-12-14 from Wikimedia Commons through its public API (HTTPS, generic client name), checked for licence, then resized and re-encoded (AVIF and WebP at two or three widths, plus one JPEG fallback). They live in `public/editorial/`, 3.2 MB in all. Nothing is hotlinked.

| File prefix | Commons file | Author | Licence | Original size | Bytes in repo (all variants) |
|---|---|---|---|---|---|
| `night-city` | [Moscow girl (53171626181).jpg](https://commons.wikimedia.org/wiki/File:Moscow_girl_(53171626181).jpg) | kishjar? from Moscow, Russia (Flickr username) | CC BY 2.0 | 4016 x 6016 | 338,117 |
| `saree` | [Ishita - Kolkata 2014-08-25 7517.JPG](https://commons.wikimedia.org/wiki/File:Ishita_-_Kolkata_2014-08-25_7517.JPG) | Biswarup Ganguly | CC BY 3.0 | 3636 x 4989 | 535,240 |
| `hero-street` | [Leather Pants (25832516650).jpg](https://commons.wikimedia.org/wiki/File:Leather_Pants_(25832516650).jpg) | Billie Grace Ward from New York, USA | CC BY 2.0 | 3779 x 2524 | 536,974 |
| `studio-rail` | [Clothes rack.jpg](https://commons.wikimedia.org/wiki/File:Clothes_rack.jpg) | UNIFORM Studio | CC BY 2.0 | 2400 x 1541 | 235,142 |
| `lace-detail` | [Gold Short Jacket by Sybil Connolly - Panel Detail.jpg](https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly_-_Panel_Detail.jpg) | Hunt Museum and Eamonn O'Mahony | CC0 | 4928 x 3280 | 837,898 |
| `atelier-jacket` | [Gold Short Jacket by Sybil Connolly.jpg](https://commons.wikimedia.org/wiki/File:Gold_Short_Jacket_by_Sybil_Connolly.jpg) | Hunt Museum and Eamonn O'Mahony | CC0 | 3280 x 4928 | 771,264 |

Changes: resized; `studio-rail` is cropped to the top 85.5% to remove an empty table edge; `hero-street` is only shown as a bottom-cropped strip. CC BY credits are on the landing page footer and in the README.

## Rebuilding

```bash
uv venv ml/.venv --python 3.12 && uv pip install --python ml/.venv/bin/python -r ml/requirements.txt
ml/.venv/bin/python ml/download.py          # datasets (resumable), checks SHA-256, writes ml/data_manifest.json
ml/.venv/bin/python ml/prepare.py           # labels.csv and the resized training photos
node scripts/extract_features.ts            # DINOv2 features for every photo (~11 min)
ml/.venv/bin/python ml/train_garments.py    # heads, test report
ml/.venv/bin/python ml/build_catalog.py     # shop catalogue and ml/reports/catalog.json
npx vite-node scripts/eval_engine.ts        # outfit engine report: ml/reports/engine.json
ml/.venv/bin/python ml/build_styles.py      # style library (needs internet)
ml/.venv/bin/python ml/fetch_trends.py      # trend data (needs internet)
```
