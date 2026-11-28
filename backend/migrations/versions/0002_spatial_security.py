"""Add PostGIS geography, spatial indexes and API-role isolation."""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

PROTECTED = (
    "profiles", "neighborhoods", "neighborhood_zones", "civic_issues",
    "issue_reports", "issue_supports", "issue_follows", "issue_status_history",
    "resolution_evidence", "simulation_scenarios", "health_score_snapshots",
    "notifications", "analysis_jobs",
)


def postgres():
    return op.get_context().dialect.name == "postgresql"


def upgrade():
    if not postgres():
        return
    op.execute("CREATE SCHEMA IF NOT EXISTS extensions")
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions")
    op.execute("""
        CREATE FUNCTION public.civic_polygon(points json) RETURNS extensions.geometry
        LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
          SELECT extensions.ST_MakePolygon(extensions.ST_SetSRID(
            extensions.ST_MakeLine(ARRAY(
              SELECT extensions.ST_MakePoint((point->>1)::float8, (point->>0)::float8)
              FROM pg_catalog.json_array_elements(points) WITH ORDINALITY t(point, n)
              ORDER BY n
            ) || ARRAY[extensions.ST_MakePoint((points->0->>1)::float8, (points->0->>0)::float8)]), 4326))
        $$
    """)
    for table in ("neighborhoods", "neighborhood_zones"):
        op.execute(f"ALTER TABLE {table} ADD COLUMN boundary_geometry extensions.geometry(Polygon, 4326) "
                   "GENERATED ALWAYS AS (public.civic_polygon(boundary)) STORED")
        op.execute(f"CREATE INDEX ix_{table}_boundary_gist ON {table} USING GIST (boundary_geometry)")
    op.execute("""
        ALTER TABLE civic_issues ADD COLUMN location_geometry extensions.geography(Point, 4326)
        GENERATED ALWAYS AS (extensions.ST_SetSRID(
            extensions.ST_MakePoint(longitude, latitude), 4326)::extensions.geography) STORED
    """)
    op.execute("CREATE INDEX ix_civic_issues_location_gist ON civic_issues USING GIST (location_geometry)")
    for table in PROTECTED:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"REVOKE ALL ON TABLE {table} FROM PUBLIC")
        op.execute(f"""
            DO $$
            BEGIN
              IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
                EXECUTE 'REVOKE ALL ON TABLE {table} FROM anon';
              END IF;
              IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
                EXECUTE 'REVOKE ALL ON TABLE {table} FROM authenticated';
              END IF;
            END
            $$
        """)


def downgrade():
    if not postgres():
        return
    op.execute("ALTER TABLE civic_issues DROP COLUMN location_geometry")
    for table in ("neighborhoods", "neighborhood_zones"):
        op.execute(f"ALTER TABLE {table} DROP COLUMN boundary_geometry")
    op.execute("DROP FUNCTION public.civic_polygon(json)")
    # Preserve client grant revocations during rollback.
