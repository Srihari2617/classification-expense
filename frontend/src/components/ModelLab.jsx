import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { fetchMetrics } from '../api.js';
import { formatPct, getCategoryMeta } from '../constants.js';

export default function ModelLab({ theme }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCell, setSelectedCell] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await fetchMetrics();
      setData(payload);
      // Pre-select the largest off-diagonal error cell if one exists so the inspector immediately feels alive
      const labels = payload.confusion_matrix.labels;
      const matrix = payload.confusion_matrix.matrix;
      let bestErr = null;
      for (let r = 0; r < labels.length; r++) {
        for (let c = 0; c < labels.length; c++) {
          if (r !== c && matrix[r][c] > 0) {
            if (!bestErr || matrix[r][c] > bestErr.count) {
              bestErr = { row: r, col: c, count: matrix[r][c] };
            }
          }
        }
      }
      setSelectedCell(bestErr || { row: 0, col: 0, count: matrix[0][0] });
    } catch (err) {
      setError(err.message || 'Could not load model metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const maxCellCount = useMemo(() => {
    if (!data) return 1;
    let maxVal = 1;
    for (const row of data.confusion_matrix.matrix) {
      for (const val of row) {
        if (val > maxVal) maxVal = val;
      }
    }
    return maxVal;
  }, [data]);

  const cellExamples = useMemo(() => {
    if (!data || !selectedCell) return [];
    const labels = data.confusion_matrix.labels;
    const trueCat = labels[selectedCell.row];
    const predCat = labels[selectedCell.col];
    if (trueCat === predCat) return [];
    return (data.misclassified || []).filter(
      (m) => m.true_category === trueCat && m.predicted_category === predCat
    );
  }, [data, selectedCell]);

  if (loading) {
    return (
      <div className="lab-page" aria-busy="true">
        <div className="skeleton-box" style={{ height: 68 }} />
        <div className="stat-strip">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-box" />
          ))}
        </div>
        <div className="skeleton-box" style={{ height: 260 }} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="lab-page">
        <div className="panel-card empty-state">
          <div className="empty-icon-ring" style={{ color: 'var(--danger)' }}>
            <AlertTriangle size={24} />
          </div>
          <div className="empty-title">Model metrics unavailable</div>
          <p className="empty-desc">{error}</p>
          <button type="button" className="classify-btn" onClick={load} style={{ marginTop: 6 }}>
            <RefreshCw size={15} />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const { winning_model: winner, test_metrics: tm, dataset_summary: ds } = data;
  const labels = data.confusion_matrix.labels;
  const matrix = data.confusion_matrix.matrix;

  const selectedTrue = selectedCell ? labels[selectedCell.row] : '';
  const selectedPred = selectedCell ? labels[selectedCell.col] : '';

  return (
    <motion.div
      className="lab-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="lab-hero">
        <div>
          <h1 className="lab-title">Model Lab</h1>
          <p className="lab-sub">
            Honest held-out test metrics from a single leakage-free{' '}
            <strong>StratifiedGroupKFold</strong> split on <code>template_id</code>.{' '}
            <code>data/manual_test.csv</code> is never used in training or CV.
          </p>
        </div>
        <span className="session-total-pill">
          <Award size={15} color="var(--success)" />
          <span>{winner.name}</span>
        </span>
      </div>

      {/* Real Metric Strip */}
      <div className="stat-strip">
        <div className="stat-card">
          <div className="stat-label">Test Accuracy</div>
          <div className="stat-value">{formatPct(tm.accuracy, 1)}</div>
          <div className="stat-foot">
            {data.target_met ? (
              <span className="badge-pass">
                <CheckCircle2 size={13} /> Met {formatPct(data.target_accuracy)} target
              </span>
            ) : (
              <span className="badge-miss">
                <AlertTriangle size={13} /> Below {formatPct(data.target_accuracy)} target
              </span>
            )}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Test Macro F1</div>
          <div className="stat-value">{formatPct(tm.macro_f1, 1)}</div>
          <div className="stat-foot">
            CV: {formatPct(winner.cv_macro_f1, 1)} ± {formatPct(winner.cv_macro_f1_std, 1)}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Not Sure Threshold</div>
          <div className="stat-value">{formatPct(data.confidence_threshold, 0)}</div>
          <div className="stat-foot">
            Test accepted: {tm.accepted_count}/{tm.total_samples} ({formatPct(tm.accepted_accuracy, 1)} acc)
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Grouped Split</div>
          <div className="stat-value">
            {ds.train_rows}/{ds.test_rows}
          </div>
          <div className="stat-foot">
            {ds.train_templates}/{ds.test_templates} templates · {ds.overlapping_templates} overlap
          </div>
        </div>
      </div>

      {/* Model Comparison Table */}
      <section className="panel-card" aria-label="Cross-validation model comparison">
        <div className="section-head" style={{ marginBottom: 12 }}>
          <h2 className="section-title" style={{ fontSize: '1.12rem' }}>
            Model Comparison (5-Fold Grouped CV on Train Only)
          </h2>
          <span className="section-meta">Selected by mean macro F1</span>
        </div>

        <div className="table-scroll">
          <table className="lab-table">
            <thead>
              <tr>
                <th>Classifier</th>
                <th>TF-IDF Features</th>
                <th>Tuned Param</th>
                <th>CV Macro F1</th>
                <th>CV Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {data.model_comparison.map((row) => {
                const paramStr = Object.entries(row.best_params)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(', ');
                return (
                  <tr key={row.model_name} className={row.is_winner ? 'winner-row' : ''}>
                    <td>
                      <strong>{row.classifier}</strong>
                      {row.is_winner && (
                        <span className="winner-badge">
                          <Award size={11} /> Selected
                        </span>
                      )}
                    </td>
                    <td>{row.features}</td>
                    <td className="mono">{paramStr}</td>
                    <td className="mono">
                      <strong>{formatPct(row.cv_macro_f1, 1)}</strong>{' '}
                      <span style={{ color: 'var(--ink-muted)' }}>
                        ± {formatPct(row.cv_macro_f1_std, 1)}
                      </span>
                    </td>
                    <td className="mono">
                      {formatPct(row.cv_accuracy, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Confusion Matrix */}
      <section className="panel-card" aria-label="Interactive confusion matrix">
        <div className="section-head" style={{ marginBottom: 12 }}>
          <h2 className="section-title" style={{ fontSize: '1.12rem' }}>
            Interactive Confusion Matrix (Held-Out Test Set)
          </h2>
          <span className="section-meta">
            Rows = true · Columns = predicted · Click any cell to inspect errors
          </span>
        </div>

        <div className="cm-layout">
          <div className="table-scroll">
            <table className="cm-table">
              <thead>
                <tr>
                  <th aria-label="True versus predicted" />
                  {labels.map((lbl) => (
                    <th key={lbl} title={`Predicted: ${lbl}`}>
                      {lbl.slice(0, 5)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.map((row, rIdx) => {
                  const rowLabel = labels[rIdx];
                  return (
                    <tr key={rowLabel}>
                      <th className="cm-row-head">{rowLabel}</th>
                      {row.map((val, cIdx) => {
                        const isDiag = rIdx === cIdx;
                        const isSelected =
                          selectedCell?.row === rIdx && selectedCell?.col === cIdx;
                        const intensity = val === 0 ? 0 : Math.max(0.18, val / maxCellCount);

                        let bg = 'var(--surface-sunk)';
                        let color = 'var(--ink-muted)';
                        if (val > 0 && isDiag) {
                          bg = `rgba(16, 185, 129, ${Math.min(0.82, intensity * 0.8)})`;
                          color = intensity > 0.55 ? '#052e16' : theme === 'dark' ? '#ECFDF5' : '#064E3B';
                        } else if (val > 0 && !isDiag) {
                          bg = `rgba(244, 63, 94, ${Math.min(0.85, 0.28 + intensity * 0.7)})`;
                          color = theme === 'dark' ? '#FFF1F2' : '#4C0519';
                        }

                        return (
                          <td key={`${rIdx}-${cIdx}`}>
                            <button
                              type="button"
                              className={`cm-cell ${isSelected ? 'selected' : ''}`}
                              style={{ backgroundColor: bg, color }}
                              onClick={() => setSelectedCell({ row: rIdx, col: cIdx, count: val })}
                              title={`True: ${rowLabel} | Predicted: ${labels[cIdx]} | Count: ${val}`}
                              aria-label={`True ${rowLabel}, predicted ${labels[cIdx]}, count ${val}`}
                            >
                              {val}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="cm-inspector">
            {selectedCell ? (
              <>
                <h4>
                  {selectedTrue === selectedPred
                    ? `${selectedTrue} — Correct predictions`
                    : `${selectedTrue} → mistaken as ${selectedPred}`}
                </h4>
                <p className="section-meta">
                  <strong className="mono">{selectedCell.count}</strong>{' '}
                  {selectedCell.count === 1 ? 'test note' : 'test notes'}
                  {selectedTrue !== selectedPred && ' in this cell.'}
                </p>

                {selectedTrue === selectedPred ? (
                  <p className="section-meta" style={{ marginTop: 10 }}>
                    Click any red off-diagonal cell to see the exact test notes the model confused.
                  </p>
                ) : cellExamples.length === 0 ? (
                  <p className="section-meta" style={{ marginTop: 10 }}>
                    Zero mistakes for this pair on the held-out test set.
                  </p>
                ) : (
                  <div className="misclass-list">
                    {cellExamples.map((m, i) => (
                      <div key={`${m.text}-${i}`} className="misclass-card">
                        <div className="misclass-text">&ldquo;{m.text}&rdquo;</div>
                        <div className="misclass-meta">
                          <span>
                            Confidence: <strong className="mono">{formatPct(m.confidence, 1)}</strong>
                            {m.is_not_sure ? ' (flagged Not sure)' : ''}
                          </span>
                          <span className="mono">{m.template_id}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="section-meta">Select a cell in the confusion matrix to inspect it.</p>
            )}
          </div>
        </div>
      </section>

      {/* Per-Class Performance */}
      <section className="panel-card" aria-label="Per-class test metrics">
        <div className="section-head" style={{ marginBottom: 12 }}>
          <h2 className="section-title" style={{ fontSize: '1.12rem' }}>
            Per-Category Performance
          </h2>
          <span className="section-meta">
            Total misclassified: {tm.misclassified_count} / {tm.total_samples}
          </span>
        </div>

        <div className="per-class-grid">
          {data.per_class.map((row) => {
            const meta = getCategoryMeta(row.category);
            const Icon = meta.icon;
            return (
              <div key={row.category} className="per-class-item">
                <div className="per-class-head">
                  <span className="per-class-name">
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 8,
                        display: 'grid',
                        placeItems: 'center',
                        backgroundColor: theme === 'dark' ? meta.softDark : meta.softLight,
                        color: meta.color,
                      }}
                    >
                      <Icon size={14} />
                    </span>
                    <span>{row.category}</span>
                  </span>
                  <div className="per-class-nums">
                    <span>P {formatPct(row.precision)}</span>
                    <span>R {formatPct(row.recall)}</span>
                    <strong style={{ color: 'var(--ink)' }}>F1 {formatPct(row.f1)}</strong>
                  </div>
                </div>
                <div className="top3-track">
                  <div
                    className="top3-fill"
                    style={{
                      width: `${Math.max(2, row.f1 * 100)}%`,
                      backgroundColor: meta.color,
                    }}
                  />
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                  Support: {row.support} held-out test notes
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="lab-note">
        <strong>Threshold calibration transparency:</strong> Confidence threshold{' '}
        <span className="mono">{formatPct(data.confidence_threshold)}</span> was selected strictly
        from out-of-fold training predictions (coverage{' '}
        <span className="mono">
          {formatPct(data.oof_threshold_calibration.selected.coverage, 1)}
        </span>
        , accepted accuracy{' '}
        <span className="mono">
          {formatPct(data.oof_threshold_calibration.selected.accepted_accuracy, 1)}
        </span>
        ). The model was evaluated once on the held-out test set without post-hoc tuning.
      </div>
    </motion.div>
  );
}
