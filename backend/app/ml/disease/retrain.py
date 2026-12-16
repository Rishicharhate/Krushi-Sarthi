"""Trains the last layer of the disease model, from the saved photo features
plus photos that testers corrected (FEEDBACK_MODE).

Loop:  tester scans a leaf -> app asks "was this right?" -> if not, tester
picks the real disease (POST /api/disease/feedback) -> this script retrains ->
the new layer is used ONLY if it does not get worse on photos it never saw.

    python -m app.ml.disease.retrain                # dry run, prints scores
    python -m app.ml.disease.retrain --promote      # write disease_head.pt
    (then restart the API: the loader reads the file once at start-up)
    python -m app.ml.disease.retrain --build D:/leaf_photos   # only to rebuild the features

What it does and why:
- Only the last layer (768 numbers -> classes) is trained. The ViT backbone is
  frozen, so a few thousand photos can't wreck what it already learned, and
  training takes a minute on a laptop CPU.
- Every run starts from zero, never from an earlier run, so it can't drift.
- Each photo counts twice: for "which class of all?" and for "which class of
  this crop?", because the bot usually knows the crop.
- It is NOT reinforcement learning. A classifier with a known correct answer is
  plain supervised learning on human labels (human-in-the-loop).

Photos (see notebooks/data/SOURCES.md):
- train: the PlantDoc train split + open labelled sets for the field crops.
- test:  the PlantDoc test split.
- web:   photos from Flickr/Wikimedia picked by hand. They come from no dataset
         above, so they are the closest thing to "a random photo from the internet".
Test and web are never trained on.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch.nn.functional import cross_entropy

from app.core.config import get_settings
from app.ml.disease import dataset, loader
from app.ml.disease.labels import DISEASE_INFO

_NOTEBOOKS = Path(__file__).resolve().parents[3] / "notebooks"
_FEATURES = _NOTEBOOKS / "data" / "leaf_features.npz"

LABELS = list(DISEASE_INFO)
_ID = {name: i for i, name in enumerate(LABELS)}
_CROP = np.array([DISEASE_INFO[name]["crop"] for name in LABELS])
_SAME_CROP = torch.tensor(_CROP[:, None] == _CROP[None, :])

FEEDBACK_WEIGHT = 5.0  # one tester photo counts as five others
WEIGHT_DECAY = 5e-3
STEPS = 800
MAX_TEST_DROP = 1.0  # percentage points
_FOLDS = 5
_DUPLICATE_SIM = 0.98


def build(root: Path) -> None:
    """root/{train,test,web}/<class name>/*.jpg -> one small feature file."""
    out = {}
    for split in ("train", "test", "web"):
        E, Y = [], []
        for path in sorted((root / split).glob("*/*.jpg")):
            with Image.open(path) as image:
                E.append(loader.embed(image).numpy())
            Y.append(path.parent.name)
        out[f"{split}_E"], out[f"{split}_Y"] = np.array(E, np.float16), np.array(Y)
        print(f"{split}: {len(Y)} photos")
    np.savez_compressed(_FEATURES, **out)


def _unit(E: np.ndarray) -> np.ndarray:
    E = E.astype(np.float32)
    return E / np.linalg.norm(E, axis=-1, keepdims=True)


def _feedback() -> tuple[np.ndarray, np.ndarray]:
    """Every photo in the labelled dataset folder (tester feedback, plus
    anything dropped in by hand, see dataset.py)."""
    E, Y, skipped = [], [], 0
    for path, label in dataset.labelled_images():
        with Image.open(path) as image:
            f = _unit(loader.embed(image).numpy())
        # Testers re-scan the same photo; a copy on both sides of a split
        # would score the model on a photo it trained on.
        if any(float(f[0] @ e[0]) > _DUPLICATE_SIM for e in E):
            skipped += 1
            continue
        E.append(f)
        Y.append(_ID[label])
    if skipped:
        print(f"skipped {skipped} duplicate photo(s)")
    return np.array(E, np.float32).reshape(-1, 2, 768), np.array(Y, np.int64)


