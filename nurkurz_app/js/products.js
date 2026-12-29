// Produktwissen: Kategorien, gemerkte Produkte, Open Food Facts
import {S, update} from './store.js';
import {h} from './ui.js';
import {pic} from './pics.js';

export const CATS = {
  obst: ['Obst & Gemüse', 'apfel|äpfel|banane|birne|orange|zitrone|traube|beere|gurke|tomate|salat|paprika|kartoffel|zwiebel|möhre|karotte|avocado|gemüse|obst|pilze|champignon|knoblauch|zucchini|brokkoli|mango|kiwi'],
  kuehl: ['Kühlregal', 'milch|joghurt|käse|butter|quark|sahne|ei|eier|gouda|mozzarella|frischkäse|skyr|margarine|pudding|tofu|hafermilch|haferdrink|feta'],
  brot: ['Brot', 'brot|brötchen|toast|baguette|croissant|brezel|laugen|wrap|wraps|kuchen'],
  fleisch: ['Fleisch & Fisch', 'fleisch|hack|hackfleisch|wurst|schinken|salami|hähnchen|huhn|pute|rind|schwein|lachs|fisch|thunfisch|speck|steak'],
  tk: ['Tiefkühl', 'tiefkühl|tk|pizza|pommes|eis|fischstäbchen|spinat'],
  vorrat: ['Vorrat', 'nudeln|spaghetti|pasta|reis|mehl|zucker|salz|öl|essig|müsli|haferflocken|konserve|dose|bohnen|linsen|ketchup|senf|sauce|soße|marmelade|honig|gewürz|kaffee|tee|suppe'],
  drinks: ['Getränke', 'wasser|cola|limo|limonade|saft|bier|wein|sekt|energy|sprudel|schorle|eistee|getränk'],
  snacks: ['Süßes & Snacks', 'schoko|schokolade|chips|kekse|gummibärchen|bonbon|riegel|nüsse|flips|popcorn|kaugummi|süßigkeiten|salzstangen'],
  haushalt: ['Haushalt', 'klopapier|toilettenpapier|küchenrolle|spülmittel|waschmittel|shampoo|duschgel|zahnpasta|seife|müllbeutel|putzmittel|taschentücher|deo|windeln|batterien'],
  sonst: ['Sonstiges', ''],
};
const WORDS = Object.entries(CATS).flatMap(([k, c]) => c[1].split('|').filter(Boolean).map(w => [w, k])).sort((a, b) => b[0].length - a[0].length);
export function guessCat(name) {
  const words = name.toLowerCase().split(/[^a-zäöüß]+/).filter(Boolean);
  for (const [w, k] of WORDS) if (words.some(x => x === w || w.length > 3 && x.endsWith(w))) return k;
  for (const [w, k] of WORDS) if (w.length > 4 && words.some(x => x.startsWith(w))) return k;
  return null;
}
// Kategorien aus Open Food Facts. Ganze Einträge vergleichen: „plant-based-foods-and-beverages“ ist kein Getränk.
const T = (cat, tags) => [cat, new Set(tags.split(' ').map(t => 'en:' + t))];
const TAGS = [
  T('tk', 'frozen-foods frozen-desserts ice-creams-and-sorbets ice-creams'),
  T('kuehl', 'milks plant-based-milk-alternatives milk-substitutes cheeses yogurts fermented-milk-products dairy-desserts eggs butters margarines creams dairy-spreads tofu refrigerated-foods'),
  T('fleisch', 'meats meats-and-their-products prepared-meats sausages hams seafood fishes canned-fishes fishes-and-their-products meat-alternatives'),
  T('snacks', 'sweet-snacks salty-snacks chocolates confectioneries biscuits-and-cakes biscuits chips-and-fries crisps candies nuts bars'),
  T('drinks', 'beverages waters juices-and-nectars fruit-juices sodas alcoholic-beverages beers wines dehydrated-beverages'),
  T('brot', 'breads viennoiseries pastries sandwiches'),
  T('obst', 'fresh-foods fresh-fruits fresh-vegetables fresh-plant-based-foods'),
  T('vorrat', 'spreads pastas cereals-and-potatoes breakfast-cereals cereals-and-their-products sauces condiments canned-foods canned-plant-based-foods sweeteners sugars honeys coffees teas rices flours vegetable-fats vegetable-oils legumes legumes-and-their-products dried-products meals soups groceries pickles fruits-and-vegetables-based-foods cooking-helpers'),
];
const DRY = /^en:(coffees|teas|instant-coffees|ground-coffees|coffee-beans|cocoa-and-chocolate-powders)$/;
function tagCat(tags) { if (tags.some(t => DRY.test(t)) && !tags.includes('en:iced-teas')) return 'vorrat'; return TAGS.find(([, set]) => tags.some(t => set.has(t)))?.[0] || null; }

