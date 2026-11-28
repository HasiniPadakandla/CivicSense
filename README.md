# CivicSense AI

**Sense the problems. Simulate the solutions. Transform communities.**

CivicSense AI is an offline civic intelligence and neighborhood digital twin for the GeeksforGeeks × OpenAI Codex Workshop and Project Prize Pool. It links nearby citizen reports to the same physical issue, maps distinct issue hotspots, and models how different repair choices affect neighborhood health and an illustrative budget.

## Run the local demo

The [runnable release](RELEASE.md) includes a prebuilt frontend and a trained photo classifier. For a source checkout, follow the steps below.

Python 3.11+ and Node.js 22+ are required for setup. From the project root in PowerShell, install the base packages once.

```powershell
.\scripts\setup.ps1
```

If Python 3.12 is already prepared in `.venv312` on this machine, substitute that interpreter for the `.venv` path. Build the frontend, then launch the local app.

```powershell
Set-Location frontend
npm.cmd run build
Set-Location ..\backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open [CivicSense AI](http://127.0.0.1:8000). The default demo seeds 28 fictional issues across four zones. A local account can also be created at `/register`. Use the labeled municipal reviewer demo to plan repairs and review submitted evidence.

## Offline features

- Report photos and move a map pin or enter coordinates. Review a locally generated English, Telugu or Hindi complaint.
- Compare nearby reports using distance, category, time and semantic similarity if a local encoder is installed. Keyword matching is the default fallback.
- View an offline GeoJSON street layout, issue markers, zone scores and DBSCAN hotspots.
- Estimate modeled outcomes, compare saved scenarios and optimize a repair portfolio within a budget.
- Compare before and after photos with local OpenCV alignment and structural similarity. Only reviewers can confirm a repair.

The core app has no API key requirement. The local MobileNetV3 checkpoint suggests potholes and garbage accumulation. Other categories and uncertain photos use manual selection. The [held-out evaluation](MODEL_TRAINING.md) describes what was measured. The bundled example photos are demonstration material.

## Documentation

- [Codex lifecycle evidence](CODEX_EVIDENCE.md) and [agent guidance](AGENTS.md)
- [Offline setup and model installation](OFFLINE_SETUP.md)
- [Demo guide](DEMO_GUIDE.md)
- [Architecture](ARCHITECTURE.md), [database schema](DATABASE_SCHEMA.md) and [API routes](API_DOCUMENTATION.md)
- [Scoring](SCORING_METHODOLOGY.md) and [simulation and budget optimization](SIMULATION_MODEL.md)
- [Model training](MODEL_TRAINING.md) and [dataset sources](DATASET_SOURCES.md)
- [Security](SECURITY.md) and [testing](TESTING.md)

[Desktop screenshot](docs/screenshots/dashboard-desktop.png) · [Mobile screenshot](docs/screenshots/dashboard-mobile.png)

Scores reflect submitted observations and reporting coverage. Future work includes a licensed held-out civic dataset, field validation, broader geographic coverage and calibrated repair costs.
