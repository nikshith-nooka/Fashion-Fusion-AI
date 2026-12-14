"""Pick the shop catalogue the stylist builds outfits from: data/catalog.json + public/catalog/<id>.jpg.

Source: Fashion Product Images (Small), 384x512 re-export (MIT). Real Myntra product listings, 2011-2017.
For each gender and garment type a fixed quota (QUOTA) is filled round-robin over usage (Casual, Formal,
Ethnic, Sports, Party, Smart Casual), then over colours, so the stylist has colour and occasion variety to choose
from. Photos are resized to 240x320 (JPEG q80, ~10 kB each).

Cleaning, in order:
  - only the garment types outfits use; usage must be one of USAGES; colour must map onto the app's colour names
  - listings whose name names a different colour than their label ("Blue Party Jeans" labelled White) are skipped
  - footwear whose name contradicts its type ("Golden Flats" filed under Heels) is skipped
  - every photo must decode, be a sane size and shape, and not be blank (almost all one colour)
  - near-identical listings are dropped: same name and colour, or the same colour with a near-identical photo
    (64-bit difference hash, at most 3 bits apart)
Items already in the catalogue are kept first, so saved looks keep their photos.
A count of every type, colour, line, usage, season and brand goes to ml/reports/catalog.json.

Usage (from the repo root): ml/.venv/bin/python ml/build_catalog.py
"""
import io
import json
import random
import re
from collections import Counter, defaultdict
from pathlib import Path

import pyarrow.parquet as pq
from PIL import Image, ImageStat

from prepare import CATEGORY_OF, TYPE_OF

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "ml" / "data" / "raw" / "fpi384"
OUT_IMG = ROOT / "public" / "catalog"
CATALOG = ROOT / "data" / "catalog.json"
REPORT = ROOT / "ml" / "reports" / "catalog.json"
SEED = 7
USAGES = {"Casual", "Formal", "Ethnic", "Sports", "Party", "Smart Casual"}

# Types the catalogue adds on top of the wardrobe classifier's (prepare.py): ethnic bottoms and bracelets.
EXTRA_TYPES = {"Patiala": "Salwar", "Salwar": "Salwar", "Churidar": "Salwar", "Salwar and Dupatta": "Salwar",
               "Bangle": "Bracelet", "Bracelet": "Bracelet", "Mufflers": "Scarf"}
TYPES = {**TYPE_OF, **EXTRA_TYPES}
CATEGORIES = {**CATEGORY_OF, "Salwar": "Bottoms", "Bracelet": "Accessory"}

# The app's colour names (services/colour.ts) and the dataset colours folded into them. "Multi" is dropped.
COLOURS = {"Black", "Charcoal", "Grey", "Silver", "White", "Off White", "Cream", "Beige", "Khaki", "Tan", "Brown",
           "Coffee Brown", "Navy Blue", "Blue", "Turquoise Blue", "Teal", "Sea Green", "Green", "Olive", "Lime Green",
           "Yellow", "Mustard", "Gold", "Orange", "Rust", "Peach", "Red", "Maroon", "Pink", "Magenta", "Lavender", "Purple"}
COLOUR_ALIASES = {"Grey Melange": "Grey", "Steel": "Silver", "Metallic": "Silver", "Burgundy": "Maroon", "Rose": "Pink",
                  "Mauve": "Lavender", "Mushroom Brown": "Brown", "Taupe": "Beige", "Nude": "Beige", "Skin": "Beige",
                  "Bronze": "Brown", "Copper": "Rust", "Fluorescent Green": "Lime Green"}

QUOTA = {
    "Men": {"T-Shirt": 80, "Shirt": 90, "Kurta": 40, "Sweatshirt": 40, "Sweater": 40, "Jeans": 60, "Trousers": 70,
            "Shorts": 35, "Track Pants": 35, "Jacket": 45, "Blazer": 15, "Casual Shoes": 50, "Sports Shoes": 35,
            "Formal Shoes": 45, "Sandals": 30, "Flip Flops": 15, "Watch": 30, "Belt": 25, "Sunglasses": 20, "Cap": 15,
            "Backpack": 15, "Wallet": 10, "Tie": 20},
    "Women": {"Top": 80, "T-Shirt": 45, "Shirt": 35, "Kurta": 80, "Sweatshirt": 25, "Sweater": 30, "Jeans": 45,
              "Trousers": 40, "Skirt": 40, "Leggings": 30, "Salwar": 25, "Shorts": 20, "Track Pants": 20, "Dress": 80,
              "Saree": 45, "Jumpsuit": 12, "Jacket": 30, "Blazer": 5, "Heels": 50, "Flats": 45, "Sandals": 30,
              "Casual Shoes": 30, "Sports Shoes": 25, "Handbag": 45, "Earrings": 30, "Necklace": 25, "Bracelet": 15,
              "Watch": 20, "Sunglasses": 20, "Scarf": 30},
}
# A footwear listing is skipped when its name says it is something else.
TYPE_CONTRADICTIONS = {"Heels": r"\bflats?\b", "Flats": r"\bheels?\b", "Formal Shoes": r"\b(sneakers?|sports?|running|sandals?|flip)\b",
                       "Sports Shoes": r"\b(formal|heels?)\b"}
