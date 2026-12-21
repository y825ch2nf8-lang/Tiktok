"""Sounddesign + Mix fuer Tuer 4 / Part 1 v3 (ohne Musik). Alle SFX werden hier synthetisiert.
Ausgabe: audio/mix_raw.wav (48 kHz, Stereo). Lautheit macht danach ffmpeg loudnorm (-14 LUFS)."""
import json, wave, numpy as np
from scipy import signal
SR = 48000
TL = json.load(open('timeline.json')); T = TL['total']; N = int(T * SR)
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)
def db(x): return 10 ** (x / 20)
def put(sig, t, gain_db=0, pan=0.0):
    i = int(t * SR); sig = sig * db(gain_db)
    if i >= N: return
    n = min(len(sig), N - i)
    L[i:i + n] += sig[:n] * np.sqrt(0.5 * (1 - pan)) * 1.414
    R[i:i + n] += sig[:n] * np.sqrt(0.5 * (1 + pan)) * 1.414
def env_exp(n, tau): return np.exp(-np.arange(n) / (tau * SR))
def bp(x, lo, hi, order=2): b, a = signal.butter(order, [lo, hi], 'band', fs=SR); return signal.lfilter(b, a, x)
def lp(x, f, order=2): b, a = signal.butter(order, f, 'low', fs=SR); return signal.lfilter(b, a, x)
def hp(x, f, order=2): b, a = signal.butter(order, f, 'high', fs=SR); return signal.lfilter(b, a, x)
def noise(sec): return rng.standard_normal(int(sec * SR))
def load(path):
    w = wave.open(path); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
    return a
def reverb_ir(sec, tau, lo=200, hi=6000):
    ir = noise(sec) * env_exp(int(sec * SR), tau); ir = bp(ir, lo, hi); ir[0] = 1.0; return ir / np.max(np.abs(ir))
def reverb(x, ir, wet):
    y = signal.fftconvolve(x, ir)[:len(x) + len(ir)]; y /= (np.max(np.abs(y)) + 1e-9); y *= np.max(np.abs(x))
    out = np.zeros(len(y)); out[:len(x)] += x * (1 - wet); out += y * wet; return out

# v3: KEINE Musik – der Creator legt eigene Musik drunter. Nur Stimmen, Raumton und SFX.

# ---------- SFX-Bausteine ----------
def knock(dry=True):
    n = int(0.35 * SR); t = np.arange(n) / SR
    body = (np.sin(2 * np.pi * 165 * t) * env_exp(n, 0.045) + 0.6 * np.sin(2 * np.pi * 410 * t) * env_exp(n, 0.025)
            + 0.35 * np.sin(2 * np.pi * 980 * t) * env_exp(n, 0.012))
    click = bp(noise(0.35), 1500, 6000) * env_exp(n, 0.004) * 0.8
    k = body + click
    return k / np.max(np.abs(k))
