# Wardrobe classifier: test report (2026-12-19)

Features: dinov2-small int8 ONNX, [CLS, mean patch] (768).
Split sizes: {'fpi/train': 7272, 'fpi/test': 1941, 'fpi/val': 1546, 'cd/train': 3211, 'cd/val': 669, 'cd/test': 672}. Feedback rows in train: 0.

## Selection (val)

- category: C = 0.03; val C=0.01: F1 0.9293, C=0.03: F1 0.9355, C=0.1: F1 0.9224, C=0.3: F1 0.9198, C=1.0: F1 0.9161
- type: C = 0.03; val C=0.01: F1 0.8594, C=0.03: F1 0.8757, C=0.1: F1 0.8688, C=0.3: F1 0.8674, C=1.0: F1 0.8649

Unsure threshold (category confidence): 0.55

## Test (scored once)

| set | photos | category acc | category macro-F1 | named | right when named | type acc | type macro-F1 |
|---|---|---|---|---|---|---|---|
| fpi | 1941 | 0.9799 | 0.9447 | 0.9954 | 0.9808 | 0.8934 | 0.8864 |
| cd | 672 | 0.9598 | 0.9127 | 0.9896 | 0.9654 | 0.925 | 0.761 |
| all | 2613 | 0.9747 | 0.9356 | 0.9939 | 0.9769 | 0.9006 | 0.8785 |

## Baselines (same test photos)

| model | set | category acc | category macro-F1 | type acc | type macro-F1 |
|---|---|---|---|---|---|
| trained heads | fpi | 0.9799 | 0.9447 | 0.8934 | 0.8864 |
| majority class | fpi | 0.1947 | 0.0543 | 0.034 | 0.0019 |
| nearest centroid | fpi | 0.8676 | 0.7962 | 0.7831 | 0.7257 |
| trained heads | cd | 0.9598 | 0.9127 | 0.925 | 0.761 |
| majority class | cd | 0.6354 | 0.1295 | 0.5148 | 0.0755 |
| nearest centroid | cd | 0.7812 | 0.695 | 0.7016 | 0.5027 |
| trained heads | all | 0.9747 | 0.9356 | 0.9006 | 0.8785 |
| majority class | all | 0.3081 | 0.0785 | 0.1436 | 0.0072 |
| nearest centroid | all | 0.8454 | 0.7672 | 0.7645 | 0.7311 |

### fpi: per-class F1

Category: Tops 0.957, Bottoms 0.987, Dresses 0.898, Outerwear 0.831, Footwear 0.999, Accessory 0.997

Type: Heels 0.6, Flats 0.602, Top 0.673, T-Shirt 0.782, Dress 0.786, Leggings 0.786, Casual Shoes 0.796, Sandals 0.814, Jacket 0.831, Track Pants 0.847, Skirt 0.857, Sweatshirt 0.863, Sweater 0.871, Flip Flops 0.872, Trousers 0.88, Sports Shoes 0.884, Kurta 0.886, Jeans 0.913, Shorts 0.917, Handbag 0.944, Backpack 0.952, Wallet 0.958, Necklace 0.961, Shirt 0.964, Formal Shoes 0.966, Saree 0.98, Earrings 0.983, Belt 0.989, Scarf 0.993, Watch 0.993, Tie 0.995, Cap 1.0, Jumpsuit 1.0, Sunglasses 1.0

| true \ predicted | Tops | Bottoms | Dresses | Outerwear | Footwear | Accessory |
|---|---|---|---|---|---|---|
| Tops | 363 | 1 | 8 | 6 | 0 | 0 |
| Bottoms | 1 | 263 | 3 | 0 | 0 | 0 |
| Dresses | 9 | 2 | 97 | 0 | 0 | 0 |
| Outerwear | 5 | 0 | 0 | 27 | 0 | 0 |
| Footwear | 0 | 0 | 0 | 0 | 356 | 0 |
| Accessory | 3 | 0 | 0 | 0 | 1 | 796 |

### cd: per-class F1

Category: Tops 0.973, Bottoms 0.976, Dresses 0.928, Outerwear 0.65, Footwear 0.98, Accessory 0.97

Type: Top 0.0, Blazer 0.444, Sweatshirt 0.667, Dress 0.935, Shirt 0.948, T-Shirt 0.948, Skirt 0.954, Cap 0.97, Shorts 0.983

| true \ predicted | Tops | Bottoms | Dresses | Outerwear | Footwear | Accessory |
|---|---|---|---|---|---|---|
| Tops | 411 | 2 | 1 | 12 | 0 | 1 |
| Bottoms | 0 | 123 | 2 | 0 | 0 | 0 |
| Dresses | 5 | 1 | 58 | 0 | 0 | 0 |
| Outerwear | 2 | 0 | 0 | 13 | 0 | 0 |
| Footwear | 0 | 1 | 0 | 0 | 24 | 0 |
| Accessory | 0 | 0 | 0 | 0 | 0 | 16 |

### all: per-class F1

Category: Tops 0.965, Bottoms 0.983, Dresses 0.909, Outerwear 0.762, Footwear 0.997, Accessory 0.997

Type: Blazer 0.444, Heels 0.6, Flats 0.602, Top 0.633, Leggings 0.786, Jacket 0.794, Casual Shoes 0.796, Sandals 0.814, Sweatshirt 0.826, Track Pants 0.847, Dress 0.864, Sweater 0.871, Flip Flops 0.872, Trousers 0.88, Sports Shoes 0.884, Kurta 0.886, Jeans 0.913, Skirt 0.916, T-Shirt 0.917, Shorts 0.94, Handbag 0.944, Backpack 0.952, Shirt 0.954, Wallet 0.958, Necklace 0.961, Formal Shoes 0.966, Saree 0.98, Earrings 0.983, Belt 0.989, Cap 0.993, Scarf 0.993, Watch 0.993, Tie 0.995, Jumpsuit 1.0, Sunglasses 1.0

| true \ predicted | Tops | Bottoms | Dresses | Outerwear | Footwear | Accessory |
|---|---|---|---|---|---|---|
| Tops | 774 | 3 | 9 | 18 | 0 | 1 |
| Bottoms | 1 | 386 | 5 | 0 | 0 | 0 |
| Dresses | 14 | 3 | 155 | 0 | 0 | 0 |
| Outerwear | 7 | 0 | 0 | 40 | 0 | 0 |
| Footwear | 0 | 1 | 0 | 0 | 380 | 0 |
| Accessory | 3 | 0 | 0 | 0 | 1 | 812 |