def fit(E: np.ndarray, Y: np.ndarray, weight: np.ndarray) -> tuple[torch.Tensor, torch.Tensor]:
    """E: photos x 2 views x 768, length 1. Returns (classes x 768, classes)."""
    gen = torch.Generator().manual_seed(0)
    X = torch.tensor(E).reshape(-1, 768)
    T = torch.tensor(Y).repeat_interleave(2)
    mean, std = X.mean(0), X.std(0) + 1e-6
    X = (X - mean) / std
    counts = torch.bincount(T, minlength=len(LABELS)).clamp(min=1).float()
    w = torch.tensor(weight, dtype=torch.float32).repeat_interleave(2) / counts.sqrt()[T]  # rare classes aren't drowned out
    w = w / w.mean()
    W = torch.zeros(len(LABELS), 768, requires_grad=True)
    b = torch.zeros(len(LABELS), requires_grad=True)
    opt = torch.optim.Adam([W, b], lr=2e-3)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, STEPS)
    for _ in range(STEPS):
        i = torch.randint(len(T), (2048,), generator=gen)
        z = X[i] @ W.T + b
        within = z.masked_fill(~_SAME_CROP[T[i]], -1e4)
        loss = ((cross_entropy(z, T[i], reduction="none") + cross_entropy(within, T[i], reduction="none")) * w[i]).mean()
        loss = loss + WEIGHT_DECAY * (W ** 2).sum()
        opt.zero_grad()
        loss.backward()
        opt.step()
        schedule.step()
    W, b = W.detach() / std, b.detach()
    return W, b - W @ mean


def logits(E: np.ndarray, head, crop_of: np.ndarray | None = None) -> torch.Tensor:
    z = (torch.tensor(E) @ head[0].T + head[1]).mean(1)
    return z if crop_of is None else z.masked_fill(~_SAME_CROP[torch.tensor(crop_of)], -1e4)


def top1(E, Y, head, crop_known=False) -> float | None:
    if not len(Y):
        return None
    z = logits(E, head, Y if crop_known else None)
    return round(float((z.argmax(1).numpy() == Y).mean() * 100), 1)


def _temperature(z: torch.Tensor, Y: np.ndarray) -> float:
    grid = np.linspace(0.3, 4.0, 149)
    return float(grid[np.argmin([float(cross_entropy(z / t, torch.tensor(Y))) for t in grid])])


def run(promote: bool) -> dict:
    data = np.load(_FEATURES)
    part = {s: (_unit(data[f"{s}_E"]), np.array([_ID[y] for y in data[f"{s}_Y"]])) for s in ("train", "test", "web")}
    (E, Y), (tE, tY), (wE, wY) = part["train"], part["test"], part["web"]
    fE, fY = _feedback()
    print(f"train {len(Y)}, PlantDoc test {len(tY)}, web test {len(wY)}, tester feedback {len(fY)}")

    ones = np.ones(len(Y))
    head, source = fit(E, Y, ones), "datasets"
    plain = top1(fE, fY, head)
    with_feedback = None
    if len(fY) >= _FOLDS:
        # Tester photos are used only if they help on tester photos the model has not seen.
        folds = np.random.default_rng(0).permutation(len(fY)) % _FOLDS

        def add(keep):
            return fit(np.concatenate([E, fE[keep]]), np.concatenate([Y, fY[keep]]),
                       np.concatenate([ones, np.full(int(keep.sum()), FEEDBACK_WEIGHT)]))

        hits = 0
        for f in range(_FOLDS):
            h = add(folds != f)
            hits += int((logits(fE[folds == f], h).argmax(1).numpy() == fY[folds == f]).sum())
        with_feedback = round(hits / len(fY) * 100, 1)
        if with_feedback > plain:
            head, source = add(np.ones(len(fY), bool)), "datasets+feedback"

    # How sure it should sound is set on photos it never trained on.
    z = torch.cat([logits(tE, head, tY), logits(wE, head, wY)])
    temperature = _temperature(z, np.concatenate([tY, wY]))
    metrics = {
        "source": source, "classes": len(LABELS), "temperature": round(temperature, 2), "n_feedback": len(fY),
        "plantdoc_test_top1": top1(tE, tY, head), "plantdoc_test_top1_crop_known": top1(tE, tY, head, True),
        "web_top1": top1(wE, wY, head), "web_top1_crop_known": top1(wE, wY, head, True),
        "tester_top1_without_feedback": plain, "tester_top1_with_feedback_cv": with_feedback,
    }
    print(json.dumps(metrics, indent=2))

    path = get_settings().disease_head_path
    before = torch.load(path, map_location="cpu").get("metrics", {}).get("plantdoc_test_top1", 0.0) if path.exists() else 0.0
    ok = metrics["plantdoc_test_top1"] >= before - MAX_TEST_DROP
    print(f"gate (PlantDoc test within {MAX_TEST_DROP} point of the model in use, {before}): {'PASS' if ok else 'FAIL'}")
    if promote and ok:
        torch.save({"weight": head[0], "bias": head[1], "labels": LABELS, "temperature": temperature, "metrics": metrics}, path)
        print(f"Saved {path}. Restart the API to use it.")
    elif promote:
        print("Not saved: the current model stays in use.")
    return metrics


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--build", type=Path, metavar="FOLDER")
    ap.add_argument("--promote", action="store_true")
    args = ap.parse_args()
    build(args.build) if args.build else run(args.promote)
