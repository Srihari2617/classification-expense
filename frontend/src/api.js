const DEFAULT_API_BASE = import.meta.env.DEV
  ? '/api'
  : 'https://classification-expense.onrender.com';

const API_BASE = (import.meta.env.VITE_API_URL || DEFAULT_API_BASE).replace(/\/$/, '');

async function parseErrorMessage(response) {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail.map((d) => d.msg || String(d)).join(' ');
    }
    if (data?.error) return data.error;
  } catch {
    // Fallback to HTTP status text
  }
  return `Request failed (${response.status}).`;
}

export async function fetchHealth() {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function fetchMetrics() {
  const res = await fetch(`${API_BASE}/metrics`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function predictExpense(text) {
  let res;
  try {
    res = await fetch(`${API_BASE}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  } catch {
    throw new Error(
      import.meta.env.DEV
        ? 'Cannot reach the classifier API. Make sure the FastAPI server is running on port 8000.'
        : 'Cannot reach the classifier API right now. The backend may be waking up or blocked by CORS — please retry in a moment.'
    );
  }

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}
