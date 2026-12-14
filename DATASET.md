# Data

Everything the app shows or learned from comes from the sources below. Raw downloads live in `ml/data/` (git-ignored, about 2.3 GB). What the app needs at runtime is small and committed: `data/*.json`, `public/catalog/*.jpg` and `public/models/`.

## Sources

| Source | Used for | Size used | Licence | Version |
|---|---|---|---|---|
| [Fashion Product Images (Small)](https://www.kaggle.com/datasets/paramaggarwal/fashion-product-images-small), 384x512 re-export [benitomartin/fashion-product-images-small-384x512](https://huggingface.co/datasets/benitomartin/fashion-product-images-small-384x512) | Wardrobe classifier training, the shop catalogue | 44,072 products in the source; 10,759 photos for training; 289 in the catalogue | MIT (Param Aggarwal) | revision `2bb740f8dddd4ee43738bb2b6b4ed4dbb07a3bbe` |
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

**Shop catalogue** (`ml/build_catalog.py`): 289 items (130 men's, 159 women's) picked by a fixed quota per gender and type, rotating over usage (Casual, Formal, Ethnic, Sports, Party, Smart Casual) and colour so the stylist has variety. Listings whose name names a different colour than their label ("Blue Party Jeans" labelled White) are skipped. Photos are resized to 240x320 (about 9 kB each, 2.6 MB in total). "Buy Now" links open a Myntra search for the item's name.

Known issues: the catalogue is dated (2011 to 2017 listings), Indian-market, and one product photo per item. Black is the most common colour (63 items). The base colour describes the whole product, so a print or a two-tone item has one colour label.

## Clothing dataset

Phone photos of real clothes, sent in by volunteers and labelled by hand into 20 classes. 15 classes are used. Kids' clothes and the classes Body, Other, Skip, Not sure and Undershirt are dropped. "Pants", "Shoes" and "Outwear" are too broad for a type and only train the category. Split 70/15/15 by sender, so one person's photos stay together. Result: 4,552 photos (train 3,211, val 669, test 672). Tops 2,290, Bottoms 1,037, Outerwear 384, Footwear 371, Dresses 309, Accessory 161.

This is the closer match to what people upload, so it has its own row in the test results.

## Wikipedia and page views

`ml/build_styles.py` builds `data/styles.json` with 37 styles. For 35 of them the description is the lead of the English Wikipedia article (CC BY-SA 4.0; each style links its article as the source). The Grandmillennial and Barbiecore descriptions are written for this app, because Wikipedia has no article on the fashion sense. Aliases, key elements, colours and garment types are written for this app.

`ml/fetch_trends.py` downloads monthly page views (human readers, all platforms) for the 10 styles marked as trends. Momentum is the mean of the last 3 months divided by the mean of the 9 months before. The app ranks by momentum times log10(monthly readers) and shows the top 5. All 10 styles have momentum below 1 in this window: general readership of these articles fell. The ranking is about relative interest, not proof that a style is growing.

## Rebuilding

```bash
uv venv ml/.venv --python 3.12 && uv pip install --python ml/.venv/bin/python -r ml/requirements.txt
ml/.venv/bin/python ml/download.py          # datasets (resumable), checks SHA-256, writes ml/data_manifest.json
ml/.venv/bin/python ml/prepare.py           # labels.csv and the resized training photos
node scripts/extract_features.ts            # DINOv2 features for every photo (~11 min)
ml/.venv/bin/python ml/train_garments.py    # heads, test report
ml/.venv/bin/python ml/build_catalog.py     # shop catalogue
ml/.venv/bin/python ml/build_styles.py      # style library (needs internet)
ml/.venv/bin/python ml/fetch_trends.py      # trend data (needs internet)
```
