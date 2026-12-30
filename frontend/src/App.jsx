import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchHealth, predictExpense } from './api.js';
import { CATEGORY_LIST, SURPRISE_NOTES, getCategoryMeta } from './constants.js';
import Header from './components/Header.jsx';
import HeroInput from './components/HeroInput.jsx';
import FlyingReceipt from './components/FlyingReceipt.jsx';
import ResultSpotlight from './components/ResultSpotlight.jsx';
import NotSureTray from './components/NotSureTray.jsx';
import CategoryJars from './components/CategoryJars.jsx';
import SpendingDonut from './components/SpendingDonut.jsx';
import RecentReceipts from './components/RecentReceipts.jsx';

const MAX_LEN = 300;

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      return document.documentElement.getAttribute('data-theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [apiStatus, setApiStatus] = useState('checking');

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isTypingSurprise, setIsTypingSurprise] = useState(false);
  const [error, setError] = useState('');

  // Session items (never persisted to DB; lives cleanly in the session)
  const [sortedItems, setSortedItems] = useState([]);
  const [notSureItems, setNotSureItems] = useState([]);
  const [spotlightId, setSpotlightId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);

  // Motion & Ambient Feedback
  const [flyingReceipts, setFlyingReceipts] = useState([]);
  const [pulsingCategory, setPulsingCategory] = useState(null);
  const [ambientCategory, setAmbientCategory] = useState('Travel');

  const inputRef = useRef(null);
  const jarRefs = useRef({});
  const trayRef = useRef(null);
  const surpriseTimerRef = useRef(null);
  const surpriseIdxRef = useRef(0);
  const nextIdRef = useRef(1);
  const pulseTimerRef = useRef(null);

  // Sync theme to <html> & localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('ec-theme', theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  // Check backend health once on load
  useEffect(() => {
    let active = true;
    fetchHealth()
      .then(() => {
        if (active) setApiStatus('online');
      })
      .catch(() => {
        if (active) setApiStatus('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (surpriseTimerRef.current) clearInterval(surpriseTimerRef.current);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const triggerJarPulse = useCallback((cat) => {
    setPulsingCategory(cat);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => setPulsingCategory(null), 520);
  }, []);

  const launchReceipt = useCallback((receipt, fromRectOverride = null) => {
    const fromEl = inputRef.current;
    const fromRect = fromRectOverride || (fromEl ? fromEl.getBoundingClientRect() : null);
    if (!fromRect) return;

    const toEl = receipt.isUncertain
      ? trayRef.current
      : jarRefs.current[receipt.category];

    // If tray isn't mounted yet for the very first uncertain item, fly gracefully toward top-center of jars grid
    const fallbackEl =
      toEl ||
      jarRefs.current.Food ||
      document.querySelector('.jars-grid');
    if (!fallbackEl) return;

    const toRect = fallbackEl.getBoundingClientRect();
    const flightId = `flight-${receipt.id}-${Date.now()}`;

    setFlyingReceipts((prev) => [
      ...prev,
      {
        id: flightId,
        note: receipt.text,
        amount: receipt.amount,
        category: receipt.category,
        isUncertain: receipt.isUncertain,
        fromRect,
        toRect,
      },
    ]);
  }, []);

  const handleReceiptLand = useCallback(
    (flightId) => {
      setFlyingReceipts((prev) => {
        const landed = prev.find((r) => r.id === flightId);
        if (landed && !landed.isUncertain) {
          triggerJarPulse(landed.category);
        }
        return prev.filter((r) => r.id !== flightId);
      });
    },
    [triggerJarPulse]
  );

  const cancelSurprise = useCallback(() => {
    if (surpriseTimerRef.current) {
      clearInterval(surpriseTimerRef.current);
      surpriseTimerRef.current = null;
    }
    setIsTypingSurprise(false);
  }, []);

  const handleInputChange = (val) => {
    cancelSurprise();
    setInputText(val);
    if (error) setError('');
  };

  const classifyNote = useCallback(
    async (rawText) => {
      cancelSurprise();
      const trimmed = rawText.trim();
      if (!trimmed) {
        setError('Please enter a short expense note (for example: "paid 250 auto to bus stand").');
        inputRef.current?.focus();
        return;
      }
      if (trimmed.length > MAX_LEN) {
        setError(
          `Expense note is too long (${trimmed.length} characters). Keep it under ${MAX_LEN} characters.`
        );
        return;
      }

      setError('');
      // Clear immediately so the user can type their next note without waiting for animation
      setInputText('');
      setIsLoading(true);

      const inputRect = inputRef.current?.getBoundingClientRect() || null;

      try {
        const result = await predictExpense(trimmed);
        setApiStatus('online');
        const id = nextIdRef.current++;
        const record = {
          id,
          text: result.text,
          category: result.category,
          predictedCategory: result.predicted_category,
          isUncertain: result.is_uncertain,
          confidence: result.confidence,
          threshold: result.threshold,
          top3: result.top3,
          amount: result.extracted_amount,
          wordInfluences: result.word_influences,
          corrected: false,
          createdAt: Date.now(),
        };

        setSpotlightId(id);
        setAmbientCategory(result.is_uncertain ? 'Not sure' : result.category);

        if (result.is_uncertain) {
          setNotSureItems((prev) => [record, ...prev]);
        } else {
          setSortedItems((prev) => [record, ...prev]);
        }

        launchReceipt(record, inputRect);
      } catch (err) {
        setInputText(trimmed);
        setError(err.message || 'Could not classify that expense note.');
        if (err.message?.includes('Cannot reach')) {
          setApiStatus('offline');
        }
      } finally {
        setIsLoading(false);
      }
    },
    [cancelSurprise, launchReceipt]
  );

  const handleSurprise = () => {
    cancelSurprise();
    setError('');
    const note = SURPRISE_NOTES[surpriseIdxRef.current % SURPRISE_NOTES.length];
    surpriseIdxRef.current += 1;
    setIsTypingSurprise(true);
    setInputText('');
    let i = 0;
    surpriseTimerRef.current = setInterval(() => {
      i += 1;
      setInputText(note.slice(0, i));
      if (i >= note.length) {
        clearInterval(surpriseTimerRef.current);
        surpriseTimerRef.current = null;
        setIsTypingSurprise(false);
        classifyNote(note);
      }
    }, 28);
  };

  const handleChipClick = (chipText) => {
    setInputText(chipText);
    classifyNote(chipText);
  };

  const handleAssignFromTray = (id, category, buttonRect) => {
    const item = notSureItems.find((x) => x.id === id);
    if (!item) return;

    const updated = {
      ...item,
      category,
      isUncertain: false,
      corrected: true,
    };

    setNotSureItems((prev) => prev.filter((x) => x.id !== id));
    setSortedItems((prev) => [updated, ...prev]);
    setAmbientCategory(category);
    setSpotlightId(id);
    launchReceipt(updated, buttonRect);
  };

  const handleCorrectCategory = (id, newCategory) => {
    // Handle if the item is currently in the Not Sure tray
    const trayMatch = notSureItems.find((x) => x.id === id);
    if (trayMatch) {
      handleAssignFromTray(id, newCategory, null);
      return;
    }

    setSortedItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          category: newCategory,
          isUncertain: false,
          corrected: newCategory !== item.predictedCategory,
        };
      })
    );
    setAmbientCategory(newCategory);
    triggerJarPulse(newCategory);
  };

  const handleDeleteReceipt = (id) => {
    setSortedItems((prev) => prev.filter((item) => item.id !== id));
    if (spotlightId === id) {
      setSpotlightId(null);
    }
  };

  const handleClearAll = () => {
    setSortedItems([]);
    setSelectedCategory(null);
    setSpotlightId(null);
  };

  const spotlightItem = useMemo(() => {
    if (spotlightId === null) return null;
    return (
      sortedItems.find((i) => i.id === spotlightId) ||
      notSureItems.find((i) => i.id === spotlightId) ||
      null
    );
  }, [spotlightId, sortedItems, notSureItems]);

  const { stats, totalSpend } = useMemo(() => {
    const map = {};
    for (const cat of CATEGORY_LIST) {
      map[cat] = { amount: 0, count: 0 };
    }
    let total = 0;
    for (const item of sortedItems) {
      if (!map[item.category]) continue;
      map[item.category].count += 1;
      if (item.amount !== null && item.amount !== undefined) {
        map[item.category].amount += Number(item.amount);
        total += Number(item.amount);
      }
    }
    return { stats: map, totalSpend: total };
  }, [sortedItems]);

  const ambientColor =
    ambientCategory === 'Not sure'
      ? 'rgba(245, 158, 11, 0.16)'
      : getCategoryMeta(ambientCategory).glow;
  const activeAccent =
    ambientCategory === 'Not sure'
      ? '#F59E0B'
      : getCategoryMeta(ambientCategory).color;
  const activeSoft =
    ambientCategory === 'Not sure'
      ? 'rgba(245, 158, 11, 0.15)'
      : theme === 'dark'
      ? getCategoryMeta(ambientCategory).softDark
      : getCategoryMeta(ambientCategory).softLight;

  return (
    <>
      <div className="app-backdrop" aria-hidden="true">
        <div
          className="ambient-tint"
          style={{ '--ambient-color': ambientColor }}
        />
        <div className="dot-grid" />
      </div>

      <FlyingReceipt receipts={flyingReceipts} onLand={handleReceiptLand} />

      <div className="app-shell">
        <Header
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          apiStatus={apiStatus}
        />

        <main>
          <HeroInput
            ref={inputRef}
            value={inputText}
            onChange={handleInputChange}
            onSubmit={classifyNote}
            onChipClick={handleChipClick}
            onSurprise={handleSurprise}
            isLoading={isLoading}
            isTypingSurprise={isTypingSurprise}
            error={error}
            onDismissError={() => setError('')}
            activeColor={activeAccent}
            activeSoft={activeSoft}
          />

          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <ResultSpotlight
              item={spotlightItem}
              theme={theme}
              onCorrectCategory={handleCorrectCategory}
            />
          </div>

          <NotSureTray
            ref={trayRef}
            items={notSureItems}
            theme={theme}
            onAssign={handleAssignFromTray}
          />

          <CategoryJars
            stats={stats}
            totalSpend={totalSpend}
            totalCount={sortedItems.length}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            pulsingCategory={pulsingCategory}
            jarRefs={jarRefs}
            theme={theme}
          />

          <section className="section-block analytics-grid" aria-label="Spending summary and receipts">
            <SpendingDonut
              stats={stats}
              totalSpend={totalSpend}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
            />
            <RecentReceipts
              items={sortedItems}
              selectedCategory={selectedCategory}
              onClearFilter={() => setSelectedCategory(null)}
              onReassign={handleCorrectCategory}
              onDelete={handleDeleteReceipt}
              onClearAll={handleClearAll}
              theme={theme}
            />
          </section>
        </main>

        <footer className="site-footer">
          <span>Expense Classifier · Money in Motion</span>
          <span>Local scikit-learn pipeline · No database, no login, no paid APIs</span>
        </footer>
      </div>
    </>
  );
}
