import { useState } from 'react';
import { motion } from 'motion/react';
import { PieChart } from 'lucide-react';
import { CATEGORY_LIST, formatINR, getCategoryMeta } from '../constants.js';

export default function SpendingDonut({
  stats,
  totalSpend,
  selectedCategory,
  onSelectCategory,
}) {
  const [hovered, setHovered] = useState(null);

  const radius = 84;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  const activeRows = CATEGORY_LIST.map((cat) => ({
    category: cat,
    amount: stats[cat]?.amount || 0,
    count: stats[cat]?.count || 0,
    meta: getCategoryMeta(cat),
  }))
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  let cumulative = 0;
  const segments = activeRows.map((row) => {
    const frac = totalSpend > 0 ? row.amount / totalSpend : 0;
    const length = frac * circumference;
    const gap = activeRows.length > 1 ? Math.min(3, length * 0.15) : 0;
    const seg = {
      ...row,
      frac,
      dashArray: `${Math.max(0, length - gap)} ${circumference}`,
      dashOffset: -cumulative,
    };
    cumulative += length;
    return seg;
  });

  const focusedCat = hovered || selectedCategory;
  const focusedRow = focusedCat
    ? activeRows.find((r) => r.category === focusedCat)
    : null;

  return (
    <div className="panel-card">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <h3 className="section-title" style={{ fontSize: '1.08rem' }}>
          <PieChart size={18} />
          <span>Spending Mix</span>
        </h3>
        <span className="section-meta">
          {activeRows.length} active
        </span>
      </div>

      {totalSpend <= 0 ? (
        <div className="empty-state" style={{ padding: '18px 12px 24px' }}>
          <div className="donut-wrap" style={{ width: 176, height: 176, margin: '4px auto 8px' }}>
            <svg className="donut-svg" viewBox="0 0 220 220" aria-hidden="true">
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke="var(--surface-sunk)"
                strokeWidth={strokeWidth}
              />
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth={1.5}
                strokeDasharray="6 8"
              />
            </svg>
            <div className="donut-center">
              <span className="donut-center-label">Total</span>
              <span className="donut-center-value">₹0</span>
            </div>
          </div>
          <p className="empty-desc">
            Add an expense note with an amount to watch your category share animate here.
          </p>
        </div>
      ) : (
        <>
          <div className="donut-wrap">
            <svg
              className="donut-svg"
              viewBox="0 0 220 220"
              role="img"
              aria-label={`Spending donut chart totaling ${formatINR(totalSpend)}`}
            >
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke="var(--surface-sunk)"
                strokeWidth={strokeWidth}
              />
              {segments.map((seg) => {
                const isDimmed = focusedCat && focusedCat !== seg.category;
                return (
                  <motion.circle
                    key={seg.category}
                    cx="110"
                    cy="110"
                    r={radius}
                    fill="none"
                    stroke={seg.meta.color}
                    strokeWidth={hovered === seg.category ? strokeWidth + 4 : strokeWidth}
                    strokeLinecap="butt"
                    strokeDashoffset={seg.dashOffset}
                    initial={{ strokeDasharray: `0 ${circumference}` }}
                    animate={{
                      strokeDasharray: seg.dashArray,
                      opacity: isDimmed ? 0.35 : 1,
                    }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHovered(seg.category)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() =>
                      onSelectCategory(selectedCategory === seg.category ? null : seg.category)
                    }
                  />
                );
              })}
            </svg>

            <div className="donut-center">
              <span className="donut-center-label">
                {focusedRow ? focusedRow.category : 'Total spend'}
              </span>
              <span className="donut-center-value">
                {formatINR(focusedRow ? focusedRow.amount : totalSpend)}
              </span>
              <span className="donut-center-sub">
                {focusedRow
                  ? `${Math.round((focusedRow.amount / totalSpend) * 100)}% of total`
                  : `${activeRows.reduce((s, r) => s + r.count, 0)} priced notes`}
              </span>
            </div>
          </div>

          <div className="donut-legend">
            {activeRows.map((row) => {
              const pct = Math.round((row.amount / totalSpend) * 100);
              const isActive = selectedCategory === row.category;
              return (
                <button
                  key={row.category}
                  type="button"
                  className={`legend-row ${isActive ? 'active' : ''}`}
                  onMouseEnter={() => setHovered(row.category)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() =>
                    onSelectCategory(isActive ? null : row.category)
                  }
                >
                  <span className="legend-left">
                    <span
                      className="legend-swatch"
                      style={{ backgroundColor: row.meta.color }}
                    />
                    <span>{row.meta.label}</span>
                  </span>
                  <span className="legend-right">
                    <strong>{formatINR(row.amount)}</strong>
                    <span className="legend-pct">{pct}%</span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
