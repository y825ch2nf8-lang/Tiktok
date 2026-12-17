"""Zeitleiste „Der Nachtbote“ Teil 1 → score.json (eine Quelle für Bild UND Ton).
Zeilen-Startzeiten stehen hier; Dauer und Wortzeiten kommen aus den ElevenLabs-Takes."""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
VT = os.path.join(HERE, '..', 'assets', 'voice_takes', 'nachtbote1')
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
# (id, Datei, Start, Sprecher, Untertitel, Filter)
LINES = [
    ('a', 'l01_bote_fuer', 0.55, 'bote', 'Ist für dich.', 'door'),
    ('b', 'l02_du_nix', 2.25, 'du', 'Ich hab nix bestellt.', 'close'),
    ('c', 'l01_bote_fuer', 4.15, 'bote', 'Ist für dich.', 'door'),
    ('d', 'l04_beh_machnicht', 7.95, 'beh', 'Mach nicht auf, Schätzchen.', 'hall'),
    ('e', 'l05_beh_mna', 11.55, 'beh', 'Mach. Nicht. Auf.', 'hall'),
    ('f', 'l06_du_vondir', 15.65, 'echo', 'Ist von dir.', 'hollow'),
    ('g', 'l07_du_schrift', 18.45, 'du', 'Das ist meine Schrift.', 'close'),
    ('h', 'l08_beh_jetzt', 21.15, 'beh', 'Jetzt mach auf, Schätzchen.', 'hall'),
    ('i', 'l09_beh_b', 23.45, 'beh', 'Seit wann machst du dein B so?', 'hall'),
    ('j', 'l10_beh_poll', 26.05, 'beh', 'Bleiben … oder Behrens?', 'hall'),
]
EV = {
    'bell': 0.0, 'countdown0': 2.0, 'lightOff': 10.25,
    'sticker': [5.6, 7.55],          # Aufkleber am Spion (rein, AF rastet, weg)
    'behDoor': [7.25, 7.9],          # Tür gegenüber geht einen Spalt auf
    'keys1': 7.4, 'tap': 11.05, 'thermal': [11.25, 17.0],
    'crouch': [14.7, 15.35], 'slot': 15.4,
    'tiltDown': [17.0, 17.6], 'torch': 17.05, 'pickup': [17.7, 18.35],
    'tiltUp': [20.55, 21.1], 'lightOn': 20.85, 'behOpen': [20.9, 21.6], 'keys2': 23.0,
    'poll': 26.6, 'clockJump': 32.1, 'end': 32.7,
}
out = {'dur': EV['end'], 'ev': EV, 'lines': []}
for i, f, t, who, cap, fx in LINES:
    w = json.load(open(os.path.join(VT, f + '.words.json')))['words']
    out['lines'].append({'id': i, 'file': f, 't': t, 'who': who, 'cap': cap, 'fx': fx, 'd': round(dur(os.path.join(VT, f + '.mp3')), 3), 'words': w})
for a, b in zip(out['lines'], out['lines'][1:]):
    assert a['t'] + a['d'] <= b['t'] + .05, (a['id'], b['id'], a['t'] + a['d'], b['t'])
json.dump(out, open(os.path.join(HERE, 'score.json'), 'w'), ensure_ascii=False, indent=1)
for l in out['lines']: print(l['id'], l['t'], '→', round(l['t'] + l['d'], 2), l['cap'])
