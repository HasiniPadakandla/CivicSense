"""Fine-tune a MobileNetV3 head and evaluate the held-out civic photo split."""
import argparse
from copy import deepcopy
import json
from pathlib import Path
from time import perf_counter

from ml.datasets.manifest import load_manifest


def train(args):
    splits, labels = load_manifest(args.manifest)

    import torch
    from torch import nn
    from torch.utils.data import Dataset, DataLoader
    from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small
    from PIL import Image, ImageOps
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix

    torch.manual_seed(args.seed)
    torch.set_num_threads(args.threads)
    device = torch.device(args.device)
    torch.hub.set_dir(str(args.backbone.parent.parent))
    preprocess = MobileNet_V3_Small_Weights.DEFAULT.transforms()

    class CivicPhotos(Dataset):
        def __init__(self, rows):
            self.rows = rows

        def __len__(self):
            return len(self.rows)

        def __getitem__(self, index):
            path, label = self.rows[index]
            with Image.open(path) as image:
                return preprocess(ImageOps.exif_transpose(image).convert("RGB")), labels.index(label)

    loaders = {split: DataLoader(CivicPhotos(rows), batch_size=16, shuffle=split == "train")
               for split, rows in splits.items()}
    if not args.backbone.is_file():
        raise FileNotFoundError("The ImageNet initialization file is missing. Run the optional model download first.")
    model = mobilenet_v3_small(weights=None)
    model.load_state_dict(torch.load(args.backbone, weights_only=True, map_location="cpu"))
    model.features.requires_grad_(False)
    model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, len(labels))
    model.to(device)
    optimizer = torch.optim.AdamW(model.classifier.parameters(), lr=0.001)
    loss_fn = nn.CrossEntropyLoss()

    def predictions(loader):
        model.eval()
        targets, guesses = [], []
        start = perf_counter()
        with torch.inference_mode():
            for images, expected in loader:
                guesses.extend(model(images.to(device)).argmax(1).cpu().tolist())
                targets.extend(expected.tolist())
        return targets, guesses, perf_counter() - start

    best = -1
    for epoch in range(args.epochs):
        model.train()
        model.features.eval()
        for images, targets in loaders["train"]:
            optimizer.zero_grad()
            loss_fn(model(images.to(device)), targets.to(device)).backward()
            optimizer.step()
        truth, predicted, _ = predictions(loaders["validation"])
        accuracy = accuracy_score(truth, predicted)
        print(f"Epoch {epoch + 1}: validation accuracy {accuracy:.3f}")
        if accuracy > best:
            best = accuracy
            checkpoint = deepcopy(model.state_dict())

    model.load_state_dict(checkpoint)
    truth, predicted, seconds = predictions(loaders["test"])
    metrics = {
        "classes": labels, "counts": {k: len(v) for k, v in splits.items()},
        "test_accuracy": accuracy_score(truth, predicted),
        "classification_report": classification_report(truth, predicted, labels=list(range(len(labels))),
                                                       target_names=labels, output_dict=True, zero_division=0),
        "confusion_matrix": confusion_matrix(truth, predicted, labels=list(range(len(labels)))).tolist(),
        "test_batch_pipeline_ms_per_image": seconds * 1000 / len(truth),
        "evaluation_device": args.device, "seed": args.seed,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    torch.save({name: tensor.cpu() for name, tensor in checkpoint.items()}, args.output)
    args.output.with_suffix(".json").write_text(json.dumps({"classes": labels}, indent=2), encoding="utf8")
    args.output.with_suffix(".metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf8")
    print(f"Wrote checkpoint and held-out metrics to {args.output.parent}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--output", type=Path, default=Path("ml/models/civic-mobilenet.pt"))
    parser.add_argument("--backbone", type=Path,
                        default=Path("ml/models/torch-cache/checkpoints/mobilenet_v3_small-047dcff4.pth"))
    parser.add_argument("--epochs", type=int, default=8, choices=range(1, 101), metavar="1..100")
    parser.add_argument("--threads", type=int, default=2, choices=range(1, 9))
    parser.add_argument("--seed", type=int, default=23)
    parser.add_argument("--device", choices=("cpu", "cuda"), default="cpu")
    train(parser.parse_args())


if __name__ == "__main__":
    main()