SHOE_NAMED = re.compile(r"\b(formal|casual|sports) shoes\b")  # the name wins over a mislabelled shoe type
GENDER_WORDS = {"men", "men's", "mens", "women", "women's", "womens", "woman", "unisex", "boys", "boy's", "girls", "girl's", "kids"}


def name_head(name: str, colour_words: set):
    """The words before the gender word ("Peter England Men Blue Shirt" -> [Peter, England]); None without one."""
    words = name.split()
    cut = next((i for i, w in enumerate(words) if w.lower() in GENDER_WORDS), None)
    if not cut:
        return None
    head = words[:cut]
    while len(head) > 1 and head[-1].lower() in colour_words:
        head = head[:-1]
    return head if len(head) <= 4 else head[:1]


def brand_of(name: str, colour_words: set, heads: Counter) -> str:
    """The brand starts the product name: the longest start of it that is a common brand in the dataset (20+ names
    with a gender word after it), else the words before the gender word, else the first word.
    "Reebok Track Pants Women ..." -> Reebok; "Royal Diadem Bracelet" -> Royal Diadem; "Peter England Men" -> Peter England."""
    words = name.split()
    head = name_head(name, colour_words) or words[:1]
    known = [k for k in range(1, min(len(words), 4) + 1) if heads[" ".join(words[:k]).lower()] >= 20]
    if known:
        head = words[:known[-1]]
    return " ".join(w.capitalize() if w.isupper() and w.isalpha() and len(w) > 3 else w for w in head)


