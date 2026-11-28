"""Enable critical severity in the SQLite issue table."""
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

CONSTRAINT = "ck_civic_issues_severity"


def upgrade():
    with op.batch_alter_table("civic_issues", recreate="always") as batch:
        batch.drop_constraint(CONSTRAINT, type_="check")
        batch.create_check_constraint(CONSTRAINT, "severity IN ('Low','Medium','High','Critical')")


def downgrade():
    # The old constraint rejects existing critical records. Require an explicit
    # classification decision before rolling back, preserving the audit history.
    with op.batch_alter_table("civic_issues", recreate="always") as batch:
        batch.drop_constraint(CONSTRAINT, type_="check")
        batch.create_check_constraint(CONSTRAINT, "severity IN ('Low','Medium','High')")