export const isMilk = n => /(^|[^a-zäöüß])(\S*[a-zäöüß])?milch($|[^a-zäöüß])/i.test(n) && !/butter|kokos|sonnen/i.test(n);
export function tile(item, size) {
  const t = h('.tile', {}, pic(isMilk(item.n || '') ? 'milch' : item.cat || 'sonst')); if (size) t.style.width = t.style.height = size + 'px';
  if (item.img) { const i = h('img', {alt: '', decoding: 'async', crossOrigin: 'anonymous', referrerPolicy: 'no-referrer'}); i.onload = () => t.replaceChildren(i); i.src = item.img; }
  return t;
}

// ---- Nachschlagen. Verschickt wird nur die Barcode-Nummer.
const API = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = 'code,product_name,product_name_de,generic_name_de,brands,quantity,product_quantity,product_quantity_unit,image_front_small_url,categories_tags';
const IMG = /^https:\/\/images\.open(food|beauty|products|petfood)facts\.(org|net)\//;
const clean = (v, n) => typeof v === 'string' ? v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, n) : '';

export function parseProduct(p) {
  const n = clean(p.product_name_de, 60) || clean(p.product_name, 60) || clean(p.generic_name_de, 60), brand = clean(p.brands, 80).split(',')[0].trim();
  if (!n && !brand) return null;
  const tags = Array.isArray(p.categories_tags) ? p.categories_tags : [], amt = +p.product_quantity, u = p.product_quantity_unit;
  const same = n && (brand.toLowerCase().startsWith(n.toLowerCase()) || n.toLowerCase().includes(brand.toLowerCase())), size = clean(p.quantity, 24).replace(/(\d)\s*(kg|gr(?:am(?:m|s)?)?|g|ml|cl|l)\b/gi, (_, d, x) => d + ' ' + x.toLowerCase().replace(/^gr.*/, 'g'));
  return {n: n || brand, brand: n && !same ? brand : '', size, img: IMG.test(p.image_front_small_url || '') ? p.image_front_small_url : '',
    cat: tagCat(tags) || guessCat(n) || null,
    amt: amt > 0 ? amt : null, unit: amt > 0 && (u === 'g' || u === 'ml') ? u : null};
}
// Ergebnis: {st: known | found | missing | offline | error | off | blocked, p}
export async function lookup(code, {fetcher = fetch, wait = 7000} = {}) {
  if (S.products[code]?.n) return {st: 'known', p: S.products[code]};
  if (!S.online) return {st: 'off'};
  if (navigator.onLine === false) return {st: 'offline'};
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait);
  try {
    const ask = () => fetcher(`${API}${code}.json?product_type=all&fields=${FIELDS}`, {signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    let r = await ask(); if (r.status >= 500) { await new Promise(ok => setTimeout(ok, 700)); r = await ask(); } // kurz überlastet: ein zweiter Versuch
    if (r.status === 404) return {st: 'missing'};
    if (!r.ok) return {st: 'error'};
    const d = await r.json(), p = d?.product && parseProduct(d.product);
    return p ? {st: 'found', p} : {st: 'missing'};
  } catch { return {st: window.claude ? 'blocked' : navigator.onLine === false ? 'offline' : 'error'}; } finally { clearTimeout(timer); }
}

// Ohne Netz gescannt? Sobald es wieder da ist, werden Name und Bild nachgetragen.
const WEEK = 6048e5;
export async function fillMissing(options) {
  if (!S.online || navigator.onLine === false) return 0;
  const codes = new Set([...S.items.filter(i => i.code && !i.n).map(i => i.code), ...Object.values(S.products).filter(p => p.code && !p.n).map(p => p.code)]);
  let done = 0;
  for (const code of [...codes].filter(c => !(S.products[c]?.none > Date.now() - WEEK)).slice(0, 10)) {
    const {st, p} = await lookup(code, options);
    if (st === 'missing' && S.products[code]) update(() => { S.products[code].none = Date.now(); });
    if (st !== 'found') { if (st !== 'missing') break; continue; }
    const {n, brand, size, img, cat, amt, unit} = p, facts = {n, brand, size, img, amt, unit};
    update(() => {
      if (S.products[code] && !S.products[code].n) Object.assign(S.products[code], facts, {cat: S.products[code].cat || cat});
      S.items.filter(i => i.code === code && !i.n).forEach(i => Object.assign(i, facts, {cat: i.cat || cat}));
    });
    done++;
  }
  return done;
}
