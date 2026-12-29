// Barcode-Scanner. Bilder werden nur auf dem Gerät ausgewertet, nie gespeichert oder verschickt.
import {h, icon, buzz} from './ui.js';
import {play} from './sound.js';
import {normalizeCode} from './money.js';

// ---- Erkennung: eingebauter Detektor (Android Chrome), sonst ZXing als WebAssembly (iPhone, Rest)
const base = new URL('../vendor/', import.meta.url).href;
let zx;
export function loadZxing() {
  return zx ??= new Promise((ok, no) => {
    const s = h('script', {src: base + 'zxing-reader.js'}); s.onload = ok; s.onerror = () => no(new Error('zxing')); document.head.append(s);
  }).then(async () => {
    await ZXingWASM.prepareZXingModule({overrides: {locateFile: f => base + f}, fireImmediately: true});
    return img => ZXingWASM.readBarcodes(img, {formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 2});
  }).catch(e => { zx = null; throw e; });
}
async function nativeDetector() {
  try {
    const have = await window.BarcodeDetector.getSupportedFormats(), want = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(f => have.includes(f));
    return want.includes('ean_13') ? new window.BarcodeDetector({formats: want}) : null;
  } catch { return null; }
}
const pick = list => { for (const r of list) { const c = r.isValid === false ? null : normalizeCode(r.text ?? r.rawValue, r.format); if (c) return c; } return null; };

export async function decodePhoto(file) {
  const read = await loadZxing(), bmp = await createImageBitmap(file), c = document.createElement('canvas'), g = c.getContext('2d', {willReadFrequently: true});
  try {
    for (const max of [1600, 900, 2800]) {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      const code = pick(await read(g.getImageData(0, 0, c.width, c.height))); if (code) return code;
      if (k === 1) break;
    }
    return null;
  } finally { bmp.close(); }
}

const ua = navigator.userAgent, IOS = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
const INAPP = /BytedanceWebview|musical_ly|TikTok|trill|Instagram|FBAN|FBAV|Snapchat/i.test(ua);
const trouble = e => {
  if (INAPP) return ['Hier im App-Browser geht die Kamera nicht', `Öffne „Nur kurz“ in ${IOS ? 'Safari' : 'Chrome'}: oben auf die drei Punkte tippen und „Im Browser öffnen“ wählen.`];
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || e === 'none') return ['Dieser Browser gibt keine Kamera frei', 'Mach ein Foto vom Barcode oder tipp die Nummer ein.'];
  if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return ['Die Kamera ist nicht erlaubt', window.claude ? 'In dieser Vorschau ist die Kamera nicht freigegeben. Mach ein Foto vom Barcode oder tipp die Nummer ein.' : IOS ? 'Tipp in Safari links in der Adressleiste auf das Menü, dann „Website-Einstellungen“, und erlaube die Kamera.' : 'Tipp links in der Adressleiste auf das Symbol und erlaube die Kamera.'];
  if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return ['Keine Kamera gefunden', 'Mach ein Foto vom Barcode oder tipp die Nummer ein.'];
  if (e.name === 'NotReadableError' || e.name === 'AbortError') return ['Die Kamera ist gerade belegt', 'Schließ andere Apps, die sie benutzen, und versuch es noch einmal.'];
  return ['Die Kamera startet nicht', 'Mach ein Foto vom Barcode oder tipp die Nummer ein.'];
};

let active = null;
export const scannerOpen = () => !!active;

