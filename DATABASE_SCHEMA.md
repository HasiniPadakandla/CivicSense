# Local SQLite schema

SQLAlchemy models map accounts, reports and planning data to SQLite. Foreign keys are enabled in the application. The database contains:

- **profiles** and **local_credentials** for display names, roles, locale, unique normalized email and salted password hashes.
- **neighborhoods** and **neighborhood_zones** for coordinate boundaries. Demo streets are bundled separately as GeoJSON.
- **civic_issues** and **issue_reports** for unique issues, original submissions, confirmed category and linked evidence. Local predictions and confidence are retained in the analysis JSON attached to reports.
- **issue_supports** and **issue_follows** for account-scoped participation. Composite keys prevent repeated support.
- **status_history** and **resolution_evidence** for audited transitions, photo measurements and final reviewer decisions.
- **health_score_snapshots**, **simulation_scenarios**, and **notifications** for history, hypothetical plans and updates.
- **analysis_jobs** for account-owned staged image uploads.

Existing CivicTwin local rows are retained. Alembic revisions 0004 and 0005 add local credentials and allow Critical severity. Use the migration instructions before launching against a previously versioned database.
