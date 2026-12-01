export const CATEGORIES = [
  { id: 'groceries', name: 'Groceries', color: '#3fae6b' },
  { id: 'bills', name: 'Bills & utilities', color: '#3b7dd8' },
  { id: 'home', name: 'Home', color: '#e0a526' },
  { id: 'health', name: 'Health', color: '#d9577a' },
  { id: 'transport', name: 'Car & transport', color: '#7b62d6' },
  { id: 'eating', name: 'Eating out', color: '#ef7d3c' },
  { id: 'gifts', name: 'Gifts & family', color: '#2fb3b3' },
  { id: 'other', name: 'Other', color: '#5d6762' },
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

/** Parse what someone typed ("12.5", "₱1,200") into whole cents; NaN if not a number. */
export function toCents(text) {
  const cleaned = String(text).replace(/[^0-9.]/g, '');
  if (!cleaned || (cleaned.match(/\./g) || []).length > 1) return NaN;
  return Math.round(parseFloat(cleaned) * 100);
}

export const formatMoney = (cents) =>
  '₱' + (cents / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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

/** Quick-add suggestions for common Philippine household bills. */
export const BILL_PRESETS = ['Meralco', 'Water', 'PLDT', 'Globe', 'Converge', 'Rent', 'Association dues'];

/** The due date of a bill in a YYYY-MM month; day 31 becomes the 30th, 28th, etc. in shorter months. */
export function billDueDate(month, dueDay) {
  const [, last] = monthRange(month);
  const lastDay = Number(last.slice(8));
  return `${month}-${String(Math.min(Math.max(1, dueDay), lastDay)).padStart(2, '0')}`;
}

const daysBetween = (fromIso, toIso) =>
  Math.round((new Date(toIso + 'T12:00') - new Date(fromIso + 'T12:00')) / 86400000);

/**
 * Where a bill stands for a month, as seen on `today` (YYYY-MM-DD).
 * kind: 'paid' | 'overdue' | 'today' | 'soon' (within 5 days) | 'upcoming'
 */
export function billStatus(dueDay, month, today, paid) {
  const due = billDueDate(month, dueDay);
  if (paid) return { kind: 'paid', due, days: 0 };
  const days = daysBetween(today, due);
  if (days < 0) return { kind: 'overdue', due, days: -days };
  if (days === 0) return { kind: 'today', due, days: 0 };
  return { kind: days <= 5 ? 'soon' : 'upcoming', due, days };
}

/** Calendar cells for a YYYY-MM month: whole weeks, Sunday first, padded with neighbouring days. */
export function calendarDays(month) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const start = new Date(y, m - 1, 1 - first.getDay());
  const daysInMonth = new Date(y, m, 0).getDate();
  const count = Math.ceil((first.getDay() + daysInMonth) / 7) * 7;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = isoDate(d);
    return { iso, day: d.getDate(), inMonth: iso.slice(0, 7) === month };
  });
}

/** Short peso amounts for small spaces: ₱850, ₱1.2k, ₱15k, ₱1.3M. */
export function compactMoney(cents) {
  const p = cents / 100;
  if (p < 1000) return '₱' + Math.round(p);
  if (p < 10000) return '₱' + (Math.round(p / 100) / 10).toString().replace(/\.0$/, '') + 'k';
  if (p < 1e6) return '₱' + Math.round(p / 1000) + 'k';
  return '₱' + (Math.round(p / 1e5) / 10).toString().replace(/\.0$/, '') + 'M';
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st */
export function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return n + s;
}

/** The `n` months ending with `month`, oldest first, as YYYY-MM. */
export const monthsBack = (month, n) => Array.from({ length: n }, (_, i) => shiftMonth(month, i - n + 1));

/** Per-month totals and per-category totals for the given months (oldest first). */
export function monthlyTotals(expenses, months) {
  const rows = new Map(months.map((m) => [m, { month: m, total: 0, byCat: {} }]));
  for (const x of expenses) {
    const row = rows.get(x.spent_on.slice(0, 7));
    if (!row) continue;
    const cat = categoryOf(x.category).id;
    row.total += x.amount_cents;
    row.byCat[cat] = (row.byCat[cat] || 0) + x.amount_cents;
  }
  return months.map((m) => rows.get(m));
}

/** A round axis maximum at or above `cents` (1, 2, 2.5 or 5 times a power of ten). */
export function niceCeil(cents) {
  if (cents <= 0) return 100000;
  const p = 10 ** Math.floor(Math.log10(cents));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= cents);
}

export const shortMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short' });
};
