# Testing

From `backend`, run `python -m pytest -q` with the application environment active. The suite covers local authentication and permissions, image validation, duplicate matches, hotspots, scoring, scenario persistence, budget optimization and human repair review. Set `RUN_LOCAL_CLASSIFIER=1` only after installing an evaluated local civic checkpoint to enable its optional integration test.

In `frontend`, run `npm run build`, `npm run test:unit` and `npm test`. Install Playwright Chromium once using `npx playwright install chromium` while online. Set `CIVICSENSE_PYTHON` to the full interpreter path if your shell does not already use the backend virtual environment. The browser tests start the built application on one local server and block all outbound requests to non-loopback hosts. They also fail if an outbound request is attempted.

If the usual demo is already running on port 8000, set `CIVICSENSE_TEST_PORT` to an unused port such as `8013` before running `npm test`.

The neighborhood checks use synthetic coordinates. They cover creating a shared area, validating report boundaries, using the browser's location picker, and switching back to Nava Nagar.
