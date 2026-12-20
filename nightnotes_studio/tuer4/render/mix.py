"""Sounddesign + Mix fuer Tuer 4 / Part 1. Alle SFX und die Musik werden hier synthetisiert.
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

# ---------- Musik: Lo-fi-Gitarre (Karplus-Strong), 0 – 7.75 s ----------
def pluck(freq, sec, bright=0.5):
    n = int(sec * SR); p = int(SR / freq); buf = rng.uniform(-1, 1, p); buf = lp(buf, 2500 + 3000 * bright)
    out = np.zeros(n); idx = 0
    for i in range(n):
        out[i] = buf[idx]; nxt = (idx + 1) % p; buf[idx] = 0.996 * 0.5 * (buf[idx] + buf[nxt]); idx = nxt
    return out * env_exp(n, 1.2)
NOTE = lambda m: 440 * 2 ** ((m - 69) / 12)
chords = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]]  # Am F C G
beat = 60 / 84
music = np.zeros(int(11 * SR))
cache = {}
for bar in range(3):
    ch = chords[bar % 4]
    for k, m in enumerate([ch[0], ch[2], ch[1], ch[3], ch[2], ch[1], ch[3], ch[2]]):
        if m not in cache: cache[m] = pluck(NOTE(m), 1.6, 0.35)
        t0 = (bar * 8 + k) * beat / 2 + (rng.uniform(-0.01, 0.01))
        i = max(0, int(t0 * SR)); s = cache[m] * (0.9 if k % 2 == 0 else 0.65)
        n = min(len(s), len(music) - i)
        if n > 0: music[i:i + n] += s[:n]
music = lp(music, 3200)
crackle = np.zeros(len(music)); pos = rng.integers(0, len(music), 400); crackle[pos] = rng.uniform(-0.4, 0.4, 400); crackle = hp(crackle, 1500)
music = music + crackle * 0.15 + lp(noise(len(music) / SR), 900) * 0.004
cut = int(7.75 * SR); fade = int(0.12 * SR)
music[cut:cut + fade] *= np.linspace(1, 0, fade); music[cut + fade:] = 0
music = music[:N] if len(music) > N else np.pad(music, (0, 0))
# Ducking unter Sprache
duck = np.ones(len(music))
for l in TL['lines']:
    a, b = int((l['start'] - 0.1) * SR), int((l['start'] + l['dur'] + 0.1) * SR)
    duck[max(0, a):min(len(duck), b)] = db(-7)
duck = np.convolve(duck, np.ones(2400) / 2400, mode='same')
music *= duck
put(music / np.max(np.abs(music)), 0.0, -20)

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

# Eingang
put(bp(noise(0.08), 800, 5000) * env_exp(int(0.08 * SR), 0.01), 0.03, -12)  # Schloss-Klick
put(creak(0.8, 420, 300), 0.08, -20, -0.3)
for tt in [0.95, 1.5, 2.1, 2.7, 3.2]: put(plip(1300 + rng.uniform(-200, 300)), tt, -30, 0.1)
# Tour: Schritte
for i, tt in enumerate(np.arange(3.75, 6.4, 0.66)):
    put(step(), tt, -21, (-0.15 if i % 2 else 0.15)); put(creak(0.3, 280 + i * 15, 240), tt + 0.05, -30)
# Malte klopft (trocken, nah)
for tt in [7.75, 7.98]: put(knock(), tt, -6, 0.25)
# Flackern
fl = np.sign(np.sin(2 * np.pi * 100 * np.arange(int(0.22 * SR)) / SR)) * 0.3 + bp(noise(0.22), 2000, 8000) * 0.5
put(fl * np.hanning(len(fl)), 9.55, -26)
# Küche: Kühlschrank + Bass-Hit + Tippen
hum_t = np.arange(int(3.4 * SR)) / SR
hum = (np.sin(2 * np.pi * 50 * hum_t) + 0.5 * np.sin(2 * np.pi * 100 * hum_t) + 0.25 * np.sin(2 * np.pi * 150 * hum_t)) + lp(noise(3.4), 400) * 0.3
hum *= np.minimum(1, np.minimum(hum_t / 0.1, (3.4 - hum_t) / 0.1))
put(hum / np.max(np.abs(hum)), 10.9, -30)
put(sub_hit(), 11.0, -16)
for tt in [13.05, 13.35]: put(bp(noise(0.03), 2000, 6000) * env_exp(int(0.03 * SR), 0.004), tt, -16)
# Zeitsprung
put(sub_hit(1.6, 45, 28), 14.25, -12)
whoosh = bp(noise(0.6), 300, 3000) * np.linspace(0, 1, int(0.6 * SR)) ** 2
put(whoosh, 13.7, -26)
# Nacht: Raumton + Uhr
night = lp(noise(T - 14.3), 500) * 0.02 + hp(noise(T - 14.3), 4000) * 0.002
put(night, 14.3, -4)
for tt in np.arange(14.6, 30.3, 1.0): put(tick(), tt, -30 if tt < 18.8 else -36, 0.5)
for i, tt in enumerate(np.arange(15.05, 16.8, 0.5)): put(step(True), tt, -27); put(creak(0.35, 300 + i * 22, 250), tt + 0.03, -31)
# Du klopfst (trocken)
for tt in [17.3, 17.55]: put(knock(), tt, -9, 0.0)
# Antwort aus Tür 4: dumpf + Hall
ir = reverb_ir(1.6, 0.42, 150, 3000)
for tt in [18.85, 19.1]:
    k = lp(knock(), 1400); k = reverb(np.pad(k, (0, int(1.5 * SR))), ir, 0.55); put(k, tt, -7, -0.05)
# Drone ab Antwort
dn = T - 18.85; dt = np.arange(int(dn * SR)) / SR
drone = (np.sin(2 * np.pi * 55 * dt) + 0.7 * np.sin(2 * np.pi * 55.6 * dt) + 0.4 * np.sin(2 * np.pi * 82.4 * dt + 0.5 * np.sin(2 * np.pi * 0.2 * dt))) + lp(noise(dn), 220) * 0.6
drone *= np.minimum(1, dt / 2.5) * (1 - 0.35 * ((dt > 26.6 - 18.85)))
put(drone / np.max(np.abs(drone)), 18.85, -20)
# Papier
put(paper(1.3), 19.9, -15, -0.1)
put(bp(noise(0.25), 1500, 7000) * np.hanning(int(0.25 * SR)), 21.65, -20)  # Aufheben
put(paper(0.7), 22.0, -19)  # Auffalten
# Herzschlag
for tt in np.arange(20.2, 26.4, 0.86): put(heart(), tt, -16)
# Tinnitus-Riser
rs = 4.4; rt = np.arange(int(rs * SR)) / SR
riser = np.sin(2 * np.pi * (3200 + 900 * rt / rs) * rt) * (rt / rs) ** 2 * 0.25 + hp(noise(rs), 5000) * (rt / rs) ** 3 * 0.3
put(riser * (1 - np.clip((rt - rs + 0.05) / 0.05, 0, 1)), 22.1, -26)
# Szene 8: Sofa + Lampen-Klick
put(creak(0.7, 230, 190), 26.45, -18, 0.4)
put(bp(noise(0.04), 1500, 6000) * env_exp(int(0.04 * SR), 0.005), 26.6, -14, 0.4)
put(sub_hit(1.4, 70, 35), 26.62, -14)
# Endkarte
put(sub_hit(1.8, 50, 30), 30.42, -10)

# ---------- Stimmen ----------
room = reverb_ir(0.6, 0.12, 300, 7000)
for l in TL['lines']:
    v = load(l['file']); v = hp(v, 90)
    if l['speaker'] == 'du': v = v * 1.0; v = reverb(np.pad(v, (0, int(0.5 * SR))), room, 0.12); g = -2.5
    else:
        wet = 0.28 if l['id'] in ('m5', 'm6') else 0.1; v = reverb(np.pad(v, (0, int(0.6 * SR))), room, wet); g = -2.0
    put(v / (np.max(np.abs(v)) + 1e-9), l['start'], g, 0.15 if l['id'] in ('m5', 'm6') else 0.0)

# harter Schnitt vor Endkarte
a, b = int(30.39 * SR), int(30.415 * SR)
L[a:b] = 0; R[a:b] = 0
mx = max(np.max(np.abs(L)), np.max(np.abs(R))); L /= mx * 1.05; R /= mx * 1.05
st = (np.stack([L, R], 1) * 32767).astype(np.int16)
w = wave.open('audio/mix_raw.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(st.tobytes()); w.close()
print('mix ok', T, 's')
