"""Baut timeline.json (v3, ~53 s): Szenen, Sprachzeilen (Lippen-Huellkurve) und Untertitel-Segmente."""
import json, wave, numpy as np
FPS = 30
TOTAL = 53.0
SCENES = [("s0_bett",0.0,6.0),("s1_einzug",6.0,7.5),("s2_tour",7.5,11.3),("s3_tuer4",11.3,14.8),("s4_regel",14.8,18.2),
 ("s5_bett2",18.2,26.3),("s6_zeit",26.3,29.3),("s7_flur",29.3,37.8),("s8_zettel",37.8,44.7),("s9_sofa",44.7,46.1),
 ("s10_malte",46.1,50.6),("end",50.6,TOTAL)]
# id, speaker, start, text, [ElevenLabs-Wortzeiten relativ] oder None (dann proportional)
LINES = [
 ("n1","du",0.9,"Erste Nacht. Und ich denk nur an Tür vier.",[.16,.56,1.68,1.92,2.08,2.4,2.64,2.8,3.12],[2]),
 ("m1s","malte",6.2,"Da bist du ja!",None,[]),
 ("m2","malte",7.75,"Küche, Bad, dein Zimmer.",None,[]),
 ("d1","du",9.85,"Und Tür vier?",None,[]),
 ("m3","malte",12.8,"…Ist nur Abstellraum.",None,[]),
 ("m4","malte",15.0,"Darum so billig. Regel drei.",None,[]),
 ("n2","du",21.0,"Zweimal. Wie heute Mittag. Wer klopft bei 'nem Abstellraum?",[.24,1.6,1.8,2.16,3.28,3.52,3.92,4.04,4.36],[4]),
 ("n3","du",26.6,"Okay. Ich muss es wissen.",[.24,1.44,1.76,2.0,2.16],[]),
 ("n4","du",31.3,"Er schläft.",[.24,.48],[]),
 ("n5","du",33.4,"Wenn da nix ist, klopft auch keiner zurück.",[.08,.32,.44,.88,1.36,1.733,1.88,2.24],[]),
 ("d2","du",40.8,"„Hilf mir. Er schläft.“",None,[]),
 ("d3","du",43.0,"Abstellräume schreiben nicht.",None,[]),
 ("m5","malte",46.6,"Alles okay?",None,[]),
 ("m6","malte",48.2,"…Ist nur Abstellraum.",None,[]),
]
def load(path):
    w=wave.open(path); n=w.getnframes(); sr=w.getframerate()
    return np.frombuffer(w.readframes(n),dtype=np.int16).astype(np.float32)/32768, sr
out={"fps":FPS,"total":TOTAL,"scenes":[{"id":i,"start":s,"end":e} for i,s,e in SCENES],"lines":[],"subs":[]}
for lid,spk,start,text,wt,splits in LINES:
    f=f"audio/voice/{lid}_t1.wav"; a,sr=load(f); dur=len(a)/sr
    hop=sr//FPS; env=np.array([float(np.sqrt(np.mean(a[i:i+hop]**2)+1e-12)) for i in range(0,len(a),hop)])
    env=np.clip(env/(np.percentile(env,95)+1e-6),0,1); env=np.convolve(env,[0.25,0.5,0.25],mode="same")
    words=text.split()
    if wt: times=[start+x for x in wt]
    else:
        weights=[max(2,len(w.strip('„“…?!.,'))) for w in words]; tot=sum(weights); t=start; times=[]
        for x in weights: times.append(t); t+=dur*x/tot
    ws=[{"w":w,"t":round(t,3)} for w,t in zip(words,times)]
    out["lines"].append({"id":lid,"file":f,"speaker":spk,"start":start,"dur":round(dur,3),"text":text,"env":[round(x,3) for x in env]})
    cuts=[0]+splits+[len(ws)]
    for k in range(len(cuts)-1):
        seg=ws[cuts[k]:cuts[k+1]]; end=(ws[cuts[k+1]]["t"]-0.05) if cuts[k+1]<len(ws) else start+dur+0.25
        out["subs"].append({"id":f"{lid}_{k}","speaker":spk,"start":seg[0]["t"],"end":round(end,3),"words":seg})
    print(f"{lid:4} {spk:5} {start:5.2f} {dur:4.2f} -> {start+dur:5.2f}  {text}")
json.dump(out,open("timeline.json","w"),ensure_ascii=False,indent=1)
