export const CATEGORIES = [
  { id: 'groceries', name: 'Groceries', color: '#3fae6b' },
  { id: 'bills', name: 'Bills & utilities', color: '#3b7dd8' },
  { id: 'home', name: 'Home', color: '#e0a526' },
  { id: 'health', name: 'Health', color: '#d9577a' },
  { id: 'transport', name: 'Car & transport', color: '#7b62d6' },
  { id: 'eating', name: 'Eating out', color: '#ef7d3c' },
  { id: 'gifts', name: 'Gifts & family', color: '#2fb3b3' },
  { id: 'other', name: 'Other', color: '#8a948f' },
];

export const categoryOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];

const pad = (n) => String(n).padStart(2, '0');

/** Local date as YYYY-MM-DD (not UTC, so late-evening entries land on the right day). */
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Move a YYYY-MM month by delta months. */
export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** First and last day of a YYYY-MM month, as YYYY-MM-DD. */
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return [`${month}-01`, `${month}-${pad(last)}`];
}

export const monthName = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};

/** Parse what someone typed ("12.5", "$1,200") into whole cents; NaN if not a number. */
export function toCents(text) {
  const cleaned = String(text).replace(/[^0-9.]/g, '');
  if (!cleaned || (cleaned.match(/\./g) || []).length > 1) return NaN;
  return Math.round(parseFloat(cleaned) * 100);
}

export const formatMoney = (cents) =>
  '$' + (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Totals per category, largest first, skipping empty ones. */
export function totalsByCategory(expenses) {
  const sums = new Map();
  for (const e of expenses) {
    const id = categoryOf(e.category).id;
    sums.set(id, (sums.get(id) || 0) + e.amount_cents);
  }
  return CATEGORIES.filter((c) => sums.has(c.id))
    .map((c) => ({ ...c, cents: sums.get(c.id) }))
    .sort((a, b) => b.cents - a.cents);
}
