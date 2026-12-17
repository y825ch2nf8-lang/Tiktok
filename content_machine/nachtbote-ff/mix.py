"""Tonmischung „Der Nachtbote“ Teil 1 → out/mix.wav (48 kHz Stereo). Keine Musik.
Alles, was das Handy im Treppenhaus aufnimmt: Neonbrummen, Zeitschalter (Ticken + Relais-Klack), Klingel, Stimmen durch die Tür,
Aufkleber-Klatscher, Autofokus, Schlüssel, Türknarren, Atem, Briefschlitz, Papier, Bandrauschen und Bandstörungen.
Alle Zeiten kommen aus score.json, derselben Quelle wie das Bild (main.js)."""
import json, os, subprocess
import numpy as np, soundfile as sf, librosa
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
VT = os.path.join(HERE, '..', 'assets', 'voice_takes', 'nachtbote1')
SC = json.load(open(os.path.join(HERE, 'score.json'))); E = SC['ev']; DUR = SC['dur']
SR = 48000; N = int(DUR * SR)
rng = np.random.default_rng(23)
tt = np.arange(N) / SR
sec = lambda d: int(round(d * SR))
nz = lambda n: rng.standard_normal(n)

def filt(x, lo=None, hi=None, o=4):
    if lo and hi: sos = butter(o, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: sos = butter(o, lo, 'high', fs=SR, output='sos')
    else: sos = butter(o, hi, 'low', fs=SR, output='sos')
    return sosfilt(sos, x, axis=0)
def env(n, a, r):
    x = np.ones(n); na = max(1, min(n, sec(a))); x[:na] = np.linspace(0, 1, na)
    return x * np.exp(-np.maximum(0, np.arange(n) / SR - a) / max(r, 1e-4))
def bus(): return np.zeros((N, 2))
def put(b, x, t, g=1., pan=0.):
    i = sec(t)
    if i >= N: return
    x = np.asarray(x, float)
    if x.ndim == 1: x = np.stack([x * np.sqrt((1 - pan) / 2) * 1.414, x * np.sqrt((1 + pan) / 2) * 1.414], 1)
    j = min(N, i + len(x)); b[i:j] += x[:j - i] * g
def ir(d, decay, lo=200, hi=5000, pre=.012):
    n = sec(d); t = np.arange(n) / SR
    y = np.stack([filt(nz(n), lo, hi, 2), filt(nz(n), lo, hi, 2)], 1) * np.exp(-t / decay)[:, None]
    y[:sec(pre)] *= 0; return y / np.abs(y).sum(0).max() * 40
def verb(x, d, decay, mix, **k):
    h = ir(d, decay, **k); y = np.stack([fftconvolve(x, h[:, 0])[:len(x)], fftconvolve(x, h[:, 1])[:len(x)]], 1)
    return np.stack([x, x], 1) * (1 - mix) + y * mix
def load(f):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', os.path.join(VT, f + '.mp3'), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'])
    y = np.frombuffer(raw, np.float32).astype(float); return y / (np.sqrt(np.mean(y[np.abs(y) > .01] ** 2)) + 1e-9) * .12
def light_on(t): return (t < E['lightOff']) | (t >= E['lightOn'])
inside = (tt >= E['tiltDown'][0] + .3) & (tt < E['tiltUp'][0] + .25)

