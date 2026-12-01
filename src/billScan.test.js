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

// Excerpts of real OCR output from phone photos of actual bills (personal details removed).
describe('parseBill on real phone photos', () => {
  it('Baliwag Water District: amount printed beside its label, late-payment total below', () => {
    const page = `BALIWAG WATER Disticy
      Reading Date: 2q;6-11-13
      Bill Period: 10/13/2026 - 1!/17 "2026
      Franchise Tax(2%) aE ne La
      Septage/Environmental Fee 81.00
      te PHP 1.375.6 1
      TOTAL MONT DUE 11/24/2026
      TTT PENALTY HOR LAREFAYMENT 6.40
      es — PHP 1,460.11`;
    const sparse = `BALIWAG WATER DisTg,c
      10/13/2026
      11/17 "2026
      81.00
      PHP
      TOTAL AMOUNT DUE
      11 /24/2026
      DUE DATE
      LATE PAYMENT
      16.40
      PHP 1,460.11
      TOTAL AMOUNT AFTER DUE DATE`;
    expect(parseBill([page, sparse], '2026-12-01')).toEqual({ biller: 'Baliwag Water', amountCents: 137561, dueDate: '2026-11-24' });
  });

  it('Meralco: garbled "Please Pay", peso sign read as p, space for a comma', () => {
    const page = `No 2115, Voice
      tere  Addroas; Nt prc MERALC ;
      Customer Account Number (CAN) Due Date
      0123456789 03 Dec 2026
      a lease Pay
      1 lease Fa
      3,039.59`;
    const sparse = `MERALCO
      Due Dat
      03 Dec 2026
      se Pay
      p3 039.59`;
    expect(parseBill([page, sparse], '2026-12-01')).toEqual({ biller: 'Meralco', amountCents: 303959, dueDate: '2026-12-03' });
    expect(parseBill(sparse, '2026-12-01')).toEqual({ biller: 'Meralco', amountCents: 303959, dueDate: '2026-12-03' });
  });

  it('browser readings: stray space after a thousands separator, no Meralco logo text', () => {
    const water = `BALIWAG WATER Distp;c
      Reading Date: 2026-11-13
      PHP 1. 375.61
      Hi Ad ott Ee ¢ PHP 1,460.11
      TOTAL AMOUNT AFTER DUE ATE | a`;
    expect(parseBill(water, '2026-12-01').amountCents).toBe(137561);
    const meralco = `Customer Account Number (CAN) Due Date
      0123456789 03 Dec 2026
      se Pay
      p3,039.59`;
    expect(parseBill(meralco, '2026-12-01')).toEqual({ biller: 'Meralco', amountCents: 303959, dueDate: '2026-12-03' });
  });

  it('ignores implausible dates like a misread year', () => {
    expect(parseBill('Bill Period 10/13/2028\nDue on 11/24/2026', '2026-12-01').dueDate).toBe('2026-11-24');
  });
});
