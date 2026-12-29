// Wiederverwendbare Oberflächen-Bausteine
import {icon} from './icons.js';
export {icon};
export const $ = id => document.getElementById(id);

// h('button.btn.primary', {onclick, 'aria-label': …}, Kinder…) – Texte landen nie als HTML in der Seite
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (tag === 'button') e.type = 'button';
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') || k in e && !k.includes('-') && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return e;
}
export const buzz = p => { try { navigator.vibrate?.(p); } catch { /* nicht unterstützt */ } };

// ---- Rollende Ziffern
let widths = null;
function digitWidths() {
  if (widths) return widths;
  const g = document.createElement('canvas').getContext('2d'); g.font = '800 100px Jakarta, system-ui';
  const w = [...'0123456789'].map(d => g.measureText(d).width / 100 - .045);
  if (document.fonts.check('800 20px Jakarta')) widths = w;
  return w;
}
export function ticker(host) {
  const live = h('span.sr'), box = h('span.ticker', {'aria-hidden': 'true'});
  host.append(live, box);
  let now = '', nodes = []; // von rechts gezählt, damit Cent-Stellen stehen bleiben
  const draw = text => {
    const w = digitWidths(), chars = [...text].reverse();
    nodes.splice(chars.length).forEach(n => n.el.remove());
    chars.forEach((c, i) => {
      const digit = c >= '0' && c <= '9', old = nodes[i];
      if (old && old.digit === digit) {
        if (digit) { old.el.style.setProperty('--w', w[c] + 'em'); old.col.style.setProperty('--n', c); } else if (old.el.textContent !== c) old.el.textContent = c;
        return;
      }
      const col = digit && h('b', {}, [...'0123456789'].map(x => h('u', {textContent: x})));
      const el = digit ? h('i', {}, h('span.d', {}, col)) : h('i', {textContent: c});
      if (digit) { el.style.setProperty('--w', w[c] + 'em'); col.style.setProperty('--n', c); }
      old ? old.el.replaceWith(el) : box.prepend(el);
      nodes[i] = {el, col, digit};
    });
  };
  document.fonts.ready.then(() => { widths = null; if (now) draw(now); });
  return text => { if (text === now) return; now = text; live.textContent = text; draw(text); };
}

// ---- Meldung oben, optional mit Rückgängig
let tm;
export function toast(text, undo) {
  const t = $('toast'); clearTimeout(tm);
  t.replaceChildren(h('span', {textContent: text}), undo ? h('button', {textContent: 'Rückgängig', onclick: () => { t.hidden = true; undo(); }}) : '');
  const layer = document.querySelector('dialog[open]:not(.bye)') || document.body; if (t.parentNode !== layer) layer.append(t);
  t.hidden = true; void t.offsetWidth; t.hidden = false;
  tm = setTimeout(() => { t.hidden = true; }, undo ? 5000 : 2600);
}

// ---- Blatt von unten
export function sheet(title, build, onclose) {
  const d = h('dialog.sheet', {'aria-label': title}), close = () => new Promise(done => {
    if (!d.open) return done();
    d.classList.add('bye'); setTimeout(() => { if (d.contains($('toast'))) document.body.append($('toast')); d.close(); d.remove(); onclose?.(); done(); }, 190);
  });
  const body = h('.stack');
  d.append(h('.sheet-in', {}, h('.sheet-top', {}, h('h2', {textContent: title}), h('button.round', {'aria-label': 'Schließen', onclick: close}, icon('x'))), body));
  body.append(...[build(close)].flat());
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  d.addEventListener('click', e => { if (e.target === d) close(); });
  document.body.append(d); d.showModal();
  if (!d.querySelector('[autofocus]')) { d.tabIndex = -1; d.focus(); d.style.outline = 'none'; }
  return close;
}

export function stepper({value, name, onchange, removable = false, big = false}) {
  const less = h('button', {onclick: () => onchange(-1)}), out = h('output'), more = h('button', {onclick: () => onchange(1)}, icon('plus', big ? 20 : 16));
  const el = h('.stepper' + (big ? '.big' : ''), {role: 'group'}, less, out, more);
  el.set = (v, n = name) => {
    out.textContent = v; less.replaceChildren(icon(v === 1 && removable ? 'trash' : 'minus', big ? 20 : 16));
    less.disabled = v === 1 && !removable; less.style.opacity = less.disabled ? .3 : '';
    el.setAttribute('aria-label', `Menge ${n}`); less.setAttribute('aria-label', v === 1 && removable ? `${n} entfernen` : `${n} weniger`); more.setAttribute('aria-label', `${n} mehr`);
  };
  el.set(value);
  return el;
}

// ---- Nach links wischen zum Löschen (nur Touch)
export function swipe(el, target, done) {
  let x0 = 0, y0 = 0, dx = 0, on = false;
  target.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { x0 = e.clientX; y0 = e.clientY; dx = 0; on = true; } });
  target.addEventListener('pointermove', e => {
    if (!on) return; const mx = e.clientX - x0, my = e.clientY - y0;
    if (!dx && Math.abs(my) > Math.abs(mx)) { if (Math.abs(my) > 8) on = false; return; }
    if (mx > -8 && !dx) return;
    dx = Math.min(0, mx); el.classList.add('swiping'); target.style.transform = `translateX(${dx}px)`;
  });
  const end = () => {
    if (!on) return; on = false;
    if (!dx) return;
    const gone = dx < -110; target.style.transition = 'transform .22s var(--ease)'; target.style.transform = gone ? 'translateX(-100%)' : '';
    setTimeout(() => { target.style.transition = ''; el.classList.remove('swiping'); if (gone) done(); }, 220);
  };
  target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end);
  target.addEventListener('click', e => { if (dx < -8) { e.stopPropagation(); e.preventDefault(); dx = 0; } }, true);
}
