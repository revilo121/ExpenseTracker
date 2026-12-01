import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

const STEPS = [
  { title: 'Welcome!', text: 'This app keeps track of what you spend each month, and reminds you when bills are due. This short guide shows you around. It takes about a minute.' },
  { target: 'total', title: 'Your month at a glance', text: 'This big number is how much you have spent this month. The coloured bar shows what the money went to, one colour per category.' },
  { target: 'add', title: 'Adding an expense', text: 'Type how much it cost, tap what it was for, then press Save expense. The date is today unless you change it. A note like "SM Supermarket" is optional.' },
  { target: 'bills', title: 'Your monthly bills', text: 'Add the bills you pay every month, like Meralco, Water or PLDT, and the day they are due. You will see which are due soon or overdue. When you pay one, tap Mark paid. You can also tap Scan a bill and take a photo: the app reads the amount and due date for you.' },
  { target: 'caltab', title: 'The calendar', text: 'Press the Calendar button on the side to see your month day by day. Darker green means a bigger spending day, and small dots are bills due. Tap a day to see its expenses, and press ✕ to close it.' },
  { target: 'breakdown', title: 'Where the money went', text: 'Every category you spent on, from biggest to smallest, with its share of the month.' },
  { target: 'list', title: 'Every expense', text: 'Everything you added this month, newest first. Made a mistake? Tap the ✕ next to it to delete it.' },
  { target: 'months', title: 'Past months', text: 'Use the arrows to look back at earlier months. Your expenses are saved, so you can check them anytime, on your phone or computer.' },
  { target: 'statstab', title: 'Statistics', text: 'Press the Statistics button to see a chart of your spending month by month, your average, and how this month compares.' },
  { target: 'budget', title: 'A monthly budget (optional)', text: 'Open Monthly budget and type how much you want to spend each month. The top will show how much is left, and warn you if you go over.' },
  { title: 'You are all set!', text: 'You can open this guide again anytime with the Guide button at the top.' },
];

export default function Guide({ onClose }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const measure = useCallback(() => {
    const el = step.target && document.querySelector(`[data-guide="${step.target}"]`);
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    setRect({ top: r.top - 8, left: r.left - 8, width: r.width + 16, height: r.height + 16 });
  }, [step]);

  // Open any closed <details> the step points at, scroll it into view, then measure.
  useLayoutEffect(() => {
    const el = step.target && document.querySelector(`[data-guide="${step.target}"]`);
    if (el?.tagName === 'DETAILS') el.open = true;
    if (el) {
      const r = el.getBoundingClientRect();
      // keep room at the bottom for the guide card
      const room = innerHeight - 260;
      if (r.top < 70 || r.bottom > room) {
        window.scrollTo({ top: scrollY + r.top - Math.max(70, (room - r.height) / 2), behavior: 'smooth' });
      }
    }
    measure();
    const t = setTimeout(measure, 450);
    return () => clearTimeout(t);
  }, [step, measure]);

  useEffect(() => {
    addEventListener('scroll', measure, { passive: true });
    addEventListener('resize', measure);
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && !last) setI(i + 1);
      if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
    };
    addEventListener('keydown', key);
    return () => { removeEventListener('scroll', measure); removeEventListener('resize', measure); removeEventListener('keydown', key); };
  }, [measure, i, last, onClose]);

  return (
    <div className="guide" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      {rect ? <div className="spot" style={rect} /> : <div className="dim" />}
      <div className="guidecard" key={i}>
        <div className="gsteps" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
          {STEPS.map((_, n) => <span key={n} className={n === i ? 'on' : n < i ? 'done' : ''} />)}
        </div>
        <h2 id="guide-title">{step.title}</h2>
        <p>{step.text}</p>
        <div className="gbtns">
          {!last && <button type="button" className="link" onClick={onClose}>Skip guide</button>}
          <span className="gap" />
          {i > 0 && <button type="button" className="small" onClick={() => setI(i - 1)}>Back</button>}
          <button type="button" className="small go" autoFocus onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? 'Start using it' : i === 0 ? 'Show me around' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
