"""Build data/styles.json: the Fashion Library's style encyclopedia.

Each style has a curated part (written for this app: aliases, key elements, the look's garment types and
colours, the closest Style DNA archetype) and a sourced part: the lead section of its English Wikipedia
article, fetched at a pinned revision id. Wikipedia text is CC BY-SA 4.0; every style keeps its article URL
and revision so the app can credit it.

Usage (from the repo root): ml/.venv/bin/python ml/build_styles.py
Needs internet once. The result is committed, so the app never fetches anything.
"""
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "styles.json"
UA = "fashion-fusion-data-build/1.0 (offline app; one-time fetch)"
API = "https://en.wikipedia.org/w/api.php"

# (Wikipedia title, display name, aliases, archetype, key elements, garment types, colours, trend?)
# Types and colours must use the catalogue's vocabulary (see ml/prepare.py TYPE_OF / COLOURS).
STYLES = [
    ("Y2K aesthetic", "Y2K", ["y2k", "2000s fashion", "noughties"], "eclectic",
     ["Low-rise jeans", "Baby tees and crop tops", "Tinted sunglasses", "Metallic and pastel colours", "Mini skirts", "Chunky sneakers"],
     ["Top", "Jeans", "Skirt", "Casual Shoes", "Sunglasses"], ["Pink", "Silver", "Lavender", "Blue", "White"], True),
    ("Cottagecore", "Cottagecore", ["cottage core", "cottage"], "bohemian",
     ["Flowy floral dresses", "Puff sleeves", "Natural fabrics like linen and cotton", "Soft earthy and pastel colours", "Straw bags and flats"],
     ["Dress", "Top", "Skirt", "Flats", "Handbag"], ["Cream", "Green", "Peach", "Beige", "White"], True),
    ("Gorpcore", "Gorpcore", ["gorp core", "outdoor fashion", "hiking style", "outdoor gear as streetwear", "hiking clothes in the city", "trail wear"], "streetwear",
     ["Technical shell and puffer jackets", "Fleece layers", "Trail and hiking shoes", "Cargo and track pants", "Backpacks and caps"],
     ["Jacket", "T-Shirt", "Track Pants", "Sports Shoes", "Backpack"], ["Olive", "Black", "Grey", "Orange", "Khaki"], True),
    ("Grandmillennial", "Grandmillennial", ["grand millennial", "granny chic"], "vintage",
     ["Cardigans and knit vests", "Pleated skirts", "Florals and chintz prints", "Pearls and brooches", "Loafers and Mary Janes"],
     ["Sweater", "Skirt", "Shirt", "Flats", "Necklace"], ["Cream", "Pink", "Green", "Navy Blue", "Beige"], True),
    ("Normcore", "Normcore", ["norm core"], "minimalist",
     ["Plain tees and sweatshirts", "Straight-leg jeans", "Simple sneakers", "Unbranded basics", "Comfort over statement"],
     ["T-Shirt", "Sweatshirt", "Jeans", "Casual Shoes", "Watch"], ["Grey", "Blue", "White", "Navy Blue", "Black"], True),
    ("Athleisure", "Athleisure", ["sporty", "athletic wear", "gym to street"], "streetwear",
     ["Leggings and joggers", "Sweatshirts and hoodies", "Performance sneakers", "Technical fabrics", "Caps and backpacks"],
     ["Sweatshirt", "Track Pants", "Leggings", "Sports Shoes", "Cap"], ["Black", "Grey", "White", "Navy Blue", "Pink"], True),
    ("Boho-chic", "Boho-Chic", ["boho", "bohemian", "bohemian chic", "boho chic"], "bohemian",
     ["Flowing maxi skirts and dresses", "Peasant blouses", "Earthy tones and prints", "Layered jewellery", "Sandals and fringed bags"],
     ["Dress", "Top", "Skirt", "Sandals", "Earrings"], ["Brown", "Mustard", "Rust", "Cream", "Olive"], False),
    ("Preppy", "Preppy", ["prep", "ivy league", "ivy style"], "classic",
     ["Oxford shirts and polos", "Chinos", "Knit sweaters over shirts", "Blazers", "Loafers and boat shoes"],
     ["Shirt", "Sweater", "Trousers", "Blazer", "Formal Shoes"], ["Navy Blue", "White", "Beige", "Green", "Red"], False),
    ("Streetwear", "Streetwear", ["street style", "street wear", "hypebeast", "urban"], "streetwear",
     ["Graphic tees and hoodies", "Relaxed jeans or track pants", "Statement sneakers", "Caps and beanies", "Logos and limited drops"],
     ["Sweatshirt", "T-Shirt", "Jeans", "Casual Shoes", "Cap"], ["Black", "White", "Red", "Grey", "Olive"], False),
    ("Grunge fashion", "Grunge", ["grunge", "90s grunge"], "vintage",
     ["Flannel shirts", "Ripped jeans", "Band tees", "Combat boots", "Layered, worn-in pieces"],
     ["Shirt", "T-Shirt", "Jeans", "Casual Shoes", "Belt"], ["Black", "Maroon", "Grey", "Olive", "Brown"], False),
    ("Punk fashion", "Punk", ["punk", "punk rock style"], "eclectic",
     ["Leather jackets", "Tartan and plaid", "Studs and safety pins", "Ripped tees", "Heavy boots"],
     ["Jacket", "T-Shirt", "Jeans", "Casual Shoes", "Belt"], ["Black", "Red", "Grey", "White", "Silver"], False),
    ("Goth subculture", "Goth", ["goth", "gothic fashion", "gothic"], "glam",
     ["All-black outfits", "Lace and velvet", "Silver jewellery", "Platform boots", "Dramatic makeup"],
     ["Dress", "Top", "Skirt", "Heels", "Necklace"], ["Black", "Burgundy", "Purple", "Silver", "Maroon"], False),
    ("Hipster (contemporary subculture)", "Hipster", ["hipster", "indie style"], "eclectic",
     ["Thrifted and vintage finds", "Slim jeans", "Plaid shirts", "Thick-rimmed glasses", "Canvas sneakers"],
     ["Shirt", "Jeans", "Sweater", "Casual Shoes", "Backpack"], ["Mustard", "Brown", "Olive", "Navy Blue", "Maroon"], False),
    ("Dark academia", "Dark Academia", ["dark academia", "academia"], "vintage",
     ["Tweed blazers", "Turtlenecks and knits", "Pleated trousers and skirts", "Oxfords and loafers", "Deep browns and greens"],
     ["Blazer", "Sweater", "Trousers", "Formal Shoes", "Watch"], ["Brown", "Coffee Brown", "Olive", "Maroon", "Cream"], True),
    ("Old money aesthetic", "Old Money", ["old money", "quiet luxury", "stealth wealth"], "classic",
     ["Cashmere knits", "Tailored trousers", "Polo and oxford shirts", "No visible logos", "Loafers and simple watches"],
     ["Sweater", "Shirt", "Trousers", "Formal Shoes", "Watch"], ["Beige", "Cream", "Navy Blue", "White", "Brown"], True),
    ("Coquette aesthetic", "Coquette", ["coquette", "coquette aesthetic", "bows"], "glam",
     ["Bows and ribbons", "Lace and ruffles", "Soft pinks and whites", "Mary Janes and ballet flats", "Pearls"],
     ["Top", "Skirt", "Dress", "Flats", "Necklace"], ["Pink", "White", "Cream", "Red", "Peach"], True),
    ("Balletcore", "Balletcore", ["ballet core", "ballet"], "minimalist",
     ["Ballet flats", "Wrap tops and bodysuits", "Tulle and soft skirts", "Leg warmers", "Blush and neutral tones"],
     ["Top", "Skirt", "Leggings", "Flats", "Scarf"], ["Pink", "Peach", "White", "Black", "Beige"], True),
    ("Barbiecore (own)", "Barbiecore", ["barbie core", "barbie", "hot pink"], "glam",
     ["Head-to-toe hot pink", "Mini dresses", "Platform heels", "Playful accessories", "Retro 60s shapes"],
     ["Dress", "Top", "Skirt", "Heels", "Handbag"], ["Pink", "Magenta", "White", "Silver", "Lavender"], True),
    ("Kawaii", "Kawaii", ["kawaii", "cute style"], "eclectic",
     ["Pastel colours", "Cartoon prints", "Oversized cardigans", "Hair clips and bows", "Platform shoes"],
     ["Top", "Skirt", "Sweater", "Casual Shoes", "Backpack"], ["Pink", "Lavender", "Yellow", "White", "Sea Green"], False),
    ("Harajuku", "Harajuku", ["harajuku", "japanese street fashion"], "eclectic",
     ["Bold layering", "Mixed prints and colours", "Statement accessories", "Platform shoes", "Personal, rule-free styling"],
     ["T-Shirt", "Skirt", "Jacket", "Casual Shoes", "Backpack"], ["Multi", "Pink", "Yellow", "Black", "Blue"], False),
    ("Indo-western clothing", "Indo-Western", ["indo western", "fusion wear", "indo-western", "bollywood chic"], "eclectic",
     ["Kurtas with jeans or trousers", "Dhoti pants", "Nehru jackets", "Embroidered tops", "Juttis and kolhapuris"],
     ["Kurta", "Jeans", "Jacket", "Sandals", "Earrings"], ["Mustard", "Maroon", "White", "Teal", "Gold"], False),
    ("Sari", "Saree", ["saree", "sari"], "classic",
     ["A draped length of fabric, usually 5 to 9 yards", "A fitted blouse", "Silk, cotton, chiffon or georgette", "Regional weaves like Banarasi and Kanjeevaram", "Statement earrings"],
     ["Saree", "Heels", "Earrings", "Handbag"], ["Maroon", "Gold", "Red", "Green", "Pink"], False),
    ("Kurta", "Kurta", ["kurta", "kurti", "kurta pyjama"], "classic",
     ["A long tunic shirt", "Churidar, pyjama or jeans", "Cotton for day, silk for festive", "Nehru jacket layer", "Juttis or kolhapuris"],
     ["Kurta", "Trousers", "Jacket", "Sandals", "Watch"], ["White", "Cream", "Blue", "Mustard", "Maroon"], False),
    ("Salwar kameez", "Salwar Kameez", ["salwar", "salwar suit", "churidar"], "classic",
     ["Kameez tunic", "Salwar or churidar trousers", "Dupatta scarf", "Embroidery and prints", "Flats or juttis"],
     ["Kurta", "Leggings", "Scarf", "Flats", "Earrings"], ["Pink", "Teal", "Yellow", "White", "Maroon"], False),
    ("Lehenga", "Lehenga", ["lehenga", "lehenga choli", "ghagra", "bridal wear", "indian wedding outfit"], "glam",
     ["A long flared skirt", "A cropped choli blouse", "A dupatta", "Heavy embroidery and mirror work", "Festive jewellery"],
     ["Skirt", "Top", "Scarf", "Heels", "Earrings"], ["Red", "Maroon", "Gold", "Pink", "Green"], False),
    ("Sherwani", "Sherwani", ["sherwani", "achkan", "groom wear", "wedding sherwani"], "classic",
     ["A long tailored coat", "Churidar or dhoti", "Rich brocade or silk", "A stole or safa", "Mojaris"],
     ["Kurta", "Trousers", "Scarf", "Formal Shoes"], ["Cream", "Gold", "Maroon", "Beige", "Navy Blue"], False),
    ("Business casual", "Business Casual", ["office wear", "smart office", "workwear office"], "classic",
     ["Collared shirts and blouses", "Chinos or tailored trousers", "Optional blazer", "Loafers or neat flats", "A simple watch and belt"],
     ["Shirt", "Trousers", "Blazer", "Formal Shoes", "Belt"], ["Navy Blue", "White", "Grey", "Beige", "Blue"], False),
    ("Smart casual", "Smart Casual", ["smart casual", "dressy casual"], "classic",
     ["Neat shirts or knitwear", "Dark jeans or chinos", "An unstructured blazer", "Clean leather sneakers or loafers", "Minimal accessories"],
     ["Shirt", "Jeans", "Blazer", "Casual Shoes", "Watch"], ["Navy Blue", "White", "Beige", "Olive", "Brown"], False),
    ("Black tie", "Black Tie", ["black tie", "formal wear", "tuxedo", "evening wear"], "glam",
     ["Dinner jacket or tuxedo", "Floor-length gowns", "Bow tie", "Patent or polished shoes", "Fine jewellery"],
     ["Blazer", "Shirt", "Trousers", "Formal Shoes", "Tie"], ["Black", "White", "Silver", "Gold", "Navy Blue"], False),
    ("Vintage clothing", "Vintage", ["vintage", "thrift", "retro clothing"], "vintage",
     ["Clothes 20+ years old", "High-waisted cuts", "Classic prints like polka dots and plaid", "Quality natural fabrics", "Statement thrifted pieces"],
     ["Shirt", "Skirt", "Jeans", "Formal Shoes", "Sunglasses"], ["Mustard", "Brown", "Maroon", "Cream", "Navy Blue"], False),
    ("Mod (subculture)", "Mod", ["mod", "mods", "60s mod"], "vintage",
     ["Slim tailored suits", "Shift dresses", "Bold geometric prints", "Chelsea boots", "Parka coats"],
     ["Blazer", "Dress", "Trousers", "Formal Shoes", "Sunglasses"], ["Black", "White", "Red", "Navy Blue", "Yellow"], False),
    ("Hippie", "Hippie", ["hippie", "hippy", "70s"], "bohemian",
     ["Bell-bottoms", "Tie-dye", "Fringe and suede", "Peasant blouses", "Headbands and beads"],
     ["Top", "Jeans", "Dress", "Sandals", "Necklace"], ["Multi", "Orange", "Brown", "Yellow", "Mustard"], False),
    ("Workwear", "Workwear", ["workwear", "utility", "utility wear"], "streetwear",
     ["Chore jackets", "Carpenter and cargo pants", "Heavy canvas and denim", "Work boots", "Beanies"],
     ["Jacket", "Shirt", "Jeans", "Casual Shoes", "Cap"], ["Khaki", "Brown", "Olive", "Navy Blue", "Rust"], False),
    ("Capsule wardrobe", "Minimalist", ["minimal", "minimalist", "capsule wardrobe", "scandi"], "minimalist",
     ["A small set of versatile basics", "Neutral colours", "Clean lines and simple cuts", "Quality fabrics", "Few, subtle accessories"],
     ["T-Shirt", "Trousers", "Shirt", "Flats", "Watch"], ["Black", "White", "Grey", "Beige", "Navy Blue"], False),
    ("Androgyny", "Androgynous", ["androgynous", "gender-neutral", "unisex style"], "minimalist",
     ["Oversized tailoring", "Straight-cut trousers", "Button-down shirts", "Loafers and boots", "A neutral palette"],
     ["Shirt", "Blazer", "Trousers", "Formal Shoes", "Watch"], ["Black", "White", "Grey", "Navy Blue", "Beige"], False),
    ("Lolita fashion", "Lolita", ["lolita"], "glam",
     ["Knee-length bell-shaped skirts", "Petticoats", "Lace, ruffles and bows", "Blouses with Peter Pan collars", "Mary Jane shoes"],
     ["Dress", "Top", "Skirt", "Flats", "Handbag"], ["Pink", "White", "Black", "Lavender", "Cream"], False),
    ("Western wear", "Western", ["cowboy", "western", "cowboycore", "coastal cowgirl"], "vintage",
     ["Denim on denim", "Cowboy boots", "Snap-button shirts", "Fringe and suede", "Wide-brim hats and big belt buckles"],
     ["Shirt", "Jeans", "Jacket", "Casual Shoes", "Belt"], ["Blue", "Brown", "Tan", "White", "Rust"], True),
]