# ————— Stimmen —————
vo = bus()
for l in SC['lines']:
    x = load(l['file']); pad = np.zeros(sec(1.2)); x = np.concatenate([x, pad])
    fx = l['fx']
    if fx == 'door':     # Bote direkt vor der Tür, durch Holz gedämpft, sehr nah
        y = filt(x, 110, 3600, 2) * 1.15 + filt(x, 180, 420, 2) * .35
        y = verb(y, .35, .05, .12, lo=150, hi=2500); g, pan = 1.0, 0.
    elif fx == 'close':  # du flüsterst direkt ins Handy-Mikro
        y = filt(x, 90, None, 2) * .95 + filt(nz(len(x)), 2500, 7000, 2) * np.abs(filt(x, None, 40, 1)) * .3
        y = np.stack([y, y], 1); g, pan = .85, 0.
    elif fx == 'hall':   # Behrens über den Flur: Treppenhaushall, durch die Tür gedämpft
        y = filt(x, 160, 4600, 2)
        y = verb(y, 1.4, .32, .3, lo=250, hi=4200); g, pan = .95, .12
    else:                # 'hollow': deine eigene Stimme von draußen durch den Briefschlitz, falsch und hohl
        # nur leicht verfremdet, damit man DEINE Stimme wiedererkennt (Nutzer-Feedback: vorher „random“)
        y = librosa.effects.pitch_shift(x.astype(np.float32), sr=SR, n_steps=-.4).astype(float)
        d = sec(.0045); c = y.copy()
        for k in range(1, 3): c[d * k:] += y[:-d * k] * (.32 ** k)    # leichter Metallschimmer vom Briefschlitz
        y = filt(c, 150, 3800, 2) * .8
        y = verb(y, .5, .08, .22, lo=250, hi=3200); g, pan = 2.1, -.05
    if y.ndim == 1: y = np.stack([y, y], 1)
    put(vo, y, l['t'], g, pan)
    if l['id'] == 'c': put(vo, y, l['t'] + .012, .0)   # exakt dieselbe Aufnahme wie Zeile a (maschinell)

# ————— Neonbrummen der Treppenhauslampe (100 Hz + Oberwellen + Drosselsummen) —————
FL = [.95, 3.35, 3.43, 6.9, 9.6, 9.75, 20.92, 21.0]
G = light_on(tt).astype(float)
for f in FL: G[(tt > f) & (tt < f + .07)] = .1
G = np.convolve(G, np.ones(sec(.006)) / sec(.006), 'same')
ph = 2 * np.pi * 100 * tt * (1 + .002 * np.sin(2 * np.pi * .17 * tt))
hum = sum(a * np.sin(k * ph + k) for k, a in [(1, 1.), (2, .5), (3, .35), (4, .2), (6, .08)]) * .012
buzz = filt(np.sign(np.sin(ph)) * .3 + nz(N) * .04, 1100, 3600, 2) * .006
bed = (hum + buzz) * G
bed = np.where(inside, filt(bed, None, 500, 2) * .5, bed)
amb = bus(); put(amb, np.stack([bed, np.roll(bed, 53)], 1), 0)
# Zeitschalter: mechanisches Ticken bis Licht aus, Relais-Klack bei Aus und An
def clack(g=1., dark=False):
    k = sec(.14); t = np.arange(k) / SR
    x = filt(nz(k), 1200, 7000, 2) * np.exp(-t / .006) * .9 + np.sin(2 * np.pi * (140 if dark else 190) * t) * np.exp(-t / .03)
    x[sec(.035):] += filt(nz(k - sec(.035)), 2000, 6000, 2) * np.exp(-t[:k - sec(.035)] / .004) * .5   # Prellen
    return x * g
t = E['countdown0'] - 1.0
while t < E['lightOff'] - .05:
    k = sec(.02); x = filt(nz(k), 2500, 8000, 2) * np.exp(-np.arange(k) / SR / .002)
    put(amb, x, t, .035, .3); t += .5
put(amb, clack(1., True), E['lightOff'], .25, .25)
put(amb, clack(1.), E['lightOn'], .3, .25)
for f in FL:   # Starter-„Ting“ bei Flackern
    k = sec(.1); t2 = np.arange(k) / SR; put(amb, (np.sin(2 * np.pi * 3150 * t2) + .5 * np.sin(2 * np.pi * 4710 * t2)) * np.exp(-t2 / .025), f, .025)

