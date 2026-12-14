"""Clean, label and split the garment photos for the wardrobe classifier.

Inputs (from ml/download.py):
  ml/data/raw/fpi384/*.parquet          Fashion Product Images: studio product photos with articleType labels
  ml/data/raw/clothing-dataset/         Clothing dataset: phone photos of real clothes, crowd-sourced (optional)
Outputs:
  ml/data/images/{fpi,cd}/<id>.jpg      the photos used (longest side <= 512)
  ml/data/labels.csv                    source, id, path, type, category, colour, split

Labels. The app needs a category (Tops, Bottoms, Dresses, Outerwear, Footwear, Accessory) and a garment type
for the item's name ("Navy Blue Shirt"). Fashion Product Images' articleType is mapped to 35 types (TYPE_OF),
each with one category (CATEGORY_OF). Personal care, innerwear and rare types are dropped. In the clothing
dataset some labels are too coarse for a type ("Pants" mixes jeans and trousers, "Shoes" mixes every shoe), so
those photos get a category but no type.

Splits (70/15/15, seed 42) are by group so near-copies never straddle splits:
  fpi: products whose name is the same once the colour is removed (one design in several colours) share a group.
  cd:  photos sent by the same person share a group.
Up to PER_TYPE products per type are kept from fpi so common types (T-shirts: 7,000+) don't swamp rare ones.
"""
import csv
import hashlib
import io
import random
import re
from collections import Counter, defaultdict
from pathlib import Path

import pyarrow.parquet as pq
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "ml" / "data" / "raw"
IMAGES = ROOT / "ml" / "data" / "images"
PER_TYPE = 350
SEED = 42

TYPE_OF = {
    "Tshirts": "T-Shirt", "Shirts": "Shirt", "Tops": "Top", "Tunics": "Top", "Kurtas": "Kurta", "Kurtis": "Kurta",
    "Sweatshirts": "Sweatshirt", "Sweaters": "Sweater",
    "Jeans": "Jeans", "Trousers": "Trousers", "Capris": "Trousers", "Shorts": "Shorts", "Track Pants": "Track Pants",
    "Skirts": "Skirt", "Leggings": "Leggings", "Jeggings": "Leggings",
    "Dresses": "Dress", "Sarees": "Saree", "Jumpsuit": "Jumpsuit",
    "Jackets": "Jacket", "Rain Jacket": "Jacket", "Nehru Jackets": "Jacket", "Blazers": "Blazer",
    "Casual Shoes": "Casual Shoes", "Sports Shoes": "Sports Shoes", "Formal Shoes": "Formal Shoes", "Heels": "Heels",
    "Flats": "Flats", "Sandals": "Sandals", "Sports Sandals": "Sandals", "Flip Flops": "Flip Flops",
    "Watches": "Watch", "Handbags": "Handbag", "Clutches": "Handbag", "Backpacks": "Backpack",
    "Sunglasses": "Sunglasses", "Belts": "Belt", "Caps": "Cap", "Hat": "Cap", "Wallets": "Wallet",
    "Earrings": "Earrings", "Necklace and Chains": "Necklace", "Pendant": "Necklace",
    "Scarves": "Scarf", "Stoles": "Scarf", "Dupatta": "Scarf", "Ties": "Tie",
}
CATEGORY_OF = {
    **dict.fromkeys(["T-Shirt", "Shirt", "Top", "Kurta", "Sweatshirt", "Sweater"], "Tops"),
    **dict.fromkeys(["Jeans", "Trousers", "Shorts", "Track Pants", "Skirt", "Leggings"], "Bottoms"),
    **dict.fromkeys(["Dress", "Saree", "Jumpsuit"], "Dresses"),
    **dict.fromkeys(["Jacket", "Blazer"], "Outerwear"),
    **dict.fromkeys(["Casual Shoes", "Sports Shoes", "Formal Shoes", "Heels", "Flats", "Sandals", "Flip Flops"], "Footwear"),
    **dict.fromkeys(["Watch", "Handbag", "Backpack", "Sunglasses", "Belt", "Cap", "Wallet", "Earrings", "Necklace",
                     "Scarf", "Tie"], "Accessory"),
}
# Clothing dataset label -> (type or None, category). Labels not listed (Body, Other, Skip, Not sure, Undershirt) are dropped.
CD_MAP = {
    "T-Shirt": ("T-Shirt", "Tops"), "Longsleeve": ("T-Shirt", "Tops"), "Polo": ("T-Shirt", "Tops"),
    "Shirt": ("Shirt", "Tops"), "Top": ("Top", "Tops"), "Blouse": ("Top", "Tops"), "Hoodie": ("Sweatshirt", "Tops"),
    "Pants": (None, "Bottoms"), "Shorts": ("Shorts", "Bottoms"), "Skirt": ("Skirt", "Bottoms"),
    "Dress": ("Dress", "Dresses"), "Outwear": (None, "Outerwear"), "Blazer": ("Blazer", "Outerwear"),
    "Shoes": (None, "Footwear"), "Hat": ("Cap", "Accessory"),
}


