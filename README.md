# CivicSense AI

**Sense the problems. Simulate the solutions. Transform communities.**

CivicSense AI is an offline civic intelligence and neighborhood digital twin. It links nearby citizen reports to the same physical issue, maps distinct issue hotspots, and models how different repair choices affect neighborhood health and an illustrative budget.

## Run the local demo

The [runnable release](https://github.com/HasiniPadakandla/CivicSense/releases/latest) includes a prebuilt frontend and a trained photo classifier. See the [release setup instructions](RELEASE.md) or follow the source checkout steps below.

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

Open [CivicSense AI](http://127.0.0.1:8000). The default demo seeds 28 fictional issues across four zones in Nava Nagar. Enter the citizen demo or create a local account at `/register`.

## Citizen reporting

1. Select a neighborhood in the sidebar. To set up another area, choose **Add**, name it, and place its center at a public landmark using the map, coordinates, or **Use my location**. Save it to create an approximate reporting boundary that signed-in users on the same installation can select.
2. Open **Report an Issue**. Upload a photo, review the suggested issue category and severity, and approve the issue pin within the selected neighborhood. Describe what you observed, choose English, Telugu, or Hindi, and select **Generate complaint**. Review the draft before submitting it.
3. Choose **Confirm and check duplicates**. If a nearby report describes the same problem, choose **Join existing issue** to add your report and photo to its record. Otherwise, choose **Create separate issue**. The new issue starts as **Reported**.
4. Open **My Reports** to check the status. On an issue's page, **Follow updates** subscribes you to status notifications in CivicSense.

## Municipal reviewer workflow

1. **Find incoming reports.** In the local demo, choose **Municipal workspace → Enter simulated reviewer workspace → Issue Management**. Select the same neighborhood as the citizen. Submitted issues appear in this dashboard from the shared CivicSense database. Open an issue to inspect its description, photographs, location, severity, and report history.
2. **Review and confirm.** Move a new issue to **Under Review** or **Confirmed** as appropriate. Update the record to **Assigned** or **In Progress** as work proceeds. CivicSense records the status changes and the reviewer's reasons in the issue history.
3. **Plan repairs.** In **Priority Planner**, set an illustrative repair budget, filter by category, and select any **Mandatory repairs**. Choose **Optimize repairs** to see a proposed combination, estimated spend, and remaining budget. Use **Simulation Center** to compare current and projected neighborhood scores for a set of hypothetical repairs. These estimates are for planning. The issue record changes when a reviewer updates its status.
4. **Verify completed work.** Upload an after-repair photo from the issue record. The issue moves to **Awaiting Verification**. In **Resolution Verification**, compare the before and after photos and record a reason. Select **Verify repair** to mark the issue **Resolved**, or **Return to in progress** if further work is needed.

## How reports are shared

Citizens and reviewers see the same reports when they sign in to the same CivicSense installation. Each separately downloaded and run copy has its own local database. The demo delivers reports to its simulated reviewer dashboard. Sending reports to an existing municipal system would require an integration.

For use by residents and municipal staff on different devices, deploy a shared installation over HTTPS and turn off demo enrollment with `DEMO_MODE=false`. Have staff register an account. A server administrator can give an authorized account reviewer access by running `python -m app.provision --reviewer staff@example.com` from the `backend` directory with the application's environment active. Staff can then sign in and open **Municipal workspace**. See the [offline setup guide](OFFLINE_SETUP.md) and [security notes](SECURITY.md).

## Offline features

- Compare nearby reports using distance, category, time and semantic similarity if a local encoder is installed. Keyword matching is the default fallback.
- View an offline GeoJSON street layout, issue markers, zone scores and DBSCAN hotspots.
- Save and compare repair scenarios or export a summary.
- Use local OpenCV alignment and structural similarity to assist with before-and-after photo comparisons.

The core app has no API key requirement. The local MobileNetV3 checkpoint suggests potholes and garbage accumulation. Other categories and uncertain photos use manual selection. The [held-out evaluation](MODEL_TRAINING.md) describes what was measured. The bundled example photos are demonstration material.

## Documentation

- [Development notes](DEVELOPMENT.md) and [repository guidance](AGENTS.md)
- [Offline setup and model installation](OFFLINE_SETUP.md)
- [Demo guide](DEMO_GUIDE.md)
- [Architecture](ARCHITECTURE.md), [database schema](DATABASE_SCHEMA.md) and [API routes](API_DOCUMENTATION.md)
- [Scoring](SCORING_METHODOLOGY.md) and [simulation and budget optimization](SIMULATION_MODEL.md)
- [Model training](MODEL_TRAINING.md) and [dataset sources](DATASET_SOURCES.md)
- [Security](SECURITY.md) and [testing](TESTING.md)

[Desktop screenshot](docs/screenshots/dashboard-desktop.png) · [Mobile screenshot](docs/screenshots/dashboard-mobile.png)

Scores reflect submitted observations and reporting coverage. Future work includes a licensed held-out civic dataset, field validation, broader geographic coverage and calibrated repair costs.
