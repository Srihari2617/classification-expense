"""Phase 1 tests: validate dataset schema, balance, deduplication, and manual test isolation."""

from __future__ import annotations

import pandas as pd

from ml.generate_dataset import (
    CATEGORIES,
    EXPENSES_CSV,
    MANUAL_TEST_CSV,
    normalize_exact,
    strip_amounts,
)


def test_expenses_csv_exists_and_schema() -> None:
    assert EXPENSES_CSV.exists(), "data/expenses.csv must exist"
    df = pd.read_csv(EXPENSES_CSV)
    assert list(df.columns) == ["text", "category", "template_id"]
    assert df.isna().sum().sum() == 0, "No null values allowed in expenses.csv"


def test_categories_and_balance() -> None:
    df = pd.read_csv(EXPENSES_CSV)
    assert set(df["category"].unique()) == set(CATEGORIES)
    counts = df["category"].value_counts()
    for cat in CATEGORIES:
        assert 140 <= counts[cat] <= 160, f"{cat} count {counts[cat]} out of expected range"
    assert len(df) == 1200


def test_no_exact_or_amount_stripped_duplicates() -> None:
    df = pd.read_csv(EXPENSES_CSV)
    norm_texts = df["text"].map(normalize_exact)
    assert norm_texts.nunique() == len(df), "Exact duplicates found"

    stripped_texts = df["text"].map(strip_amounts)
    dupes = df[stripped_texts.duplicated(keep=False)]
    assert len(dupes) == 0, f"Amount-stripped duplicates found:\n{dupes}"


def test_template_ids_do_not_cross_categories() -> None:
    df = pd.read_csv(EXPENSES_CSV)
    cats_per_template = df.groupby("template_id")["category"].nunique()
    assert (cats_per_template == 1).all(), "Each template_id must belong to exactly one category"
    for cat in CATEGORIES:
        n_groups = df.loc[df["category"] == cat, "template_id"].nunique()
        assert n_groups >= 15, f"Category {cat} has too few template groups: {n_groups}"


def test_manual_test_template_is_blank_and_separate() -> None:
    assert MANUAL_TEST_CSV.exists(), "data/manual_test.csv must exist"
    manual_df = pd.read_csv(MANUAL_TEST_CSV)
    assert list(manual_df.columns) == ["id", "text", "expected_category", "notes"]
    assert len(manual_df) == 50
    assert manual_df["text"].isna().all() or (manual_df["text"].fillna("").str.strip() == "").all()
