// Camcorder-OSD: 5×7-Punktschrift (nach Lemo-Opuscar osd.js), erweitert um Umlaute, °, Wärmebild-Fadenkreuz
const G = {
  '0': '01110 10001 10011 10101 11001 10001 01110', '1': '00100 01100 00100 00100 00100 00100 01110',
  '2': '01110 10001 00001 00010 00100 01000 11111', '3': '11111 00010 00100 00010 00001 10001 01110',
  '4': '00010 00110 01010 10010 11111 00010 00010', '5': '11111 10000 11110 00001 00001 10001 01110',
  '6': '00110 01000 10000 11110 10001 10001 01110', '7': '11111 00001 00010 00100 01000 01000 01000',
  '8': '01110 10001 10001 01110 10001 10001 01110', '9': '01110 10001 10001 01111 00001 00010 01100',
  'A': '01110 10001 10001 11111 10001 10001 10001', 'B': '11110 10001 10001 11110 10001 10001 11110',
  'C': '01110 10001 10000 10000 10000 10001 01110', 'D': '11100 10010 10001 10001 10001 10010 11100',
  'E': '11111 10000 10000 11110 10000 10000 11111', 'F': '11111 10000 10000 11110 10000 10000 10000',
  'G': '01110 10001 10000 10111 10001 10001 01111', 'H': '10001 10001 10001 11111 10001 10001 10001',
  'I': '01110 00100 00100 00100 00100 00100 01110', 'J': '00111 00010 00010 00010 00010 10010 01100',
  'K': '10001 10010 10100 11000 10100 10010 10001', 'L': '10000 10000 10000 10000 10000 10000 11111',
  'M': '10001 11011 10101 10101 10001 10001 10001', 'N': '10001 10001 11001 10101 10011 10001 10001',
  'O': '01110 10001 10001 10001 10001 10001 01110', 'P': '11110 10001 10001 11110 10000 10000 10000',
  'Q': '01110 10001 10001 10001 10101 10010 01101', 'R': '11110 10001 10001 11110 10100 10010 10001',
  'S': '01111 10000 10000 01110 00001 00001 11110', 'T': '11111 00100 00100 00100 00100 00100 00100',
  'U': '10001 10001 10001 10001 10001 10001 01110', 'V': '10001 10001 10001 10001 10001 01010 00100',
  'W': '10001 10001 10001 10101 10101 10101 01010', 'X': '10001 10001 01010 00100 01010 10001 10001',
  'Y': '10001 10001 10001 01010 00100 00100 00100', 'Z': '11111 00001 00010 00100 01000 10000 11111',
  ':': '00000 01100 01100 00000 01100 01100 00000', '.': '00000 00000 00000 00000 00000 01100 01100',
  '-': '00000 00000 00000 11111 00000 00000 00000', '/': '00001 00010 00010 00100 01000 01000 10000',
  '×': '00000 10001 01010 00100 01010 10001 00000', ' ': '00000 00000 00000 00000 00000 00000 00000',
  '(': '00010 00100 01000 01000 01000 00100 00010', ')': '01000 00100 00010 00010 00010 00100 01000',
};

G['Ä']='01010 00000 01110 10001 11111 10001 10001'; G['Ö']='01010 00000 01110 10001 10001 10001 01110';
G['Ü']='01010 00000 10001 10001 10001 10001 01110'; G[',']='00000 00000 00000 00000 01100 00100 01000';
G['°']='01100 10010 10010 01100 00000 00000 00000'; G['+']='00000 00100 00100 11111 00100 00100 00000';
G['!']='00100 00100 00100 00100 00100 00000 00100'; G['?']='01110 10001 00001 00010 00100 00000 00100';
G['−']=G['-'];
const ROWS = {}; for (const k in G) ROWS[k] = G[k].split(' ');
export function text(x, str, px, py, s, col = '#f4f4ee', outline = true) {
  const draw = (ox, oy, c) => {
    x.fillStyle = c; let cx = px;
    for (const ch of str) {
      const g = ROWS[ch] || ROWS[' '];
      for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r][q] === '1') x.fillRect(cx + q * s + ox, py + r * s + oy, s, s);
      cx += 6 * s;
    }
  };
  if (outline) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) draw(ox * Math.max(1, s * .5), oy * Math.max(1, s * .5), 'rgba(0,0,0,.85)');
  draw(0, 0, col);
  return str.length * 6 * s;
}
export const width = (str, s) => str.length * 6 * s - s;

