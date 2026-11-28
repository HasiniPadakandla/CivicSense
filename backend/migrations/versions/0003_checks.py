"""Constrain persisted civic classifications and account roles."""
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

RULES = {
    "profiles": {"role": "role IN ('citizen','reviewer')",
                 "language": "preferred_language IN ('en','te','hi')"},
    "civic_issues": {
        "coordinates": "latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180",
        "severity": "severity IN ('Low','Medium','High')",
        "category": "category IN ('Road Damage','Garbage Accumulation','Streetlight Failure','Water Leakage','Other Infrastructure Issue')",
        "status": "status IN ('Reported','Under Review','Confirmed','Assigned','In Progress','Awaiting Verification','Resolved','Reopened')",
    },
}


def upgrade():
    for table, rules in RULES.items():
        with op.batch_alter_table(table) as batch:
            for name, predicate in rules.items():
                batch.create_check_constraint(f"ck_{table}_{name}", predicate)


def downgrade():
    for table, rules in reversed(RULES.items()):
        with op.batch_alter_table(table) as batch:
            for name in rules:
                batch.drop_constraint(f"ck_{table}_{name}", type_="check")