def group_split(groups, seed=SEED):
    """Assign each group to train/val/test (70/15/15) by a seeded hash, so the split is stable when data is added."""
    out = {}
    for g in groups:
        h = int(hashlib.sha256(f"{seed}:{g}".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
        out[g] = "train" if h < 0.70 else "val" if h < 0.85 else "test"
    return out


def save(img_bytes: bytes, dest: Path) -> bool:
    try:
        im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    except Exception:
        return False
    if min(im.size) < 64:
        return False
    im.thumbnail((512, 512))
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, quality=90)
    return True


def main():
    random.seed(SEED)
    rows = []
    # 1) Fashion Product Images: first pass picks ids per type (metadata only), second pass writes the images.
    meta = [r for r in pq.read_table(sorted((RAW / "fpi384").glob("*.parquet")),
                                     columns=["id", "articleType", "baseColour", "productDisplayName"]).to_pylist()]
    by_type = defaultdict(list)
    for r in meta:
        t = TYPE_OF.get(r["articleType"])
        if t and r["productDisplayName"]:
            by_type[t].append(r)
    keep = {}
    for t, rs in sorted(by_type.items()):
        random.shuffle(rs)
        for r in rs[:PER_TYPE]:
            keep[r["id"]] = (t, r)
    def design(r):  # one design in several colours -> one group
        name = (r["productDisplayName"] or "").lower()
        if r["baseColour"]:
            name = name.replace(r["baseColour"].lower(), " ")
        return re.sub(r"\s+", " ", name).strip()
    splits = group_split({design(r) for _, r in keep.values()})
    dropped = 0
    for f in sorted((RAW / "fpi384").glob("*.parquet")):
        for batch in pq.ParquetFile(f).iter_batches(batch_size=1000, columns=["id", "image"]):
            for r in batch.to_pylist():
                if r["id"] not in keep:
                    continue
                t, m = keep[r["id"]]
                dest = IMAGES / "fpi" / f"{r['id']}.jpg"
                if not dest.exists() and not save(r["image"]["bytes"], dest):
                    dropped += 1
                    continue
                rows.append(["fpi", r["id"], str(dest.relative_to(ROOT)), t, CATEGORY_OF[t], m["baseColour"] or "",
                             splits[design(m)]])
    print(f"fpi: {len(rows)} photos kept, {dropped} unreadable")

    # 2) Clothing dataset (if downloaded).
    cd_dir = RAW / "clothing-dataset"
    if (cd_dir / "images.csv").exists():
        recs = list(csv.DictReader(open(cd_dir / "images.csv")))
        recs = [r for r in recs if r["label"] in CD_MAP and r.get("kids", "False") != "True"]
        cd_split = group_split({r["sender_id"] for r in recs})
        n0 = len(rows)
        for r in recs:
            src = cd_dir / "images" / f"{r['image']}.jpg"
            if not src.exists():
                continue
            dest = IMAGES / "cd" / f"{r['image']}.jpg"
            if not dest.exists() and not save(src.read_bytes(), dest):
                continue
            t, c = CD_MAP[r["label"]]
            rows.append(["cd", r["image"], str(dest.relative_to(ROOT)), t or "", c, "", cd_split[r["sender_id"]]])
        print(f"cd: {len(rows) - n0} photos kept")
    else:
        print("cd: not downloaded, skipped")

    with open(ROOT / "ml" / "data" / "labels.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["source", "id", "path", "type", "category", "colour", "split"])
        w.writerows(rows)
    c = Counter((r[0], r[6]) for r in rows)
    print("split sizes:", dict(sorted(c.items())))


if __name__ == "__main__":
    main()
