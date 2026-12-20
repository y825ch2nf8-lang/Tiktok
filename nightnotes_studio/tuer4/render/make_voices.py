"""Erzeugt alle Sprachzeilen fuer Tuer 4 / Part 1 ueber die ElevenLabs-API.
Auth uebernimmt der Proxy (kein Key im Code)."""
import json, subprocess, sys, os
MALTE = "VfezvqfI7BtwvHPARZaq"   # Lukas - Calm and Graceful
DU    = "JDXBO1etYlVlJZRMoYzH"   # Marius - Young Calm
LINES = [
 ("m1", MALTE, "Da bist du ja! Schuhe egal.", "eleven_multilingual_v2", dict(stability=0.4, similarity_boost=0.8, style=0.35)),
 ("m2", MALTE, "Küche, Bad, dein Zimmer.",     "eleven_multilingual_v2", dict(stability=0.5, similarity_boost=0.8, style=0.2)),
 ("d1", DU,    "Und Tür vier?",                "eleven_multilingual_v2", dict(stability=0.5, similarity_boost=0.8, style=0.2)),
 ("m3", MALTE, "... Ist nur Abstellraum.",     "eleven_multilingual_v2", dict(stability=0.55, similarity_boost=0.8, style=0.3)),
 ("m4", MALTE, "Darum so billig. Regel drei.", "eleven_multilingual_v2", dict(stability=0.5, similarity_boost=0.8, style=0.3)),
 ("d2", DU,    "[whispers] Hilf mir. Er schläft.",        "eleven_v3", dict(stability=0.5, similarity_boost=0.8)),
 ("d3", DU,    "[whispers] Abstellräume schreiben nicht.", "eleven_v3", dict(stability=0.5, similarity_boost=0.8)),
 ("m5", MALTE, "Alles okay?",                  "eleven_multilingual_v2", dict(stability=0.45, similarity_boost=0.8, style=0.35)),
 ("m6", MALTE, "... Ist nur Abstellraum.",     "eleven_multilingual_v2", dict(stability=0.35, similarity_boost=0.8, style=0.5)),
]
only = set(sys.argv[1:])
for key, vid, text, model, vs in LINES:
    if only and key not in only: continue
    out = f"audio/voice/{key}.mp3"
    body = json.dumps({"text": text, "model_id": model, "language_code": "de", "voice_settings": vs})
    r = subprocess.run(["curl","-sS","-o",out,"-w","%{http_code}","-X","POST",
        f"https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_44100_128",
        "-H","Content-Type: application/json","-H","xi-api-key: dummy","--data-binary",body],
        capture_output=True,text=True)
    code=r.stdout.strip()
    if code!="200":
        print(key,"FEHLER",code,open(out,errors='ignore').read()[:300]); continue
    d=subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",out],capture_output=True,text=True).stdout.strip()
    print(key, code, d, "s")
