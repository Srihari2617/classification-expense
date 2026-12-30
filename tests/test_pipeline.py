"""Phase 2 tests: preprocessing, amount extraction, saved model artifact, and leakage checks."""

from __future__ import annotations

import json

import joblib
import pytest

from ml.preprocess import TextNormalizer, extract_amount, has_informative_text, normalize_text
from ml.train import METRICS_PATH, MISCLASSIFIED_PATH, MODEL_PATH


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("paid 250 auto to bus stand", 250.0),
        ("zomato thali lunch office ₹220", 220.0),
        ("ordered butter chicken rs 480", 480.0),
        ("wifi bill Rs. 1,250.50 paid", 1250.5),
        ("inr 999 annual renewal", 999.0),
        ("laptop emi 2.5k debit", 2500.0),
        ("rent transfer 14k", 14000.0),
        ("dolo 650 and cough syrup 180", 180.0),
        ("milk 500ml packet 32", 32.0),
        ("ssd external drive 512gb 3999", 3999.0),
        ("paid 350/- for books", 350.0),
        ("tea and samosa no price", None),
        ("", None),
    ],
)
def test_extract_amount(text: str, expected: float | None) -> None:
    assert extract_amount(text) == expected


def test_normalize_text_strips_amounts_and_punctuation() -> None:
    assert normalize_text("Paid ₹250 Auto to Bus-Stand!") == "paid auto to bus stand"
    assert normalize_text("rs. 1,450 bescom bill") == "bescom bill"
    assert normalize_text("laptop 2.5k emi") == "laptop emi"


def test_has_informative_text() -> None:
    assert has_informative_text("auto 120") is True
    assert has_informative_text("???") is False
    assert has_informative_text("12345") is False
    assert has_informative_text("₹500") is False


def test_text_normalizer_transformer() -> None:
    transformer = TextNormalizer()
    out = transformer.fit_transform(["Paid 250 auto", "Swiggy biryani 320"])
    assert out == ["paid auto", "swiggy biryani"]


def test_saved_artifacts_exist_and_are_leakage_free() -> None:
    assert MODEL_PATH.exists(), "artifacts/model.joblib must exist"
    assert METRICS_PATH.exists(), "artifacts/metrics.json must exist"
    assert MISCLASSIFIED_PATH.exists(), "artifacts/misclassified.json must exist"

    pipeline = joblib.load(MODEL_PATH)
    preds = pipeline.predict_proba(["paid 250 auto to bus stand"])
    assert preds.shape == (1, 8)
    assert abs(preds.sum() - 1.0) < 1e-5

    metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    ds = metrics["dataset_summary"]
    assert ds["overlapping_templates"] == 0
    assert ds["manual_test_excluded"] is True
    assert len(ds["classes"]) == 8
    assert len(metrics["model_comparison"]) == 9
    assert len(metrics["confusion_matrix"]["matrix"]) == 8
    assert 0.20 <= metrics["confidence_threshold"] <= 0.70

    misclassified = json.loads(MISCLASSIFIED_PATH.read_text(encoding="utf-8"))
    assert len(misclassified) == metrics["test_metrics"]["misclassified_count"]
