import { describe, expect, it } from 'vitest';
import { findDate, parseBill } from './billScan.js';

describe('findDate', () => {
  it('reads the common bill date styles', () => {
    expect(findDate('Dec 15, 2026')).toBe('2026-12-15');
    expect(findDate('DECEMBER 5 2026')).toBe('2026-12-05');
    expect(findDate('15 Dec 2026')).toBe('2026-12-15');
    expect(findDate('15-DEC-26')).toBe('2026-12-15');
    expect(findDate('12/15/2026')).toBe('2026-12-15');
    expect(findDate('25/12/2026')).toBe('2026-12-25');
    expect(findDate('2026-12-15')).toBe('2026-12-15');
    expect(findDate('Feb 30, 2027')).toBeNull();
    expect(findDate('no date here')).toBeNull();
  });
});

describe('parseBill', () => {
  it('reads a Meralco-style bill', () => {
    const text = `MERALCO
      Manila Electric Company
      Account No. 1234567890
      Billing Period Nov 05 - Dec 04, 2026
      Previous Balance P 3,980.10
      Total Current Charges 4,512.75
      Total Amount Due
      P 4,512.75
      Due Date Dec 15, 2026`;
    expect(parseBill(text)).toEqual({ biller: 'Meralco', amountCents: 451275, dueDate: '2026-12-15' });
  });

  it('reads a water bill with the date below its label', () => {
    const text = `MAYNILAD WATER SERVICES
      Please Pay   PHP 648.50
      Pay on or before
      12/20/2026`;
    expect(parseBill(text)).toEqual({ biller: 'Maynilad', amountCents: 64850, dueDate: '2026-12-20' });
  });

  it('copes with OCR noise: spaces in numbers, comma decimals', () => {
    const text = `PLDT Home Fiber
      AMOUNT DUE F1 699,00
      DUE DATE: 18-DEC-2026`;
    expect(parseBill(text)).toEqual({ biller: 'PLDT', amountCents: 169900, dueDate: '2026-12-18' });
  });

  it('returns nulls when it cannot tell', () => {
    expect(parseBill('a blurry photo of a cat')).toEqual({ biller: null, amountCents: null, dueDate: null });
  });
});
