import { Moon, ReceiptText, Sun } from 'lucide-react';

export default function Header({ theme, onToggleTheme, apiStatus }) {
  return (
    <header className="site-header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <ReceiptText size={20} strokeWidth={2.2} />
        </div>
        <div className="brand-text">
          <span className="brand-title">Expense Classifier</span>
          <span className="brand-sub">Money in Motion</span>
        </div>
      </div>

      <div className="header-controls">
        <div className="status-dot-wrap" title="Classifier backend status">
          <span
            className={`status-dot ${
              apiStatus === 'online' ? 'online' : apiStatus === 'offline' ? 'offline' : ''
            }`}
          />
          <span>
            {apiStatus === 'online' ? 'Model live' : apiStatus === 'offline' ? 'API offline' : 'Checking'}
          </span>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  );
}
