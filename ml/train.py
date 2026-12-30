"""Phase 2 ML training script for the Expense Classifier.

Methodology (strictly leakage-free):
- Reads data/expenses.csv ONLY (never touches data/manual_test.csv).
- Outer 80/20 split using StratifiedGroupKFold(n_splits=5) on template_id.
- Inner 5-fold grouped CV on training data ONLY using StratifiedGroupKFold(n_splits=5).
- Compares MultinomialNB, Calibrated LinearSVC, and LogisticRegression across
  word (1,2), char_wb (3,5), and combined word+char TF-IDF pipelines.
- Selects winning pipeline strictly by mean inner CV macro F1.
- Chooses "Not sure" confidence threshold strictly from out-of-fold (OOF)
  training probabilities.
- Refits winner on full training split and evaluates ONCE on the held-out test set.
- Saves artifacts/model.joblib, artifacts/metrics.json, artifacts/misclassified.json.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
)
from sklearn.model_selection import StratifiedGroupKFold, cross_val_predict, cross_validate
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

from ml.preprocess import TextNormalizer

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_CSV = ROOT_DIR / "data" / "expenses.csv"
ARTIFACTS_DIR = ROOT_DIR / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "metrics.json"
MISCLASSIFIED_PATH = ARTIFACTS_DIR / "misclassified.json"

TARGET_ACCURACY = 0.85


def make_features(feature_key: str):
    if feature_key == "word":
        return TfidfVectorizer(
            analyzer="word",
            ngram_range=(1, 2),
            sublinear_tf=True,
            min_df=1,
            token_pattern=r"(?u)\b[a-zA-Z]{2,}\b",
        )
    if feature_key == "char":
        return TfidfVectorizer(
            analyzer="char_wb",
            ngram_range=(3, 5),
            sublinear_tf=True,
            min_df=1,
        )
    if feature_key == "word+char":
        return FeatureUnion([
            (
                "word",
                TfidfVectorizer(
                    analyzer="word",
                    ngram_range=(1, 2),
                    sublinear_tf=True,
                    min_df=1,
                    token_pattern=r"(?u)\b[a-zA-Z]{2,}\b",
                ),
            ),
            (
                "char",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    sublinear_tf=True,
                    min_df=1,
                ),
            ),
        ])
    raise ValueError(f"Unknown feature_key: {feature_key}")


def build_pipeline(feature_key: str, classifier_name: str, param_value: float) -> Pipeline:
    if classifier_name == "MultinomialNB":
        clf = MultinomialNB(alpha=param_value)
    elif classifier_name == "Calibrated LinearSVC":
        base = LinearSVC(C=param_value, random_state=42)
        clf = CalibratedClassifierCV(estimator=base, method="sigmoid", cv=3)
    elif classifier_name == "LogisticRegression":
        clf = LogisticRegression(C=param_value, max_iter=2000, random_state=42)
    else:
        raise ValueError(f"Unknown classifier: {classifier_name}")

    return Pipeline([
        ("normalize", TextNormalizer()),
        ("features", make_features(feature_key)),
        ("clf", clf),
    ])


def feature_label(feature_key: str) -> str:
    return {
        "word": "Word (1–2)",
        "char": "Char wb (3–5)",
        "word+char": "Word (1–2) + Char wb (3–5)",
    }[feature_key]


def calibrate_threshold_from_oof(
    y_true: np.ndarray,
    oof_probs: np.ndarray,
    classes: list[str],
) -> tuple[float, dict[str, Any], list[dict[str, Any]]]:
    """Select a confidence threshold strictly using OOF training probabilities."""
    max_probs = oof_probs.max(axis=1)
    pred_indices = oof_probs.argmax(axis=1)
    pred_labels = np.array([classes[i] for i in pred_indices])
    correct_mask = pred_labels == y_true

    curve: list[dict[str, Any]] = []
    for threshold in np.round(np.arange(0.20, 0.72, 0.02), 2):
        accepted = max_probs >= threshold
        coverage = float(accepted.mean())
        accepted_acc = float(correct_mask[accepted].mean()) if accepted.any() else 0.0
        # Balanced score favoring high selective accuracy while keeping high in-domain coverage
        utility = 0.65 * accepted_acc + 0.35 * coverage
        curve.append({
            "threshold": float(threshold),
            "coverage": round(coverage, 4),
            "accepted_accuracy": round(accepted_acc, 4),
            "rejected_count": int((~accepted).sum()),
            "utility": round(utility, 4),
        })

    # Choose the threshold maximizing balanced utility with at least 80% coverage on valid notes
    eligible = [c for c in curve if c["coverage"] >= 0.80]
    best = max(eligible, key=lambda c: (c["utility"], c["accepted_accuracy"])) if eligible else curve[0]
    return best["threshold"], best, curve


def main() -> None:
    if not DATA_CSV.exists():
        raise FileNotFoundError(f"Dataset not found at {DATA_CSV}. Run ml/generate_dataset.py first.")

    df = pd.read_csv(DATA_CSV)
    X = df["text"].astype(str).to_numpy()
    y = df["category"].astype(str).to_numpy()
    groups = df["template_id"].astype(str).to_numpy()

    classes = sorted(df["category"].unique().tolist())

    # 1. Outer 80/20 grouped split (never touch test until final evaluation)
    outer_cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    train_idx, test_idx = next(outer_cv.split(X, y, groups))

    X_train, X_test = X[train_idx], X[test_idx]
    y_train, y_test = y[train_idx], y[test_idx]
    g_train, g_test = groups[train_idx], groups[test_idx]

    train_groups = set(g_train.tolist())
    test_groups = set(g_test.tolist())
    overlap = train_groups & test_groups
    assert len(overlap) == 0, f"Leakage detected! Overlapping template_ids: {overlap}"

    # 2. Inner 5-fold grouped CV on training set ONLY
    inner_cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    inner_splits = list(inner_cv.split(X_train, y_train, g_train))

    search_space: list[tuple[str, str, list[float]]] = [
        ("MultinomialNB", "alpha", [0.05, 0.1, 0.25, 0.5, 1.0]),
        ("Calibrated LinearSVC", "C", [0.3, 0.7, 1.0, 2.0, 3.0]),
        ("LogisticRegression", "C", [1.0, 2.5, 5.0, 8.0, 12.0]),
    ]
    feature_keys = ["word", "char", "word+char"]

    comparison_results: list[dict[str, Any]] = []
    best_overall: dict[str, Any] | None = None

    print(f"Dataset: {len(df)} rows | Train: {len(X_train)} ({len(train_groups)} groups) | Test: {len(X_test)} ({len(test_groups)} groups)")
    print("Running 5-fold StratifiedGroupKFold CV on training data only...")

    for clf_name, param_name, param_values in search_space:
        for feat_key in feature_keys:
            best_for_combo: dict[str, Any] | None = None

            for p_val in param_values:
                pipe = build_pipeline(feat_key, clf_name, p_val)
                cv_out = cross_validate(
                    pipe,
                    X_train,
                    y_train,
                    cv=inner_splits,
                    scoring=["f1_macro", "accuracy"],
                    n_jobs=1,
                )
                mean_f1 = float(np.mean(cv_out["test_f1_macro"]))
                std_f1 = float(np.std(cv_out["test_f1_macro"]))
                mean_acc = float(np.mean(cv_out["test_accuracy"]))
                std_acc = float(np.std(cv_out["test_accuracy"]))

                entry = {
                    "model_name": f"{clf_name} ({feature_label(feat_key)})",
                    "classifier": clf_name,
                    "feature_key": feat_key,
                    "features": feature_label(feat_key),
                    "best_params": {param_name: p_val},
                    "cv_macro_f1": round(mean_f1, 4),
                    "cv_macro_f1_std": round(std_f1, 4),
                    "cv_accuracy": round(mean_acc, 4),
                    "cv_accuracy_std": round(std_acc, 4),
                }
                if best_for_combo is None or entry["cv_macro_f1"] > best_for_combo["cv_macro_f1"]:
                    best_for_combo = entry

            assert best_for_combo is not None
            comparison_results.append(best_for_combo)
            print(
                f"  {best_for_combo['model_name']:<48} | "
                f"CV macro F1: {best_for_combo['cv_macro_f1']:.4f} ± {best_for_combo['cv_macro_f1_std']:.4f} | "
                f"CV acc: {best_for_combo['cv_accuracy']:.4f} | "
                f"params: {best_for_combo['best_params']}"
            )

            if best_overall is None or best_for_combo["cv_macro_f1"] > best_overall["cv_macro_f1"]:
                best_overall = best_for_combo

    comparison_results.sort(key=lambda r: r["cv_macro_f1"], reverse=True)
    assert best_overall is not None
    winner_name = best_overall["model_name"]
    winner_clf = best_overall["classifier"]
    winner_feat = best_overall["feature_key"]
    winner_param_val = next(iter(best_overall["best_params"].values()))

    for r in comparison_results:
        r["is_winner"] = r["model_name"] == winner_name

    print(f"\nWinner (by inner CV macro F1): {winner_name} with {best_overall['best_params']}")

    # 3. Calibrate "Not sure" threshold strictly on OOF training predictions
    winner_pipe_oof = build_pipeline(winner_feat, winner_clf, winner_param_val)
    oof_probs = cross_val_predict(
        winner_pipe_oof,
        X_train,
        y_train,
        cv=inner_splits,
        method="predict_proba",
        n_jobs=1,
    )
    # cross_val_predict returns columns in sorted class order matching pipeline.classes_
    threshold, oof_summary, threshold_curve = calibrate_threshold_from_oof(
        y_train, oof_probs, classes
    )
    print(
        f"Chosen confidence threshold (from OOF train only): {threshold:.2f} | "
        f"OOF coverage: {oof_summary['coverage']:.4f} | "
        f"OOF accepted accuracy: {oof_summary['accepted_accuracy']:.4f}"
    )

    # 4. Fit winner on full training split & evaluate ONCE on held-out test set
    final_pipeline = build_pipeline(winner_feat, winner_clf, winner_param_val)
    final_pipeline.fit(X_train, y_train)
    fitted_classes = list(final_pipeline.classes_)

    test_probs = final_pipeline.predict_proba(X_test)
    test_pred_idx = test_probs.argmax(axis=1)
    test_preds = np.array([fitted_classes[i] for i in test_pred_idx])
    test_confidences = test_probs.max(axis=1)

    test_acc = float(accuracy_score(y_test, test_preds))
    test_macro_f1 = float(f1_score(y_test, test_preds, labels=fitted_classes, average="macro"))
    test_weighted_f1 = float(f1_score(y_test, test_preds, labels=fitted_classes, average="weighted"))

    accepted_mask = test_confidences >= threshold
    accepted_count = int(accepted_mask.sum())
    not_sure_count = int((~accepted_mask).sum())
    accepted_acc = float(accuracy_score(y_test[accepted_mask], test_preds[accepted_mask])) if accepted_count else 0.0

    cm = confusion_matrix(y_test, test_preds, labels=fitted_classes)
    prec, rec, f1_cls, sup = precision_recall_fscore_support(
        y_test, test_preds, labels=fitted_classes, zero_division=0
    )
    per_class = [
        {
            "category": cls_name,
            "precision": round(float(prec[i]), 4),
            "recall": round(float(rec[i]), 4),
            "f1": round(float(f1_cls[i]), 4),
            "support": int(sup[i]),
        }
        for i, cls_name in enumerate(fitted_classes)
    ]

    # Collect every misclassified test example
    misclassified: list[dict[str, Any]] = []
    for i in range(len(X_test)):
        if test_preds[i] != y_test[i]:
            ranked = np.argsort(test_probs[i])[::-1][:3]
            misclassified.append({
                "text": str(X_test[i]),
                "true_category": str(y_test[i]),
                "predicted_category": str(test_preds[i]),
                "confidence": round(float(test_confidences[i]), 4),
                "is_not_sure": bool(test_confidences[i] < threshold),
                "template_id": str(g_test[i]),
                "top3": [
                    {"category": fitted_classes[j], "score": round(float(test_probs[i][j]), 4)}
                    for j in ranked
                ],
            })

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(final_pipeline, MODEL_PATH)

    metrics = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "winning_model": {
            "name": winner_name,
            "classifier": winner_clf,
            "features": feature_label(winner_feat),
            "feature_key": winner_feat,
            "best_params": best_overall["best_params"],
            "cv_macro_f1": best_overall["cv_macro_f1"],
            "cv_macro_f1_std": best_overall["cv_macro_f1_std"],
            "cv_accuracy": best_overall["cv_accuracy"],
        },
        "target_accuracy": TARGET_ACCURACY,
        "target_met": bool(test_acc >= TARGET_ACCURACY),
        "test_metrics": {
            "accuracy": round(test_acc, 4),
            "macro_f1": round(test_macro_f1, 4),
            "weighted_f1": round(test_weighted_f1, 4),
            "total_samples": int(len(X_test)),
            "misclassified_count": int(len(misclassified)),
            "accepted_count": accepted_count,
            "not_sure_count": not_sure_count,
            "accepted_coverage": round(accepted_count / len(X_test), 4),
            "accepted_accuracy": round(accepted_acc, 4),
        },
        "confidence_threshold": threshold,
        "oof_threshold_calibration": {
            "method": "StratifiedGroupKFold(5) OOF on training set only",
            "selected": oof_summary,
            "curve": threshold_curve,
        },
        "dataset_summary": {
            "total_rows": int(len(df)),
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "total_templates": int(df["template_id"].nunique()),
            "train_templates": int(len(train_groups)),
            "test_templates": int(len(test_groups)),
            "overlapping_templates": int(len(overlap)),
            "classes": fitted_classes,
            "class_counts": {k: int(v) for k, v in df["category"].value_counts().sort_index().items()},
            "manual_test_excluded": True,
        },
        "model_comparison": comparison_results,
        "per_class": per_class,
        "confusion_matrix": {
            "labels": fitted_classes,
            "matrix": cm.tolist(),
        },
    }

    with METRICS_PATH.open("w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    with MISCLASSIFIED_PATH.open("w", encoding="utf-8") as f:
        json.dump(misclassified, f, indent=2)

    print("\n=== HELD-OUT TEST EVALUATION (ONCE) ===")
    print(f"  Accuracy:          {test_acc:.4f} (target: {TARGET_ACCURACY:.2f}, met: {test_acc >= TARGET_ACCURACY})")
    print(f"  Macro F1:          {test_macro_f1:.4f}")
    print(f"  Weighted F1:       {test_weighted_f1:.4f}")
    print(f"  Misclassified:     {len(misclassified)} / {len(X_test)}")
    print(f"  Accepted (>={threshold:.2f}): {accepted_count} / {len(X_test)} (acc: {accepted_acc:.4f})")
    print(f"  Flagged Not sure:  {not_sure_count} / {len(X_test)}")
    print(f"\nSaved artifacts to {ARTIFACTS_DIR}")


if __name__ == "__main__":
    main()
