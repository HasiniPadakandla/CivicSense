# CivicSense AI · Codex lifecycle evidence

CivicSense is a local civic reporting and repair-planning app developed for the GeeksforGeeks × OpenAI Codex workshop project. This pack records work carried out in Codex and distinguishes local verification from hosted submission steps.

## 1. Understand

The original brief connected citizen reports, duplicate grouping, neighborhood scores, planning and repair verification. During a reporting trial, the hosted image API returned `credit_balance_exhausted`. The revised brief made offline operation and credential-free runtime requirements. The intended users are citizens submitting evidence and simulated municipal reviewers planning repairs.

## 2. Plan

The implementation plan prioritized a complete reporting workflow and retained the SQLite reporting and simulation logic while replacing remote inference, auth and map calls. [Implementation plan](docs/IMPLEMENTATION_PLAN.md) · [Architecture](ARCHITECTURE.md)

## 3. Build

Codex inspected the workspace, implemented local account flows and UI, trained a CPU classifier, and built the report-to-resolution flow. The synthetic Nava Nagar demo exercises local photo analysis, duplicate suggestions, hotspot maps, complaint drafts, what-if scenarios, budget planning and human verification. [Demo guide](DEMO_GUIDE.md) · [Captioned recording](docs/demo/CivicSense-AI-Demo.mp4)

## 4. Test

Verified locally with nine backend tests including real local photo inference, two frontend component tests, and five Chromium workflow checks across desktop and mobile. Browser tests blocked external requests. SQLite migrations reached revision `0005`. The classifier scored **94.4% accuracy** and **94.5% macro F1** on 36 same-source held-out photos after training on 166 and selecting a checkpoint on 36 validation photos. These are controlled results from one source. [Testing guide](TESTING.md) · [Raw evaluation](docs/evaluation/vision-qr4change.json)

## 5. Review

The local review checked separation of the source tree from the unrelated parent repository, preservation of reviewer authorization, separation of simulation writes, synthetic media provenance and the scope of model claims. During the build, testing exposed intermittent post-upload photo rendering. The final UI shows the submitted photo immediately while preserving a separately stored, authenticated copy for later retrieval. The reviewer workflow then passed in Chromium. [Security model](SECURITY.md) · [Dataset provenance](DATASET_SOURCES.md)

## 6. Document

The repository includes instructions for agents, setup, fixture use, architecture, scoring, security and reproducible model training. [AGENTS.md](AGENTS.md) · [Offline setup](OFFLINE_SETUP.md) · [Training and limitations](MODEL_TRAINING.md)

## 7. Ship

The release path is a downloadable package with source, a prebuilt frontend, the trained civic photo checkpoint and metadata, and a synthetic demo. One loopback FastAPI server serves the built UI and the internal API. [Release instructions](RELEASE.md)

## 8. Automate

The GitHub Actions workflow provisions dependencies, runs local classifier and backend tests, builds the frontend and runs component and browser tests. It is configured for pushes, pull requests and manual runs. Local verification is recorded above. [Workflow source](.github/workflows/ci.yml)

The first Ubuntu run exposed shell expansion of the Vitest exclusion pattern. Quoting the pattern keeps component tests separate from Playwright tests across shells. [Initial hosted check](https://github.com/HasiniPadakandla/CivicSense/actions/runs/46122385880)

## Capabilities and models

- **Codex** was used for workspace inspection and edits, shell and API diagnostics, implementation, CPU training and evaluation, test debugging, automated browser control, and release preparation. The exact Codex model ID for the development sessions was unavailable in the session record.
- **ImageGen** created synthetic civic evidence for the demo. The exact generation model ID was unavailable in the session record. The generated photos were excluded from vision training and held-out evaluation.
- **Runtime vision** uses a locally fine-tuned Torchvision MobileNetV3 Small. The two supported issue suggestions are potholes and garbage accumulation, with abstention and a manual fallback.
- **Runtime text similarity** optionally uses the local `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` encoder. The release can use a keyword fallback when the encoder is absent.
- **Other runtime processing** includes local OpenCV alignment and structural similarity, DBSCAN, deterministic complaint templates and scoring, and exact budget optimization under the model's assumptions.
