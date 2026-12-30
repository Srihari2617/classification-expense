import { forwardRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HelpCircle, Inbox } from 'lucide-react';
import { CATEGORY_LIST, formatINR, formatPct, getCategoryMeta } from '../constants.js';

const NotSureTray = forwardRef(function NotSureTray({ items, theme, onAssign }, trayRef) {
  return (
    <AnimatePresence>
      {items.length > 0 && (
        <motion.section
          ref={trayRef}
          className="section-block"
          aria-label="Uncertain notes waiting for manual sorting"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28 }}
        >
          <div className="tray-card">
            <div className="tray-head">
              <div className="tray-title">
                <Inbox size={19} />
                <span>Not sure tray ({items.length})</span>
              </div>
              <span className="section-meta">
                Tap a category below to drop the note into the right jar.
              </span>
            </div>

            <div className="tray-items">
              <AnimatePresence>
                {items.map((item) => (
                  <motion.div
                    key={item.id}
                    className="tray-item"
                    layout
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="tray-item-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <HelpCircle size={16} color="#F59E0B" />
                        <span className="tray-item-note">{item.text}</span>
                      </div>
                      <div className="tray-item-meta">
                        <span className="mono" style={{ fontWeight: 600, color: 'var(--ink)' }}>
                          {item.amount !== null && item.amount !== undefined
                            ? formatINR(item.amount)
                            : 'No amt'}
                        </span>
                        <span>·</span>
                        <span>
                          Best guess: {item.predictedCategory} ({formatPct(item.confidence)})
                        </span>
                      </div>
                    </div>

                    <div className="tray-buttons">
                      {CATEGORY_LIST.map((cat) => {
                        const meta = getCategoryMeta(cat);
                        const Icon = meta.icon;
                        return (
                          <button
                            key={cat}
                            type="button"
                            className="cat-tap-btn"
                            style={{
                              '--btn-cat-color': meta.color,
                              '--btn-cat-soft': theme === 'dark' ? meta.softDark : meta.softLight,
                            }}
                            onClick={(e) => onAssign(item.id, cat, e.currentTarget.getBoundingClientRect())}
                          >
                            <Icon size={13} />
                            <span>{meta.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
});

export default NotSureTray;
