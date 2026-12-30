import { forwardRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowRight, Loader2, Sparkles, X } from 'lucide-react';
import { EXAMPLE_CHIPS } from '../constants.js';

const MAX_LEN = 300;

const HeroInput = forwardRef(function HeroInput(
  {
    value,
    onChange,
    onSubmit,
    onChipClick,
    onSurprise,
    isLoading,
    isTypingSurprise,
    error,
    onDismissError,
    activeColor,
    activeSoft,
  },
  inputRef
) {
  const len = value.length;
  const isOver = len > MAX_LEN;
  const isNear = len >= 240 && len <= MAX_LEN;

  const handleFormSubmit = (e) => {
    e.preventDefault();
    onSubmit(value);
  };

  return (
    <section className="hero-section" aria-label="Classify an expense note">
      <motion.div
        className="hero-eyebrow"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <span>Local ML</span>
        <span aria-hidden="true">·</span>
        <span>English, short forms, typos &amp; Tanglish</span>
      </motion.div>

      <motion.h1
        className="hero-title"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.05 }}
      >
        Drop a note, watch it{' '}
        <span
          className="hero-title-accent"
          style={{
            backgroundImage: `linear-gradient(110deg, ${activeColor || '#0EA5E9'}, #F97316)`,
          }}
        >
          sort itself.
        </span>
      </motion.h1>

      <motion.p
        className="hero-subtitle"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.1 }}
      >
        Type a quick expense like &ldquo;paid 250 auto to bus stand&rdquo; and see it print into a
        receipt, highlight the words that mattered, and land in the right jar.
      </motion.p>

      <div
        className="input-stage"
        style={{
          '--active-cat-color': activeColor || '#0EA5E9',
          '--active-cat-soft': activeSoft || 'rgba(14, 165, 233, 0.14)',
        }}
      >
        <form onSubmit={handleFormSubmit} noValidate>
          <div className={`input-shell ${error ? 'has-error' : ''}`}>
            <div className="input-inner-row" style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              <span className="currency-prefix" aria-hidden="true">
                ₹
              </span>
              <label htmlFor="expense-note-input" className="sr-only">
                Expense note
              </label>
              <input
                ref={inputRef}
                id="expense-note-input"
                type="text"
                className="expense-input"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="paid 250 auto to bus stand"
                autoComplete="off"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'expense-input-error' : undefined}
              />
            </div>

            <button
              type="submit"
              className="classify-btn"
              disabled={isTypingSurprise}
              aria-label="Classify expense note"
            >
              {isLoading ? (
                <>
                  <Loader2 size={17} className="spin-icon" />
                  <span>Sorting…</span>
                </>
              ) : (
                <>
                  <span>Classify</span>
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="input-meta-row">
          <button
            type="button"
            className="surprise-btn"
            onClick={onSurprise}
            title="Type a sample note and classify it automatically"
          >
            <Sparkles size={14} />
            <span>{isTypingSurprise ? 'Typing note…' : 'Try a surprise'}</span>
          </button>

          <span className={`char-counter ${isOver ? 'over' : isNear ? 'warn' : ''}`}>
            {len}/{MAX_LEN}
          </span>
        </div>

        <div className="chips-row" aria-label="Quick example notes">
          {EXAMPLE_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="example-chip"
              onClick={() => onChipClick(chip)}
            >
              {chip}
            </button>
          ))}
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              id="expense-input-error"
              role="alert"
              className="error-banner"
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.18 }}
            >
              <div className="error-banner-left">
                <AlertCircle size={17} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
              <button
                type="button"
                className="error-dismiss"
                onClick={onDismissError}
                aria-label="Dismiss error"
              >
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
});

export default HeroInput;
