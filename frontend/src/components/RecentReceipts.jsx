import { AnimatePresence, motion } from 'motion/react';
import { ReceiptText, Trash2 } from 'lucide-react';
import {
  CATEGORY_LIST,
  formatINR,
  formatPct,
  getCategoryMeta,
} from '../constants.js';

export default function RecentReceipts({
  items,
  selectedCategory,
  onClearFilter,
  onReassign,
  onDelete,
  onClearAll,
  theme,
}) {
  const filtered = selectedCategory
    ? items.filter((item) => item.category === selectedCategory)
    : items;

  return (
    <div className="panel-card">
      <div className="section-head" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 className="section-title" style={{ fontSize: '1.08rem' }}>
            <ReceiptText size={18} />
            <span>Recent Receipts</span>
          </h3>
          {selectedCategory && (
            <span className="section-meta">showing {selectedCategory}</span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {selectedCategory && (
            <button
              type="button"
              className="filter-clear-btn"
              onClick={onClearFilter}
            >
              Show all
            </button>
          )}
          {items.length > 0 && (
            <button
              type="button"
              className="filter-clear-btn"
              onClick={onClearAll}
              title="Clear session receipts"
            >
              Clear list
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon-ring">
            <ReceiptText size={24} />
          </div>
          <div className="empty-title">No receipts yet</div>
          <p className="empty-desc">
            Type an expense above or tap &ldquo;Try a surprise&rdquo; to sort your first receipt.
            Everything stays in this browser session — no database, no login.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon-ring">
            <ReceiptText size={24} />
          </div>
          <div className="empty-title">Nothing in {selectedCategory} yet</div>
          <p className="empty-desc">
            Click another jar or show all receipts to view the rest of this session.
          </p>
          <button type="button" className="filter-clear-btn" onClick={onClearFilter}>
            Show all receipts
          </button>
        </div>
      ) : (
        <div className="receipt-list">
          <AnimatePresence initial={false}>
            {filtered.map((item) => {
              const meta = getCategoryMeta(item.category);
              const Icon = meta.icon;
              return (
                <motion.div
                  key={item.id}
                  layout
                  className="receipt-row"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.22 }}
                >
                  <div className="receipt-row-left">
                    <div
                      className="receipt-icon"
                      style={{
                        backgroundColor: theme === 'dark' ? meta.softDark : meta.softLight,
                        color: meta.color,
                      }}
                    >
                      <Icon size={17} />
                    </div>
                    <div className="receipt-info">
                      <div className="receipt-note" title={item.text}>
                        {item.text}
                      </div>
                      <div className="receipt-sub">
                        <span style={{ color: meta.color, fontWeight: 600 }}>
                          {meta.label}
                        </span>
                        <span>·</span>
                        <span className="mono">{formatPct(item.confidence)}</span>
                        {item.corrected && (
                          <>
                            <span>·</span>
                            <span className="corrected-tag">
                              corrected from {item.predictedCategory}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="receipt-row-right">
                    <span
                      className={`receipt-amt ${
                        item.amount === null || item.amount === undefined ? 'no-amt' : ''
                      }`}
                    >
                      {item.amount !== null && item.amount !== undefined
                        ? formatINR(item.amount)
                        : '—'}
                    </span>

                    <label className="sr-only" htmlFor={`cat-select-${item.id}`}>
                      Change category for {item.text}
                    </label>
                    <select
                      id={`cat-select-${item.id}`}
                      className="receipt-select"
                      value={item.category}
                      onChange={(e) => onReassign(item.id, e.target.value)}
                    >
                      {CATEGORY_LIST.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="receipt-del"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Remove ${item.text}`}
                      title="Remove receipt"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
