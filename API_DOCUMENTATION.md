# Internal CivicSense API

Read `/openapi.json` on the local server for the schema and endpoint contracts. CivicSense uses internal HTTP endpoints only. Default frontend builds send same-origin requests.

- Account registration and sign-in use `POST /api/auth/register` and `POST /api/auth/login`.
- Demo role enrollment is under `/api/auth/demo` and is configurable.
- Reports, local photo analysis, multilingual complaints and duplicate candidates use `/api/reports` and `/api/ai`.
- Neighborhood geometry, health, and computed hotspots are under `/api/neighborhoods/{id}`.
- Signed-in users can create a shared reporting area with `POST /api/neighborhoods` using `name`, `latitude`, and `longitude`. The server rounds the center to three decimal places and creates an approximate rectangular boundary and one zone.
- Issue status, support, follow, evidence and human verification are under `/api/issues/{id}`.
- Scenario calculation and persistence use `/api/simulations`. Ranking and optimizer routes use `/api/priorities` and `/api/planning/optimize`.
- Analytics use `/api/dashboard` and require reviewer access.

Except for configuration and login, endpoints use a signed bearer session. Unauthenticated access returns 401. Reviewer actions reject other roles with 403.
