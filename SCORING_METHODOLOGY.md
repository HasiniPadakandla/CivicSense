# Scoring methodology

Version 1.1 uses a 0–100 neighborhood burden indicator.

For each unresolved issue, burden is `1.25 × severity × category weight × (1 + min(ageDays,90)/180 + 0.12 × min(max(independentReporters−1,0),4) + 0.12 × contextRisk)`. Severity is 1, 2, 3 or 4 from Low through Critical. Category weights are 1.25 for roads, 1.10 for garbage, 0.85 for streetlights, 1.20 for water and 1.00 for other infrastructure. Context risk is 1 when a sensitive public location is documented and 0 otherwise.

The score is `max(0, 100 − sum(burden))`, rounded to one decimal. Zones and category scores apply the same method to their respective issue subsets. The number of distinct reporter accounts per issue contributes to burden, with a cap after five accounts. Supports are displayed but have zero weight. Any neighborhood or zone with fewer than five issues with reporter evidence is marked as limited coverage. Account counts provide corroboration and are not proofs of independent real-world identities.

Priority is a weighted mean of normalized severity, age, reports, documented context and corroboration. Defaults are 40, 25, 15, 15 and 5. Severity is divided by 4, age is capped at 90 days, independent reporters are capped at five, and the corroboration proxy caps at two reporter accounts. Reviewers can change these weights for a budget run. Votes do not contribute. Running the model does not update issue evidence or status.
