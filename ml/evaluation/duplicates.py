"""Evaluate duplicate matching on a labeled JSON set using local algorithms."""
import argparse
import json
from pathlib import Path

from sklearn.metrics import classification_report, confusion_matrix

from backend.app.db import settings
from backend.app.local_ml import embedding
from backend.app.model import duplicate_score, similarity, word_overlap


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("examples", type=Path)
    parser.add_argument("--encoder", action="store_true")
    args = parser.parse_args()
    examples = json.loads(args.examples.read_text(encoding="utf8"))
    expected, predicted = [], []
    for row in examples:
        expected.append(row["duplicate"])
        if not row["same_category"] or row["distance_m"] > settings.duplicate_radius_m:
            predicted.append(False)
            continue
        if args.encoder:
            a, b = embedding(row["description"]), embedding(row["candidate"])
            if a is None or b is None:
                raise RuntimeError("The local sentence encoder is unavailable.")
            semantic = similarity(a, b)
        else:
            semantic = word_overlap(row["description"], row["candidate"])
        score = duplicate_score(semantic, row["distance_m"], row["age_days"])
        predicted.append(score >= settings.duplicate_threshold)
    print(json.dumps({
        "examples": len(examples), "mode": "sentence-transformer" if args.encoder else "keywords",
        "threshold": settings.duplicate_threshold,
        "confusion_matrix": confusion_matrix(expected, predicted, labels=[False, True]).tolist(),
        "report": classification_report(expected, predicted, labels=[False, True],
                                        target_names=["separate", "duplicate"], zero_division=0, output_dict=True),
    }, indent=2))


if __name__ == "__main__":
    main()
