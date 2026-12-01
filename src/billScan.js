// Pull the biller, amount due and due date out of OCR text from a bill photo.
// OCR text is messy (₱ read as "P" or "F", stray spaces, values on the next line),
// so every rule here is deliberately forgiving and returns null when unsure.

const BILLERS = [
  ['Meralco', /meralco|manila\s*electric/i],
  ['Maynilad', /maynilad/i],
  ['Manila Water', /manila\s*water/i],
  ['PLDT', /pldt|home\s*fiber/i],
  ['Globe', /globe\s*(telecom|at\s*home)?/i],
  ['Converge', /converge/i],
  ['Sky', /sky\s*(cable|fiber|direct)/i],
  ['Smart', /smart\s*(communications|bro)/i],
];

const AMOUNT_LABELS = [
  /total\s*amount\s*due/i,
  /amount\s*due/i,
  /total\s*due/i,
  /please\s*pay/i,
  /amount\s*payable/i,
  /total\s*current\s*(charges|bill)/i,
];

const DUE_LABELS = [/due\s*date/i, /pay\s*(on\s*or\s*)?before/i, /payment\s*due/i, /due\s*on/i, /\bdue\b/i];

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';

// A money value: 1,234.56 / 1 234.56 / 1234.56 (OCR sometimes swaps , and . or adds spaces).
const MONEY = /(\d{1,3}(?:[,\s]\d{3})+(?:[.,]\d{2})|\d+[.,]\d{2})(?!\d)/g;

function moneyToCents(s) {
  const digits = s.replace(/\s/g, '');
  const m = digits.match(/^(.*)[.,](\d{2})$/);
  if (!m) return null;
  const whole = m[1].replace(/[.,]/g, '');
  const cents = Number(whole) * 100 + Number(m[2]);
  return Number.isFinite(cents) && cents > 0 ? cents : null;
}

const moneyIn = (line) => [...(line || '').matchAll(MONEY)].map((m) => moneyToCents(m[1])).filter(Boolean);

const pad = (n) => String(n).padStart(2, '0');
const fullYear = (y) => (y < 100 ? 2000 + y : y);

function validDate(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return null;
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** First date found in a line of text, as YYYY-MM-DD. */
export function findDate(line) {
  if (!line) return null;
  let m;
  if ((m = line.match(new RegExp(`${MON}\\s*(\\d{1,2})(?!\\d),?\\s*(\\d{4}|\\d{2})(?!\\d)`, 'i'))))
    return validDate(fullYear(+m[3]), MONTHS[m[1].toLowerCase()], +m[2]);
  if ((m = line.match(new RegExp(`(?<!\\d)(\\d{1,2})[\\s-]*${MON}[\\s,-]*(\\d{4}|\\d{2})(?!\\d)`, 'i'))))
    return validDate(fullYear(+m[3]), MONTHS[m[2].toLowerCase()], +m[1]);
  if ((m = line.match(/(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/))) return validDate(+m[1], +m[2], +m[3]);
  if ((m = line.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) {
    const a = +m[1], b = +m[2], y = fullYear(+m[3]);
    // Philippine bills usually write MM/DD/YYYY; fall back to DD/MM when the first part can't be a month.
    return a > 12 ? validDate(y, b, a) : validDate(y, a, b);
  }
  return null;
}

/** Look on a labelled line, then the next two lines (values are often printed below the label). */
function nearLabel(lines, labels, pick) {
  for (const label of labels) {
    for (let i = 0; i < lines.length; i++) {
      const hit = lines[i].match(label);
      if (!hit) continue;
      const after = lines[i].slice(hit.index + hit[0].length);
      for (const candidate of [after, lines[i + 1], lines[i + 2]]) {
        const v = pick(candidate);
        if (v) return v;
      }
    }
  }
  return null;
}

export function parseBill(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const all = lines.join('\n');

  const biller = BILLERS.find(([, re]) => re.test(all))?.[0] || null;

  // The amount due: the last money value on or just after an "amount due" label
  // (the last one, because lines like "Total Amount Due 1,000.00 2,345.67" list several).
  const amountCents = nearLabel(lines, AMOUNT_LABELS, (l) => moneyIn(l).at(-1) || null);

  const dueDate = nearLabel(lines, DUE_LABELS, findDate);

  return { biller, amountCents, dueDate };
}
