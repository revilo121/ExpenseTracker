import { describe, expect, it } from 'vitest';
import { monthRange, shiftMonth, toCents, totalsByCategory } from './lib.js';

describe('toCents', () => {
  it('parses plain and formatted amounts', () => {
    expect(toCents('12')).toBe(1200);
    expect(toCents('12.5')).toBe(1250);
    expect(toCents('₱1,200.99')).toBe(120099);
    expect(toCents('0.1')).toBe(10);
  });
  it('rejects junk', () => {
    expect(toCents('')).toBeNaN();
    expect(toCents('abc')).toBeNaN();
    expect(toCents('1.2.3')).toBeNaN();
  });
});

describe('months', () => {
  it('shifts across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
  it('knows month lengths, including leap years', () => {
    expect(monthRange('2028-02')).toEqual(['2028-02-01', '2028-02-29']);
    expect(monthRange('2026-04')).toEqual(['2026-04-01', '2026-04-30']);
  });
});

describe('totalsByCategory', () => {
  it('sums, sorts, and maps unknown categories to Other', () => {
    const t = totalsByCategory([
      { category: 'groceries', amount_cents: 500 },
      { category: 'bills', amount_cents: 2000 },
      { category: 'groceries', amount_cents: 700 },
      { category: 'mystery', amount_cents: 100 },
    ]);
    expect(t.map((c) => [c.id, c.cents])).toEqual([
      ['bills', 2000],
      ['groceries', 1200],
      ['other', 100],
    ]);
  });
});

describe('formatMoney', () => {
  it('shows pesos with thousands separators', async () => {
    const { formatMoney } = await import('./lib.js');
    expect(formatMoney(123456)).toBe('₱1,234.56');
  });
});

describe('bills', async () => {
  const { billDueDate, billStatus } = await import('./lib.js');
  it('clamps due days to the end of short months', () => {
    expect(billDueDate('2027-02', 31)).toBe('2027-02-28');
    expect(billDueDate('2026-12', 15)).toBe('2026-12-15');
  });
  it('works out paid, overdue, today, soon and upcoming', () => {
    expect(billStatus(10, '2026-12', '2026-12-01', true).kind).toBe('paid');
    expect(billStatus(10, '2026-12', '2026-12-13', false)).toMatchObject({ kind: 'overdue', days: 3 });
    expect(billStatus(10, '2026-12', '2026-12-10', false).kind).toBe('today');
    expect(billStatus(10, '2026-12', '2026-12-07', false)).toMatchObject({ kind: 'soon', days: 3 });
    expect(billStatus(25, '2026-12', '2026-12-01', false)).toMatchObject({ kind: 'upcoming', days: 24 });
    // a past month left unpaid is overdue; a future month is upcoming
    expect(billStatus(5, '2026-11', '2026-12-01', false).kind).toBe('overdue');
    expect(billStatus(5, '2027-01', '2026-12-01', false).kind).toBe('upcoming');
  });
});

describe('calendar', async () => {
  const { calendarDays, compactMoney } = await import('./lib.js');
  it('builds Sunday-first weeks padded with neighbouring days', () => {
    const d = calendarDays('2026-12'); // Dec 1 2026 is a Tuesday
    expect(d.length).toBe(35);
    expect(d.slice(0, 3).map((c) => [c.day, c.inMonth])).toEqual([[29, false], [30, false], [1, true]]);
    expect(d.at(-1)).toMatchObject({ iso: '2027-01-02', inMonth: false });
    expect(calendarDays('2026-08').length).toBe(42); // Aug 2026 starts Saturday, needs 6 weeks
  });
  it('shortens amounts', () => {
    expect(compactMoney(85000)).toBe('₱850');
    expect(compactMoney(123456)).toBe('₱1.2k');
    expect(compactMoney(300000)).toBe('₱3k');
    expect(compactMoney(1550000)).toBe('₱16k');
    expect(compactMoney(130000000)).toBe('₱1.3M');
  });
});

describe('ordinal', async () => {
  const { ordinal } = await import('./lib.js');
  it('handles teens and twenties', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual(
      ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '31st']);
  });
});

describe('statistics helpers', async () => {
  const { monthsBack, monthlyTotals, niceCeil } = await import('./lib.js');
  it('lists months back across a year boundary', () => {
    expect(monthsBack('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
  it('totals by month and category, ignoring months outside the range', () => {
    const rows = monthlyTotals([
      { spent_on: '2026-11-03', category: 'groceries', amount_cents: 1000 },
      { spent_on: '2026-11-20', category: 'groceries', amount_cents: 500 },
      { spent_on: '2026-12-01', category: 'bills', amount_cents: 2000 },
      { spent_on: '2026-09-01', category: 'bills', amount_cents: 9999 },
    ], ['2026-11', '2026-12']);
    expect(rows).toEqual([
      { month: '2026-11', total: 1500, byCat: { groceries: 1500 } },
      { month: '2026-12', total: 2000, byCat: { bills: 2000 } },
    ]);
  });
  it('rounds axis maxima up to friendly numbers', () => {
    expect(niceCeil(1830000)).toBe(2000000);
    expect(niceCeil(2100000)).toBe(2500000);
    expect(niceCeil(4300000)).toBe(5000000);
    expect(niceCeil(5100000)).toBe(10000000);
  });
});
