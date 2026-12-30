"""Pydantic request and response schemas for the Expense Classifier API."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


MAX_TEXT_LENGTH = 300


class PredictRequest(BaseModel):
    text: str = Field(..., description="Short expense note to classify (1–300 chars).")

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Expense note cannot be empty.")
        if len(stripped) > MAX_TEXT_LENGTH:
            raise ValueError(
                f"Expense note is too long ({len(stripped)} characters). Maximum allowed is {MAX_TEXT_LENGTH}."
            )
        return stripped


class CategoryScore(BaseModel):
    category: str
    score: float


class WordInfluence(BaseModel):
    word: str
    delta: float
    start: int
    end: int


class PredictResponse(BaseModel):
    text: str
    category: str
    predicted_category: str
    is_uncertain: bool
    confidence: float
    threshold: float
    top3: list[CategoryScore]
    extracted_amount: float | None
    word_influences: list[WordInfluence]


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_name: str
    categories: list[str]
    confidence_threshold: float
