"""Shared text preprocessing and amount extraction utilities.

Keeping TextNormalizer in this importable module ensures joblib can serialize
and deserialize the fitted scikit-learn Pipeline cleanly from FastAPI and pytest.
"""

from __future__ import annotations

import re
from typing import Iterable

from sklearn.base import BaseEstimator, TransformerMixin

CURRENCY_PREFIX_RE = re.compile(
    r"(?:₹|rs\.?|inr)\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(k|l|lac|lakh)?\b",
    re.IGNORECASE,
)
CURRENCY_SUFFIX_RE = re.compile(
    r"\b(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(k|l|lac|lakh)?\s*(?:/-|rs\.?|inr|₹)",
    re.IGNORECASE,
)
SHORTHAND_AMOUNT_RE = re.compile(
    r"\b(\d+(?:\.\d{1,2})?)\s*(k|lakh|lac)\b",
    re.IGNORECASE,
)
# Standalone numbers not immediately attached to letters (skips 5g, 200g, 512gb, 65w, d3, n95, nh44, 3d)
STANDALONE_NUMBER_RE = re.compile(
    r"(?<![a-zA-Z0-9.])(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![a-zA-Z0-9])"
)
# Context words right after a number that usually indicate quantity/spec rather than price
SPEC_AFTER_RE = re.compile(
    r"^\s*(?:g|gm|gms|kg|ml|l|ltr|litre|litres|liter|liters|gb|tb|mb|w|mm|cm|km|m|meter|meters|pack|packs|pieces|pcs|pairs?|days?|hours?|hr|hrs|nights?|laps?|years?|months?|tabs?|tablets?|capsules?|bottle|bottles|mg|iu|kph)\b",
    re.IGNORECASE,
)
# Context words right before a number that indicate identifier/size rather than price
SPEC_BEFORE_RE = re.compile(
    r"(?:dolo|class|level|size|pack\s+of|box|set\s+of|no\.?|number|route|gate|platform|sector|floor|room|phase|part|vol|v)\s*$",
    re.IGNORECASE,
)

# Amount stripping patterns for model normalization
NORM_CURRENCY_RE = re.compile(r"(?:₹|rs\.?|inr|/-)", re.IGNORECASE)
NORM_AMOUNT_RE = re.compile(
    r"\b\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?\s*(?:k|lakh|lac)?\b|\b\d+(?:\.\d{1,2})?\s*(?:k|lakh|lac)?\b",
    re.IGNORECASE,
)
NORM_NON_ALPHA_RE = re.compile(r"[^a-z\s]")
NORM_SPACES_RE = re.compile(r"\s+")

TOKEN_SPAN_RE = re.compile(r"\S+")


def _apply_multiplier(value_str: str, suffix: str | None) -> float:
    value = float(value_str.replace(",", ""))
    if suffix:
        s = suffix.lower()
        if s == "k":
            value *= 1000.0
        elif s in {"l", "lac", "lakh"}:
            value *= 100000.0
    return round(value, 2)


def extract_amount(text: str) -> float | None:
    """Extract the most likely monetary amount (INR) from a short expense note."""
    if not text or not text.strip():
        return None

    # 1. Explicit currency-prefixed or suffixed numbers take highest priority
    prefixed = CURRENCY_PREFIX_RE.findall(text)
    if prefixed:
        val, suf = prefixed[-1]
        amount = _apply_multiplier(val, suf)
        return amount if amount > 0 else None

    suffixed = CURRENCY_SUFFIX_RE.findall(text)
    if suffixed:
        val, suf = suffixed[-1]
        amount = _apply_multiplier(val, suf)
        return amount if amount > 0 else None

    # 2. Shorthand amounts like "1.5k", "2k", "1.2lakh"
    shorthand = SHORTHAND_AMOUNT_RE.findall(text)
    if shorthand:
        val, suf = shorthand[-1]
        amount = _apply_multiplier(val, suf)
        return amount if amount > 0 else None

    # 3. Standalone numeric tokens, filtering specs/identifiers like "dolo 650" or "pack of 6"
    candidates: list[float] = []
    fallback_candidates: list[float] = []
    for match in STANDALONE_NUMBER_RE.finditer(text):
        raw_num = match.group(1)
        try:
            amount = round(float(raw_num.replace(",", "")), 2)
        except ValueError:
            continue
        if amount <= 0:
            continue

        before = text[: match.start()]
        after = text[match.end() :]
        if SPEC_AFTER_RE.match(after) or SPEC_BEFORE_RE.search(before):
            fallback_candidates.append(amount)
            continue
        candidates.append(amount)

    if candidates:
        # In short expense notes like "dolo 650 180" or "milk 2 92", the trailing number is typically the price
        return candidates[-1]
    if fallback_candidates:
        return None
    return None


def normalize_text(text: str) -> str:
    """Normalize an expense note for TF-IDF feature extraction."""
    if not isinstance(text, str):
        return ""
    cleaned = text.lower()
    cleaned = NORM_CURRENCY_RE.sub(" ", cleaned)
    cleaned = NORM_AMOUNT_RE.sub(" ", cleaned)
    cleaned = NORM_NON_ALPHA_RE.sub(" ", cleaned)
    cleaned = NORM_SPACES_RE.sub(" ", cleaned).strip()
    return cleaned


def tokenize_with_spans(text: str) -> list[tuple[str, int, int]]:
    """Return whitespace-delimited tokens with original character (start, end) spans."""
    return [(m.group(0), m.start(), m.end()) for m in TOKEN_SPAN_RE.finditer(text)]


def has_informative_text(text: str) -> bool:
    """Return True if the normalized note contains at least one meaningful alphabetic word (>=2 chars)."""
    norm = normalize_text(text)
    if not norm:
        return False
    words = [w for w in norm.split() if len(w) >= 2]
    return len(words) > 0


class TextNormalizer(BaseEstimator, TransformerMixin):
    """scikit-learn transformer that applies normalize_text to each document."""

    def fit(self, X: Iterable[str], y=None):  # noqa: N803
        return self

    def transform(self, X: Iterable[str]) -> list[str]:  # noqa: N803
        return [normalize_text(x) for x in X]
