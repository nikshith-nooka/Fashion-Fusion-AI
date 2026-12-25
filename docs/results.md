# Results

Every measured number, how it was measured and what it does not show. The summary is in the [README](../README.md#results).

**Wardrobe photo reader**, held-out test sets, scored once. Details in [MODEL_CARD_WARDROBE.md](../MODEL_CARD_WARDROBE.md).

| Test set | Photos | Category accuracy | Category macro-F1 | Garment type accuracy |
|---|---|---|---|---|
| Product photos (Myntra) | 1,941 | 0.980 | 0.945 | 0.893 |
| Phone photos of real clothes | 672 | 0.960 | 0.913 | 0.925 |

**Baselines on the same 2,613 test photos** (`ml/train_garments.py`, in [ml/reports/garments.json](../ml/reports/garments.json)):

| Model | Category accuracy | Category macro-F1 | Type accuracy | Type macro-F1 |
|---|---|---|---|---|
| Trained heads (the app) | 0.975 | 0.936 | 0.901 | 0.879 |
| Nearest class average of the same DINOv2 features | 0.845 | 0.767 | 0.765 | 0.731 |
| Always the most common class | 0.308 | 0.079 | 0.144 | 0.007 |

The heads beat the features-only baseline by 13 points on category and 14 on type. Re-running the whole pipeline from the pinned data (19 December 2026) gave a `garment-heads.json` byte-identical to the committed one.

Validation (used to choose settings): category macro-F1 0.936, type macro-F1 0.876. Below 0.55 confidence the item is filed as "Unknown"; 99.4 % of test photos get a category, and 97.7 % of those are right.

**Colour reader** (rule): 38.9 % exact colour name and 50.4 % same colour family on 1,906 test photos. This is the weakest part. Dark navy, charcoal and brown are often read as black.

**FusionBot note retrieval**: on 36 reworded style questions, the right note came first 88.9 % of the time and in the top 3 97.2 % of the time. 2 of the 36 were wrongly turned away as off-topic; all 10 off-topic questions were turned away. The questions were written by the same person as the notes, so treat this as a sanity check. Details in [MODEL_CARD_CHAT.md](../MODEL_CARD_CHAT.md).

**Outfit engine** (`scripts/eval_engine.ts`, written to [ml/reports/engine.json](../ml/reports/engine.json)): 226 requests of 24 looks each. Stylist: the 7 occasions and no occasion x 3 genders (men's, women's, either) x 5 moods (one empty), less the 3 with neither. Discover: 13 categories x 3 genders. Filtered: 70 category and filter pairs. Rules are checked again by the script, independently of the engine. Overlap is the mean Jaccard similarity of the pieces of every pair of looks in the top 12 (0 = nothing shared).

| Requests | Looks per request (min) | Under 12 looks | Distinct top/bottom colour pairs in the top 12 | Overlap in the top 12 | Rule violations |
|---|---|---|---|---|---|
| Stylist (117) | 24.0 (24) | 0 | 10.7 | 0.088 | 0 |
| Discover (39) | 24.0 (24) | 0 | 11.0 | 0.082 | 0 |
| Discover with a filter (70) | 23.0 (0) | 3 | 9.8 | 0.105 | 0 |
| All (226) | 23.7 | 3 | 10.5 | 0.092 | 0 |

5,351 looks, all distinct within their list; the same seed gives the same list for every request. The three short lists are Winterwear in warm weather (0 looks, men's and women's: the filters contradict each other) and Traditional men's in cold weather (2 looks: few ethnic garments are tagged autumn or winter). Swaps: for 673 pieces of the top 3 looks of every 4th request, every piece had at least one alternative; 1,346 swapped looks broke no rule. Another colour: 673 of 673 pieces had another colour, none broke a rule. V2.1 returned one look per press from a 289-item catalogue.

Speed: in Chrome on an Apple Silicon Mac, the first Stylist list takes 0.6 s (including loading the text model), "New looks" 90 to 110 ms, switching a Discover category 100 to 240 ms; one ranked list of 24 takes a median 60 ms and at most 330 ms (both catalogue lines). In Node the median is 54 ms and the 95th percentile 362 ms.

**Speed** (headless Chrome, Apple Silicon Mac): first outfit about 3 s (loading the text model), then well under a second; wardrobe photo about 2 s for the first, 0.45 s after.
