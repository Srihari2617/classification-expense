import { useEffect, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';
import { FilterX } from 'lucide-react';
import { CATEGORY_LIST, formatINR, getCategoryMeta } from '../constants.js';

function AnimatedINR({ value }) {
  const prefersReduced = useReducedMotion();
  const prevRef = useRef(value);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = prevRef.current;
    if (prefersReduced || start === value) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const controls = animate(start, value, {
      duration: 0.65,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    prevRef.current = value;
    return () => controls.stop();
  }, [value, prefersReduced]);

  return <>{formatINR(display)}</>;
}

export default function CategoryJars({
  stats,
  totalSpend,
  totalCount,
  selectedCategory,
  onSelectCategory,
  pulsingCategory,
  jarRefs,
  theme,
}) {
  return (
    <section className="section-block" aria-label="Category spending jars">
      <div className="section-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="section-title">Category Jars</h2>
          {selectedCategory && (
            <button
              type="button"
              className="filter-clear-btn"
              onClick={() => onSelectCategory(null)}
            >
              <FilterX size={13} />
              <span>Filter: {selectedCategory}</span>
            </button>
          )}
        </div>

        <div className="session-total-pill">
          <span style={{ color: 'var(--ink-muted)' }}>Session total</span>
          <strong className="mono">
            <AnimatedINR value={totalSpend} />
          </strong>
          <span style={{ color: 'var(--ink-muted)' }}>·</span>
          <span className="mono" style={{ color: 'var(--ink-secondary)' }}>
            {totalCount} {totalCount === 1 ? 'note' : 'notes'}
          </span>
        </div>
      </div>

      <div className="jars-grid">
        {CATEGORY_LIST.map((cat) => {
          const meta = getCategoryMeta(cat);
          const Icon = meta.icon;
          const s = stats[cat] || { amount: 0, count: 0 };
          const share = totalSpend > 0 ? s.amount / totalSpend : 0;
          const fillPct =
            totalSpend > 0
              ? Math.max(s.count > 0 ? 12 : 0, Math.min(92, share * 100))
              : s.count > 0
              ? Math.min(48, s.count * 14)
              : 0;
          const isSelected = selectedCategory === cat;
          const isPulsing = pulsingCategory === cat;

          return (
            <motion.button
              key={cat}
              ref={(el) => {
                if (jarRefs?.current) {
                  jarRefs.current[cat] = el;
                }
              }}
              type="button"
              className={`jar-card ${isSelected ? 'active' : ''} ${isPulsing ? 'pulsing' : ''}`}
              style={{
                '--jar-color': meta.color,
                '--jar-soft': theme === 'dark' ? meta.softDark : meta.softLight,
              }}
              animate={isPulsing ? { scale: [1, 1.045, 0.99, 1], y: [0, -5, 0] } : { scale: 1, y: 0 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => onSelectCategory(isSelected ? null : cat)}
              aria-pressed={isSelected}
              title={`Filter recent receipts by ${meta.label}`}
            >
              <div className="jar-neck" aria-hidden="true" />
              <div className="jar-vessel">
                <motion.div
                  className="jar-liquid"
                  initial={false}
                  animate={{ height: `${fillPct}%` }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                />
                <span className={`jar-count-badge ${s.count > 0 ? 'has-items' : ''}`}>
                  {s.count}
                </span>
                <div className="jar-center-icon">
                  <Icon size={20} strokeWidth={2.1} />
                </div>
              </div>

              <div className="jar-footer">
                <div className="jar-name-row">
                  <span className="jar-name">{meta.label}</span>
                  <span className="jar-share">
                    {totalSpend > 0 && s.amount > 0 ? `${Math.round(share * 100)}%` : '—'}
                  </span>
                </div>
                <div className={`jar-amount ${s.amount === 0 ? 'zero' : ''}`}>
                  <AnimatedINR value={s.amount} />
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
