import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, HelpCircle, PencilLine } from 'lucide-react';
import {
  CATEGORY_LIST,
  formatINR,
  formatPct,
  getCategoryMeta,
} from '../constants.js';

export default function ResultSpotlight({ item, theme, onCorrectCategory }) {
  const [showCorrection, setShowCorrection] = useState(false);

  if (!item) return null;

  const isUnsure = item.category === 'Not sure';
  const displayMeta = isUnsure ? null : getCategoryMeta(item.category);
  const spotColor = isUnsure ? '#F59E0B' : displayMeta.color;
  const spotSoft = isUnsure
    ? 'rgba(245, 158, 11, 0.16)'
    : theme === 'dark'
    ? displayMeta.softDark
    : displayMeta.softLight;
  const SpotIcon = isUnsure ? HelpCircle : displayMeta.icon;

  // Scale positive word-influence highlights relative to the strongest positive word
  const maxPosDelta = Math.max(
    0.05,
    ...item.wordInfluences.map((w) => (w.delta > 0 ? w.delta : 0))
  );

  const handlePick = (newCategory) => {
    onCorrectCategory(item.id, newCategory);
    setShowCorrection(false);
  };

  return (
    <motion.div
      key={item.id}
      className="spotlight-wrap"
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
    >
      <div
        className="spotlight-card"
        style={{
          '--spot-color': spotColor,
          '--spot-soft': spotSoft,
        }}
      >
        <div className="spotlight-top">
          <div className="spotlight-identity">
            <div className="spot-icon">
              <SpotIcon size={24} strokeWidth={2.2} />
            </div>
            <div>
              <div className="spot-kicker">
                {item.corrected
                  ? `Corrected (model guessed ${item.predictedCategory})`
                  : isUnsure
                  ? `Low confidence (below ${formatPct(item.threshold)} threshold)`
                  : 'Sorted into jar'}
              </div>
              <div className="spot-category">
                <span>{item.category}</span>
                {!item.corrected && (
                  <span className="spot-confidence-pill">
                    {formatPct(item.confidence, 1)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="spot-amount-box">
            <div className="spot-amount">
              {item.amount !== null && item.amount !== undefined
                ? formatINR(item.amount)
                : '—'}
            </div>
            <div className="spot-amount-label">
              {item.amount !== null && item.amount !== undefined
                ? 'Extracted amount'
                : 'No amount detected'}
            </div>
          </div>
        </div>

        <div className="influence-block">
          <div className="influence-header">
            <span>
              <strong>Why {item.predictedCategory}?</strong>{' '}
              Removing each word shows how much it shifted the score
            </span>
            <span className="mono">
              Δ = score drop without word
            </span>
          </div>
          <div className="influence-tokens">
            {item.wordInfluences.map((tok, idx) => {
              const isPos = tok.delta >= 0.01;
              const isNeg = tok.delta <= -0.01;
              const ratio = isPos ? Math.min(1, tok.delta / maxPosDelta) : 0;
              const pillColor = isUnsure ? '#F59E0B' : getCategoryMeta(item.predictedCategory).color;

              const style = isPos
                ? {
                    backgroundColor: `color-mix(in srgb, ${pillColor} ${Math.round(14 + ratio * 30)}%, transparent)`,
                    borderColor: `color-mix(in srgb, ${pillColor} ${Math.round(35 + ratio * 45)}%, transparent)`,
                    color: theme === 'dark' ? '#F8FAFC' : '#14181F',
                  }
                : undefined;

              return (
                <span
                  key={`${tok.word}-${tok.start}-${idx}`}
                  className={`token-pill ${isPos ? 'positive' : isNeg ? 'negative' : 'neutral'}`}
                  style={style}
                  title={`Impact on ${item.predictedCategory}: ${tok.delta >= 0 ? '+' : ''}${(tok.delta * 100).toFixed(1)}%`}
                >
                  <span>{tok.word}</span>
                  {(isPos || isNeg) && (
                    <span className="token-delta">
                      {tok.delta > 0 ? '+' : ''}
                      {(tok.delta * 100).toFixed(0)}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </div>

        <div className="spot-grid">
          <div className="top3-list" aria-label="Top 3 category probabilities">
            {item.top3.map((entry, idx) => {
              const meta = getCategoryMeta(entry.category);
              return (
                <div key={entry.category} className="top3-row">
                  <span className="top3-cat">
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        backgroundColor: meta.color,
                        flexShrink: 0,
                      }}
                    />
                    <span>{entry.category}</span>
                  </span>
                  <div className="top3-track">
                    <motion.div
                      className="top3-fill"
                      style={{ backgroundColor: meta.color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(2, entry.score * 100)}%` }}
                      transition={{ duration: 0.48, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                  <span className="top3-pct">{formatPct(entry.score, 0)}</span>
                </div>
              );
            })}
          </div>

          <div className="correct-bar">
            {item.corrected && (
              <span
                style={{
                  fontSize: '0.74rem',
                  color: 'var(--success)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontWeight: 600,
                }}
              >
                <CheckCircle2 size={13} /> Saved correction
              </span>
            )}
            <button
              type="button"
              className="correct-trigger"
              onClick={() => setShowCorrection((prev) => !prev)}
            >
              <PencilLine size={14} />
              <span>{showCorrection ? 'Hide categories' : 'Wrong category?'}</span>
            </button>
          </div>
        </div>

        <AnimatePresence>
          {showCorrection && (
            <motion.div
              className="correction-chips"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              <span className="correction-label">Move this receipt to:</span>
              {CATEGORY_LIST.map((cat) => {
                const meta = getCategoryMeta(cat);
                const CatIcon = meta.icon;
                const isCurrent = item.category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`cat-tap-btn ${isCurrent ? 'current' : ''}`}
                    style={{
                      '--btn-cat-color': meta.color,
                      '--btn-cat-soft': theme === 'dark' ? meta.softDark : meta.softLight,
                    }}
                    onClick={() => handlePick(cat)}
                  >
                    <CatIcon size={13} />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
