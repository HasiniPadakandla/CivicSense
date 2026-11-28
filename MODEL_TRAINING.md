# Model training and evaluation

CivicSense supports MobileNetV3 Small transfer learning on CPU by default, with CUDA as an optional training setting. Inference reads a trusted local PyTorch state dictionary and validated category JSON. It does not download weights. Classification shows completion, category and softmax confidence only when trained weights are loaded and the confidence passes the configured threshold. Confidence is a model signal and is uncalibrated.

## Prepare a dataset

Collect appropriately licensed and labeled civic photographs. Put them in `ml/datasets/local` and create a CSV with `path,category,group,split,source,license`. Every category must appear in `train`, `validation` and `test`. Assign images of the same physical issue, video sequence, location or repeated shoot to the same group and split. The loader rejects exact content duplicates and groups spanning splits. Check perceptual near duplicates during curation.

Start with road damage and garbage accumulation. Have an independent reviewer inspect samples and labels. A daytime image of a streetlight cannot establish whether it operates.

## Train and report

From the root after installing the optional ML dependencies and downloading the ImageNet backbone:

```powershell
.\.venv\Scripts\python.exe -m ml.training.train ml/datasets/local/manifest.csv
```

The script trains the classifier head, selects the checkpoint on validation accuracy and evaluates it on the held-out test set. The metrics JSON records accuracy, per-class precision, recall, F1, a confusion matrix and mean test-pipeline duration. Keep it with the checkpoint and class metadata. Restart the backend after installing or replacing weights.

## Recorded CivicSense checkpoint

The installed demo checkpoint was trained for eight epochs on a reproducible QR4Change subset. The public archive is sampled through bounded byte ranges during setup. The preprocessor groups perceptually similar images before splitting, checks group boundaries and excludes images with conflicting near-duplicate labels. The source does not supply physical scene IDs, so the evaluation can miss duplicates that look substantially different.

On the same-source held-out split of 36 images, test accuracy was **94.4%** and macro F1 was **94.5%**. The CPU test pipeline averaged **66.1 ms/image**, including loading and preprocessing. The label breakdown and confusion matrix are in [the recorded evaluation](docs/evaluation/vision-qr4change.json).

The metrics use the highest-scoring class before applying the runtime confidence threshold. The supported positive labels are potholes under Road Damage and Garbage Accumulation. The background label abstains. Water leakage and streetlight failure require manual categorization. This small same-source split does not establish field accuracy or calibrate confidence.

Reproduce the dataset and checkpoint by running the setup script with `-TrainDemoModel`, or run:

```powershell
.\.venv\Scripts\python.exe -m ml.datasets.qr4change --per-class 80
.\.venv\Scripts\python.exe -m ml.training.train ml/datasets/local/qr4change/manifest.csv --epochs 8 --threads 2
```

## Duplicate detection evaluation

The local Sentence Transformer, category and distance rules found all six duplicate pairs and flagged one of six separate pairs on the [12 scripted examples](ml/evaluation/duplicate_examples.json). Duplicate precision was 85.7%, recall was 100%, and F1 was 92.3%. These examples include multilingual paraphrases and nearby unrelated reports. Use labeled field reports to estimate live performance.

Run `python -m ml.evaluation.duplicates ml/evaluation/duplicate_examples.json --encoder` from the project root to reproduce the results.
