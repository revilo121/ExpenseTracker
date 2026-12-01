import { useEffect, useMemo } from 'react';
import { billDueDate, calendarDays, compactMoney, formatMoney, isoDate } from './lib.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Spending level 0-4 for shading, on a square-root scale so small days still show. */
const level = (cents, max) => (cents <= 0 || max <= 0 ? 0 : Math.max(1, Math.ceil(Math.sqrt(cents / max) * 4)));

export default function Calendar({ month, expenses, bills, selected, onSelect, onClose }) {
  const today = isoDate();
  const days = useMemo(() => calendarDays(month), [month]);

  const { byDay, max } = useMemo(() => {
    const byDay = {};
    for (const x of expenses) byDay[x.spent_on] = (byDay[x.spent_on] || 0) + x.amount_cents;
    return { byDay, max: Math.max(0, ...Object.values(byDay)) };
  }, [expenses]);

  const dueByDay = useMemo(() => {
    const out = {};
    for (const b of bills) {
      const iso = billDueDate(month, b.due_day);
      const paid = expenses.some((x) => x.bill_id === b.id);
      (out[iso] ||= []).push({ name: b.name, paid });
    }
    return out;
  }, [bills, expenses, month]);

  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onClose]);

  const biggest = max > 0 ? Object.keys(byDay).find((d) => byDay[d] === max) : null;
  const spendDays = Object.keys(byDay).length;

  return (
    <section className="card calpanel" role="dialog" aria-modal="false" aria-labelledby="cal-title">
      <div className="cardhead">
        <h2 id="cal-title">{new Date(month + '-01T12:00').toLocaleDateString(undefined, { month: 'long' })} calendar</h2>
        <span className="calhead-r">
          {selected && <button type="button" className="link" onClick={() => onSelect(null)}>Show all days</button>}
          <button type="button" className="calx" aria-label="Close calendar" onClick={onClose}>✕</button>
        </span>
      </div>
      <p className="calsum">
        {spendDays
          ? <>Spent on {spendDays} {spendDays === 1 ? 'day' : 'days'}. Biggest day: <b>{new Date(biggest + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</b>, {formatMoney(max)}.</>
          : 'Days you spend on will fill in here. Tap a day to see its expenses.'}
      </p>
      <div className="cal" role="grid" aria-label="Spending by day">
        {WEEKDAYS.map((w) => <div key={w} className="calwd" role="columnheader">{w}</div>)}
        {days.map((d, i) => {
          const cents = d.inMonth ? byDay[d.iso] || 0 : 0;
          const due = d.inMonth ? dueByDay[d.iso] : null;
          const lvl = level(cents, max);
          const label = [
            new Date(d.iso + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
            cents ? `spent ${formatMoney(cents)}` : 'nothing spent',
            ...(due || []).map((b) => `${b.name} ${b.paid ? 'paid' : 'due'}`),
          ].join(', ');
          if (!d.inMonth) return <div key={d.iso} className="calday out" aria-hidden="true"><span className="num">{d.day}</span></div>;
          return (
            <button
              type="button"
              key={d.iso}
              className={`calday l${lvl}${d.iso === today ? ' today' : ''}${selected === d.iso ? ' sel' : ''}`}
              style={{ animationDelay: `${Math.min(i, 41) * 12}ms` }}
              aria-label={label}
              aria-pressed={selected === d.iso}
              onClick={() => onSelect(selected === d.iso ? null : d.iso)}
            >
              <span className="num">{d.day}</span>
              {cents > 0 && <span className="amt">{compactMoney(cents)}</span>}
              {due && (
                <span className="dues">
                  {due.map((b) => <i key={b.name} className={b.paid ? 'paid' : d.iso < today ? 'late' : ''} title={`${b.name} ${b.paid ? 'paid' : 'due'}`} />)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="callegend">
        <span className="scale">Less {[1, 2, 3, 4].map((l) => <i key={l} className={`sw l${l}`} />)} More</span>
        {bills.length > 0 && (
          <span className="keys">
            <span><i className="dot" /> Bill due</span>
            <span><i className="dot paid" /> Bill paid</span>
          </span>
        )}
      </div>
    </section>
  );
}