# Styles with no English Wikipedia article: a short description written for this app instead.
OWN = {
    "Barbiecore (own)": (
        "Barbiecore is a fashion trend built around the look of the Barbie doll: hot pink worn head to toe, playful "
        "mini dresses, platform heels and bright accessories. It grew from runway collections in 2022 and peaked "
        "around the release of the Barbie film in July 2023.\n\nThe style leans on 1960s shapes and saturated "
        "colour, and is less about one exact outfit than about confident, cheerful, unapologetically pink dressing."
    ),
    "Grandmillennial": (
        "Grandmillennial style is a playful take on what a well-dressed grandmother might wear, adopted by people in "
        "their twenties and thirties. It started as an interior-design term around 2019 and moved into fashion through "
        "social media.\n\nThink cardigans and knit vests, pleated or midi skirts, floral and chintz prints, pearls, "
        "and loafers or Mary Janes. The appeal is comfort and charm: pieces that feel cosy and a little old-fashioned, "
        "worn with a modern fit."
    ),
}


def fetch(titles):
    params = {
        "action": "query", "prop": "extracts|revisions|info", "exintro": 1, "explaintext": 1,
        "rvprop": "ids", "inprop": "url", "redirects": 1, "format": "json", "titles": "|".join(titles),
    }
    req = urllib.request.Request(API + "?" + urllib.parse.urlencode(params), headers={"User-Agent": UA})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.load(r)["query"]
            break
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(15 * (attempt + 1))  # rate limited: back off
    redirect = {x["from"]: x["to"] for x in data.get("redirects", [])}
    normal = {x["from"]: x["to"] for x in data.get("normalized", [])}
    pages = {p["title"]: p for p in data["pages"].values() if "missing" not in p}
    out = {}
    for t in titles:
        k = normal.get(t, t)
        k = redirect.get(k, k)
        if k in pages:
            out[t] = pages[k]
    return out


