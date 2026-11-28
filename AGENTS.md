# CivicSense repository guidance

- Keep the app runnable on a fresh local SQLite database. Default application and ML paths must work without external APIs. Network access is acceptable for explicit dependency and model setup.
- Keep simulated outcomes separate from live issue records. Preserve the role check, human decision, and audit history on repair verification.
- Treat photos and citizen reports as private. Use the synthetic fixtures in tests, public documentation and recordings. Keep credentials, databases, uploads and test recordings out of version control.
- Model inference must preserve the manual fallback. State the actual supported categories and distinguish controlled evaluation from field performance.
- Backend code and migration history live in `backend/`. Keep schema changes compatible with existing local data. Frontend workflows live in `frontend/`, and reproducible training and evaluation live in `ml/`.
- Run `python -m pytest -q` from `backend/`. In `frontend/`, run `npm run build`, `npm run test:unit`, and `npm test`. Playwright tests enforce loopback-only browser traffic.
- Update [offline setup](OFFLINE_SETUP.md), [testing](TESTING.md) or [the demo guide](DEMO_GUIDE.md) when a change affects those steps.
