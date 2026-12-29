// Produktwissen: Kategorien, gemerkte Produkte, Open Food Facts
import {S} from './store.js';
import {h, icon} from './ui.js';

export const CATS = {
  obst: ['Obst & Gemüse', 135, 'apfel|äpfel|banane|birne|orange|zitrone|traube|beere|gurke|tomate|salat|paprika|kartoffel|zwiebel|möhre|karotte|avocado|gemüse|obst|pilze|champignon|knoblauch|zucchini|brokkoli|mango|kiwi'],
  kuehl: ['Kühlregal', 240, 'milch|joghurt|käse|butter|quark|sahne|ei|eier|gouda|mozzarella|frischkäse|skyr|margarine|pudding|tofu|hafermilch|haferdrink|feta'],
  brot: ['Brot', 65, 'brot|brötchen|toast|baguette|croissant|brezel|laugen|wrap|wraps|kuchen'],
  fleisch: ['Fleisch & Fisch', 20, 'fleisch|hack|hackfleisch|wurst|schinken|salami|hähnchen|huhn|pute|rind|schwein|lachs|fisch|thunfisch|speck|steak'],
  tk: ['Tiefkühl', 215, 'tiefkühl|tk|pizza|pommes|eis|fischstäbchen|spinat'],
  vorrat: ['Vorrat', 85, 'nudeln|spaghetti|pasta|reis|mehl|zucker|salz|öl|essig|müsli|haferflocken|konserve|dose|bohnen|linsen|ketchup|senf|sauce|soße|marmelade|honig|gewürz|kaffee|tee|suppe'],
  drinks: ['Getränke', 195, 'wasser|cola|limo|limonade|saft|bier|wein|sekt|energy|sprudel|schorle|eistee|getränk'],
  snacks: ['Süßes & Snacks', 340, 'schoko|schokolade|chips|kekse|gummibärchen|bonbon|riegel|nüsse|flips|popcorn|kaugummi|süßigkeiten|salzstangen'],
  haushalt: ['Haushalt', 290, 'klopapier|toilettenpapier|küchenrolle|spülmittel|waschmittel|shampoo|duschgel|zahnpasta|seife|müllbeutel|putzmittel|taschentücher|deo|windeln|batterien'],
  sonst: ['Sonstiges', 90, ''],
};
const WORDS = Object.entries(CATS).flatMap(([k, c]) => c[2].split('|').filter(Boolean).map(w => [w, k])).sort((a, b) => b[0].length - a[0].length);
export function guessCat(name) {
  const words = name.toLowerCase().split(/[^a-zäöüß]+/).filter(Boolean);
  for (const [w, k] of WORDS) if (words.some(x => x === w || w.length > 3 && x.endsWith(w))) return k;
  for (const [w, k] of WORDS) if (w.length > 4 && words.some(x => x.startsWith(w))) return k;
  return null;
}
// Kategorien aus Open Food Facts (vom Besonderen zum Allgemeinen)
const TAGS = [[/frozen/, 'tk'], [/plant-based-milk|dairies|cheeses|yogurt|eggs|butters|creams$/, 'kuehl'], [/beverages|waters|juices|sodas|beers|wines/, 'drinks'], [/snacks|chocolates|confectioneries|biscuits|chips|candies/, 'snacks'], [/breads|pastries/, 'brot'], [/meats|fishes|seafood|sausages|hams/, 'fleisch'], [/fresh-(fruits|vegetables)|^en:(fruits|vegetables)$/, 'obst'], [/cereals|pastas|groceries|sauces|canned|spreads|condiments|coffees|teas|rices|flours|oils|legumes/, 'vorrat']];

export function tile(item, size) {
  const c = CATS[item.cat || 'sonst'], t = h('.tile' + (item.cat && item.cat !== 'sonst' ? '' : '.plain'));
  t.style.setProperty('--h', c[1]); if (size) t.style.width = t.style.height = size + 'px';
  t.append(icon(item.cat || 'sonst', 22));
  if (item.img) { const i = h('img', {alt: '', decoding: 'async', referrerPolicy: 'no-referrer'}); i.onload = () => t.replaceChildren(i); i.src = item.img; }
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
  return {n: n || brand, brand: n ? brand : '', size: clean(p.quantity, 24), img: IMG.test(p.image_front_small_url || '') ? p.image_front_small_url : '',
    cat: TAGS.find(([r]) => tags.some(t => r.test(t)))?.[1] || guessCat(n) || null,
    amt: amt > 0 ? amt : null, unit: amt > 0 && (u === 'g' || u === 'ml') ? u : null};
}
// Ergebnis: {st: known | found | missing | offline | error | off | blocked, p}
export async function lookup(code, {fetcher = fetch, wait = 7000} = {}) {
  if (S.products[code]) return {st: 'known', p: S.products[code]};
  if (!S.online) return {st: 'off'};
  if (navigator.onLine === false) return {st: 'offline'};
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait);
  try {
    const r = await fetcher(`${API}${code}.json?product_type=all&fields=${FIELDS}`, {signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
    if (r.status === 404) return {st: 'missing'};
    if (!r.ok) return {st: 'error'};
    const d = await r.json(), p = d?.product && parseProduct(d.product);
    return p ? {st: 'found', p} : {st: 'missing'};
  } catch { return {st: window.claude?.use ? 'blocked' : navigator.onLine === false ? 'offline' : 'error'}; } finally { clearTimeout(timer); }
}
