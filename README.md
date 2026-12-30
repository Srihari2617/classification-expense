# Expense Classifier — Money in Motion

A full-stack ML demo app that predicts the category of short Indian-context expense notes (including short forms, typos, and Tanglish) and sorts each note like a paper receipt into one of 8 animated category jars.

Built with **Python**, **pandas**, **scikit-learn**, **joblib**, **FastAPI**, **pytest**, **React (Vite)**, **Motion**, and **plain CSS**. No paid APIs, no database, and no login.

## Live Demo

- **Frontend (Vercel):** https://classification-expense-18m3.vercel.app
- **Backend API (Render):** https://classification-expense.onrender.com
- **API Docs (Swagger):** https://classification-expense.onrender.com/docs

---

## Features

- **8-Category Classifier (`ml/`)**: Single scikit-learn `Pipeline` combining custom `TextNormalizer`, `FeatureUnion` of word `(1,2)` + `char_wb` `(3,5)` TF-IDF features, and tuned `Calibrated LinearSVC`, selected against `MultinomialNB` and `LogisticRegression` using grouped 5-fold CV on training data only.
- **Word Influence Highlighting**: Backend computes leave-one-word-out probability ablation (`Δ = base_score − score_without_word`) in a single batched `predict_proba` call so the UI highlights the exact words that drove the decision.
- **Indian-Context Amount Extraction**: Parses `₹250`, `Rs. 1,250.50`, `inr 999`, `250/-`, `2.5k`, `14k`, and trailing standalone prices while skipping specs/identifiers like `dolo 650`, `500ml`, or `512gb`.
- **"Not sure" Confidence Fallback**: Threshold chosen strictly from out-of-fold (OOF) training predictions; uncertain or non-informative notes (e.g. `???`, `12345`, `₹500`) land in the **Not sure tray** for 1-tap manual sorting.
- **Money in Motion Frontend (`frontend/`)**:
  - Hero input readable above the fold, quick example chips, and **Try a surprise** typewriter demo
  - Flying serrated paper receipt animation (`motion`) that never delays typing the next note
  - 8 animated category jars with liquid fill levels, count-up `₹` totals, ambient category page tint, and click-to-filter
  - Interactive SVG spending donut chart & Recent Receipts ledger with inline category correction and deletion
  - **Model Lab** tab showing CV model comparison, per-category precision/recall/F1, and an interactive 8×8 confusion matrix with real misclassified test notes
  - Dark & light themes, `360px` mobile to desktop responsive layout, keyboard-friendly focus states, and `prefers-reduced-motion` support

---

## Folder Structure

```text
expense_classification_ml/
├── .venv/                       # Local Python virtual environment
├── requirements.txt             # Pinned Python dependencies
├── data/
│   ├── expenses.csv             # 1,200 labeled rows (150 × 8): text,category,template_id
│   └── manual_test.csv          # Blank 50-row template for personal evaluation (never trained on)
├── ml/
│   ├── generate_dataset.py      # Deterministic dataset builder & dedup validator
│   ├── preprocess.py            # Importable TextNormalizer + amount extractor
│   └── train.py                 # Grouped 80/20 split, 5-fold CV, threshold calibration, export
├── artifacts/
│   ├── model.joblib             # Winning fitted sklearn Pipeline
│   ├── metrics.json             # Real CV comparison, test metrics, threshold curve, confusion matrix
│   └── misclassified.json       # Held-out test misclassifications
├── backend/
│   ├── main.py                  # FastAPI app, CORS, error handlers
│   ├── schemas.py               # Pydantic request/response models
│   └── service.py               # Prediction, amount extraction, batched word-influence ablation
├── tests/
│   ├── test_dataset.py          # Dataset balance, dedup, and manual_test isolation tests
│   ├── test_pipeline.py         # Preprocessing, amount extractor, artifact & leakage checks
│   └── test_api.py              # FastAPI endpoint tests (valid, empty, long, unclear, CORS)
└── frontend/
    ├── package.json             # Pinned React, Vite, Motion, and Lucide versions
    ├── vite.config.js           # Dev proxy (/api -> http://127.0.0.1:8000)
    └── src/                     # Components, API wrapper, constants, plain CSS theme tokens
```

---

## Exact Run Commands (Windows PowerShell)

### 1. First-time Python & Frontend Setup

```powershell
# Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install pinned Python packages
pip install -r requirements.txt

# Install pinned frontend packages (in a separate folder, no global installs)
cd frontend
npm install
cd ..
```

### 2. Generate Dataset, Train Model & Run All Tests

```powershell
# Phase 1: Generate data/expenses.csv and blank data/manual_test.csv
.\.venv\Scripts\python.exe -m ml.generate_dataset

# Phase 2: Run grouped CV comparison, calibrate threshold on train OOF, evaluate test once
.\.venv\Scripts\python.exe -m ml.train

# Run full pytest suite (40 tests: dataset + pipeline + API)
.\.venv\Scripts\python.exe -m pytest -v

# Verify frontend production build
cd frontend
npm run build
cd ..
```

### 3. Run Both Servers Locally

Open **two PowerShell terminals** in the project root:

**Terminal 1 — FastAPI Backend (`http://127.0.0.1:8000`)**
```powershell
.\.venv\Scripts\uvicorn.exe backend.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Vite React Frontend (`http://127.0.0.1:5173`)**
```powershell
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173` in your browser. Vite proxies `/api/*` directly to `http://127.0.0.1:8000/*`.

---

## API Contract

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Service readiness, loaded model name, categories, and confidence threshold |
| `GET` | `/metrics` | Full `artifacts/metrics.json` plus `misclassified` array for the Model Lab |
| `POST` | `/predict` | Classify `{ "text": "..." }` (1–300 chars) |

Example `POST /predict` response:

