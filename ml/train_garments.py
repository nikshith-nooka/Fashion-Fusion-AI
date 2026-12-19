"""Train the wardrobe classifier heads on DINOv2-small features, pick settings on val, test once, export.

Inputs:  ml/data/labels.csv, ml/data/features.f32 (from scripts/extract_features.ts)
Outputs: public/models/garment-heads.json   the two heads the app loads
         ml/reports/garments.json, .md      selection, test metrics, confusion matrices, baselines

Two heads share the same 768 features:
  category  6 classes, trained on every photo (both datasets)
  type      35 garment types, trained on photos that have a type (the clothing dataset's Pants/Shoes/Outwear don't)
Each is StandardScaler + multinomial logistic regression. The scaler is folded into the weights, so the app
only computes W.x + b and a softmax (services/garments.ts). C is chosen on val by macro-F1; the test split is
scored once, after that choice, and never used for anything else.

Baselines, scored on the same test photos: the most common class, and the nearest class average of the same
features (no learned weights). They show what the trained heads add over guessing and over the features alone.

The app files an item as 'Unknown' when the category confidence is below a threshold. The threshold is the
lowest value at which at least 97% of the val photos it names are right.

--feedback FILE adds corrections exported from the app (More -> Photo corrections -> Export corrections). They have features
and the corrected category (and type, when the name was corrected); they go into train only, so test numbers stay
comparable between retrains.

Usage (from the repo root): ml/.venv/bin/python ml/train_garments.py [--feedback corrections.json]
"""
import argparse
import json
import warnings
from collections import Counter
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.neighbors import NearestCentroid
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from prepare import CATEGORY_OF

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "ml" / "data"
REPORTS = ROOT / "ml" / "reports"
CATEGORIES = ["Tops", "Bottoms", "Dresses", "Outerwear", "Footwear", "Accessory"]
C_GRID = [0.01, 0.03, 0.1, 0.3, 1.0]
TARGET_PRECISION = 0.97
SEED = 42
warnings.filterwarnings("ignore", category=FutureWarning)  # scikit-learn 1.10 renames C to alpha; same model


def fit(X, y, C):
    sc = StandardScaler().fit(X)
    clf = LogisticRegression(C=C, max_iter=3000, random_state=SEED).fit(sc.transform(X), y)
    return sc, clf


def fold(sc, clf):
    """Fold standardisation into the linear layer: W.((x-mu)/sd) + b = (W/sd).x + (b - W.(mu/sd))."""
    W = clf.coef_ / sc.scale_
    b = clf.intercept_ - (clf.coef_ * (sc.mean_ / sc.scale_)).sum(axis=1)
    return W, b


def softmax(z):
    z = z - z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def baselines(Xtr, ytr_c, ytr_t, Xte, dte):
    """Scores two simple models on the test photos the heads are scored on, with the same metrics."""
    out = {}
    has_type = ytr_t != ""
    for name, make in [("majority_class", lambda: DummyClassifier(strategy="most_frequent")),
                       ("nearest_centroid", lambda: make_pipeline(StandardScaler(), NearestCentroid()))]:
        cat = make().fit(Xtr, ytr_c).predict(Xte)
        typ = make().fit(Xtr[has_type], ytr_t[has_type]).predict(Xte)
        out[name] = {}
        for src in ["fpi", "cd", "all"]:
            m = np.ones(len(dte), bool) if src == "all" else (dte.source == src).values
            y = dte.category.values[m]
            r = {"category_accuracy": round(accuracy_score(y, cat[m]), 4), "category_macro_f1": round(f1_score(y, cat[m], average="macro"), 4)}
            tm = m & (dte.type.values != "")
            yt = dte.type.values[tm]
            r["type_accuracy"] = round(accuracy_score(yt, typ[tm]), 4)
            r["type_macro_f1"] = round(f1_score(yt, typ[tm], labels=sorted(set(yt)), average="macro", zero_division=0), 4)
            out[name][src] = r
            print(f"baseline {name} {src}: {r}")
    return out


