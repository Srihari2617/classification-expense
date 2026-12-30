"""Inference service wrapping the trained sklearn Pipeline.

Computes:
- Top-3 class probabilities
- Confidence threshold fallback to "Not sure"
- Amount extraction from the raw note
- Leave-one-word-out word influence deltas in a single batched predict_proba call
"""

from __future__ import annotations

import json
from typing import Any

import joblib
import numpy as np

from backend.schemas import CategoryScore, PredictResponse, WordInfluence
from ml.preprocess import extract_amount, has_informative_text, tokenize_with_spans
from ml.train import METRICS_PATH, MISCLASSIFIED_PATH, MODEL_PATH


class ExpenseClassifierService:
    def __init__(self) -> None:
        self.pipeline = None
        self.classes: list[str] = []
        self.metrics: dict[str, Any] = {}
        self.misclassified: list[dict[str, Any]] = []
        self.threshold: float = 0.40
        self.model_name: str = ""

    def load(self) -> None:
        if not MODEL_PATH.exists():
            raise FileNotFoundError(f"Model artifact missing at {MODEL_PATH}")
        if not METRICS_PATH.exists():
            raise FileNotFoundError(f"Metrics artifact missing at {METRICS_PATH}")

        self.pipeline = joblib.load(MODEL_PATH)
        self.classes = list(self.pipeline.classes_)
        self.metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        self.threshold = float(self.metrics["confidence_threshold"])
        self.model_name = str(self.metrics["winning_model"]["name"])

        if MISCLASSIFIED_PATH.exists():
            self.misclassified = json.loads(MISCLASSIFIED_PATH.read_text(encoding="utf-8"))
        else:
            self.misclassified = []

    @property
    def is_loaded(self) -> bool:
        return self.pipeline is not None

    def get_metrics_payload(self) -> dict[str, Any]:
        return {
            **self.metrics,
            "misclassified": self.misclassified,
        }

    def predict(self, text: str) -> PredictResponse:
        if not self.is_loaded or self.pipeline is None:
            raise RuntimeError("Model artifact is not loaded.")

        extracted_amount = extract_amount(text)
        spans = tokenize_with_spans(text)

        # Unclear inputs without any meaningful alphabetic word (e.g. "???", "12345", "₹250")
        if not has_informative_text(text):
            uniform = round(1.0 / len(self.classes), 4)
            return PredictResponse(
                text=text,
                category="Not sure",
                predicted_category="Other" if "Other" in self.classes else self.classes[0],
                is_uncertain=True,
                confidence=0.0,
                threshold=self.threshold,
                top3=[CategoryScore(category=c, score=uniform) for c in self.classes[:3]],
                extracted_amount=extracted_amount,
                word_influences=[
                    WordInfluence(word=w, delta=0.0, start=s, end=e) for w, s, e in spans
                ],
            )

        # Build batch: index 0 is the full text; indices 1..N have token i removed
        ablated_texts = [text]
        for i in range(len(spans)):
            _, start, end = spans[i]
            ablated = (text[:start] + " " + text[end:]).strip()
            ablated_texts.append(ablated)

        probs_batch = self.pipeline.predict_proba(ablated_texts)
        base_probs = probs_batch[0]

        top_idx = int(np.argmax(base_probs))
        predicted_category = self.classes[top_idx]
        confidence = float(base_probs[top_idx])

        ranked_indices = np.argsort(base_probs)[::-1][:3]
        top3 = [
            CategoryScore(category=self.classes[j], score=round(float(base_probs[j]), 4))
            for j in ranked_indices
        ]

        # Word influences: positive delta means removing the word reduced predicted_category score
        word_influences: list[WordInfluence] = []
        for i, (word, start, end) in enumerate(spans):
            ablated_prob = float(probs_batch[i + 1][top_idx])
            delta = round(confidence - ablated_prob, 4)
            # Clean tiny floating point noise
            if abs(delta) < 0.0005:
                delta = 0.0
            word_influences.append(
                WordInfluence(word=word, delta=delta, start=start, end=end)
            )

        is_uncertain = confidence < self.threshold
        final_category = "Not sure" if is_uncertain else predicted_category

        return PredictResponse(
            text=text,
            category=final_category,
            predicted_category=predicted_category,
            is_uncertain=is_uncertain,
            confidence=round(confidence, 4),
            threshold=self.threshold,
            top3=top3,
            extracted_amount=extracted_amount,
            word_influences=word_influences,
        )