// OSD einer Handy-/Camcorder-Nachtaufnahme auf der 540×960-"Band"-Fläche.
// TikTok verdeckt oben ~11 % und unten ~22 %: REC/Akku sitzen bei ~13 %, Uhrzeit/Datum über 76 %.
export function drawOSD(cv, o) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height;
  x.clearRect(0, 0, W, H);
  if (o.hide) return;
  const s = 3, top = Math.round(H * .135);
  if (o.rec && !(o.recBlink && Math.floor(o.t * 2) % 2)) {
    x.fillStyle = 'rgba(0,0,0,.85)'; x.beginPath(); x.arc(46, top + 10, 10, 0, 7); x.fill();
    x.fillStyle = '#e8261c'; x.beginPath(); x.arc(46, top + 10, 8.5, 0, 7); x.fill();
  }
  if (o.rec) text(x, 'REC', 64, top, s);
  if (o.mode) text(x, o.mode, 64, top + 34, s, o.modeCol || '#f4f4ee');
  if (o.bat != null) {
    const bx = W - 150, by = top - 1;
    x.fillStyle = 'rgba(0,0,0,.85)'; x.fillRect(bx - 2, by - 2, 58, 26); x.fillRect(bx + 54, by + 5, 8, 12);
    x.fillStyle = '#f4f4ee'; x.fillRect(bx, by, 54, 22); x.fillRect(bx + 54, by + 7, 5, 8);
    x.fillStyle = '#111'; x.fillRect(bx + 3, by + 3, 48, 16);
    x.fillStyle = '#f4f4ee'; for (let k = 0; k < o.bat; k++) x.fillRect(bx + 5 + k * 16, by + 5, 12, 12);
  }
  if (o.clock) {
    const yb = Math.round(H * .735);
    text(x, o.clock, W - 70 - width(o.clock, s), yb, s);
    text(x, o.date, W - 70 - width(o.date, s), yb + 32, s);
  }
  // Wärmebild: Fadenkreuz mit Temperatur + Farbskala am Rand
  if (o.cross) {
    const { cx, cy, val } = o.cross, r = 26;
    x.strokeStyle = 'rgba(0,0,0,.8)'; x.lineWidth = 5;
    const cr = () => { x.beginPath(); x.moveTo(cx - r, cy); x.lineTo(cx - 8, cy); x.moveTo(cx + 8, cy); x.lineTo(cx + r, cy); x.moveTo(cx, cy - r); x.lineTo(cx, cy - 8); x.moveTo(cx, cy + 8); x.lineTo(cx, cy + r); x.stroke(); };
    cr(); x.strokeStyle = '#f4f4ee'; x.lineWidth = 2; cr();
    text(x, val, cx - width(val, 4) / 2, cy + r + 10, 4, o.crossCol || '#f4f4ee');
  }
  // Taste in der Kamera-App (Modus-Wechsel), wird beim Tippen gelb umrandet
  if (o.btn) {
    const bw = width(o.btn.label, 2) + 28, bx = 34, by = Math.round(H * .56);
    x.fillStyle = 'rgba(0,0,0,.72)'; x.fillRect(bx, by, bw, 30);
    x.strokeStyle = o.btn.on ? '#ffd23a' : 'rgba(244,244,238,.7)'; x.lineWidth = o.btn.on ? 3 : 2; x.strokeRect(bx + 1, by + 1, bw - 2, 28);
    text(x, o.btn.label, bx + 14, by + 8, 2, o.btn.on ? '#ffd23a' : '#f4f4ee');
  }
  if (o.scale) {
    const sx = W - 46, sy = Math.round(H * .3), sh = Math.round(H * .3);
    const g = x.createLinearGradient(0, sy, 0, sy + sh);
    [[0, '#fffbe0'], [.15, '#ffd23a'], [.32, '#fa720d'], [.5, '#d11f61'], [.68, '#6b058c'], [.85, '#140552'], [1, '#000004']].forEach(([p, c]) => g.addColorStop(p, c));
    x.fillStyle = 'rgba(0,0,0,.8)'; x.fillRect(sx - 2, sy - 2, 18, sh + 4); x.fillStyle = g; x.fillRect(sx, sy, 14, sh);
    text(x, '38°', sx - 34, sy - 26, 2); text(x, '-5°', sx - 34, sy + sh + 8, 2);
  }
}
