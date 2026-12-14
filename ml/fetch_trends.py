"""Build data/trends.json for Trend Pulse from Wikipedia page views.

For every style in data/styles.json marked as a trend and backed by a Wikipedia article, download the monthly
page views (human readers, all platforms) for the last 12 complete months from the Wikimedia REST API.
Momentum = mean views of the last 3 months / mean views of the 9 months before. The app ranks by momentum,
weighted by how many people read about the style, and shows the top 5.

Page-view data is published by the Wikimedia Foundation under CC0. Needs internet once; the result is
committed. Usage (from the repo root): ml/.venv/bin/python ml/fetch_trends.py
"""
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UA = "fashion-fusion-data-build/1.0 (offline app; one-time fetch)"
API = "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/{}/monthly/{}/{}"


def month_window(today: date, months: int = 12):
    y, m = today.year, today.month - 1  # last complete month
    if m == 0:
        y, m = y - 1, 12
    end = date(y, m, 1)
    sy, sm = y, m - (months - 1)
    while sm <= 0:
        sy, sm = sy - 1, sm + 12
    return date(sy, sm, 1), end


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(15 * (attempt + 1))


def main():
    styles = json.loads((ROOT / "data" / "styles.json").read_text())["styles"]
    start, end = month_window(date.today())
    out = []
    for s in styles:
        if not s["trend"] or not s["source"]:
            continue
        title = urllib.parse.quote(s["source"]["title"].replace(" ", "_"), safe="")
        data = get(API.format(title, start.strftime("%Y%m01"), end.strftime("%Y%m01")))
        monthly = [{"month": i["timestamp"][:6], "views": i["views"]} for i in data["items"]]
        views = [m["views"] for m in monthly]
        if len(views) < 12:
            print(f"skip {s['styleName']}: only {len(views)} months")
            continue
        recent, before = sum(views[-3:]) / 3, sum(views[:-3]) / (len(views) - 3)
        out.append({"styleName": s["styleName"], "article": s["source"]["title"], "monthly": monthly,
                    "recentMonthly": round(recent), "earlierMonthly": round(before),
                    "momentum": round(recent / before, 3) if before else None})
        time.sleep(0.5)
    meta = {"fetched": date.today().isoformat(), "from": start.strftime("%Y-%m"), "to": end.strftime("%Y-%m"),
            "source": "Wikimedia REST API, monthly page views, en.wikipedia, all-access, user agents (CC0)"}
    (ROOT / "data" / "trends.json").write_text(json.dumps({"meta": meta, "trends": out}, indent=1) + "\n")
    for t in sorted(out, key=lambda t: -t["momentum"]):
        print(f"{t['styleName']:16} recent {t['recentMonthly']:>7}  earlier {t['earlierMonthly']:>7}  momentum {t['momentum']}")


if __name__ == "__main__":
    main()
