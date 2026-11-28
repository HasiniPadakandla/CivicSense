"""Validate image groups, splits and exact duplicates before training."""
import csv
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

CATEGORIES = {"Road Damage", "Garbage Accumulation", "Water Leakage",
              "Streetlight Failure", "Other Infrastructure Issue", "No supported issue"}
SPLITS = ("train", "validation", "test")


def load_manifest(path: Path):
    datasets = {split: [] for split in SPLITS}
    groups = {}
    files = set()
    label_groups = defaultdict(set)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.DictReader(stream)
        columns = {"path", "category", "group", "split", "source", "license"}
        if not columns <= set(rows.fieldnames or []):
            raise ValueError(f"Manifest requires {', '.join(sorted(columns))}.")
        for line, row in enumerate(rows, 2):
            missing = [name for name in columns if not row[name] or not row[name].strip()]
            if missing:
                raise ValueError(f"Missing {', '.join(missing)} on line {line}.")
            image = (path.parent / row["path"]).resolve()
            split, category, group = (row[k].strip() for k in ("split", "category", "group"))
            if split not in datasets or category not in CATEGORIES or not image.is_file():
                raise ValueError(f"Invalid split, category or image path on line {line}.")
            if group in groups and groups[group] != split:
                raise ValueError(f"Group {group} crosses data splits.")
            digest = sha256(image.read_bytes()).hexdigest()
            if digest in files:
                raise ValueError(f"Duplicate file contents on line {line}.")
            files.add(digest)
            groups[group] = split
            label_groups[category].add(group)
            datasets[split].append((image, category))
    classes = sorted(label_groups)
    if len(classes) < 2 or any({label for _, label in rows} != set(classes) for rows in datasets.values()):
        raise ValueError("Use at least two classes and include every class in all three group-separated splits.")
    return datasets, classes
