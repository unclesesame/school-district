"""F12: shares table for URL state sharing

Revision ID: 0002
Revises: 0001
Create Date: 2026-05-04

"""
from alembic import op


revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE shares (
          token       VARCHAR(16) NOT NULL PRIMARY KEY,
          payload     JSON NOT NULL,
          created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          KEY idx_created_at (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS shares")
