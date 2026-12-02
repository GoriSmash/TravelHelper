// Small shared helpers: escaping, ids, dates, money.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

// Dates are stored as local "YYYY-MM-DD" strings so a trip day never shifts
// with time zones.
export function parseDate(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toISODate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const isISODate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);

export function dateRange(start, end, max = 366) {
  if (!isISODate(start)) return [];
  if (!isISODate(end) || end < start) end = start;
  const n = Math.min(daysBetween(start, end), max - 1);
  return Array.from({ length: n + 1 }, (_, i) => addDays(start, i));
}

export const todayISO = () => toISODate(new Date());

export const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const fmtDay = (s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  parseDate(s).toLocaleDateString(undefined, opts);

export function fmtRange(start, end) {
  if (!isISODate(start)) return '';
  const a = parseDate(start);
  const b = parseDate(end && end >= start ? end : start);
  const sameYear = a.getFullYear() === b.getFullYear();
  const o = { month: 'short', day: 'numeric' };
  const left = a.toLocaleDateString(undefined, sameYear ? o : { ...o, year: 'numeric' });
  const right = b.toLocaleDateString(undefined, { ...o, year: 'numeric' });
  return start === end || !end ? right : `${left} – ${right}`;
}

export function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function fmtMoney(n, currency) {
  const value = Number(n) || 0;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD' }).format(value);
  } catch {
    return `${currency || ''} ${value.toLocaleString()}`.trim();
  }
}

export const sum = (arr, f = (x) => x) => arr.reduce((t, x) => t + (Number(f(x)) || 0), 0);

export const slug = (s) =>
  String(s || 'trip').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';

export function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
