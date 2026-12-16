"""make customer phone nullable

Revision ID: 87b47c639cf8
Revises: d0a3dfb8ca4d
Create Date: 2026-12-16 10:03:42.061616

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '87b47c639cf8'
down_revision: Union[str, Sequence[str], None] = 'd0a3dfb8ca4d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # SQLite does not support ALTER COLUMN ... DROP NOT NULL.
    # Recreate the table with phone as nullable using batch operations.
    with op.batch_alter_table('customer_users') as batch_op:
        batch_op.alter_column('phone',
               existing_type=sa.VARCHAR(length=20),
               nullable=True)


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table('customer_users') as batch_op:
        batch_op.alter_column('phone',
               existing_type=sa.VARCHAR(length=20),
               nullable=False)

