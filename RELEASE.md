# CivicSense AI runnable release

The runnable ZIP contains source, a prebuilt frontend, the civic photo model and a synthetic demonstration dataset. Python 3.12 is recommended. Dependencies require an initial download. The app then runs locally with no API key.

## Windows

Extract the ZIP and open PowerShell at the extracted project root. Install the dependencies once.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m pip install torch==2.15.0 torchvision==0.29.2 --index-url https://download.pytorch.org/whl/cpu
```

Start the app from the same root.

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open [the local CivicSense demo](http://127.0.0.1:8000). Choose **Report an Issue → Use synthetic example → Analyze photograph**. For the municipal workflow, follow the [demo guide](DEMO_GUIDE.md).

To try a different area, choose **Add** beside **Neighborhood** in the sidebar. The [offline setup guide](OFFLINE_SETUP.md) explains how to choose and share a location.

## Linux

From the extracted project root, create a virtual environment and install the CPU dependencies.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m pip install torch==2.15.0 torchvision==0.29.2 --index-url https://download.pytorch.org/whl/cpu
cd backend
../.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The release uses local keyword matching unless you install the optional sentence encoder. The [offline setup guide](OFFLINE_SETUP.md) covers optional models and source builds. Keep the local server bound to a loopback address for the public demo configuration.
