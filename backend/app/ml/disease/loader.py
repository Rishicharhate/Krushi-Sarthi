"""Stage [1] of the cascade — loads the disease-classification model once per
process and exposes a thin `predict()`. Never trusted on its own; see
cascade.py for the confidence gate that wraps it.

Model: `asafe51/plantdoc-disease-classifier` — a ViT fine-tuned on PlantDoc
(real in-field photographs). Chosen by measurement, not by model card: on 215
held-out real field photos it scored 73.0% top-1 / 94.4% top-3, against 18.6%
top-1 for the PlantVillage-trained MobileNetV2 this replaced. Full comparison
across 8 candidates: backend/notebooks/disease_field_eval.json.

Note that several PlantVillage-trained models advertise 99%+ accuracy on
their model cards and score close to 30% here — those numbers are measured on
lab photos with plain backgrounds, which is not what a farmer's camera
produces. Always re-measure on field data before trusting a checkpoint.

On top of it sits our own last layer (backend/disease_head.pt, made by
retrain.py), which adds cotton, onion, soybean, rice, wheat, groundnut and more
maize classes to the 28 PlantDoc ones. Without that file the published 28-class
layer is used.
"""
import logging
import threading
from dataclasses import dataclass

import torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForImageClassification

from app.core.config import get_settings
from app.ml.disease.labels import DISEASE_INFO

logger = logging.getLogger(__name__)

_MODEL_REPO = "asafe51/plantdoc-disease-classifier"

# Temperature for the published layer when there is no head file: fitted by NLL
# on 215 PlantDoc field photos, see notebooks/disease_calibration.json. Our own
# head brings its own temperature.
TEMPERATURE = 0.56


@dataclass
class _Net:
    processor: object
    vit: torch.nn.Module
    weight: torch.Tensor  # classes x 768
    bias: torch.Tensor
    temperature: float
    labels: list[str]
    unit: bool  # the head was trained on length-1 features


_lock = threading.Lock()
_net: _Net | None = None


def _load() -> _Net:
    global _net
    if _net is not None:
        return _net
    with _lock:
        if _net is None:  # re-check after acquiring the lock
            processor = AutoImageProcessor.from_pretrained(_MODEL_REPO)
            model = AutoModelForImageClassification.from_pretrained(_MODEL_REPO).eval()
            names = [model.config.id2label[i] for i in range(model.config.num_labels)]
            path = get_settings().disease_head_path
            if path.exists():
                h = torch.load(path, map_location="cpu")
                # A head saved before the field crops were added has no label list.
                _net = _Net(processor, model.vit, h["weight"], h["bias"], float(h["temperature"]), list(h.get("labels", names)), "labels" in h)
                logger.info("Using disease head %s (%d classes): %s", path, len(_net.labels), h.get("metrics"))
            else:
                _net = _Net(processor, model.vit, model.classifier.weight.data, model.classifier.bias.data, TEMPERATURE, names, False)
        return _net


def views(image: Image.Image) -> list[Image.Image]:
    """The whole photo and its middle. Averaging both is steadier than either."""
    image = image.convert("RGB")
    w, h = image.size
    m = int(min(w, h) * 0.8)
    return [image, image.crop(((w - m) // 2, (h - m) // 2, (w + m) // 2, (h + m) // 2))]


def embed(image: Image.Image) -> torch.Tensor:
    """One 768-number feature per view. This is what retrain.py trains on."""
    net = _load()
    with torch.no_grad():
        return net.vit(**net.processor(images=views(image), return_tensors="pt")).last_hidden_state[:, 0]


def predict(image: Image.Image, top_k: int = 2, crop: str | None = None) -> tuple[list[tuple[str, float]], float]:
    """(up to top_k (class, probability 0-1) pairs, best first; share of the
    probability that fell on `crop`).

    With a crop, only that crop's classes compete. Telling the model the crop
    raises web-photo accuracy a lot (see notebooks/disease_field_crops.json).
    The share lets the caller notice a leaf of some other plant."""
    net = _load()
    feats = embed(image)
    if net.unit:
        feats = torch.nn.functional.normalize(feats, dim=1)
    logits = (feats @ net.weight.T + net.bias).mean(0) / net.temperature
    share = 1.0
    if crop:
        mine = torch.tensor([DISEASE_INFO[n]["crop"] == crop for n in net.labels])
        if mine.any():
            share = float(torch.softmax(logits, 0)[mine].sum())
            logits = logits.masked_fill(~mine, float("-inf"))
    top = torch.topk(torch.softmax(logits, 0), min(top_k, len(net.labels)))
    return [(net.labels[i], p) for p, i in zip(top.values.tolist(), top.indices.tolist()) if p > 0], share