# ————— Bandrauschen + Bandstörungen —————
hiss = filt(nz(N), 3000, None, 2) * .0035
hs = np.stack([hiss, np.roll(hiss, 77)], 1)
TEARS = [[5.62, 5.78], [10.25, 10.4], [11.22, 11.32], [E['tiltDown'][0] + .18, E['tiltDown'][0] + .44], [E['tiltUp'][0] + .12, E['tiltUp'][0] + .38], [E['clockJump'], E['clockJump'] + .12]]
fx = bus()
for a, b in TEARS:
    k = sec(b - a); x = filt(nz(k), 300, 6000, 2) * (rng.random(k // 240 + 1).repeat(240)[:k] > .4) * env(k, .01, (b - a) * .5)
    put(fx, x, a, .05)

# ————— Geräusche —————
# Klingel (innen, in deiner Wohnung): Ding-Dong
def bell(f0):
    k = sec(1.6); t = np.arange(k) / SR
    return sum(a * np.sin(2 * np.pi * f0 * m * t) * np.exp(-t / (.9 / m ** .5)) for m, a in [(1, 1), (2.76, .4), (5.4, .18), (8.9, .07)]) * env(k, .003, 9)
put(fx, verb(bell(659.3), .5, .12, .25), E['bell'], .16, -.1); put(fx, verb(bell(523.3), .5, .12, .25), E['bell'] + .42, .16, -.1)
# Autofokus-Motor sucht
def af(t0, d):
    k = sec(d); t = np.arange(k) / SR; f = 2100 + 500 * np.sin(2 * np.pi * 3.1 * t)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * .3 + filt(nz(k), 2500, 6000, 2) * .25
    put(fx, x * env(k, .03, d * .6), t0, .02)
af(2.05, .5); af(2.9, .4); af(3.6, .35); af(E['sticker'][0] + .12, .45)
# Aufkleber klatscht an die Linse: dumpfer Schlag + Knistern + Band-Stich
k = sec(.5); t = np.arange(k) / SR
slap = np.sin(2 * np.pi * 70 * t) * np.exp(-t / .06) * 1.2 + filt(nz(k), 200, 2500, 2) * np.exp(-t / .02)
crk = filt(nz(k), 2500, 9000, 2) * (rng.random(k) > .985) * np.exp(-t / .2) * .8
put(fx, slap + crk, E['sticker'][0], .13)
k = sec(1.4); t = np.arange(k) / SR
stab = np.sin(2 * np.pi * (55 - 20 * t) * t) * np.exp(-t / .5) * .9 + filt(np.tanh(nz(k) * 3), 200, 1800, 2) * np.exp(-t / .12) * .5
put(fx, stab, E['sticker'][0] + .01, .11)
k = sec(.6); t = np.arange(k) / SR; put(fx, filt(nz(k), 1500, 8000, 2) * np.exp(-t / .08) * (rng.random(k) > .9), E['sticker'][1] - .25, .25)   # abreißen
# Schlüsselbund
def keys(t0, d, g):
    for i in range(int(d * 26)):
        k = sec(.09); t = np.arange(k) / SR; f = rng.uniform(2600, 7200)
        x = (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 1.47 * t)) * np.exp(-t / rng.uniform(.015, .05))
        put(fx, verb(x, .6, .2, .3, lo=1500, hi=9000), t0 + rng.uniform(0, d), g * rng.uniform(.3, 1), .3)
keys(E['keys1'], .7, .05); keys(E['keys2'], .6, .06); keys(E['behOpen'][0] + .3, 2.0, .015)
# Türknarren gegenüber (Spalt, später ganz auf)
def creak(t0, d, g):
    k = sec(d); t = np.arange(k) / SR
    f = 6 + 5 * np.sin(np.pi * t / d) + rng.standard_normal(k).cumsum() * .0003
    p = (np.diff(np.floor(np.cumsum(f * 55 / SR)), prepend=0) > 0).astype(float)
    x = sum(filt(p, fc * .93, fc * 1.07, 2) for fc in (430, 780, 1350))
    put(fx, verb(x / (np.abs(x).max() + 1e-9) * env(k, .1, d * .5), 1.2, .3, .35), t0, g, .15)
put(fx, clack(.6), E['behDoor'][0] - .05, .08, .15); creak(E['behDoor'][0], E['behDoor'][1] - E['behDoor'][0] + .2, .05)
creak(E['behOpen'][0], E['behOpen'][1] - E['behOpen'][0] + .3, .06)
# Pantoffeln von Behrens (schlurfen zur Schwelle)
for i in range(3):
    k = sec(.25); t = np.arange(k) / SR; put(fx, verb(filt(nz(k), 300, 2500, 2) * np.sin(np.pi * t / .25) ** 2, .8, .25, .3), E['behOpen'][0] + .25 + i * .32, .02, .15)
# Tipp auf die Wärmebild-Taste + Piepen beim Umschalten + Lüfter-Fiepen
k = sec(.03); put(fx, filt(nz(k), 2000, 6000, 2) * np.exp(-np.arange(k) / SR / .004), E['tap'], .06)
for i, f in enumerate([1760, 2350]):
    k = sec(.07); t = np.arange(k) / SR; put(fx, np.sin(2 * np.pi * f * t) * env(k, .002, .04), E['thermal'][0] + i * .08, .035)
th = (tt >= E['thermal'][0]) & (tt < E['thermal'][1])
put(fx, np.stack([np.sin(2 * np.pi * 11800 * tt) * th * .004] * 2, 1), 0)
# Bote geht in die Hocke: Jackenrascheln, Knie knackt
k = sec(.7); t = np.arange(k) / SR; put(fx, filt(nz(k), 1200, 6000, 2) * np.sin(np.pi * t / .7) * (.5 + np.abs(filt(nz(k), None, 15, 1)) * 8), E['crouch'][0], .02)
k = sec(.05); put(fx, filt(nz(k), 800, 4000, 2) * np.exp(-np.arange(k) / SR / .006), E['crouch'][0] + .45, .09)
# Briefschlitz: Klappe schlägt, Feder schnarrt, Metall klingt nach
k = sec(.9); t = np.arange(k) / SR
slot = (filt(nz(k), 600, 5000, 2) * np.exp(-t / .01) * 1.3 + sum(np.sin(2 * np.pi * f * t) * np.exp(-t / d) * a for f, d, a in [(820, .12, .5), (1960, .07, .3), (3400, .04, .2)])
        + filt(nz(k), 1500, 4000, 2) * (np.sin(2 * np.pi * 38 * t) > .6) * np.exp(-t / .12) * .4)
put(fx, slot, E['slot'], .22, -.05)
# Atem (du, nah am Mikro): schneller nach Licht aus, angehalten beim Briefschlitz
br = bus()
def breath(t0, dur_in, dur_out, g):
    n1, n2 = sec(dur_in), sec(dur_out)
    a = filt(nz(n1), 900, 3000, 2) * np.sin(np.linspace(0, np.pi, n1)) ** 1.5
    b = filt(nz(n2), 400, 2000, 2) * np.sin(np.linspace(0, np.pi, n2)) ** 2 * .7
    put(br, a, t0, g); put(br, b, t0 + dur_in + .06, g)
lines = [(l['t'] - .15, l['t'] + l['d']) for l in SC['lines'] if l['who'] == 'du']
t = 2.0
while t < E['poll']:
    if E['slot'] - .2 < t < E['slot'] + 1.6: t = E['slot'] + 1.6; continue   # Atem angehalten
    per, g = (3.0, .02) if t < E['lightOff'] else (1.35, .045) if t < E['tiltUp'][1] else (2.2, .03)
    if not any(a - .5 < t < b for a, b in lines): breath(t, per * .3, per * .36, g)
    t += per * rng.uniform(.9, 1.1)
# Handy-Bewegungen, Taschenlampe, Zettel
def rustle(t0, d, g):
    k = sec(d); t = np.arange(k) / SR; put(fx, filt(nz(k), 1500, 7000, 2) * np.sin(np.pi * t / d) ** 1.5, t0, g)
rustle(E['tiltDown'][0], .6, .03); rustle(E['tiltUp'][0], .55, .03)
k = sec(.03); put(fx, filt(nz(k), 2500, 8000, 2) * np.exp(-np.arange(k) / SR / .003), E['torch'], .08)
k = sec(.7); t = np.arange(k) / SR; put(fx, filt(nz(k), 2000, 9000, 2) * (rng.random(k) > .93) * np.sin(np.pi * t / .7), E['pickup'][0] + .2, .12)
# Uhr springt zurück: nur ein winziger Band-Tick
k = sec(.02); put(fx, filt(nz(k), 1000, 5000, 2) * np.exp(-np.arange(k) / SR / .003), E['clockJump'], .04)

# ————— Summe —————
mix = vo + amb + hs + fx + br
end = np.clip((DUR - tt) / .35, 0, 1)[:, None]; mix *= end
mix = filt(mix, 35, None, 2)
pk = np.abs(mix).max(); mix = mix / pk * .89
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
sf.write(os.path.join(HERE, 'out', 'mix.wav'), mix.astype(np.float32), SR)
for name, b in [('voice', vo), ('amb', amb + hs), ('fx', fx), ('breath', br)]:
    r = 20 * np.log10(np.sqrt(np.mean((b / pk * .89) ** 2)) + 1e-12); print(f'{name:7s} RMS {r:6.1f} dBFS')
print('mix.wav', round(DUR, 2), 's')
