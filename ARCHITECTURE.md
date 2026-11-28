# CivicSense architecture

A React and TypeScript frontend uses the internal FastAPI API served by the same local process in built mode. React Leaflet renders bundled GeoJSON and coordinates from SQLite. The app stores images locally and uses SQLAlchemy for transactions. Alembic supports migration-managed SQLite installations.

A citizen can register, sign in, upload a photo, correct a local model suggestion, enter a location, generate a localized complaint and decide whether to join a duplicate. A nearby-candidate filter and Haversine distance precede semantic comparison. DBSCAN clusters separate unresolved issue records for hotspots. The score and simulation invoke the same deterministic burden function. Budget planning uses 0/1 knapsack after accounting for required repairs.

Local model dependencies are independent of core operation. PyTorch optionally infers from a civic-trained checkpoint. The Sentence Transformer only loads a local directory and uses offline flags. OpenCV estimates photo alignment, then structural similarity quantifies visible scene change. The reviewer records the decision independently of that result.
