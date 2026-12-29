// Budgetanzeige in Form eines echten EAN-13-Strichcodes, der sich füllt
import {h} from './ui.js';
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = L.map(c => [...c].reverse().map(b => 1 - b).join('')), R = L.map(c => [...c].map(b => 1 - b).join(''));
const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
export function eanBits(code) {
  const d = [...code].map(Number), p = PAR[d[0]];
  return '101' + d.slice(1, 7).map((x, i) => (p[i] === 'L' ? L : G)[x]).join('') + '01010' + d.slice(7).map(x => R[x]).join('') + '101';
}
const BITS = eanBits('2012345678900'), GUARD = i => i < 3 || i > 91 || i > 44 && i < 50;
function mask(w, ht) { // schmale Anzeigen nehmen nur einen Teil des Musters, sonst flimmern die Striche
  let n = Math.min(95, Math.floor(w / 1.9)); while (BITS[n - 1] === '0') n--;
  const px = Math.max(1, devicePixelRatio || 1), snap = v => Math.round(v * px) / px, m = w / n, long = i => n < 95 || GUARD(i); let d = '';
  for (let i = 0; i < n;) { let j = i; while (j < n && BITS[j] === BITS[i] && long(j) === long(i)) j++; if (BITS[i] === '1') { const x = snap(i * m); d += `M${x} 0H${snap(j * m)}V${long(i) ? ht : ht * .88}H${x}z`; } i = j; }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${ht}"><path d="${d}"/></svg>`)}")`;
}
export function meter() {
  const fill = h('i.fill'), past = h('i.past'), code = h('span.code', {}, fill, past), mark = h('i.mark'), el = h('span.meter', {'aria-hidden': 'true'}, code, mark);
  let w = '';
  const paint = () => { const cw = code.clientWidth, ch = code.clientHeight, key = cw + 'x' + ch; if (!cw || !ch || key === w) return; w = key; code.style.webkitMaskImage = code.style.maskImage = mask(cw, ch); };
  el.ro = new ResizeObserver(paint); el.ro.observe(code);
  el.set = used => { // 0…1 im Limit, über 1 = drüber
    const over = used > 1, lim = over ? 1 / used : 1;
    fill.style.transform = `scaleX(${over ? lim : Math.max(0, used)})`; past.style.left = lim * 100 + '%'; past.style.opacity = mark.style.opacity = over ? 1 : 0; mark.style.left = lim * 100 + '%';
    el.classList.toggle('is-over', over);
  };
  return el;
}
