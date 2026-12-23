# Hochskalieren mit Real-ESRGAN (nur Gewichte), in Kacheln; mischt mit dem Original, damit Haut natürlich bleibt
import sys,time,numpy as np,ncnn
from PIL import Image,ImageFilter
ein,aus,modell,ziel,anteil=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]),float(sys.argv[5])
net=ncnn.Net(); net.opt.num_threads=4; net.load_param(f'modell/realesrgan-x4{modell}.param'); net.load_model(f'modell/realesrgan-x4{modell}.bin')
im=Image.open(ein).convert('RGB')
if len(sys.argv)>6: im=im.crop([int(x) for x in sys.argv[6].split(',')])
a=np.asarray(im,np.float32)/255; H,W=a.shape[:2]; T,P=192,10; out=np.zeros((H*4,W*4,3),np.float32); t0=time.time()
for y in range(0,H,T):
    for x in range(0,W,T):
        y0,x0,y1,x1=max(0,y-P),max(0,x-P),min(H,y+T+P),min(W,x+T+P)
        k=np.ascontiguousarray(a[y0:y1,x0:x1].transpose(2,0,1)); m=ncnn.Mat(k).clone(); ex=net.create_extractor(); ex.input('data',m); _,o=ex.extract('output'); o=np.array(o,copy=True).transpose(1,2,0)
        h,w=min(T,H-y),min(T,W-x); out[y*4:(y+h)*4,x*4:(x+w)*4]=o[(y-y0)*4:(y-y0+h)*4,(x-x0)*4:(x-x0+w)*4]
g=(round(W*ziel),round(H*ziel)); n=Image.fromarray((out.clip(0,1)*255).astype('uint8')).resize(g,Image.LANCZOS)
Image.blend(im.resize(g,Image.LANCZOS),n,anteil).save(aus); print(aus,g,round(time.time()-t0),'s')
