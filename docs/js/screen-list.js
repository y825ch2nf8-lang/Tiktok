// Liste: was man eigentlich nur holen wollte
import {S, subscribe, update, snapshot, restore} from './store.js';
import {$, h, icon, toast} from './ui.js';

export function mountList() {
  const add = n => { n = n.trim(); if (!n) return; update(() => { const old = S.list.find(l => l.n.toLowerCase() === n.toLowerCase()); if (old) old.done = false; else S.list.push({id: S.ln++, n, done: false}); }); };
  $('todo-form').onsubmit = e => { e.preventDefault(); add($('todo').value); $('todo').value = ''; $('todo').focus(); };
  $('todo-add').append(icon('plus'));
  subscribe(() => {
    const line = l => h('li' + (l.done ? '.done' : ''), {}, h('button.tick', {role: 'checkbox', 'aria-checked': String(l.done), onclick: () => update(() => { l.done = !l.done; })}, h('span.dot', {}, icon('check', 16)), h('span', {textContent: l.n})),
      h('button.round.quiet', {'aria-label': `${l.n} von der Liste nehmen`, onclick: () => { const old = snapshot(); update(() => { S.list = S.list.filter(x => x !== l); }); toast(`${l.n} entfernt`, () => restore(old)); }}, icon('x', 18)));
    const open = S.list.filter(l => !l.done), done = S.list.filter(l => l.done);
    $('todo-open').replaceChildren(...open.map(line)); $('todo-done').replaceChildren(...done.map(line)); $('todo-donehead').hidden = !done.length;
    $('todo-empty').hidden = S.list.length > 0; $('todo-lead').hidden = !S.list.length;
    $('todo-lead').textContent = !open.length ? 'Alles im Wagen. Jetzt ab zur Kasse.' : open.length === 1 ? 'Ein Ding. Mehr nicht.' : `${open.length} Sachen. Mehr nicht.`;
    // Vorschläge aus früheren Einkäufen
    const seen = new Map(); S.history.forEach(e => e.items.forEach(i => i.n && seen.set(i.n, (seen.get(i.n) || 0) + 1)));
    const tips = [...seen].filter(([n]) => !S.list.some(l => l.n.toLowerCase() === n.toLowerCase())).sort((a, b) => b[1] - a[1]).slice(0, 8);
    $('todo-tips').hidden = !tips.length; $('todo-tips').lastElementChild.replaceChildren(...tips.map(([n]) => h('button.chip', {textContent: n, onclick: () => add(n)})));
  });
}
