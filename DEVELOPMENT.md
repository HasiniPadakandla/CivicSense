# CivicSense AI development notes

## Scope and design

CivicSense connects reports of the same physical issue, maps concentrations of unresolved issues, estimates repair outcomes, and records human verification. The project runs on one local FastAPI server with SQLite, a bundled frontend, and synthetic fixtures. Custom neighborhoods use the same reporting and planning workflows as the Nava Nagar demo. [Implementation plan](docs/IMPLEMENTATION_PLAN.md) · [Architecture](ARCHITECTURE.md)

## Models and scoring

- The local MobileNetV3 Small classifier suggests potholes and garbage accumulation. It scored 94.4% accuracy and 94.5% macro F1 on 36 same-source held-out photos. These are controlled evaluation results. [Training and evaluation](MODEL_TRAINING.md)
- Nearby report matching uses category, distance, timing and text similarity. A local multilingual MiniLM encoder is optional. The default setup uses keyword matching. [Offline setup](OFFLINE_SETUP.md)
- Repair verification uses local image alignment and similarity. A reviewer records the resolution decision. Neighborhood scoring, hypothetical repairs and budget optimization use documented rules. [Scoring](SCORING_METHODOLOGY.md) · [Simulation](SIMULATION_MODEL.md)

## Verification and delivery

Browser tests cover reporting, duplicate matching, local accounts, neighborhood selection, simulations and reviewer decisions. They block requests to external hosts. The backend suite checks permissions, geographic boundaries and report isolation, along with scoring and other backend workflows. GitHub Actions runs the suites on pushes and pull requests. [Testing](TESTING.md) · [CI workflow](.github/workflows/ci.yml)

The runnable ZIP includes source, a prebuilt frontend, the trained photo classifier and synthetic fixtures. [Release instructions](RELEASE.md) · [Demo guide](DEMO_GUIDE.md)
