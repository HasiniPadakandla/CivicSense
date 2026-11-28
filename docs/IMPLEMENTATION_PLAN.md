# CivicSense implementation plan

- Replace cloud configuration, identity, inference and tile requests with a SQLite-backed offline workflow. Preserve existing issue records and uploads.
- Add a local geographic layer, coordinate entry and computed DBSCAN hotspots.
- Add CPU-only model loading, a MobileNetV3 training and evaluation pipeline, deterministic severity and multilingual complaints, and OpenCV repair comparison.
- Extend planning and visualization using the existing deterministic scoring and simulation engines.
- Run backend, build and browser verification with external browser requests blocked. Document initial downloads and any missing model artifacts or evaluation data.
