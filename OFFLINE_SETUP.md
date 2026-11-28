# Offline setup

Install Python 3.11+ and Node.js 22+. Run `.\scripts\setup.ps1` in PowerShell during initial setup, or install `backend/requirements.txt` and run `npm ci` in `frontend` manually. Dependency downloads require internet access. Then run `npm run build` in `frontend` and start Uvicorn from `backend`. Open the printed loopback URL. The Python server serves the built frontend and its own API, including on direct reloads of application routes.

Demo data, uploads, accounts and scenarios use local SQLite and local image storage. Leaflet, icons, application scripts and the fictional street GeoJSON are bundled locally. Browser geolocation is optional. Use a pin or enter latitude and longitude if it is unavailable.

To use another area, sign in and select **Add** beside **Neighborhood** in the sidebar. Choose a public landmark using a map pin, coordinates, or **Use my location**. **Save and select neighborhood** creates an approximate reporting boundary and shares it with signed-in users on that installation. Anyone on the same installation can switch to it from the neighborhood list. Custom areas display their boundary and issue pins on the offline map. Nava Nagar includes the bundled fictional street layout.

## Optional ML

Run `.\scripts\setup.ps1 -WithModels` online to install the CPU ML dependencies and download the optional multilingual sentence encoder and MobileNetV3 initialization weights. The project includes the trained demo classifier and its class metadata. Use `-TrainDemoModel` to reproduce it from the licensed QR4Change subset, approximately 212 MB. Downloads occur during setup. To train a different classifier, use the [model training instructions](MODEL_TRAINING.md) and place the resulting checkpoint and class metadata in `ml/models` before going offline.

## Existing installations

Keep the existing working directory and SQLite URL to retain reports and images. Old cloud-related environment variables are ignored. A former demo session may need a new sign-in. The default database is `backend/.data/civic.db` when launched from `backend`.

For an existing Alembic-managed SQLite database, back it up and run `python -m alembic upgrade head` before starting the server. For an empty migration-managed database, run the same command before the first start. Local installations originally initialized by the app can keep using its local schema bootstrap. To share the app across devices, configure TLS and disable open demo enrollment before exposing it outside the loopback interface.
