import { useEffect, useRef, useState } from 'react';

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Animate a number from its previous value to `target` (ease-out). */
export function useCountUp(target, ms = 700) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reducedMotion()) { from.current = target; setValue(target); return; }
    const start = performance.now();
    const a = from.current;
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) ** 3;
      const v = Math.round(a + (target - a) * eased);
      setValue(v);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target, ms]);
  return value;
}

/** True one frame after mount, so CSS width transitions can grow from zero. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setM(true)); return () => cancelAnimationFrame(r); }, []);
  return m;
}

const CONFETTI = ['#3fae6b', '#3b7dd8', '#e0a526', '#d9577a', '#7b62d6', '#ef7d3c', '#2fb3b3'];

/** A short confetti burst from an element's position. */
export function celebrate(fromEl) {
  if (reducedMotion()) return;
  const r = fromEl?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  for (let i = 0; i < 36; i++) {
    const p = document.createElement('i');
    p.className = 'confetti';
    const angle = Math.random() * Math.PI * 2, dist = 80 + Math.random() * 140;
    p.style.cssText = `left:${x}px;top:${y}px;background:${CONFETTI[i % CONFETTI.length]};` +
      `--dx:${Math.cos(angle) * dist}px;--dy:${Math.sin(angle) * dist - 60}px;--rot:${Math.random() * 720 - 360}deg;` +
      `animation-delay:${Math.random() * 80}ms;${i % 3 ? '' : 'border-radius:50%;'}`;
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 1400);
  }
}