def clean(text: str) -> str:
    text = re.sub(r"\s*\([^()]*(?:pronounced|lit\.|IPA)[^()]*\)", "", text)  # drop pronunciation brackets
    paras = [p.strip() for p in text.split("\n") if p.strip()]
    return "\n\n".join(paras[:3])


def main():
    pages = {}
    titles = [s[0] for s in STYLES if s[0] not in OWN]
    for i in range(0, len(titles), 20):  # the API allows 20 extracts per call
        pages.update(fetch(titles[i:i + 20]))
        time.sleep(1)
    styles, missing = [], []
    for title, name, aliases, arch, elements, types, colours, trend in STYLES:
        p = pages.get(title)
        if title in OWN:
            styles.append({"styleName": name, "aliases": aliases, "archetype": arch, "keyElements": elements,
                           "types": types, "colours": colours, "trend": trend, "description": OWN[title], "source": None})
            continue
        if not p or not p.get("extract"):
            missing.append(title)
            continue
        styles.append({
            "styleName": name,
            "aliases": aliases,
            "archetype": arch,
            "keyElements": elements,
            "types": types,
            "colours": colours,
            "trend": trend,
            "description": clean(p["extract"]),
            "source": {"title": p["title"], "uri": p["fullurl"], "revid": p["revisions"][0]["revid"]},
        })
    if missing:
        raise SystemExit(f"missing Wikipedia articles: {missing}")
    OUT.parent.mkdir(exist_ok=True)
    meta = {"fetched": date.today().isoformat(), "licence": "Descriptions: Wikipedia, CC BY-SA 4.0. Other fields: written for Fashion Fusion.", "count": len(styles)}
    OUT.write_text(json.dumps({"meta": meta, "styles": styles}, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {len(styles)} styles -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
