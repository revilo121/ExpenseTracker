import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';
import { parseBill } from './billScan.js';
import { formatMoney, isoDate, ordinal, toCents } from './lib.js';

const WATER = ['maynilad', 'manila water'];

/** Find the bill in her list that a scanned biller belongs to (Maynilad → "Water", etc.). */
function matchBill(bills, name) {
  const n = (name || '').trim().toLowerCase();
  if (!n) return null;
  return (
    bills.find((b) => b.name.toLowerCase() === n) ||
    bills.find((b) => b.name.toLowerCase().includes(n) || n.includes(b.name.toLowerCase())) ||
    (WATER.includes(n) ? bills.find((b) => b.name.toLowerCase().includes('water')) : null) ||
    null
  );
}

/** Resize the photo so its long side is 3200px. Tested on real Meralco and water bills: phone
 * photos read far more accurately enlarged to this size than at 2000px or the original ~2000px.
 * (Greyscale/contrast tweaks made reading worse, so the colours stay.) */
async function prepare(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = 3200 / Math.max(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export default function ScanBill({ bills, say, onSaved }) {
  const input = useRef(null);
  const [stage, setStage] = useState('idle'); // idle | reading | review
  const [progress, setProgress] = useState(0);
  const [photo, setPhoto] = useState(null);
  const [raw, setRaw] = useState('');
  const [form, setForm] = useState({ name: '', amount: '', due: '' });
  const [found, setFound] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => () => photo && URL.revokeObjectURL(photo), [photo]);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhoto(URL.createObjectURL(file));
    setStage('reading');
    setProgress(0);
    let worker;
    try {
      const [{ createWorker }, canvas] = await Promise.all([import('tesseract.js'), prepare(file)]);
      // Read the photo twice: once as a normal page, once hunting for scattered text.
      // Each mode catches things the other misses on real bills; parseBill combines them.
      let pass = 0;
      worker = await createWorker('eng', 1, {
        logger: (m) => { if (m.status === 'recognizing text') setProgress(Math.round((pass + m.progress) * 50)); },
      });
      const texts = [];
      for (const psm of ['3', '11']) {
        await worker.setParameters({ tessedit_pageseg_mode: psm });
        texts.push((await worker.recognize(canvas)).data.text);
        pass += 1;
      }
      const r = parseBill(texts);
      const match = matchBill(bills, r.biller);
      setRaw(texts[0].trim());
      setFound(r);
      setForm({
        name: match?.name || r.biller || '',
        amount: r.amountCents ? (r.amountCents / 100).toFixed(2) : '',
        due: r.dueDate || '',
      });
      setStage('review');
    } catch (err) {
      console.error('Bill scan failed', err);
      say('Could not read the photo. Check your internet connection (the reader downloads once) and try again.', true);
      setStage('idle');
    } finally {
      worker?.terminate();
    }
  }

  function close() {
    setStage('idle');
    setPhoto(null);
  }

  async function save(markPaid) {
    const name = form.name.trim().slice(0, 40);
    const cents = form.amount.trim() ? toCents(form.amount) : null;
    if (!name) return say('Please type who the bill is from, like Meralco.', true);
    if (!form.due) return say('Please pick the due date.', true);
    if (cents !== null && !(cents > 0)) return say('The amount should be a number.', true);
    if (markPaid && !cents) return say('Please type the amount you paid.', true);
    setBusy(true);
    const dueDay = Number(form.due.slice(8));
    const match = matchBill(bills, name);
    let billId = match?.id;
    const row = { name: match?.name || name, due_day: dueDay, ...(cents ? { amount_cents: cents } : {}) };
    const res = match
      ? await supabase.from('bills').update(row).eq('id', match.id)
      : await supabase.from('bills').insert(row).select('id').single();
    if (res.error) { setBusy(false); return say('Could not save the bill. Please try again.', true); }
    if (!match) billId = res.data.id;
    let paidMonth = null;
    if (markPaid) {
      const today = isoDate();
      const { error } = await supabase.from('expenses').insert({
        amount_cents: cents, category: 'bills', note: row.name, spent_on: today, bill_id: billId,
      });
      if (error) { setBusy(false); return say('The bill was saved, but the payment was not. Use Mark paid to try again.', true); }
      paidMonth = today.slice(0, 7);
    }
    setBusy(false);
    say(markPaid
      ? `Saved ${row.name} and marked it paid: ${formatMoney(cents)}.`
      : `${match ? 'Updated' : 'Added'} ${row.name}, due every month on the ${ordinal(dueDay)}.`);
    close();
    onSaved(paidMonth);
  }

  const match = matchBill(bills, form.name);
  const missed = ['biller', 'amountCents', 'dueDate'].filter((k) => !found[k]).length;

  return (
    <>
      {/* No "capture" attribute on purpose: phones then ask whether to take a photo or pick one
          from the photo library (iPhone: Photo Library / Take Photo / Choose File). */}
      <input ref={input} type="file" accept="image/*" hidden onChange={onFile} />
      {stage === 'idle' && (
        <button type="button" className="scanb" onClick={() => input.current?.click()}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><circle cx="12" cy="12.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
          <span><b>Scan a bill</b><small>Take a photo or choose one from your photos. We'll fill in the amount and due date.</small></span>
        </button>
      )}

      {stage === 'reading' && (
        <div className="scanbox" role="status">
          {photo && <img src={photo} alt="" className="scanthumb reading" />}
          <div className="scanread">
            <b>Reading the bill…</b>
            <div className="scanprog"><span style={{ width: `${Math.max(4, progress)}%` }} /></div>
            <small>{progress < 5 ? 'Getting the reader ready. The first time takes a little longer.' : `${progress}%`}</small>
          </div>
        </div>
      )}

      {stage === 'review' && (
        <div className="scanbox review">
          <div className="scanhead">
            {photo && <img src={photo} alt="Your bill photo" className="scanthumb" />}
            <div>
              <h3>Check what we read</h3>
              <p className="muted">
                {missed === 0 ? 'Everything was found. Please check the numbers match your bill.'
                  : missed === 3 ? "We couldn't read much. Type the details below, or try a clearer photo."
                  : 'Some details were not found. Please fill in the empty boxes.'}
              </p>
            </div>
          </div>
          <label htmlFor="scanname">From</label>
          <input id="scanname" maxLength={40} placeholder="e.g. Meralco" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          {form.name.trim() && <small className="scanmatch">{match ? `Matches your ${match.name} bill` : 'Will be added as a new bill'}</small>}
          <div className="row2">
            <div>
              <label htmlFor="scanamt">Amount due</label>
              <div className="amt sm"><span>₱</span><input id="scanamt" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
            </div>
            <div>
              <label htmlFor="scandue">Due date</label>
              <input id="scandue" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
            </div>
          </div>
          <div className="scanbtns">
            <button type="button" className="primary" disabled={busy} onClick={() => save(true)}>Save and mark paid</button>
            <button type="button" className="small" disabled={busy} onClick={() => save(false)}>Just save the bill</button>
            <button type="button" className="link" onClick={close}>Cancel</button>
          </div>
          <p className="note">Saving sets this bill's due day{form.amount ? ' and usual amount' : ''} for every month.</p>
          {raw && (
            <details className="scanraw">
              <summary>What the scan read</summary>
              <pre>{raw}</pre>
            </details>
          )}
          <button type="button" className="link" onClick={() => input.current?.click()}>Try another photo</button>
        </div>
      )}
    </>
  );
}
