"""Offline-only model loading and preliminary photo comparison."""
from functools import lru_cache
from io import BytesIO
import json
import os
from threading import Lock
from typing import get_args

from PIL import Image

from .db import settings
from .schemas import Category

SENTENCE_LOCK = Lock()


@lru_cache(maxsize=1)
def classifier(path):
    """Only load administrator-installed state dictionaries and compatible metadata."""
    import torch
    from torchvision.models import mobilenet_v3_small

    metadata = json.loads(path.with_suffix(".json").read_text(encoding="utf8"))
    labels = metadata["classes"]
    if len(labels) < 2 or len(labels) != len(set(labels)) or not set(labels) <= (set(get_args(Category)) | {"No supported issue"}):
        raise ValueError("Invalid civic class metadata.")
    torch.set_num_threads(settings.ml_threads)
    model = mobilenet_v3_small(weights=None, num_classes=len(labels))
    model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    return model.eval(), labels


def classify(blob):
    path = settings.civic_model_path
    if not path.is_file() or not path.with_suffix(".json").is_file():
        return None, "Local civic classifier weights are unavailable. Choose the category manually."
    try:
        import torch
        from torchvision.models import MobileNet_V3_Small_Weights

        model, labels = classifier(path)
        with Image.open(BytesIO(blob)) as image:
            prepared = MobileNet_V3_Small_Weights.DEFAULT.transforms()(image.convert("RGB")).unsqueeze(0)
        with torch.inference_mode():
            confidence, index = model(prepared).softmax(1).max(1)
        label = labels[int(index.item())]
        score = float(confidence.item())
        if label == "No supported issue":
            return None, "The local model did not identify a supported issue. Choose the category manually."
        if score < settings.classifier_min_confidence:
            return None, f"The local classifier was uncertain ({score:.0%} model confidence). Select the category manually."
        return {"category": label, "confidence": score}, "Review the local model suggestion before reporting."
    except (ImportError, OSError, RuntimeError, ValueError, KeyError, TypeError):
        return None, "The local civic classifier could not load or process this photo. Choose the category manually."


@lru_cache(maxsize=1)
def sentence_model(path):
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    import torch
    from sentence_transformers import SentenceTransformer

    torch.set_num_threads(settings.ml_threads)

    return SentenceTransformer(str(path.resolve()), local_files_only=True, trust_remote_code=False, device="cpu")


def embedding(value):
    path = settings.sentence_model_directory
    if not path.is_dir():
        return None
    try:
        with SENTENCE_LOCK:
            model = sentence_model(path)
        return model.encode(value, normalize_embeddings=True, show_progress_bar=False).tolist()
    except (ImportError, OSError, RuntimeError, ValueError):
        return None


def warm_encoder():
    path = settings.sentence_model_directory
    if not path.is_dir():
        return
    try:
        with SENTENCE_LOCK:
            sentence_model(path)
    except (ImportError, OSError, RuntimeError, ValueError):
        # The request path retains a working keyword fallback.
        return


def verify(before, after):
    uncertainty = "Lighting, viewpoint and other scene changes can alter this measurement. A human must confirm the repair."
    if not before:
        return {"assessment": "Insufficient Evidence", "visible_changes": "No original photo is on file.",
                "uncertainty": uncertainty, "source": "manual"}
    import cv2
    import numpy as np
    from skimage.metrics import structural_similarity

    def prepare(blob):
        image = cv2.imdecode(np.frombuffer(blob, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        return None if image is None else cv2.resize(image, (640, 480), interpolation=cv2.INTER_AREA)

    prior, subsequent = prepare(before), prepare(after)
    if prior is None or subsequent is None:
        return {"assessment": "Insufficient Evidence", "visible_changes": "A stored image could not be decoded.",
                "uncertainty": uncertainty, "source": "local"}
    detector = cv2.ORB_create(1500)
    first, a = detector.detectAndCompute(prior, None)
    second, b = detector.detectAndCompute(subsequent, None)
    matched = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(a, b) if a is not None and b is not None else []
    good = [pair for pair in matched if pair.distance <= 48]
    if len(good) >= 12:
        source = np.float32([second[pair.trainIdx].pt for pair in good])
        target = np.float32([first[pair.queryIdx].pt for pair in good])
        matrix, inliers = cv2.estimateAffinePartial2D(source, target, method=cv2.RANSAC)
        if matrix is not None and int(inliers.sum()) >= 12 and float(inliers.mean()) >= 0.40:
            aligned = cv2.warpAffine(subsequent, matrix, (640, 480))
            mask = cv2.warpAffine(np.ones_like(subsequent), matrix, (640, 480)) > 0
            mask = cv2.erode(mask.astype(np.uint8), np.ones((9, 9), dtype=np.uint8)).astype(bool)
            if mask.mean() >= 0.75:
                _, similarity = structural_similarity(prior, aligned, data_range=255, full=True)
                score = float(similarity[mask].mean())
                return {"assessment": "Manual Review Required" if score < 0.90 else "Possible Unresolved Issue",
                        "visible_changes": f"Aligned scene similarity {score:.0%} using {int(inliers.sum())} matched features.",
                        "uncertainty": uncertainty, "source": "local"}
    return {"assessment": "Insufficient Evidence", "visible_changes": "The photos could not be confidently aligned.",
            "uncertainty": uncertainty, "source": "local"}
