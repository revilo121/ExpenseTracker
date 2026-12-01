// Pull the biller, amount due and due date out of OCR text from a bill photo.
// OCR of real phone photos is messy: labels get garbled ("Please Pay" -> "a lease Pay"),
// the peso sign becomes "P", "p" or vanishes, commas turn into periods or spaces
// ("1.375.61", "3 039.59"), and values land on the line below their label.
// The scanner reads each photo more than once (different layout modes), and
// parseBill() combines those readings, preferring labelled values and falling back
// to careful guesses. It returns null for anything it can't find with confidence.

const BILLERS = [
  ['Meralco', /meralc|manila\s*electric|customer\s*account\s*number\s*\(?can/i], // "CAN" is Meralco's term
  ['Maynilad', /maynilad/i],
  ['Manila Water', /manila\s*water/i],
  ['PLDT', /pldt|home\s*fiber/i],
  ['Globe', /globe\s*(telecom|at\s*home)/i],
  ['Converge', /converge/i],
  ['Sky', /sky\s*(cable|fiber|direct)/i],
  ['Smart', /smart\s*(communications|bro)/i],
];
// Local water districts print their name in capitals: "BALIWAG WATER DISTRICT".
const WATER_DISTRICT = /\b([A-Z]{4,})\s+WATER\b/;

// Lines that mention amounts/dates we must NOT pick (late-payment totals, billing periods).
const AFTER = /after|penalty|late/i;
const PERIOD = /period|reading|billing\s*date|from/i;

const AMOUNT_LABELS = [
  /total\s*amount\s*du/i,
  /total\s+\S{2,7}\s+du/i, // "TOTAL MONT DUE"
  /amount\s*du/i,
  /total\s*du/i,
  /p?l?ease\s*pa[yv]/i, // "Please Pay", read as "lease Pay", "se Pay"
  /amount\s*payable/i,
];
const DUE_LABELS = [/due\s*dat/i, /pay\s*(on\s*or\s*)?before/i, /payment\s*due/i, /due\s*on/i];

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';

// Money: 1,234.56 / 1.234.56 / 1 234.56 / 1234.56 / 81,00. Thousands separators may be , . or a space.
const MONEY = /(?<![\d,.])(\d{1,3}(?:[,.\s]\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?![\d])/g;
// The same, but only when a peso marker comes first: ₱, P, p, PHP, Php.
const PESO_MONEY = /(?:₱|\bPHP|\bPhp|\b[Pp])\s?(\d{1,3}(?:[,.\s]\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?![\d])/g;

function moneyToCents(s) {
  const m = s.replace(/\s/g, '').match(/^(.*)[.,](\d{2})$/);
  if (!m) return null;
  const cents = Number(m[1].replace(/[.,]/g, '')) * 100 + Number(m[2]);
  return Number.isFinite(cents) && cents > 0 ? cents : null;
}

const valuesIn = (line, re = MONEY) => [...(line || '').matchAll(re)].map((m) => moneyToCents(m[1])).filter(Boolean);

const pad = (n) => String(n).padStart(2, '0');
const fullYear = (y) => (y < 100 ? 2000 + y : y);

function validDate(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return null;
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** First date found in a line of text, as YYYY-MM-DD. */
export function findDate(line) {
  return findDates(line)[0] || null;
}

/** Every date found in a line of text, as YYYY-MM-DD, in order. */
function findDates(line) {
  if (!line) return [];
  const out = [];
  const patterns = [
    [new RegExp(`${MON}\\s*(\\d{1,2})(?!\\d),?\\s*(\\d{4}|\\d{2})(?!\\d)`, 'gi'), (m) => validDate(fullYear(+m[3]), MONTHS[m[1].toLowerCase()], +m[2])],
    [new RegExp(`(?<!\\d)(\\d{1,2})[\\s-]*${MON}[\\s,-]*(\\d{4}|\\d{2})(?!\\d)`, 'gi'), (m) => validDate(fullYear(+m[3]), MONTHS[m[2].toLowerCase()], +m[1])],
    [/(?<!\d)(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/g, (m) => validDate(+m[1], +m[2], +m[3])],
    // Philippine bills usually write MM/DD/YYYY; fall back to DD/MM when the first part can't be a month.
    [/(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/g, (m) => (+m[1] > 12 ? validDate(fullYear(+m[3]), +m[2], +m[1]) : validDate(fullYear(+m[3]), +m[1], +m[2]))],
  ];
  for (const [re, toIso] of patterns) {
    for (const m of line.matchAll(re)) {
      const iso = toIso(m);
      if (iso) out.push({ iso, at: m.index });
    }
  }
  return out.sort((a, b) => a.at - b.at).map((d) => d.iso);
}

/**
 * Find a value near a label: after it on the same line, then the line before (a value printed
 * to the right of its label often comes out of OCR one line early), then up to two lines below.
 * Never crosses a `skip` line (late-payment / penalty sections hold the wrong numbers).
 */
function nearLabel(lines, labels, pick, skip) {
  for (const label of labels) {
    for (let i = 0; i < lines.length; i++) {
      const hit = lines[i].match(label);
      if (!hit || skip.test(lines[i])) continue;
      const candidates = [lines[i].slice(hit.index + hit[0].length)];
      if (i > 0 && !skip.test(lines[i - 1])) candidates.push(lines[i - 1]);
      for (const next of [lines[i + 1], lines[i + 2]]) {
        if (next === undefined || skip.test(next)) break;
        candidates.push(next);
      }
      for (const c of candidates) {
        const v = pick(c);
        if (v) return v;
      }
    }
  }
  return null;
}

// Undo common OCR spacing slips: "11 /24/2026" -> "11/24/2026", "1.375.6 1" -> "1.375.61",
// "1. 375.61" -> "1.375.61".
const tidy = (l) => l
  .replace(/(\d)\s*\/\s*(?=\d)/g, '$1/')
  .replace(/(\d[.,]\d)\s(\d)(?!\d)/g, '$1$2')
  .replace(/(\d[.,])\s+(?=\d{3}[.,]\d{2}(?!\d))/g, '$1')
  .trim();
const toLines = (text) => String(text || '').split(/\r?\n/).map(tidy).filter(Boolean);
const daysFrom = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);

/** Parse one OCR reading. Each value comes with how it was found: 'label' (trusted) or 'guess'. */
function parseReading(lines, today, floor) {
  const plausible = (iso) => iso && Math.abs(daysFrom(today, iso)) <= 120;

  let amount = null;
  let amountBy = null;
  const labelled = nearLabel(lines, AMOUNT_LABELS, (l) => valuesIn(l).at(-1) || null, AFTER);
  if (labelled) { amount = labelled; amountBy = 'label'; } else {
    // The smallest peso-marked amount that isn't a late-payment total (the amount after
    // the due date is always the larger one). A value whose label sits on the next line
    // ("PHP 1,460.11" / "TOTAL AMOUNT AFTER DUE DATE") counts as late too.
    const pesos = lines
      .filter((l, i) => !AFTER.test(l) && !AFTER.test(lines[i + 1] || ''))
      .flatMap((l) => valuesIn(l, PESO_MONEY));
    if (pesos.length) { amount = Math.min(...pesos); amountBy = 'guess'; }
  }

  let due = nearLabel(lines, DUE_LABELS, (l) => findDates(l).find(plausible) || null, AFTER);
  let dueBy = due ? 'label' : null;
  if (!due) {
    // The latest believable date outside billing-period/reading lines, and only if it's after
    // every period/reading date seen in any reading (a bill is always due after it was read).
    const dates = lines.filter((l) => !PERIOD.test(l) && !AFTER.test(l)).flatMap(findDates)
      .filter((d) => plausible(d) && d > floor).sort();
    if (dates.length) { due = dates.at(-1); dueBy = 'guess'; }
  }
  return { amount, amountBy, due, dueBy };
}

/** Most supported value: labelled findings count 2, guesses 1; ties go to `tieBreak`. */
function vote(entries, tieBreak) {
  const score = new Map();
  for (const [v, by] of entries) if (v) score.set(v, (score.get(v) || 0) + (by === 'label' ? 2 : 1));
  if (!score.size) return null;
  const best = Math.max(...score.values());
  return [...score].filter(([, n]) => n === best).map(([v]) => v).sort(tieBreak)[0];
}

/**
 * @param {string|string[]} texts  OCR text, or several readings of the same photo
 * @param {string} [today]         YYYY-MM-DD, used to ignore implausible dates
 */
export function parseBill(texts, today = new Date().toISOString().slice(0, 10)) {
  const readings = (Array.isArray(texts) ? texts : [texts]).map(toLines);
  const joined = readings.flat().join('\n');

  let biller = BILLERS.find(([, re]) => re.test(joined))?.[0] || null;
  if (!biller) {
    const w = joined.match(WATER_DISTRICT);
    if (w) biller = w[1][0] + w[1].slice(1).toLowerCase() + ' Water';
  }

  const floor = readings.flat().filter((l) => PERIOD.test(l)).flatMap(findDates).sort().at(-1) || '';
  const parsed = readings.map((lines) => parseReading(lines, today, floor));
  // Ties: the smaller amount (a late-payment total is always larger), the earlier date.
  const amountCents = vote(parsed.map((r) => [r.amount, r.amountBy]), (a, b) => a - b);
  const dueDate = vote(parsed.map((r) => [r.due, r.dueBy]), (a, b) => a.localeCompare(b));

  return { biller, amountCents, dueDate };
}