// Öffnet den Scanner. onCode bekommt die geprüfte Nummer, danach ist alles schon geschlossen.
export function openScanner(onCode) {
  if (active) return;
  const video = h('video', {muted: true, autoplay: true, 'aria-hidden': 'true'}); video.playsInline = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
  const status = h('p', {role: 'status'}), frame = h('.scan-frame', {}, h('i.c1'), h('i.c2'), h('i.c3'), h('i.c4'), h('.beam'), h('.hit', {}, icon('check', 40)));
  status.className = 'scan-status';
  const torch = h('button.round', {'aria-label': 'Taschenlampe', 'aria-pressed': 'false', hidden: true}, icon('torch')), zoom = h('button.round.zoom', {'aria-label': 'Zoom', hidden: true});
  const file = h('input', {type: 'file', accept: 'image/*', hidden: true, id: 'scan-file'});
  const help = h('.scan-help', {hidden: true}), number = h('input.field', {id: 'scan-number', inputMode: 'numeric', autocomplete: 'off', placeholder: 'z. B. 4001234567890', maxLength: 17, 'aria-label': 'Barcode-Nummer', enterKeyHint: 'search'});
  const go = h('button.btn.primary', {type: 'submit', disabled: true, textContent: 'Produkt suchen'}), wrong = h('p.scan-wrong', {role: 'status'});
  go.type = 'submit';
  const manual = h('form.scan-manual', {hidden: true}, h('h2', {textContent: 'Nummer unter dem Barcode'}), number, wrong, go, h('button.btn.text', {textContent: 'Zurück zur Kamera', onclick: () => mode('camera')}));
  const bar = h('.scan-bar', {}, h('button.btn', {onclick: () => mode('manual')}, icon('keyboard', 20), 'Nummer eingeben'), h('button.btn', {onclick: () => file.click()}, icon('image', 20), 'Foto wählen'));
  const dlg = h('dialog.scan', {'aria-label': 'Barcode scannen'}, video, h('.scan-shade', {}, frame), h('.scan-top', {}, h('button.round', {'aria-label': 'Scanner schließen', onclick: () => close()}, icon('x')), h('strong', {textContent: 'Barcode scannen'}), h('span.scan-tools', {}, zoom, torch)), status, help, manual, bar, file);

  let stream = null, run = 0, over = false, last = null, hits = 0, started = 0;
  const say = t => { if (status.textContent !== t) status.textContent = t; };

  function stopCamera() { // schaltet die Kamera wirklich aus, auch mitten im Starten
    run++; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; torch.hidden = zoom.hidden = true; torch.setAttribute('aria-pressed', 'false'); dlg.classList.remove('live');
  }
  function close() {
    if (over) return; over = true; stopCamera(); document.removeEventListener('visibilitychange', seen); removeEventListener('pagehide', stopCamera);
    dlg.close(); dlg.remove(); active = null;
  }
  function success(code) {
    if (over || dlg.classList.contains('ok')) return;
    if (stream && video.videoWidth) { // letztes Bild bleibt stehen, die Kamera ist schon aus
      const still = h('canvas.still', {width: video.videoWidth, height: video.videoHeight}); still.getContext('2d').drawImage(video, 0, 0); video.after(still);
    }
    dlg.classList.add('ok'); say('Erkannt'); buzz(45); play('scan'); stopCamera();
    setTimeout(() => { if (over) return; close(); onCode(code); }, 380);
  }
  // Zwei gleiche Lesungen hintereinander, damit kein falscher Artikel im Wagen landet
  const seenCode = c => { if (c === last) hits++; else { last = c; hits = 1; } if (hits >= 2) success(c); };

  async function startCamera() {
    stopCamera(); const my = run; help.hidden = true; frame.hidden = status.hidden = false; say('Kamera startet …');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return fail('none');
    try {
      const s = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1080}}});
      if (my !== run) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; video.srcObject = s; await video.play().catch(() => {});
      if (my !== run) return;
      dlg.classList.add('live'); started = performance.now(); last = null; hits = 0; tools(s.getVideoTracks()[0]); say('Barcode in den Rahmen halten'); loop(my);
    } catch (e) { if (my === run) fail(e); }
  }
  function tools(track) {
    const can = track.getCapabilities?.() || {}, set = o => track.applyConstraints({advanced: [o]});
    if (can.focusMode?.includes('continuous')) set({focusMode: 'continuous'}).catch(() => {});
    if (can.torch) { torch.hidden = false; torch.onclick = async () => { const on = torch.getAttribute('aria-pressed') !== 'true'; try { await set({torch: on}); torch.setAttribute('aria-pressed', on); } catch { torch.hidden = true; } }; }
    if (can.zoom?.max >= 2) { // neuere iPhones stellen nah nicht scharf: mit Zoom reicht mehr Abstand
      let z = 1; const to = async v => { try { await set({zoom: v}); z = v; } catch { zoom.hidden = true; } zoom.textContent = z + '×'; };
      zoom.hidden = false; zoom.onclick = () => to(z === 1 ? 2 : 1); to(IOS ? 2 : 1);
    }
  }
  function fail(e) {
    stopCamera(); const [t, x] = trouble(e); frame.hidden = status.hidden = true; help.hidden = false;
    help.replaceChildren(icon('cameraoff', 40), h('h2', {textContent: t}), h('p', {textContent: x}), h('button.btn.primary', {textContent: 'Foto vom Barcode machen', onclick: () => file.click()}), window.isSecureContext && navigator.mediaDevices ? h('button.btn.text', {textContent: 'Kamera noch einmal versuchen', onclick: startCamera}) : '');
  }

  async function loop(my) {
    const c = document.createElement('canvas'), g = c.getContext('2d', {willReadFrequently: true}), native = 'BarcodeDetector' in window ? await nativeDetector() : null;
    let read = null, n = 0; loadZxing().then(r => { read = r; }, () => { if (!native && my === run) say('Der Scanner lädt nicht. Tipp die Nummer ein.'); });
    while (my === run) {
      const t0 = performance.now(), age = t0 - started;
      if (video.readyState >= 2 && video.videoWidth) {
        const vw = video.videoWidth, vh = video.videoHeight, V = video.getBoundingClientRect(), F = frame.getBoundingClientRect(), k = Math.max(V.width / vw, V.height / vh);
        const wide = n++ % 4 === 3, px = wide ? 0 : .12, py = wide ? 0 : .35; // jedes vierte Bild: ganzer sichtbarer Ausschnitt
        const R = wide ? V : F, x = (R.left - V.left - R.width * px + (vw * k - V.width) / 2) / k, y = (R.top - V.top - R.height * py + (vh * k - V.height) / 2) / k;
        const sx = Math.max(0, x), sy = Math.max(0, y), sw = Math.min(vw - sx, R.width * (1 + 2 * px) / k), sh = Math.min(vh - sy, R.height * (1 + 2 * py) / k), q = Math.min(1, (wide ? 1280 : 1100) / sw);
        c.width = Math.round(sw * q); c.height = Math.round(sh * q); g.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
        let code = null;
        try { if (native) code = pick(await native.detect(c)); if (!code && read && (!native || age > 2500)) code = pick(await read(g.getImageData(0, 0, c.width, c.height))); } catch { /* einzelnes Bild überspringen */ }
        if (my !== run) return;
        if (code) seenCode(code);
        else if (age > 14000) say('Klappt nicht? Tipp die Nummer ein'); else if (age > 6000) say(torch.hidden ? 'Etwas Abstand halten, Spiegelung vermeiden' : 'Etwas Abstand halten oder Licht einschalten');
      }
      await new Promise(r => setTimeout(r, Math.max(16, 70 - (performance.now() - t0))));
    }
  }

  function mode(m) {
    const man = m === 'manual'; manual.hidden = !man; bar.hidden = man; dlg.classList.toggle('typing', man);
    if (man) { stopCamera(); help.hidden = frame.hidden = status.hidden = true; number.focus(); } else startCamera();
  }
  number.oninput = () => { const d = number.value.replace(/\D/g, ''), ok = !!normalizeCode(d); go.disabled = !ok; wrong.textContent = !ok && (d.length === 8 || d.length >= 12) ? d.length > 13 ? 'Das sind zu viele Ziffern.' : d.length === 12 ? '' : 'Da stimmt eine Ziffer nicht.' : ''; };
  manual.onsubmit = e => { e.preventDefault(); const c = normalizeCode(number.value); if (c) { close(); onCode(c); } };
  file.onchange = async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    stopCamera(); help.hidden = true; frame.hidden = status.hidden = false; say('Foto wird gelesen …');
    let c = null; try { c = await decodePhoto(f); } catch { /* kein lesbares Bild */ }
    if (over) return; if (c) return success(c);
    frame.hidden = status.hidden = true; help.hidden = false;
    help.replaceChildren(icon('barcode', 40), h('h2', {textContent: 'Kein Barcode im Foto gefunden'}), h('p', {textContent: 'Geh näher ran, sodass die Striche scharf sind und ganz im Bild liegen.'}), h('button.btn.primary', {textContent: 'Neues Foto', onclick: () => file.click()}), h('button.btn.text', {textContent: 'Zurück zur Kamera', onclick: startCamera}));
  };
  const seen = () => { if (document.hidden) stopCamera(); else if (!over && manual.hidden && help.hidden && !dlg.classList.contains('ok')) startCamera(); };
  document.addEventListener('visibilitychange', seen); addEventListener('pagehide', stopCamera);
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  active = {close}; document.body.append(dlg); dlg.showModal(); startCamera();
}
