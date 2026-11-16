"""Database models for personal finance tracking."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from steer.db import Base, new_id, utcnow

DEFAULT_EXPENSE_CATEGORIES = (
    "groceries",
    "dining",
    "transport",
    "utilities",
    "housing",
    "subscriptions",
    "health",
    "shopping",
    "entertainment",
    "travel",
    "education",
    "income",
    "uncategorized",
)
BILL_CADENCES = ("weekly", "biweekly", "monthly", "quarterly", "yearly")


class Expense(Base):
    """Single expense or income transaction stored in integer minor units (cents)."""

    __tablename__ = "finance_expenses"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    merchant: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    entry_type: Mapped[str] = mapped_column(String(16), default="expense", nullable=False)  # expense | income
    amount_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    category: Mapped[str] = mapped_column(String(64), index=True, default="uncategorized", nullable=False)
    spent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, default=utcnow, nullable=False)
    source: Mapped[str] = mapped_column(String(32), default="manual", nullable=False)
    external_hash: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class Budget(Base):
    """Monthly spending budget per category (or '__total__' for overall)."""

    __tablename__ = "finance_budgets"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    monthly_limit_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    alert_threshold_pct: Mapped[int] = mapped_column(Integer, default=80, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class RecurringBill(Base):
    """Subscription or recurring bill with next renewal/due date."""

    __tablename__ = "finance_recurring_bills"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), default="subscription", nullable=False)  # subscription | bill
    category: Mapped[str] = mapped_column(String(64), default="subscriptions", nullable=False)
    amount_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="USD", nullable=False)
    cadence: Mapped[str] = mapped_column(String(24), default="monthly", nullable=False)
    next_due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
