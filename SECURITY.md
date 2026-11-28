# Security

CivicSense stores a salted scrypt hash per local account and signs bearer sessions that expire after 24 hours. Registration creates a citizen role. The backend verifies reviewer authorization on every privileged action. Demo enrollment can be disabled. Existing demo profiles have no reusable passwords. Register a local account and run `python -m app.provision --reviewer user@example.com` from the backend directory to assign a persistent reviewer role.

Uploads are bounded, decoded, normalized to JPEG, stripped of metadata and stored under generated names. Image endpoints require an authenticated session. Staged uploads are visible to the account that uploaded them. Submitted evidence is shared with signed-in local users. Anonymous public maps should not include reporter identities.

Use a private local installation by default. Disable demo enrollment and configure TLS before network exposure. A local administrator controls the database, image directory and model files. Use trusted state dictionaries only. Reviewers record status transitions and reasons in the audit history.
