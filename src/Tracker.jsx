import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase.js';
import Bills from './Bills.jsx';
import Guide from './Guide.jsx';
import Calendar from './Calendar.jsx';
import Stats from './Stats.jsx';
import { useCountUp, useMounted } from './motion.js';
import {
  CATEGORIES, billStatus, categoryOf, formatMoney, isoDate, monthName, monthRange, shiftMonth, toCents, totalsByCategory,
} from './lib.js';

const THIS_MONTH = isoDate().slice(0, 7);
const GUIDE_KEY = 'expense-tracker-guide-seen';
const guideSeen = () => { try { return localStorage.getItem(GUIDE_KEY) === '1'; } catch { return true; } };

export default function Tracker({ user }) {
  const [month, setMonth] = useState(THIS_MONTH);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [budget, setBudget] = useState(0);
  const [budgetText, setBudgetText] = useState('');
  const [msg, setMsg] = useState({ text: '', err: false });
  const [confirmId, setConfirmId] = useState(null);
  const [guideOpen, setGuideOpen] = useState(!guideSeen());
  const [dir, setDir] = useState('');
  const [bills, setBills] = useState([]);
  const [day, setDay] = useState(null);
  const [calOpen, setCalOpen] = useState(false);
  const [view, setView] = useState(() => (location.hash === '#stats' ? 'stats' : 'month'));

  // Statistics live at #stats so the phone's back button returns to the month.
  useEffect(() => {
    const onHash = () => setView(location.hash === '#stats' ? 'stats' : 'month');
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => { scrollTo(0, 0); }, [view]);
  const openStats = () => { setCalOpen(false); location.hash = 'stats'; };
  const closeStats = () => { if (location.hash === '#stats') history.back(); else setView('month'); };
  const [msgKey, setMsgKey] = useState(0);
  const mounted = useMounted();

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('groceries');
  const [date, setDate] = useState(isoDate());
  const [note, setNote] = useState('');
  const amountRef = useRef(null);

  const say = (text, err = false) => { setMsg({ text, err }); setMsgKey((k) => k + 1); };

  const load = useCallback(async (m) => {
    setLoading(true);
    const [from, to] = monthRange(m);
    const { data, error } = await supabase
      .from('expenses')
      .select('id, amount_cents, category, note, spent_on, created_at, bill_id')
      .gte('spent_on', from)
      .lte('spent_on', to)
      .order('spent_on', { ascending: false })
      .order('created_at', { ascending: false });
    setLoading(false);
    if (error) {
      console.error('Supabase load error', error);
      const missing = error.code === 'PGRST205' || error.code === '42P01';
      return say(missing
        ? 'The database tables are missing. Run supabase/schema.sql in the Supabase SQL Editor.'
        : `Could not load expenses (${error.code || error.message}). Check your connection and try again.`, true);
    }
    setExpenses(data);
  }, []);

  useEffect(() => { load(month); }, [month, load]);

  useEffect(() => {
    supabase.from('settings').select('budget_cents').maybeSingle().then(({ data }) => {
      const c = data?.budget_cents || 0;
      setBudget(c);
      setBudgetText(c ? String(c / 100) : '');
    });
  }, []);

  // Save the budget a moment after typing stops.
  const budgetTimer = useRef(null);
  function onBudget(text) {
    setBudgetText(text);
    const c = text.trim() ? Math.max(0, toCents(text) || 0) : 0;
    setBudget(c);
    clearTimeout(budgetTimer.current);
    budgetTimer.current = setTimeout(async () => {
      const { error } = await supabase.from('settings').upsert({ user_id: user.id, budget_cents: c });
      if (error) say('Could not save the budget.', true);
    }, 800);
  }

  async function addExpense(e) {
    e.preventDefault();
    const cents = toCents(amount);
    if (!(cents > 0)) {
      say('Please type how much it cost.', true);
      amountRef.current?.focus();
      return;
    }
    const row = { amount_cents: cents, category, note: note.trim().slice(0, 80), spent_on: date || isoDate() };
    const { error } = await supabase.from('expenses').insert(row);
    if (error) return say('Could not save. Please try again.', true);
    say(`Saved ${formatMoney(cents)} for ${categoryOf(category).name}.`);
    setAmount('');
    setNote('');
    const m = row.spent_on.slice(0, 7);
    if (m !== month) setMonth(m);
    else load(month);
    amountRef.current?.focus();
  }

  async function remove(id) {
    setConfirmId(null);
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) return say('Could not delete. Please try again.', true);
    setExpenses((xs) => xs.filter((x) => x.id !== id));
  }

  const goTo = (m) => { setConfirmId(null); setDay(null); setDir(m > month ? 'next' : 'prev'); setMonth(m); };
  const closeGuide = () => { setGuideOpen(false); try { localStorage.setItem(GUIDE_KEY, '1'); } catch { /* private mode */ } };

  const total = useMemo(() => expenses.reduce((s, x) => s + x.amount_cents, 0), [expenses]);
  const byCat = useMemo(() => totalsByCategory(expenses), [expenses]);
  const shownTotal = useCountUp(total);
  const shownList = day ? expenses.filter((x) => x.spent_on === day) : expenses;
  const scale = Math.max(total, budget) || 1;
  const left = budget - total;

  // Bills needing attention this month (overdue, due today or within 5 days), for the header reminder.
  const urgent = month !== THIS_MONTH ? [] : bills
    .map((b) => ({ name: b.name, s: billStatus(b.due_day, month, isoDate(), expenses.some((x) => x.bill_id === b.id)) }))
    .filter((b) => ['overdue', 'today', 'soon'].includes(b.s.kind))
    .sort((a, b) => a.s.due.localeCompare(b.s.due));
  const urgentText = (b) => b.s.kind === 'overdue' ? `${b.name} is overdue`
    : b.s.kind === 'today' ? `${b.name} is due today`
    : `${b.name} due ${b.s.days === 1 ? 'tomorrow' : `in ${b.s.days} days`}`;

  if (view === 'stats') {
    return <Stats onBack={closeStats} onOpenMonth={(m) => { goTo(m); closeStats(); }} />;
  }

  return (
    <>
      <header className="band top">
        <div className="wrap">
          <div className="nav" data-guide="months">
            <button className="arrow prevb" aria-label="Previous month" onClick={() => goTo(shiftMonth(month, -1))}>‹</button>
            <h1 className="title"><span key={month} className={`slide ${dir}`}>{monthName(month)}</span></h1>
            {month !== THIS_MONTH && <button className="pill backb" onClick={() => goTo(THIS_MONTH)}>Back to this month</button>}
            <button className="pill guideb" aria-label="Open the guide" onClick={() => setGuideOpen(true)}>?<span className="gl"> Guide</span></button>
            <button className="arrow nextb" aria-label="Next month" onClick={() => goTo(shiftMonth(month, 1))}>›</button>
          </div>
          <div data-guide="total">
          <div className="sum">
            <div>
              <div className="big">{formatMoney(shownTotal)}</div>
              <div className="sub">
                {loading ? 'Loading…' : expenses.length
                  ? `spent on ${expenses.length} ${expenses.length === 1 ? 'thing' : 'things'}`
                  : month === THIS_MONTH ? 'nothing yet this month' : 'nothing recorded'}
              </div>
            </div>
            {budget > 0 && (
              <div className={'left' + (left < 0 ? ' over' : '')}>
                <b>{left >= 0 ? formatMoney(left) : `${formatMoney(-left)} over`}</b>
                {left >= 0 ? 'left of ' : 'budget of '}{formatMoney(budget)}
              </div>
            )}
          </div>
          <div className="bar" aria-hidden="true">
            {byCat.map((c) => <span key={c.id} style={{ width: mounted ? `${(c.cents / scale) * 100}%` : 0, background: c.color }} />)}
            {budget > 0 && total > 0 && <i className="mark" style={{ left: `calc(${(budget / scale) * 100}% - 1.5px)` }} />}
          </div>
          <div className="legend">
            {byCat.map((c) => <span key={c.id}><i style={{ background: c.color }} />{c.name}</span>)}
          </div>
          </div>
          {urgent.length > 0 && (
            <button type="button" className={`duechip${urgent[0].s.kind === 'overdue' ? ' late' : ''}`}
              onClick={() => document.querySelector('[data-guide="bills"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.5L4.5 16h15L18 12.5V9a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/></svg>
              <span>{urgentText(urgent[0])}{urgent.length > 1 && ` · ${urgent.length - 1} more`}</span>
              <span aria-hidden="true">›</span>
            </button>
          )}
        </div>
      </header>

      <main className="band">
        <div className="wrap grid">
          <section className="card formcard">
            <h2>Add an expense</h2>
            <form onSubmit={addExpense} noValidate data-guide="add">
              <label htmlFor="amount">How much?</label>
              <div className="amt">
                <span>₱</span>
                <input id="amount" ref={amountRef} inputMode="decimal" autoComplete="off" placeholder="0.00"
                  value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <label>What was it for?</label>
              <div className="cats">
                {CATEGORIES.map((c) => (
                  <button type="button" key={c.id} className="cat" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                    <i style={{ background: c.color }} />{c.name}
                  </button>
                ))}
              </div>
              <div className="row2">
                <div>
                  <label htmlFor="date">Date</label>
                  <input type="date" id="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="note">Note (optional)</label>
                  <input id="note" maxLength={80} placeholder="e.g. Puregold" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              </div>
              <button className="primary" type="submit">Save expense</button>
              <div key={msgKey} className={'msg' + (msg.err ? ' err' : msg.text ? ' ok' : '')} role="status">{msg.text}</div>
            </form>
            <details data-guide="budget">
              <summary className="budgetb">
                <span>{budget > 0 ? <>Monthly budget: <b>{formatMoney(budget)}</b></> : "Set a monthly budget"}</span>
                <span className="chev" aria-hidden="true">▾</span>
              </summary>
              <label htmlFor="budget">Budget for every month</label>
              <div className="amt">
                <span>₱</span>
                <input id="budget" inputMode="decimal" placeholder="e.g. 20000" value={budgetText} onChange={(e) => onBudget(e.target.value)} />
              </div>
              <p className="note">Leave empty for no budget. The white line on the bar shows where it ends.</p>
            </details>
          </section>

          <div className="stack">
            <Bills month={month} expenses={expenses} say={say}
              onPaid={(m) => { if (m !== month) setMonth(m); else load(month); }} onBillsChange={setBills} />

            <section className="card" data-guide="breakdown">
              <h2>Where the money went</h2>
              <div className="brk">
                {byCat.length ? byCat.map((c) => (
                  <div className="brow" key={c.id}>
                    <span className="n">{c.name}</span>
                    <div className="track"><span style={{ width: mounted ? `${(c.cents / byCat[0].cents) * 100}%` : 0, background: c.color }} /></div>
                    <span className="v">{formatMoney(c.cents)}<span className="p">{Math.round((c.cents / total) * 100)}%</span></span>
                  </div>
                )) : (
                  <div className="empty"><b>Nothing spent yet</b>Each category will show up here as you add expenses.</div>
                )}
              </div>
            </section>

            <section className="card" data-guide="list">
              <div className="cardhead">
                <h2>{day ? new Date(day + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Every expense'}</h2>
                {day && <button type="button" className="link" onClick={() => setDay(null)}>Show all</button>}
              </div>
              {day && <p className="calsum">{shownList.length ? `${formatMoney(shownList.reduce((s, x) => s + x.amount_cents, 0))} on ${shownList.length} ${shownList.length === 1 ? 'thing' : 'things'}` : 'Nothing spent on this day.'}</p>}
              <ul className="list">
                {shownList.length ? shownList.map((x) => {
                  const c = categoryOf(x.category);
                  const d = new Date(x.spent_on + 'T12:00');
                  return (
                    <li className="item" key={x.id}>
                      <div className="day"><b>{d.getDate()}</b><small>{d.toLocaleDateString(undefined, { weekday: 'short' })}</small></div>
                      <div className="what"><b>{x.note || c.name}</b><small><i style={{ background: c.color }} />{c.name}</small></div>
                      <span className="money">{formatMoney(x.amount_cents)}</span>
                      <button className="del" aria-label="Delete" onClick={() => setConfirmId(x.id)}>✕</button>
                      {confirmId === x.id && (
                        <div className="confirm">
                          Delete {formatMoney(x.amount_cents)} for {x.note || c.name}?
                          <button className="yes" onClick={() => remove(x.id)}>Delete</button>
                          <button onClick={() => setConfirmId(null)}>Keep it</button>
                        </div>
                      )}
                    </li>
                  );
                }) : (
                  <li className="empty">{day ? <><b>Nothing on this day</b>Tap another day, or Show all.</> : <><b>No expenses in {monthName(month)}</b>Add the first one with the form.</>}</li>
                )}
              </ul>
            </section>
          </div>
        </div>
        <div className="wrap foot">
          <span>Signed in as {user.email}</span>
          <button className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </main>
      {calOpen ? (
        <Calendar month={month} expenses={expenses} bills={bills} selected={day} onClose={() => setCalOpen(false)}
          onSelect={(d) => { setDay(d); setConfirmId(null); if (d) setTimeout(() => document.querySelector('[data-guide="list"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }} />
      ) : null}
      <div className="sidetabs">
        <button type="button" className="caltab statstab" data-guide="statstab" onClick={openStats} aria-label="Open statistics">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 20V11M10 20V5M15 20v-7M20 20V8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>
          <span>Statistics</span>
        </button>
        {!calOpen && (
          <button type="button" className="caltab" data-guide="caltab" onClick={() => setCalOpen(true)} aria-label="Open calendar">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><circle cx="8.5" cy="14.5" r="1.3" fill="currentColor"/><circle cx="12" cy="14.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="14.5" r="1.3" fill="currentColor"/></svg>
            <span>Calendar</span>
          </button>
        )}
      </div>
      {guideOpen && <Guide onClose={closeGuide} />}
    </>
  );
}
