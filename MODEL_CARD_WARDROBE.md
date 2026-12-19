# Model card: wardrobe photo reader

Reads a photo of one clothing item and returns `{ name, category, color }`, the same fields the app used to get from a cloud model. Example: a photo of a grey pair of trousers gives `{ name: "Grey Trousers", category: "Bottoms", color: "Grey" }`.

It has three parts. The first two are trained or measured here; the colour part is a written rule.

| Part | What it is | Output |
|---|---|---|
| Image features | `facebook/dinov2-small` (ONNX export `onnx-community/dinov2-small`, int8), frozen, not fine-tuned | 768 numbers per photo: the CLS token joined with the mean of the patch tokens |
| Category head | Logistic regression (scikit-learn), standard-scaled features, scaler folded into the weights | Tops, Bottoms, Dresses, Outerwear, Footwear, Accessory, or Unknown below 0.55 confidence |
| Type head | Logistic regression on the same features | One of 35 garment types (T-Shirt, Jeans, Heels, Watch, ...). The app takes the best type inside the predicted category |
| Colour reader | Rule: drop the background ring, k-means (k = 4) in CIELAB, nearest of 32 named colours | `color`, used as the first word of `name` |

Both heads together are a 292 KB JSON file (`public/models/garment-heads.json`). The app runs everything in the browser with transformers.js. The features used for training were extracted in Node with the same library, the same model file and the same pooling code (`services/garments.ts`), so training and the app see identical inputs.

## Training data

See [DATASET.md](DATASET.md) for sources, licences and checksums.

| Source | Photos used | Train | Val | Test | Labels |
|---|---|---|---|---|---|
| Fashion Product Images (Myntra product photos, MIT) | 10,759 | 7,272 | 1,546 | 1,941 | category and type |
| Clothing dataset (phone photos of real clothes, CC0) | 4,552 | 3,211 | 669 | 672 | category; type for 12 of its 15 labels |

- At most 350 products per type from Fashion Product Images, so T-shirts (7,000+) do not swamp rare types.
- Splits are by group, so near-copies never sit on both sides: one product design in several colours is one group, and all photos sent by one person in the clothing dataset are one group.
- "Pants", "Shoes" and "Outwear" in the clothing dataset are too broad for a type, so those photos train the category head only.

## How settings were chosen

- The regularisation strength C was picked on the validation split by macro-F1 (grid 0.01, 0.03, 0.1, 0.3, 1.0). Both heads chose C = 0.03 (val macro-F1: category 0.9355, type 0.8757).
- The "Unknown" threshold is the lowest category confidence at which at least 97 % of the validation photos it names are right. It came out at 0.55.
- The test split was scored after those choices and not used for anything else.

Honesty note: the Fashion Product Images test split had also been scored once in an earlier run, before the clothing dataset finished downloading. Nothing was changed because of that score; the final run adds the clothing dataset and re-scores. After the final run, the type macro-F1 was changed to average over the types each test set actually contains (the clothing dataset has only 9). That changes no prediction and no model weight (the retrained heads were byte-identical), only how one number is averaged.

## Results (held-out test)

| Test set | Photos | Category accuracy | Category macro-F1 | Named (not Unknown) | Right when named | Type accuracy | Type macro-F1 |
|---|---|---|---|---|---|---|---|
| Product photos (Myntra) | 1,941 | 0.980 | 0.945 | 99.5 % | 98.1 % | 0.893 | 0.886 |
| Phone photos (clothing dataset) | 672 | 0.960 | 0.913 | 99.0 % | 96.5 % | 0.925 (573 typed) | 0.761 |
| Both | 2,613 | 0.975 | 0.936 | 99.4 % | 97.7 % | 0.901 | 0.879 |

Type top-3 accuracy is 0.990.

### Baselines (same test photos)

| Model | Category accuracy | Category macro-F1 | Type accuracy | Type macro-F1 |
|---|---|---|---|---|
| Trained heads | 0.975 | 0.936 | 0.901 | 0.879 |
| Nearest class centroid, same standardised features | 0.845 | 0.767 | 0.765 | 0.731 |
| Majority class | 0.308 | 0.079 | 0.144 | 0.007 |

Per test set (product photos, phone photos) in [ml/reports/garments.md](ml/reports/garments.md). The nearest-centroid baseline shows how much the DINOv2 features alone carry; the heads add 13 points of category accuracy and 14 of type accuracy over it. Reproduced from the pinned data on 2026-12-19: the retrained `garment-heads.json` is byte-identical to the committed file. Full confusion matrices and per-class F1 are in [ml/reports/garments.md](ml/reports/garments.md).

Weakest spots:

- **Outerwear on phone photos** (F1 0.65): 12 of 427 tops were called outerwear. A shirt worn open or a hoodie is genuinely close.
- **Similar types**: heels vs flats (F1 about 0.60 each), tops vs T-shirts vs dresses, blazers (F1 0.44 on phone photos, only 5 test photos).

**Colour reader** (rule, Myntra test photos, 1,906 photos with a usable colour label): 38.9 % exact colour name, 50.4 % same colour family. The labels are the shop's single "base colour" for the whole product, which is often not the colour that covers most of the photo (a navy shirt with a big print, a silver watch on a white strap). Most errors are dark shades (navy, charcoal, brown read as black) and light shades (silver and white swapped). The first version of the rule scored 22.6 % / 34.7 % on this test split. Tuning since then used the validation split only. Report: [ml/reports/colour.json](ml/reports/colour.json).

## Speed and size

In headless Chrome on an Apple Silicon Mac (WebAssembly, no GPU): about 2.0 s for the first photo (loading the 24 MB model) and about 0.45 s for each photo after that. Feature extraction in Node for training ran at about 32 ms per photo.

## User feedback loop

When someone corrects an item's name or category in Digital Wardrobe, the app stores the original prediction, its 768 features and the correction in IndexedDB. Each person can export their own corrections as JSON (More, Photo corrections, Export corrections). `ml/.venv/bin/python ml/train_garments.py --feedback corrections.json` adds them to the training split only, so test numbers stay comparable between retrains.

## Compared with the cloud model it replaces

The original app sent the photo to a large multimodal cloud model with a free-form prompt. That model can name any garment ("cropped corduroy shacket"), read a print, and describe colours like "dusty rose". This reader knows 6 categories, 35 types and 32 colour names, and its colour naming is clearly weaker. No side-by-side run against the cloud model was done, because the project no longer has an API key. In exchange it is free, private (the photo never leaves the device) and works offline.

## Licences

DINOv2-small weights: Apache-2.0. ONNX export: onnx-community, Apache-2.0. Training data: MIT and CC0, see DATASET.md.
