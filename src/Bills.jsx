import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { BILL_PRESETS, billStatus, formatMoney, isoDate, ordinal, toCents } from './lib.js';
import ScanBill from './ScanBill.jsx';
import { celebrate } from './motion.js';

const STATUS_TEXT = {
  paid: () => 'Paid',
  overdue: (s) => `Overdue by ${s.days} ${s.days === 1 ? 'day' : 'days'}`,
  today: () => 'Due today',
  soon: (s) => (s.days === 1 ? 'Due tomorrow' : `Due in ${s.days} days`),
  upcoming: (s) => `Due in ${s.days} days`,
};

const shortDate = (iso) =>
  new Date(iso + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const emptyForm = { id: null, name: '', dueDay: '', amount: '' };

export default function Bills({ month, expenses, onPaid, say, onBillsChange }) {
  const today = isoDate();
  const [bills, setBills] = useState(null); // null = loading
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [paying, setPaying] = useState(null); // { id, amount, date }

  async function loadBills() {
    const { data, error } = await supabase.from('bills').select('id, name, due_day, amount_cents').order('due_day');
    if (error) {
      console.error('Supabase bills error', error);
      setBills([]);
      say(error.code === 'PGRST205' || error.code === '42P01'
        ? 'Bills need a database update: run supabase/schema.sql again in the Supabase SQL Editor.'
        : `Could not load bills (${error.code || error.message}).`, true);
      return;
    }
    setBills(data);
  }

  useEffect(() => { loadBills(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (bills) onBillsChange?.(bills); }, [bills]); // eslint-disable-line react-hooks/exhaustive-deps

  const paidFor = (billId) => expenses.filter((x) => x.bill_id === billId);

  const rows = (bills || [])
    .map((b) => {
      const paid = paidFor(b.id);
      return { ...b, paid, status: billStatus(b.due_day, month, today, paid.length > 0) };
    })
    .sort((a, b) => (a.status.kind === 'paid') - (b.status.kind === 'paid') || a.due_day - b.due_day);

  const unpaid = rows.filter((r) => r.status.kind !== 'paid');
  const unpaidTotal = unpaid.reduce((s, r) => s + (r.amount_cents || 0), 0);

  function startPay(b) {
    setPaying({
      id: b.id,
      amount: b.amount_cents ? String(b.amount_cents / 100) : '',
      date: month === today.slice(0, 7) ? today : b.status.due,
    });
  }

  async function savePayment(b, btn) {
    const cents = toCents(paying.amount);
    if (!(cents > 0)) return say(`Please type how much the ${b.name} bill was.`, true);
    const { error } = await supabase.from('expenses').insert({
      amount_cents: cents, category: 'bills', note: b.name, spent_on: paying.date || today, bill_id: b.id,
    });
    if (error) return say('Could not save the payment. Please try again.', true);
    setPaying(null);
    const allPaid = unpaid.length === 1 && unpaid[0].id === b.id;
    if (allPaid) celebrate(btn);
    say(allPaid ? `All bills paid for this month. Well done!` : `Marked ${b.name} as paid: ${formatMoney(cents)}.`);
    onPaid(paying.date.slice(0, 7));
  }

  async function saveBill(e) {
    e.preventDefault();
    const name = form.name.trim().slice(0, 40);
    const dueDay = parseInt(form.dueDay, 10);
    const cents = form.amount.trim() ? toCents(form.amount) : null;
    if (!name) return say('Please give the bill a name, like Meralco.', true);
    if (!(dueDay >= 1 && dueDay <= 31)) return say('The due day should be a number from 1 to 31.', true);
    if (cents !== null && !(cents > 0)) return say('The usual amount should be a number, or left empty.', true);
    const row = { name, due_day: dueDay, amount_cents: cents };
    const { error } = form.id
      ? await supabase.from('bills').update(row).eq('id', form.id)
      : await supabase.from('bills').insert(row);
    if (error) return say('Could not save the bill. Please try again.', true);
    say(form.id ? `Updated ${name}.` : `Added ${name}, due every ${ordinal(dueDay)}.`);
    setForm(emptyForm);
    loadBills();
  }

  async function deleteBill(b) {
    const { error } = await supabase.from('bills').delete().eq('id', b.id);
    if (error) return say('Could not remove the bill. Please try again.', true);
    say(`Removed ${b.name}. Past payments stay in your expenses.`);
    if (form.id === b.id) setForm(emptyForm);
    loadBills();
  }

  return (
    <section className="card" data-guide="bills">
      <div className="cardhead">
        <h2>Bills this month</h2>
        {bills?.length > 0 && (
          <button type="button" className="link" onClick={() => { setEditing(!editing); setForm(emptyForm); }}>
            {editing ? 'Done' : 'Edit bills'}
          </button>
        )}
      </div>

      {bills === null && <p className="muted">Loading…</p>}

      {bills?.length > 0 && (
        <>
          {unpaid.length > 0 ? (
            <p className="billsum">
              {unpaid.length} still to pay{unpaidTotal > 0 && <> · about <b>{formatMoney(unpaidTotal)}</b></>}
            </p>
          ) : (
            <p className="billsum done">All bills paid for this month.</p>
          )}
          <ul className="list">
            {rows.map((b) => (
              <li className={`item bill ${b.status.kind}`} key={b.id}>
                <div className="day"><b>{Number(b.status.due.slice(8))}</b><small>{shortDate(b.status.due).split(' ')[0]}</small></div>
                <div className="what">
                  <b>{b.name}</b>
                  <small className="status">
                    {b.status.kind === 'paid'
                      ? `Paid ${formatMoney(b.paid.reduce((s, x) => s + x.amount_cents, 0))} on ${shortDate(b.paid[0].spent_on)}`
                      : STATUS_TEXT[b.status.kind](b.status)}
                  </small>
                </div>
                {editing ? (
                  <span className="billedit">
                    <button type="button" className="small" onClick={() => setForm({ id: b.id, name: b.name, dueDay: String(b.due_day), amount: b.amount_cents ? String(b.amount_cents / 100) : '' })}>Edit</button>
                    <button type="button" className="small danger" onClick={() => deleteBill(b)}>Remove</button>
                  </span>
                ) : b.status.kind === 'paid' ? (
                  <span className="tick" aria-label="Paid">✓</span>
                ) : (
                  <button type="button" className="small payb" onClick={() => startPay(b)}>
                    Mark paid{b.amount_cents ? <span className="usual">{formatMoney(b.amount_cents)}</span> : null}
                  </button>
                )}
                {paying?.id === b.id && (
                  <div className="confirm payform">
                    <div className="amt sm"><span>₱</span><input aria-label="Amount paid" inputMode="decimal" autoFocus placeholder="0.00" value={paying.amount} onChange={(e) => setPaying({ ...paying, amount: e.target.value })} /></div>
                    <input type="date" aria-label="Date paid" value={paying.date} onChange={(e) => setPaying({ ...paying, date: e.target.value })} />
                    <button type="button" className="yes go" onClick={(e) => savePayment(b, e.currentTarget)}>Save payment</button>
                    <button type="button" onClick={() => setPaying(null)}>Cancel</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {(editing || bills?.length === 0) && (
        <form className="billform" onSubmit={saveBill}>
          {bills?.length === 0 && <p className="muted">Add the bills you pay every month and you'll see what's due and what's paid.</p>}
          <h3>{form.id ? `Edit ${form.name || 'bill'}` : 'Add a bill'}</h3>
          {!form.id && (
            <div className="presets">
              {BILL_PRESETS.filter((p) => !(bills || []).some((b) => b.name.toLowerCase() === p.toLowerCase())).map((p) => (
                <button type="button" key={p} className="chip" aria-pressed={form.name === p} onClick={() => setForm({ ...form, name: p })}>{p}</button>
              ))}
            </div>
          )}
          <div className="row3">
            <div><label htmlFor="billname">Name</label><input id="billname" maxLength={40} placeholder="e.g. Meralco" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label htmlFor="billday">Due every</label><input id="billday" inputMode="numeric" placeholder="Day, e.g. 15" value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></div>
            <div><label htmlFor="billamt">Usual amount</label><div className="amt sm"><span>₱</span><input id="billamt" inputMode="decimal" placeholder="Optional" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div></div>
          </div>
          <div className="formbtns">
            <button className="primary" type="submit">{form.id ? 'Save changes' : 'Add bill'}</button>
            {form.id && <button type="button" className="link" onClick={() => setForm(emptyForm)}>Cancel</button>}
          </div>
        </form>
      )}

      {bills !== null && (
        <ScanBill bills={bills} say={say} onSaved={(m) => { loadBills(); if (m) onPaid(m); }} />
      )}
    </section>
  );
}

