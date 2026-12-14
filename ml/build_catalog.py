"""Pick the shop catalogue the stylist builds outfits from: data/catalog.json + public/catalog/<id>.jpg.

Source: Fashion Product Images (Small), 384x512 re-export (MIT). Real Myntra product listings, 2011-2017.
For each gender and garment type a fixed quota (QUOTA) is filled round-robin over usage (Casual, Formal,
Ethnic, Sports, Party, Smart Casual), then over colours, so the stylist has colour and occasion variety to choose
from. Photos are resized to 240x320 (JPEG q80, ~10 kB each).

Usage (from the repo root): ml/.venv/bin/python ml/build_catalog.py
"""
import io
import json
import random
from collections import defaultdict
from pathlib import Path

import pyarrow.parquet as pq
import re

from PIL import Image

from prepare import CATEGORY_OF, TYPE_OF

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "ml" / "data" / "raw" / "fpi384"
OUT_IMG = ROOT / "public" / "catalog"
SEED = 7
USAGES = {"Casual", "Formal", "Ethnic", "Sports", "Party", "Smart Casual"}

QUOTA = {
    "Men": {"T-Shirt": 10, "Shirt": 12, "Kurta": 6, "Sweatshirt": 5, "Sweater": 5, "Jeans": 9, "Trousers": 9, "Shorts": 5,
            "Track Pants": 6, "Jacket": 6, "Blazer": 4, "Casual Shoes": 8, "Sports Shoes": 6, "Formal Shoes": 7,
            "Sandals": 5, "Flip Flops": 3, "Watch": 5, "Belt": 4, "Sunglasses": 4, "Cap": 3, "Backpack": 3, "Wallet": 2, "Tie": 3},
    "Women": {"Top": 12, "T-Shirt": 6, "Shirt": 5, "Kurta": 10, "Sweatshirt": 3, "Sweater": 4, "Jeans": 8, "Trousers": 6,
              "Skirt": 8, "Leggings": 5, "Shorts": 3, "Track Pants": 3, "Dress": 12, "Saree": 6, "Jumpsuit": 3, "Jacket": 5,
              "Blazer": 2, "Heels": 8, "Flats": 8, "Sandals": 5, "Casual Shoes": 5, "Sports Shoes": 4, "Handbag": 8,
              "Earrings": 5, "Necklace": 3, "Watch": 4, "Sunglasses": 4, "Scarf": 4},
}


def main():
    random.seed(SEED)
    cols = ["id", "gender", "articleType", "baseColour", "season", "usage", "productDisplayName"]
    meta = pq.read_table(sorted(RAW.glob("*.parquet")), columns=cols).to_pylist()
    pools = defaultdict(lambda: defaultdict(list))  # (gender, type) -> usage -> rows
    # Listings whose name names a colour that isn't their labelled colour ("Blue Party Jeans" labelled White) are
    # skipped, so the stylist never writes "white jeans" under a photo of blue ones.
    colour_words = {w for r in meta if r["baseColour"] for w in r["baseColour"].lower().split()}
    for r in meta:
        t = TYPE_OF.get(r["articleType"])
        g = r["gender"]
        if g == "Unisex":
            g = random.choice(["Men", "Women"])  # unisex items fill either side
        if not t or g not in QUOTA or t not in QUOTA[g] or not r["productDisplayName"] or not r["baseColour"]:
            continue
        if r["usage"] not in USAGES or r["baseColour"] == "Multi":
            continue
        named = colour_words & set(re.findall(r"[a-z]+", r["productDisplayName"].lower()))
        if named - set(r["baseColour"].lower().split()):
            continue
        pools[(g, t)][r["usage"]].append(r)
    chosen = {}
    for (g, t), by_usage in pools.items():
        # Within each usage, alternate colours (most common colour first); then take one item per usage in turn.
        queues = []
        for rs in by_usage.values():
            by_colour = defaultdict(list)
            for r in rs:
                by_colour[r["baseColour"]].append(r)
            for v in by_colour.values():
                random.shuffle(v)
            order = sorted(by_colour, key=lambda c: -len(by_colour[c]))
            q = []
            while any(by_colour[c] for c in order):
                q += [by_colour[c].pop() for c in order if by_colour[c]]
            queues.append(q)
        queues.sort(key=len, reverse=True)
        picked = []
        while len(picked) < QUOTA[g][t] and any(queues):
            for q in queues:
                while q and q[0]["id"] in chosen:
                    q.pop(0)
                if q and len(picked) < QUOTA[g][t]:  # the colour used least so far in this type
                    used = defaultdict(int)
                    for r in picked:
                        used[r["baseColour"]] += 1
                    i = min(range(len(q)), key=lambda k: (used[q[k]["baseColour"]], k))
                    picked.append(q.pop(i))
        for r in picked:
            chosen[r["id"]] = (g, t, r)
    OUT_IMG.mkdir(parents=True, exist_ok=True)
    for old in OUT_IMG.glob("*.jpg"):  # photos from an earlier build that are no longer picked
        if int(old.stem) not in chosen:
            old.unlink()
    items = []
    for f in sorted(RAW.glob("*.parquet")):
        for batch in pq.ParquetFile(f).iter_batches(batch_size=1000, columns=["id", "image"]):
            for r in batch.to_pylist():
                if r["id"] not in chosen:
                    continue
                g, t, m = chosen[r["id"]]
                im = Image.open(io.BytesIO(r["image"]["bytes"])).convert("RGB")
                im.thumbnail((240, 320))
                im.save(OUT_IMG / f"{r['id']}.jpg", quality=80, optimize=True)
                items.append({"id": r["id"], "name": " ".join(m["productDisplayName"].split()), "type": t,
                              "category": CATEGORY_OF[t], "colour": m["baseColour"], "gender": g,
                              "usage": m["usage"], "season": m["season"] or "", "image": f"catalog/{r['id']}.jpg"})
    items.sort(key=lambda x: (x["gender"], x["category"], x["type"], x["id"]))
    (ROOT / "data" / "catalog.json").write_text(json.dumps(items, indent=0, ensure_ascii=False) + "\n")
    print(f"{len(items)} catalogue items")


if __name__ == "__main__":
    main()