```json
{
  "text": "paid 250 auto to bus stand",
  "category": "Travel",
  "predicted_category": "Travel",
  "is_uncertain": false,
  "confidence": 0.7812,
  "threshold": 0.28,
  "top3": [
    { "category": "Travel", "score": 0.7812 },
    { "category": "Bills", "score": 0.0641 },
    { "category": "Other", "score": 0.0493 }
  ],
  "extracted_amount": 250.0,
  "word_influences": [
    { "word": "paid", "delta": 0.0112, "start": 0, "end": 4 },
    { "word": "250", "delta": 0.0, "start": 5, "end": 8 },
    { "word": "auto", "delta": 0.3915, "start": 9, "end": 13 }
  ]
}
```

Validation & edge cases:
- Empty / whitespace-only or `>300` characters → `422 Unprocessable Entity` with clear JSON error `{ "error": "validation_error", "detail": "..." }`.
- Non-informative text (`"???"`, `"12345"`, `"₹500"`) or confidence below threshold → `200 OK` with `category: "Not sure"` and `is_uncertain: true`.

---

## Real Model Results (No Test-Set Tuning)

Dataset: **1,200 rows** (`150` per category, `25` `template_id` groups per category = `200` unique groups). Zero exact duplicates and zero amount-stripped duplicates. Split `80/20` with `StratifiedGroupKFold(5)` on `template_id`: `960` train (`160` groups) / `240` held-out test (`40` groups), **`0` overlapping templates**. `data/manual_test.csv` is strictly excluded.

### 5-Fold Grouped CV Model Comparison (Training Data Only)

| Classifier | TF-IDF Features | Tuned Param | CV Macro F1 | CV Accuracy |
| --- | --- | --- | --- | --- |
| **Calibrated LinearSVC** *(selected)* | Word (1–2) + Char wb (3–5) | `C=3.0` | **62.3% ± 2.3%** | **62.7%** |
| MultinomialNB | Word (1–2) + Char wb (3–5) | `alpha=0.5` | 61.8% ± 3.6% | 62.1% |
| LogisticRegression | Word (1–2) + Char wb (3–5) | `C=5.0` | 61.5% ± 3.0% | 61.6% |
| Calibrated LinearSVC | Char wb (3–5) | `C=2.0` | 61.2% ± 2.2% | 61.6% |
| LogisticRegression | Char wb (3–5) | `C=5.0` | 60.9% ± 2.7% | 61.0% |
| MultinomialNB | Char wb (3–5) | `alpha=0.25` | 60.9% ± 2.3% | 61.2% |
| LogisticRegression | Word (1–2) | `C=12.0` | 59.5% ± 3.0% | 59.4% |
| Calibrated LinearSVC | Word (1–2) | `C=0.7` | 59.2% ± 2.5% | 59.4% |
| MultinomialNB | Word (1–2) | `alpha=0.5` | 58.9% ± 3.4% | 58.9% |

### Held-Out Test Set Evaluation (Evaluated Once)

- **Accuracy**: **69.2%** (target was 85% — **not met**)
- **Macro F1**: **67.9%** | **Weighted F1**: **69.0%**
- **Misclassified**: `74 / 240`
- **Confidence threshold** (chosen from OOF training predictions only): **0.28**
  - Test accepted (`>= 0.28`): `233 / 240` (`97.1%` coverage, **`70.4%`** accepted accuracy)
  - Flagged `"Not sure"`: `7 / 240`

### Per-Category Held-Out Test Metrics

| Category | Precision | Recall | F1 | Support |
| --- | --- | --- | --- | --- |
| Food | 86.1% | 86.1% | 86.1% | 36 |
| Entertainment | 78.6% | 73.3% | 75.9% | 30 |
| Travel | 67.6% | 83.3% | 74.6% | 30 |
| Bills | 69.7% | 76.7% | 73.0% | 30 |
| Education | 67.7% | 76.7% | 71.9% | 30 |
| Health | 81.0% | 56.7% | 66.7% | 30 |
| Shopping | 62.5% | 50.0% | 55.6% | 30 |
| Other | 37.0% | 41.7% | 39.2% | 24 |

---

## Known Limitations

1. **Strict topic-grouped splits withhold entire brands**: Because each `template_id` in `data/expenses.csv` groups notes around the same merchant/sub-topic (e.g., all `zomato` notes share `food_02`, all `bigbasket` notes share `food_09`, all `auto` notes share `travel_01`), `StratifiedGroupKFold` creates a tough zero-shot test where the model never sees certain brands during training. That explains why held-out accuracy is `69.2%` rather than `85%+` (e.g., `"midnight dessert waffle zomato 290"` predicted `Bills` because `bills_18` had `"zomato gold dining pass 99"`).
2. **`Other` is a noisy catch-all**: Charity, loans to friends, salon haircuts, fines, pet food, and investments share very little vocabulary, yielding `39.2%` F1 for `Other`.
3. **Cross-category merchants & short notes**: Single-word or overlapping-brand notes (`dmart`, `bigbasket`, `zomato gold` vs `zomato momos`, `share auto to college gate`) are inherently ambiguous for bag-of-n-grams models without context.
4. **Heuristic amount extraction**: Trailing-number and unit-filter rules handle common patterns well (`dolo 650 180` → `180`), but unusual notes with multiple untagged numbers (e.g., dates or counts like `"2026 trip 3 friends 1500"` or `"ordered 2 items"`) can confuse the extractor.
5. **In-memory session only**: Receipts and corrections stay in React state for the current tab session and reset on refresh (by design — no database or login).
6. **Synthetic dataset**: Although hand-crafted with Indian context, typos, short forms, and Tanglish, real user notes collected in `data/manual_test.csv` will likely include unseen slang and regional spellings.
