import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase.js';
import {
  CATEGORIES, formatMoney, compactMoney, isoDate, monthName, monthRange, monthlyTotals, monthsBack, niceCeil, shortMonth,
} from './lib.js';
import { useMounted } from './motion.js';

const THIS_MONTH = isoDate().slice(0, 7);
const RANGE_KEY = 'expense-tracker-stats-range';

/** Supabase returns at most 1000 rows per request, so page through a long range. */
async function fetchRange(from, to) {
  const rows = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase
      .from('expenses').select('amount_cents, category, spent_on')
      .gte('spent_on', from).lte('spent_on', to)
      .order('spent_on').range(start, start + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
const changeText = (p) => (p === null ? '' : p === 0 ? 'same as' : `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}% vs`);

export default function Stats({ onBack, onOpenMonth }) {
  const [range, setRange] = useState(() => { try { return Number(localStorage.getItem(RANGE_KEY)) || 6; } catch { return 6; } });
  const [expenses, setExpenses] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(THIS_MONTH);
  const [hover, setHover] = useState(null);
  const mounted = useMounted();

  // Always load a year, so switching 6 <-> 12 months is instant.
  useEffect(() => {
    const months = monthsBack(THIS_MONTH, 12);
    fetchRange(monthRange(months[0])[0], monthRange(THIS_MONTH)[1])
      .then(setExpenses)
      .catch((e) => { console.error('Supabase stats error', e); setError('Could not load your statistics. Check your connection and try again.'); setExpenses([]); });
  }, []);

  useEffect(() => { try { localStorage.setItem(RANGE_KEY, String(range)); } catch { /* private mode */ } }, [range]);

  const months = useMemo(() => monthsBack(THIS_MONTH, range), [range]);
  const rows = useMemo(() => (expenses ? monthlyTotals(expenses, months) : []), [expenses, months]);

  // Average over months that have any spending (empty months before she started don't drag it down).
  const active = rows.filter((r) => r.total > 0);
  const avg = active.length ? Math.round(active.reduce((s, r) => s + r.total, 0) / active.length) : 0;
  const cur = rows.at(-1);
  const prev = rows.at(-2);
  const biggest = active.reduce((a, r) => (!a || r.total > a.total ? r : a), null);
  const yMax = niceCeil(Math.max(avg, ...rows.map((r) => r.total)));
  const ticks = [0, 0.5, 1].map((k) => k * yMax);
  const cats = CATEGORIES.filter((c) => rows.some((r) => r.byCat[c.id]));
  const sel = rows.find((r) => r.month === selected) || cur;
  const many = range > 6;

  const catRows = cats.map((c) => {
    const vals = active.map((r) => r.byCat[c.id] || 0);
    const cAvg = vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : 0;
    const now = cur?.byCat[c.id] || 0;
    return { ...c, avg: cAvg, now, change: pct(now, cAvg) };
  }).sort((a, b) => b.avg - a.avg);

  return (
    <>
      <header className="band top stats-top">
        <div className="wrap">
          <div className="statsnav">
            <button type="button" className="pill backpill" onClick={onBack}>‹ Back</button>
            <div className="seg" role="group" aria-label="Time range">
              {[6, 12].map((n) => (
                <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>{n} months</button>
              ))}
            </div>
          </div>
          <h1 className="title">Your spending</h1>
          <p className="sub">{monthName(months[0])} to {monthName(THIS_MONTH)}</p>
        </div>
      </header>

      <main className="band">
        <div className="wrap stats">
          {error && <p className="msg err">{error}</p>}
          {expenses === null ? <p className="muted">Loading your statistics…</p> : (
            <>
              <div className="tiles">
                <div className="tile">
                  <span className="tl">Average per month</span>
                  <b>{formatMoney(avg)}</b>
                  <small>{active.length ? `over ${active.length} ${active.length === 1 ? 'month' : 'months'} with spending` : 'No spending yet'}</small>
                </div>
                <div className="tile">
                  <span className="tl">This month so far</span>
                  <b>{formatMoney(cur?.total || 0)}</b>
                  <small>{prev?.total ? `${changeText(pct(cur.total, prev.total))} ${shortMonth(prev.month)} (${formatMoney(prev.total)})` : 'Nothing last month to compare'}</small>
                </div>
                <div className="tile wide">
                  <span className="tl">Biggest month</span>
                  <b>{biggest ? formatMoney(biggest.total) : '—'}</b>
                  <small>{biggest ? monthName(biggest.month) : 'No spending yet'}</small>
                </div>
              </div>

              <section className="card">
                <h2>Spending per month</h2>
                {active.length === 0 ? (
                  <div className="empty"><b>No spending to show yet</b>Your months will appear here as you add expenses.</div>
                ) : (
                  <>
                    <div className="legend dark">
                      {cats.map((c) => <span key={c.id}><i style={{ background: c.color }} />{c.name}</span>)}
                      {avg > 0 && <span className="avgkey"><i />Average {formatMoney(avg)}</span>}
                    </div>
                    <div className={`mchart${many ? ' many' : ''}`}>
                      <div className="yax" aria-hidden="true">
                        {ticks.slice().reverse().map((t) => <span key={t}>{compactMoney(t)}</span>)}
                      </div>
                      <div className="plot">
                        {ticks.map((t) => <i key={t} className="grid-l" style={{ bottom: `${(t / yMax) * 100}%` }} />)}
                        {avg > 0 && (
                          <div className="avgline" style={{ bottom: `${(avg / yMax) * 100}%` }} />
                        )}
                        <div className="cols">
                          {rows.map((r, i) => {
                            const label = `${monthName(r.month)}: ${formatMoney(r.total)}`;
                            const isSel = r.month === sel?.month;
                            const showVal = !many || isSel || r.month === THIS_MONTH;
                            return (
                              <button
                                type="button" key={r.month}
                                className={`col${isSel ? ' sel' : ''}${r.month === THIS_MONTH ? ' now' : ''}`}
                                aria-label={label} aria-pressed={isSel}
                                onClick={() => setSelected(r.month)}
                                onMouseEnter={() => setHover(r.month)} onMouseLeave={() => setHover(null)}
                                onFocus={() => setHover(r.month)} onBlur={() => setHover(null)}
                              >
                                <span className="stack" style={{ height: mounted ? `${(r.total / yMax) * 100}%` : 0, transitionDelay: `${i * 40}ms` }}>
                                  {showVal && r.total > 0 && <span className="cval">{compactMoney(r.total)}</span>}
                                  {CATEGORIES.filter((c) => r.byCat[c.id]).map((c) => (
                                    <span key={c.id} className="seg-s" style={{ flexGrow: r.byCat[c.id], background: c.color }} />
                                  ))}
                                </span>
                                {hover === r.month && r.total > 0 && (
                                  <span className={`tip${i > rows.length / 2 ? ' left' : ''}`} role="tooltip">
                                    <b>{monthName(r.month)}</b>
                                    <span className="tiprow total"><span>Total</span><span>{formatMoney(r.total)}</span></span>
                                    {CATEGORIES.filter((c) => r.byCat[c.id]).sort((a, b) => r.byCat[b.id] - r.byCat[a.id]).slice(0, 4).map((c) => (
                                      <span key={c.id} className="tiprow"><span><i style={{ background: c.color }} />{c.name}</span><span>{formatMoney(r.byCat[c.id])}</span></span>
                                    ))}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="xax" aria-hidden="true">
                        {rows.map((r) => <span key={r.month} className={r.month === sel?.month ? 'on' : ''}>{shortMonth(r.month)}</span>)}
                      </div>
                    </div>
                    <p className="note">Tap a month to see what it went to.</p>
                  </>
                )}
              </section>

              {sel && sel.total > 0 && (
                <section className="card" key={sel.month}>
                  <div className="cardhead">
                    <h2>{monthName(sel.month)}</h2>
                    <button type="button" className="link" onClick={() => onOpenMonth(sel.month)}>Open this month ›</button>
                  </div>
                  <p className="calsum">
                    {formatMoney(sel.total)}
                    {avg > 0 && <> · {sel.total >= avg ? `${formatMoney(sel.total - avg)} above` : `${formatMoney(avg - sel.total)} below`} your average</>}
                  </p>
                  <div className="brk">
                    {CATEGORIES.filter((c) => sel.byCat[c.id]).sort((a, b) => sel.byCat[b.id] - sel.byCat[a.id]).map((c, _, arr) => (
                      <div className="brow" key={c.id}>
                        <span className="n"><i className="sw-i" style={{ background: c.color }} />{c.name}</span>
                        <div className="track"><span style={{ width: `${(sel.byCat[c.id] / sel.byCat[arr[0].id]) * 100}%`, background: c.color }} /></div>
                        <span className="v">{formatMoney(sel.byCat[c.id])}<span className="p">{Math.round((sel.byCat[c.id] / sel.total) * 100)}%</span></span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {catRows.length > 0 && (
                <section className="card">
                  <h2>By category</h2>
                  <p className="calsum">Your monthly average for each category, and how this month compares so far.</p>
                  <div className="scroll">
                    <table className="cattable">
                      <thead><tr><th>Category</th><th>Avg / month</th><th>This month</th><th>Change</th></tr></thead>
                      <tbody>
                        {catRows.map((c) => (
                          <tr key={c.id}>
                            <td><i className="sw-i" style={{ background: c.color }} />{c.name}</td>
                            <td>{formatMoney(c.avg)}</td>
                            <td>{formatMoney(c.now)}</td>
                            <td className={c.change > 0 ? 'up' : c.change < 0 ? 'down' : ''}>{c.change === null ? '—' : c.change === 0 ? 'Same' : `${c.change > 0 ? '▲' : '▼'} ${Math.abs(c.change)}%`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
