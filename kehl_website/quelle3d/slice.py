import numpy as np
from PIL import Image, ImageFilter
n=1024; y,x=np.mgrid[-1:1:n*1j,-1:1:n*1j]; r=np.hypot(x,y); a=np.arctan2(y,x); rng=np.random.default_rng(2)
def nz(s,k): return np.asarray(Image.fromarray((rng.random((k,k))*255).astype('uint8')).resize((n,n),3).filter(ImageFilter.GaussianBlur(s)),float)/255
seg=11; jit=nz(20,14)*.35; u=((a+jit*.35)/(2*np.pi)*seg)%1; d=np.minimum(u,1-u)*2*np.pi/seg*r
# Fruchtfleisch mit radialen Saftschläuchen
ru=(np.sin(a*95+nz(6,60)*9)+np.sin(a*61+r*14+nz(8,40)*8))*.25+.5; cell=nz(2,150)
pulp=np.stack([235+20*ru,112+62*ru*cell*1.5,8+26*cell],-1); pith=np.array([250,214,150.]); rind=np.array([236,112,10.])
edge=.862+(nz(12,20)-.5)*.05
m=np.clip((d-.012)/.014,0,1)*np.clip((edge-r)/.02,0,1)*np.clip((r-.085-(nz(8,30)-.5)*.05)/.03,0,1)
im=pith*(1-m[...,None])+pulp*m[...,None]; k=np.clip((r-.945)/.02,0,1)[...,None]; im=im*(1-k)+rind*k
Image.fromarray(np.clip(im,0,255).astype('uint8')).save('slice.png')