def dhash(im: Image.Image) -> int:
    g = im.convert("L").resize((9, 8), Image.BILINEAR)
    px = list(g.tobytes())
    return sum(1 << i for i in range(64) if px[(i // 8) * 9 + i % 8] > px[(i // 8) * 9 + i % 8 + 1])


def check_photo(data: bytes):
    """(ok, reason, hash). Decodes, sane size and shape, not blank."""
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
        im = im.convert("RGB")
    except Exception:
        return False, "does not decode", 0
    w, h = im.size
    if w < 200 or h < 260 or not 0.6 <= w / h <= 0.9:
        return False, "odd size", 0
    stat = ImageStat.Stat(im.convert("L"))
    if stat.stddev[0] < 8:
        return False, "blank", 0
    return True, "", dhash(im)


def main():
    rnd = random.Random(SEED)
    cols = ["id", "gender", "articleType", "baseColour", "season", "usage", "productDisplayName"]
    meta = pq.read_table(sorted(RAW.glob("*.parquet")), columns=cols).to_pylist()
    old = {i["id"]: i for i in json.loads(CATALOG.read_text())} if CATALOG.exists() else {}
    colour_words = {w for r in meta if r["baseColour"] for w in r["baseColour"].lower().split()}
    heads = Counter(" ".join(h).lower() for r in meta if r["productDisplayName"]
                    for h in [name_head(r["productDisplayName"], colour_words)] if h)
    dropped = Counter()
    pool = {}  # id -> (gender, type, colour, row)
    for r in meta:
        t = TYPES.get(r["articleType"])
        g = r["gender"]
        if g == "Unisex":
            g = old[r["id"]]["gender"] if r["id"] in old else rnd.choice(["Men", "Women"])  # unisex items fill either side
        if not t or g not in QUOTA or t not in QUOTA[g] or not r["productDisplayName"] or not r["baseColour"]:
            continue
        colour = COLOUR_ALIASES.get(r["baseColour"], r["baseColour"])
        if r["usage"] not in USAGES or colour not in COLOURS:
            dropped["usage or colour outside the app's lists"] += 1
            continue
        name = r["productDisplayName"].lower()
        named = colour_words & set(re.findall(r"[a-z]+", name))
        if named - set(r["baseColour"].lower().split()):
            dropped["name names another colour"] += 1
            continue
        m = SHOE_NAMED.search(name)
        if m and t in ("Casual Shoes", "Formal Shoes", "Sports Shoes"):
            t = m.group(1).title() + " Shoes"
        if t in TYPE_CONTRADICTIONS and re.search(TYPE_CONTRADICTIONS[t], name):
            dropped["name names another type"] += 1
            continue
        pool[r["id"]] = (g, t, colour, r)

    # Check every candidate photo once (decode, size, blank) and hash it for near-duplicate detection.
    photo = {}
    for f in sorted(RAW.glob("*.parquet")):
        for batch in pq.ParquetFile(f).iter_batches(batch_size=1000, columns=["id", "image"]):
            for r in batch.to_pylist():
                if r["id"] in pool:
                    ok, why, h = check_photo(r["image"]["bytes"])
                    photo[r["id"]] = h if ok else None
                    if not ok:
                        dropped[f"photo: {why}"] += 1
    by_type = defaultdict(lambda: defaultdict(list))  # (gender, type) -> usage -> ids
    for i, (g, t, c, r) in pool.items():
        if photo.get(i) is not None:
            by_type[(g, t)][r["usage"]].append(i)

    chosen = {}
    names_by_line = defaultdict(set)  # a name and colour appears once per line, whatever the type
    for (g, t), by_usage in sorted(by_type.items()):
        names, hashes, picked = names_by_line[g], defaultdict(list), []

        def take(i):
            _, _, c, r = pool[i]
            key = (" ".join(r["productDisplayName"].lower().split()), c)
            h = photo[i]
            if key in names:
                dropped["same name and colour"] += 1
                return False
            if any(bin(h ^ x).count("1") <= 3 for x in hashes[c]):  # same photo, same colour: a re-listing
                dropped["near-identical photo"] += 1
                return False
            names.add(key)
            hashes[c].append(h)
            picked.append(i)
            return True

        for i in sorted(x for xs in by_usage.values() for x in xs if x in old):  # keep what saved looks point at
            take(i)
        # Within each usage, alternate colours (most common colour first); then take one item per usage in turn.
        queues = []
        for ids in by_usage.values():
            by_colour = defaultdict(list)
            for i in sorted(ids):
                if i not in old:
                    by_colour[pool[i][2]].append(i)
            for v in by_colour.values():
                rnd.shuffle(v)
            order = sorted(by_colour, key=lambda c: (-len(by_colour[c]), c))
            q = []
            while any(by_colour[c] for c in order):
                q += [by_colour[c].pop() for c in order if by_colour[c]]
            queues.append(q)
        queues.sort(key=len, reverse=True)
        while len(picked) < QUOTA[g][t] and any(queues):
            for q in queues:
                while q and len(picked) < QUOTA[g][t]:  # the colour used least so far in this type
                    used = Counter(pool[x][2] for x in picked)
                    k = min(range(len(q)), key=lambda n: (used[pool[q[n]][2]], n))
                    if take(q.pop(k)):
                        break
        for i in picked:
            chosen[i] = pool[i]

    OUT_IMG.mkdir(parents=True, exist_ok=True)
    for f in OUT_IMG.glob("*.jpg"):  # photos from an earlier build that are no longer picked
        if int(f.stem) not in chosen:
            f.unlink()
    items = []
    for f in sorted(RAW.glob("*.parquet")):
        for batch in pq.ParquetFile(f).iter_batches(batch_size=1000, columns=["id", "image"]):
            for r in batch.to_pylist():
                if r["id"] not in chosen:
                    continue
                g, t, c, m = chosen[r["id"]]
                out = OUT_IMG / f"{r['id']}.jpg"
                if not out.exists():
                    im = Image.open(io.BytesIO(r["image"]["bytes"])).convert("RGB")
                    im.thumbnail((240, 320))
                    im.save(out, quality=80, optimize=True)
                name = " ".join(m["productDisplayName"].split())
                items.append({"id": r["id"], "name": name, "brand": brand_of(name, colour_words, heads), "type": t,
                              "category": CATEGORIES[t], "colour": c, "gender": g, "usage": m["usage"],
                              "season": m["season"] or "", "image": f"catalog/{r['id']}.jpg"})
    spelling = {}  # one spelling per brand ("Scullers for Her" / "Scullers For Her"): the most common one
    for b, _ in Counter(i["brand"] for i in items).most_common():
        spelling.setdefault(b.lower(), b)
    for i in items:
        i["brand"] = spelling[i["brand"].lower()]
    items.sort(key=lambda x: (x["gender"], x["category"], x["type"], x["id"]))
    CATALOG.write_text(json.dumps(items, indent=0, ensure_ascii=False) + "\n")

    def count(key):
        return dict(Counter(i[key] for i in items).most_common())
    have = Counter((i["gender"], i["type"]) for i in items)
    sizes = [(OUT_IMG / f"{i['id']}.jpg").stat().st_size for i in items]
    report = {
        "items": len(items), "kept_from_previous_build": sum(1 for i in items if i["id"] in old),
        "photos_kb": {"total": round(sum(sizes) / 1024), "mean": round(sum(sizes) / len(sizes) / 1024, 1)},
        "gender": count("gender"), "category": count("category"), "type": count("type"), "colour": count("colour"),
        "usage": count("usage"), "season": count("season"), "brands": len(set(i["brand"] for i in items)),
        "top_brands": dict(Counter(i["brand"] for i in items).most_common(25)),
        "by_line_and_type": {g: dict(Counter(i["type"] for i in items if i["gender"] == g).most_common()) for g in QUOTA},
        "below_quota": {f"{g} {t}": f"{have[(g, t)]}/{q}" for g, qs in QUOTA.items() for t, q in qs.items() if have[(g, t)] < q},
        "dropped": dict(dropped.most_common()),
    }
    REPORT.write_text(json.dumps(report, indent=1) + "\n")
    print(f"{len(items)} catalogue items; {report['photos_kb']['total']} kB of photos; report in {REPORT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