def creak(sec, f0=320, f1=260):
    n = int(sec * SR); t = np.arange(n) / SR; f = np.linspace(f0, f1, n) * (1 + 0.04 * np.sin(2 * np.pi * 7 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR; pulse = (np.sin(ph) > 0.92).astype(float)
    s = bp(pulse + 0.02 * noise(sec), 200, 2200) * np.hanning(n)
    return s / (np.max(np.abs(s)) + 1e-9)
def step(soft=False):
    n = int(0.25 * SR); t = np.arange(n) / SR
    th = np.sin(2 * np.pi * 70 * t) * env_exp(n, 0.04) + lp(noise(0.25), 800) * env_exp(n, 0.03) * 0.5
    th = th / np.max(np.abs(th))
    return th * (0.5 if soft else 1)
def plip(f=1400):
    n = int(0.12 * SR); t = np.arange(n) / SR; fr = f * (1 + 0.6 * np.exp(-t / 0.01))
    return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env_exp(n, 0.02)
def sub_hit(sec=1.2, f0=60, f1=32):
    n = int(sec * SR); f = np.geomspace(f0, f1, n); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 0.35)
    s += lp(noise(sec), 300) * env_exp(n, 0.08) * 0.6
    return s / np.max(np.abs(s))
def tick():
    n = int(0.05 * SR); return bp(noise(0.05), 2500, 7000) * env_exp(n, 0.003)
def paper(sec):
    n = int(sec * SR); e = np.abs(np.sin(np.linspace(0, np.pi * 5, n))) ** 0.6 * np.hanning(n)
    s = bp(noise(sec), 1800, 7500) * e + bp(noise(sec), 300, 1200) * e * 0.4
    return s / np.max(np.abs(s))
def heart():
    n = int(0.5 * SR); t = np.arange(n) / SR
    a = np.sin(2 * np.pi * 48 * t) * env_exp(n, 0.05); b = np.zeros(n); j = int(0.17 * SR)
    b[j:] = np.sin(2 * np.pi * 42 * t[:n - j]) * env_exp(n - j, 0.06) * 0.7
    return (a + b) / 1.7


def snore(sec):  # leises Schlafatmen
    n = int(sec * SR); t = np.arange(n) / SR
    e = np.clip(np.sin(2 * np.pi * t / 2.6), 0, 1) ** 1.5
    return lp(noise(sec), 500) * e * 0.8 + bp(noise(sec), 90, 160) * e * 0.4
def click(): return bp(noise(0.05), 1200, 7000) * env_exp(int(0.05 * SR), 0.006)
def muffle(x): return lp(x, 900)
ir = reverb_ir(1.6, 0.42, 150, 3000)
night_amb = lambda sec: lp(noise(sec), 500) * 0.02 + hp(noise(sec), 4000) * 0.002
fridge = lambda sec: (lambda t: (np.sin(2*np.pi*50*t) + .5*np.sin(2*np.pi*100*t) + .25*np.sin(2*np.pi*150*t)) * np.minimum(1, np.minimum(t/.1, (sec-t)/.1)))(np.arange(int(sec*SR))/SR)
# S0 Bett (0–6): Raumton, Uhr, Bettdecke
put(night_amb(6.0), 0.0, -4)
for tt in np.arange(0.4, 6.0, 1.0): put(tick(), tt, -33, 0.6)
put(bp(noise(0.9), 400, 3000) * np.hanning(int(0.9 * SR)), 0.15, -30)
put(bp(noise(0.12), 500, 2000) * np.hanning(int(0.12 * SR)), 5.55, -26)  # Schnitt-Atem
# S1 Einzug (6–7.5)
put(bp(noise(0.08), 800, 5000) * env_exp(int(0.08 * SR), 0.01), 6.03, -12)
put(creak(0.8, 420, 300), 6.08, -20, -0.3)
for tt in [6.7, 7.1, 7.45, 7.9, 8.4]: put(plip(1300 + rng.uniform(-200, 300)), tt, -30, 0.1)
# S2 Tour: Schritte
for i, tt in enumerate(np.arange(7.65, 10.4, 0.66)):
    put(step(), tt, -21, (-0.15 if i % 2 else 0.15)); put(creak(0.3, 280 + i * 15, 240), tt + 0.05, -30)
# S3 Malte klopft an Tür 4
for tt in [11.65, 11.88]: put(knock(), tt, -6, 0.25)
fl = np.sign(np.sin(2 * np.pi * 100 * np.arange(int(0.22 * SR)) / SR)) * 0.3 + bp(noise(0.22), 2000, 8000) * 0.5
put(fl * np.hanning(len(fl)), 13.45, -26)
# S4 Küche
f = fridge(3.4); put(f / np.max(np.abs(f)), 14.8, -30)
for tt in [16.95, 17.25]: put(bp(noise(0.03), 2000, 6000) * env_exp(int(0.03 * SR), 0.004), tt, -16)
whoosh = bp(noise(0.6), 300, 3000) * np.linspace(0, 1, int(0.6 * SR)) ** 2
put(whoosh, 17.6, -27)
# S5 zurück im Bett (18.2–26.3)
put(night_amb(T - 18.2), 18.2, -4)
for tt in np.arange(18.5, 26.2, 1.0): put(tick(), tt, -33, 0.6)
put(muffle(click()), 18.7, -16, -0.5)                       # Flurlicht an
for i, tt in enumerate(np.arange(18.95, 20.0, 0.48)): put(muffle(step(True)), tt, -24, -0.5); put(muffle(creak(0.3, 300 + i * 20, 250)), tt + .03, -30, -0.5)
for tt in [20.15, 20.38]: put(muffle(knock()), tt, -12, -0.6)  # Malte klopft (durch die Wand)
put(muffle(click()), 20.7, -18, -0.5)                      # Licht aus
put(muffle(creak(0.9, 230, 190)), 20.9, -24, -0.6)          # Sofa
put(bp(noise(0.5), 300, 2500) * np.hanning(int(0.5 * SR)), 26.0, -26)  # Decke weg
# S6 Zeitsprung + Handy
put(whoosh, 25.75, -28)
put(bp(noise(0.02), 2500, 8000) * env_exp(int(0.02 * SR), 0.003), 26.4, -20)
put(bp(noise(0.7), 300, 2500) * np.hanning(int(0.7 * SR)), 28.9, -24)  # Aufstehen
# S7 Flur
for i, tt in enumerate(np.arange(29.45, 31.1, 0.5)): put(step(True), tt, -27); put(creak(0.35, 300 + i * 22, 250), tt + 0.03, -31)
put(snore(2.2), 31.0, -30, 0.6)
for i, tt in enumerate([33.05, 33.5]): put(step(True), tt, -29); put(creak(0.3, 280, 240), tt + .03, -33)
for tt in [36.55, 36.75]: put(lp(knock(), 3000), tt, -19, 0.0)   # deine leisen Klopfer
for tt in [37.45, 37.7]:
    k = lp(knock(), 1400); k = reverb(np.pad(k, (0, int(1.5 * SR))), ir, 0.55); put(k, tt, -8, -0.05)
# S8 Zettel
put(paper(1.3), 38.5, -15, -0.1)
put(bp(noise(0.25), 1500, 7000) * np.hanning(int(0.25 * SR)), 40.15, -20)
put(paper(0.7), 40.6, -19)
for tt in np.arange(38.9, 44.6, 0.86): put(heart(), tt, -18)
# S9 Sofa leer + Licht hinter dir
put(bp(noise(0.3), 300, 2000) * np.hanning(int(0.3 * SR)), 44.75, -24)
put(click(), 45.9, -9, 0.3)
# v4: Erinnerungs-Blitze (leises Echo der Klopfer von heute Mittag) + Whoosh
for tt in [3.6, 22.5]: put(whoosh, tt - 0.45, -27)
for tt in [22.95, 23.41]:
    k = lp(knock(), 1800); k = reverb(np.pad(k, (0, int(1.4 * SR))), ir, 0.5); put(k, tt, -17, 0.15)
# S10 Malte
put(paper(0.5), 46.2, -17, 0.1)                     # Zettel hinter den Rücken
for tt in [47.75, 47.97]: put(knock(), tt, -9, 0.3)  # Malte klopft an den Türrahmen

# ---------- Stimmen ----------
room = reverb_ir(0.6, 0.12, 300, 7000)
for l in TL['lines']:
    v = load(l['file']); v = hp(v, 90)
    if l['speaker'] == 'du': v = v * 1.0; v = reverb(np.pad(v, (0, int(0.5 * SR))), room, 0.12); g = -2.5
    else:
        wet = 0.28 if l['id'] in ('m5', 'm6') else 0.1; v = reverb(np.pad(v, (0, int(0.6 * SR))), room, wet); g = -2.0
    put(v / (np.max(np.abs(v)) + 1e-9), l['start'], g, 0.15 if l['id'] in ('m5', 'm6') else 0.0)

# harter Schnitt vor Endkarte
a, b = int(50.58 * SR), int(50.61 * SR)
L[a:b] = 0; R[a:b] = 0
mx = max(np.max(np.abs(L)), np.max(np.abs(R))); L /= mx * 1.05; R /= mx * 1.05
st = (np.stack([L, R], 1) * 32767).astype(np.int16)
w = wave.open('audio/mix_raw.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(st.tobytes()); w.close()
print('mix ok', T, 's')
