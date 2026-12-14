"""Download everything the ML pipeline needs, at pinned revisions, and check SHA-256 where known.

  Datasets -> ml/data/raw/            (git-ignored, ~2.2 GB)
    fpi384/            Fashion Product Images (Small), 384x512 re-export, 44,072 products. MIT (Param Aggarwal).
    clothing-dataset/  Clothing dataset (full), 5,403 photos, crowd-sourced. CC0 (Alexey Grigorev).
  Models -> public/models/            (committed; this just re-creates them)
    dinov2-small/      onnx-community/dinov2-small (facebook/dinov2-small, Apache-2.0), int8 ONNX
    minilm/            Xenova/all-MiniLM-L6-v2 (sentence-transformers, Apache-2.0), int8 ONNX

Resumable: files that already exist with the right size are skipped.
Usage (from the repo root): ml/.venv/bin/python ml/download.py
"""
import hashlib
import json
import subprocess
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "ml" / "data" / "raw"
MODELS = ROOT / "public" / "models"
UA = {"User-Agent": "fashion-fusion-ml/1.0"}

FPI_REPO, FPI_REV = "benitomartin/fashion-product-images-small-384x512", "2bb740f8dddd4ee43738bb2b6b4ed4dbb07a3bbe"
CD_REPO = "https://github.com/alexeygrigorev/clothing-dataset.git"  # the commit used is recorded in the manifest
MODEL_FILES = {
    "dinov2-small": ("onnx-community/dinov2-small", "8b1f705a3a7f6f062f6bdd21986c1583d3ef105d",
                     ["config.json", "preprocessor_config.json", "onnx/model_quantized.onnx"]),
    "minilm": ("Xenova/all-MiniLM-L6-v2", "751bff37182d3f1213fa05d7196b954e230abad9",
               ["config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "onnx/model_quantized.onnx"]),
}


def fetch(url: str, dest: Path, size: int | None = None):
    if dest.exists() and (size is None or dest.stat().st_size == size):
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    tmp.rename(dest)
    print("got", dest.relative_to(ROOT))


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1 << 20):
            h.update(chunk)
    return h.hexdigest()


def hf_tree(repo: str, rev: str, kind: str, sub: str = ""):
    url = f"https://huggingface.co/api/{kind}/{repo}/tree/{rev}/{sub}"
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return {f["path"]: f for f in json.load(r) if f["type"] == "file"}


def main():
    manifest = {}
    # Fashion Product Images: 5 parquet shards; the LFS sha256 from the Hub is checked after download.
    for path, f in sorted(hf_tree(FPI_REPO, FPI_REV, "datasets", "data").items()):
        dest = RAW / "fpi384" / Path(path).name
        fetch(f"https://huggingface.co/datasets/{FPI_REPO}/resolve/{FPI_REV}/{path}", dest, f["size"])
        digest = sha256(dest)
        if digest != f["lfs"]["oid"]:
            raise SystemExit(f"checksum mismatch: {dest}")
        manifest[f"fpi384/{dest.name}"] = digest
    # Clothing dataset: a git repository (images + images.csv).
    cd = RAW / "clothing-dataset"
    if not (cd / "images.csv").exists():
        subprocess.run(["git", "clone", "-q", CD_REPO, str(cd)], check=True)
    rev = subprocess.run(["git", "-C", str(cd), "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
    manifest["clothing-dataset@"] = rev
    manifest["clothing-dataset/images.csv"] = sha256(cd / "images.csv")
    # Model files (committed under public/models/, re-fetched only if missing).
    for name, (repo, rev, files) in MODEL_FILES.items():
        for path in files:
            dest = MODELS / name / path
            fetch(f"https://huggingface.co/{repo}/resolve/{rev}/{path}", dest)
            manifest[f"models/{name}/{path}"] = sha256(dest)
    (ROOT / "ml" / "data_manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    print("wrote ml/data_manifest.json")


if __name__ == "__main__":
    main()