def predict(Wc, bc, Wt, bt, cat_labels, type_labels, X):
    """Same rule as services/garments.ts: category head decides; type = best type inside that category."""
    pc = softmax(X @ Wc.T + bc)
    pt = softmax(X @ Wt.T + bt)
    cat = np.array(cat_labels)[pc.argmax(1)]
    mask = np.array([[CATEGORY_OF[t] == c for t in type_labels] for c in cat])
    typ = np.array(type_labels)[np.where(mask, pt, -1).argmax(1)]
    return cat, typ, pc.max(1), pt


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--feedback", type=Path)
    args = ap.parse_args()

    df = pd.read_csv(DATA / "labels.csv", keep_default_na=False)
    meta = json.loads((DATA / "features.json").read_text())
    X = np.fromfile(DATA / "features.f32", dtype=np.float32).reshape(meta["rows"], meta["dim"])
    assert len(df) == len(X), "labels.csv and features.f32 are out of sync; re-run extract_features"
    tr, va, te = ((df.split == s).values for s in ("train", "val", "test"))

    Xtr, ytr_c, ytr_t = X[tr], df.category[tr].values, df.type[tr].values
    n_feedback = 0
    if args.feedback:
        fb = json.loads(args.feedback.read_text())
        fb = [f for f in fb if f.get("category") in CATEGORIES and len(f.get("features", [])) == meta["dim"]]
        n_feedback = len(fb)
        Xtr = np.vstack([Xtr, np.array([f["features"] for f in fb], dtype=np.float32)])
        ytr_c = np.concatenate([ytr_c, [f["category"] for f in fb]])
        ytr_t = np.concatenate([ytr_t, [f.get("type") if f.get("type") in CATEGORY_OF else "" for f in fb]])

    report = {"date": date.today().isoformat(), "features": "dinov2-small int8 ONNX, [CLS, mean patch] (768)",
              "split_sizes": {f"{s}/{p}": int(n) for (s, p), n in Counter(zip(df.source, df.split)).items()},
              "feedback_rows": n_feedback, "selection": {}}

    # Model selection on val (macro-F1), per head.
    chosen = {}
    for head, ytr, yva, keep_tr, keep_va in [
        ("category", ytr_c, df.category[va].values, np.ones(len(ytr_c), bool), np.ones(va.sum(), bool)),
        ("type", ytr_t, df.type[va].values, ytr_t != "", df.type[va].values != ""),
    ]:
        scores = {}
        for C in C_GRID:
            sc, clf = fit(Xtr[keep_tr], ytr[keep_tr], C)
            p = clf.predict(sc.transform(X[va][keep_va]))
            scores[C] = {"macro_f1": round(f1_score(yva[keep_va], p, average="macro"), 4),
                         "accuracy": round(accuracy_score(yva[keep_va], p), 4)}
            print(f"{head:8} C={C:<5} val macro-F1 {scores[C]['macro_f1']:.4f}  acc {scores[C]['accuracy']:.4f}")
        best = max(scores, key=lambda c: scores[c]["macro_f1"])
        report["selection"][head] = {"grid": {str(k): v for k, v in scores.items()}, "chosen_C": best}
        chosen[head] = fit(Xtr[keep_tr], ytr[keep_tr], best)

    Wc, bc = fold(*chosen["category"])
    Wt, bt = fold(*chosen["type"])
    cat_labels = list(chosen["category"][1].classes_)
    type_labels = list(chosen["type"][1].classes_)

    # Unsure threshold on val.
    cat_v, _, conf_v, _ = predict(Wc, bc, Wt, bt, cat_labels, type_labels, X[va])
    right_v = cat_v == df.category[va].values
    threshold = 0.0
    for t in np.arange(0.0, 1.0, 0.01):
        named = conf_v >= t
        if named.sum() and right_v[named].mean() >= TARGET_PRECISION:
            threshold = round(float(t), 2)
            break
    report["unsure_below"] = threshold

    # Test, once.
    cat_p, typ_p, conf_p, pt = predict(Wc, bc, Wt, bt, cat_labels, type_labels, X[te])
    dte = df[te].reset_index(drop=True)
    report["test"] = {}
    for src in ["fpi", "cd", "all"]:
        m = np.ones(len(dte), bool) if src == "all" else (dte.source == src).values
        if not m.any():
            continue
        y = dte.category.values[m]
        named = conf_p[m] >= threshold
        r = {"photos": int(m.sum()),
             "category_accuracy": round(accuracy_score(y, cat_p[m]), 4),
             "category_macro_f1": round(f1_score(y, cat_p[m], average="macro"), 4),
             "category_f1": dict(zip(CATEGORIES, [round(v, 3) for v in f1_score(y, cat_p[m], labels=CATEGORIES, average=None, zero_division=0)])),
             "named_at_threshold": round(float(named.mean()), 4),
             "right_when_named": round(float((cat_p[m][named] == y[named]).mean()), 4) if named.any() else None,
             "category_confusion": {"labels": CATEGORIES, "matrix": confusion_matrix(y, cat_p[m], labels=CATEGORIES).tolist()}}
        tm = m & (dte.type.values != "")
        if tm.any():
            yt = dte.type.values[tm]
            top3 = np.argsort(-pt[tm], axis=1)[:, :3]
            r["typed_photos"] = int(tm.sum())
            r["type_accuracy"] = round(accuracy_score(yt, typ_p[tm]), 4)
            r["type_top3_raw_head"] = round(float(np.mean([y_ in [type_labels[i] for i in row] for y_, row in zip(yt, top3)])), 4)
            present = sorted(set(yt))  # macro over the types this set contains (the clothing dataset has 9)
            r["type_macro_f1"] = round(f1_score(yt, typ_p[tm], labels=present, average="macro", zero_division=0), 4)
            r["type_f1"] = dict(zip(present, [round(v, 3) for v in f1_score(yt, typ_p[tm], labels=present, average=None, zero_division=0)]))
        report["test"][src] = r
        print(f"test {src}: " + json.dumps({k: v for k, v in r.items() if not isinstance(v, dict)}))
    report["test_baselines"] = baselines(Xtr, ytr_c, ytr_t, X[te], dte)

    heads = {"dim": int(meta["dim"]),
             "type": {"labels": type_labels, "W": np.round(Wt, 6).tolist(), "b": np.round(bt, 6).tolist()},
             "category": {"labels": cat_labels, "W": np.round(Wc, 6).tolist(), "b": np.round(bc, 6).tolist()},
             "categoryOfType": {t: CATEGORY_OF[t] for t in type_labels},
             "unsureBelow": threshold}
    (ROOT / "public" / "models" / "garment-heads.json").write_text(json.dumps(heads, separators=(",", ":")) + "\n")
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "garments.json").write_text(json.dumps(report, indent=1) + "\n")
    write_md(report)
    print(f"unsure below {threshold}; wrote public/models/garment-heads.json and ml/reports/garments.*")


