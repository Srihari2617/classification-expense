"""Phase 3 tests: FastAPI endpoints (/health, /metrics, /predict), validation, CORS, and word influences."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["model_loaded"] is True
    assert len(data["categories"]) == 8
    assert 0.20 <= data["confidence_threshold"] <= 0.70


def test_metrics(client: TestClient) -> None:
    resp = client.get("/metrics")
    assert resp.status_code == 200
    data = resp.json()
    assert "winning_model" in data
    assert "test_metrics" in data
    assert "model_comparison" in data
    assert "confusion_matrix" in data
    assert "misclassified" in data
    assert len(data["confusion_matrix"]["matrix"]) == 8


@pytest.mark.parametrize(
    ("text", "expected_cat", "expected_amount"),
    [
        ("paid 250 auto to bus stand", "Travel", 250.0),
        ("swiggy biryani dinner 320", "Food", 320.0),
        ("bescom electricity bill 1450", "Bills", 1450.0),
        ("dolo 650 and cough syrup 180", "Health", 180.0),
        ("udemy python course rs 449", "Education", 449.0),
        ("bookmyshow movie ticket ₹560", "Entertainment", 560.0),
        ("myntra running shoes 2.5k", "Shopping", 2500.0),
    ],
)
def test_predict_valid_notes(
    client: TestClient,
    text: str,
    expected_cat: str,
    expected_amount: float,
) -> None:
    resp = client.post("/predict", json={"text": text})
    assert resp.status_code == 200
    data = resp.json()
    assert data["predicted_category"] == expected_cat
    assert data["extracted_amount"] == expected_amount
    assert 0.0 <= data["confidence"] <= 1.0
    assert len(data["top3"]) == 3
    assert data["top3"][0]["score"] >= data["top3"][1]["score"] >= data["top3"][2]["score"]
    assert len(data["word_influences"]) == len(text.split())
    for infl in data["word_influences"]:
        assert text[infl["start"] : infl["end"]] == infl["word"]
        assert isinstance(infl["delta"], float)


def test_predict_without_amount(client: TestClient) -> None:
    resp = client.post("/predict", json={"text": "morning coffee and dosa"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["extracted_amount"] is None
    assert data["predicted_category"] == "Food"


def test_predict_empty_and_whitespace_rejected(client: TestClient) -> None:
    for bad in ["", "   ", "\n\t  "]:
        resp = client.post("/predict", json={"text": bad})
        assert resp.status_code == 422
        data = resp.json()
        assert data["error"] == "validation_error"
        assert "empty" in data["detail"].lower()


def test_predict_very_long_input_rejected(client: TestClient) -> None:
    long_text = "auto fare " * 40  # 400 chars > 300
    resp = client.post("/predict", json={"text": long_text})
    assert resp.status_code == 422
    data = resp.json()
    assert data["error"] == "validation_error"
    assert "long" in data["detail"].lower()


@pytest.mark.parametrize("unclear", ["???", "12345", "₹500", "!!!..."])
def test_predict_unclear_non_informative_returns_not_sure(
    client: TestClient, unclear: str
) -> None:
    resp = client.post("/predict", json={"text": unclear})
    assert resp.status_code == 200
    data = resp.json()
    assert data["category"] == "Not sure"
    assert data["is_uncertain"] is True


def test_predict_gibberish_low_confidence_handled(client: TestClient) -> None:
    resp = client.post("/predict", json={"text": "zxq vbm qwrty"})
    assert resp.status_code == 200
    data = resp.json()
    # Gibberish should either fall below threshold ("Not sure") or carry a low confidence score
    if data["is_uncertain"]:
        assert data["category"] == "Not sure"
    else:
        assert data["confidence"] < 0.70


def test_cors_header_for_vite_origin(client: TestClient) -> None:
    resp = client.options(
        "/predict",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"
