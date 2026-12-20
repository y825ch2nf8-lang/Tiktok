"""Baut timeline.json: Szenenzeiten, Sprachzeilen (Start, Dauer, Woerter, Lippen-Huellkurve)."""
import json, wave, numpy as np
FPS = 30
TOTAL = 32.4
SCENES = [  # (id, start, end)
 ("s1_einzug",0.0,3.6),("s2_tour",3.6,7.4),("s3_tuer4",7.4,10.9),("s4_regel",10.9,14.3),
 ("s5_nacht",14.3,18.4),("s6_antwort",18.4,21.9),("s7_zettel",21.9,26.6),("s8_malte",26.6,30.4),
 ("end",30.4,TOTAL)]
LINES = [  # id, take, speaker, start, text
 ("m1",1,"malte",0.5,"Da bist du ja! Schuhe egal."),
 ("m2",1,"malte",3.7,"Küche, Bad, dein Zimmer."),
 ("d1",1,"du",5.85,"Und Tür vier?"),
 ("m3",1,"malte",8.9,"…Ist nur Abstellraum."),
 ("m4",1,"malte",11.1,"Darum so billig. Regel drei."),
 ("d2",1,"du",22.2,"„Hilf mir. Er schläft.“"),
 ("d3",1,"du",24.6,"Abstellräume schreiben nicht."),
 ("m5",1,"malte",27.0,"Alles okay?"),
 ("m6",1,"malte",28.4,"…Ist nur Abstellraum."),
]
def load(path):
    w=wave.open(path); n=w.getnframes(); sr=w.getframerate()
    a=np.frombuffer(w.readframes(n),dtype=np.int16).astype(np.float32)/32768
    return a,sr
out={"fps":FPS,"total":TOTAL,"scenes":[{"id":i,"start":s,"end":e} for i,s,e in SCENES],"lines":[]}
for lid,take,spk,start,text in LINES:
    f=f"audio/voice/{lid}_t{take}.wav"; a,sr=load(f); dur=len(a)/sr
    hop=sr//FPS; env=[]
    for i in range(0,len(a),hop):
        env.append(float(np.sqrt(np.mean(a[i:i+hop]**2)+1e-12)))
    env=np.array(env); env=np.clip(env/ (np.percentile(env,95)+1e-6),0,1)
    env=np.convolve(env,[0.25,0.5,0.25],mode="same")
    words=text.split(); weights=[max(2,len(w.strip('„“…?!.,'))) for w in words]; tot=sum(weights); t=start; ws=[]
    for w,wt in zip(words,weights):
        d=dur*wt/tot; ws.append({"w":w,"t":round(t,3)}); t+=d
    out["lines"].append({"id":lid,"file":f,"speaker":spk,"start":start,"dur":round(dur,3),"text":text,"words":ws,"env":[round(x,3) for x in env]})
    print(lid,spk,start,round(dur,2),"->",round(start+dur,2))
json.dump(out,open("timeline.json","w"),ensure_ascii=False,indent=1)
