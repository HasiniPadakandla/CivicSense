"""Add local email credentials without altering existing profiles."""
from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "local_credentials",
        sa.Column("profile_id", sa.String(40), sa.ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("email", sa.String(254), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(180), nullable=False),
    )


def downgrade():
    op.drop_table("local_credentials")