def write_md(r):
    lines = [f"# Wardrobe classifier: test report ({r['date']})", "", f"Features: {r['features']}.",
             f"Split sizes: {r['split_sizes']}. Feedback rows in train: {r['feedback_rows']}.", "",
             "## Selection (val)", ""]
    for head, s in r["selection"].items():
        lines.append(f"- {head}: C = {s['chosen_C']}; val " + ", ".join(f"C={c}: F1 {v['macro_f1']}" for c, v in s["grid"].items()))
    lines += ["", f"Unsure threshold (category confidence): {r['unsure_below']}", "", "## Test (scored once)", ""]
    lines += ["| set | photos | category acc | category macro-F1 | named | right when named | type acc | type macro-F1 |",
              "|---|---|---|---|---|---|---|---|"]
    for src, t in r["test"].items():
        lines.append(f"| {src} | {t['photos']} | {t['category_accuracy']} | {t['category_macro_f1']} | {t['named_at_threshold']} | "
                     f"{t['right_when_named']} | {t.get('type_accuracy', '-')} | {t.get('type_macro_f1', '-')} |")
    lines += ["", "## Baselines (same test photos)", "", "| model | set | category acc | category macro-F1 | type acc | type macro-F1 |", "|---|---|---|---|---|---|"]
    for src, t in r["test"].items():
        lines.append(f"| trained heads | {src} | {t['category_accuracy']} | {t['category_macro_f1']} | {t.get('type_accuracy', '-')} | {t.get('type_macro_f1', '-')} |")
        for name, b in r.get("test_baselines", {}).items():
            lines.append(f"| {name.replace('_', ' ')} | {src} | {b[src]['category_accuracy']} | {b[src]['category_macro_f1']} | {b[src]['type_accuracy']} | {b[src]['type_macro_f1']} |")
    for src, t in r["test"].items():
        lines += ["", f"### {src}: per-class F1", "", "Category: " + ", ".join(f"{k} {v}" for k, v in t["category_f1"].items())]
        if "type_f1" in t:
            lines.append("")
            lines.append("Type: " + ", ".join(f"{k} {v}" for k, v in sorted(t["type_f1"].items(), key=lambda kv: kv[1])))
        cm = t["category_confusion"]
        lines += ["", "| true \\ predicted | " + " | ".join(cm["labels"]) + " |", "|---" * (len(cm["labels"]) + 1) + "|"]
        lines += [f"| {lab} | " + " | ".join(map(str, row)) + " |" for lab, row in zip(cm["labels"], cm["matrix"])]
    (REPORTS / "garments.md").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
