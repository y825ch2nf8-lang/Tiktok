"""Soundeffekte (ohne Musik) passend zu timeline.json -> sfx.wav"""
import json,sys,wave,numpy as np
T=json.load(open(sys.path[0]+'/timeline.json'));SR=48000;N=int(T['duration']*SR);L=np.zeros(N+SR*2);Rr=L.copy();rng=np.random.default_rng(3)
def add(x,t,v=1,pan=0):
    i=int(max(t,0)*SR);L[i:i+len(x)]+=x*v*(1-max(pan,0));Rr[i:i+len(x)]+=x*v*(1+min(pan,0))
def tt(d):return np.arange(int(d*SR))/SR
def band(x,f0,f1):
    F=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/SR);F*=np.exp(-np.log(np.maximum(f,1)/np.sqrt(f0*f1))**2/(2*(np.log(f1/f0)/2.4)**2));return np.fft.irfft(F,len(x))
def whoosh(d,lo=300,hi=3500,peak=.55):
    t=tt(d);n=rng.standard_normal(len(t));a=band(n,lo,lo*3);b=band(n,hi/3,hi);u=t/d;e=np.where(u<peak,(u/peak)**2.2,((1-u)/(1-peak))**1.8);x=(a*(1-e)+b*e)*e;return x/np.abs(x).max()
def pop(f=520,d=.07):
    t=tt(d);return np.sin(2*np.pi*(f*t+f*.02*(1-np.exp(-60*t))))*np.exp(-60*t)*np.minimum(t/.002,1)
def thud(f=95,d=.22,nz=.35):
    t=tt(d);x=np.sin(2*np.pi*(f*t+2.2*(1-np.exp(-35*t))))*np.exp(-20*t);x+=nz*band(rng.standard_normal(len(t)),500,2600)*np.exp(-55*t)*3;return x*np.minimum(t/.001,1)
def beep(f=1950,d=.085):
    t=tt(d);e=np.minimum(t/.004,1)*np.minimum((d-t)/.02,1);return (np.sin(2*np.pi*f*t)+.25*np.sin(4*np.pi*f*t))*e
def bell(f,d=1.0):
    t=tt(d);return sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-k*t) for m,a,k in((1,1,5),(2.01,.45,8),(3.9,.2,14)))*np.minimum(t/.002,1)
def rattle(d):
    x=np.zeros(int(d*SR));
    for k in range(int(d*38)):
        i=int(rng.random()*(len(x)-3000));t=tt(.05);f=rng.uniform(2300,6200);x[i:i+len(t)]+=np.sin(2*np.pi*f*t)*np.exp(-110*t)*rng.uniform(.2,1)
    return x*np.linspace(1,.15,len(x))
B,C=T['cutB'],T['cutC'];add(thud(80,.3,.1),0,.5);add(whoosh(.35),0,.18)
for b in T['texts']:
    for l in b['lines']:
        for w in l:
            if w[1]>=0:add(pop(430+rng.uniform(-30,30)),w[1],.13)
add(whoosh(.95,250,2600,.5),.82,.3,-.2);add(whoosh(.75,300,5000,.5),B-.38,.55)
p0,p1=B+.45,C-.65
for i in range(16):
    u=i/15;add(pop(480+u*620,.05),p0+(p1-p0)*(.12+.76*u),.16,.5*np.sin(i*1.3))
add(bell(1318.5),C-.62,.17);add(bell(1975.5),C-.53,.13)
add(whoosh(.7,300,5500,.5),C-.35,.6);add(rattle(.75),C+.02,.2,-.3);add(thud(70,.3,.2),C+.18,.35)
for i,d in enumerate(T['drops']):
    t=d+.3;add(whoosh(.28,500,4000,.85),d+.02,.12);add(thud(rng.uniform(85,125)),t,.55,rng.uniform(-.3,.3));add(beep(1500*2**(i/12)),t+.03,.12);add(rattle(.16),t,.1)
x=np.stack([L,Rr],1)[:N];x[-2400:]*=np.linspace(1,0,2400)[:,None];x=np.tanh(x*1.25);x*=.84/np.abs(x).max()
w=wave.open(sys.argv[1],'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype('<i2').tobytes())
