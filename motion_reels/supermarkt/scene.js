import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const W=1080,H=1920,T=await (await fetch('timeline.json')).json();
await Promise.all([document.fonts.load('700 80px PJ'),document.fonts.load('800 80px PJ')]);
const C={blue:'#1238D6',tom:'#FF4326',yel:'#FFD21F',cream:'#F6F2E9',ink:'#10131f'};

// ---------- Hilfen
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
const pr=(t,a,b)=>cl((t-a)/(b-a));
const out=x=>1-Math.pow(1-x,4), io=x=>x<.5?8*x**4:1-Math.pow(-2*x+2,4)/2, inn=x=>x*x*x;
const spr=t=>t<=0?0:1-Math.exp(-7.5*t)*Math.cos(11*t);
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const V=(x,y,z)=>new THREE.Vector3(x,y,z);

const R=new THREE.WebGLRenderer({antialias:true,alpha:true});
R.setSize(W,H);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
R.toneMapping=THREE.NeutralToneMapping;R.toneMappingExposure=1.08;
const env=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),.03).texture;
function mkScene(int=.55){const s=new THREE.Scene();s.environment=env;s.environmentIntensity=int;return s}
function sun(s,x,y,z,i,r){const l=new THREE.DirectionalLight('#fff4e2',i);l.position.set(x,y,z);l.castShadow=true;
 l.shadow.mapSize.set(2048,2048);Object.assign(l.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.1,far:80});l.shadow.radius=7;l.shadow.bias=-.0006;l.shadow.normalBias=.02;s.add(l);return l}
const std=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.5,...o});
function mesh(g,m,x=0,y=0,z=0){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o}
function tex(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
function ctext(g,s,x,y,px,col,w=800,al='center'){g.font=`${w} ${px}px PJ`;g.fillStyle=col;g.textAlign=al;g.textBaseline='middle';g.fillText(s,x,y)}

// ---------- Milchpackung
function milk(){
 const G=new THREE.Group(),w=1,h=1.62,gb=.5;
 const wave=(g,W2,H2,ph)=>{g.fillStyle='#fbfaf5';g.fillRect(0,0,W2,H2);g.fillStyle='#1746F0';g.beginPath();g.moveTo(0,H2);
  for(let x=0;x<=W2;x+=8)g.lineTo(x,H2*.70+Math.sin(x/W2*Math.PI*2+ph)*H2*.035);g.lineTo(W2,H2);g.fill();
  g.fillStyle='#8FB4FF';g.beginPath();for(let x=0;x<=W2;x+=8)g.lineTo(x,H2*.675+Math.sin(x/W2*Math.PI*2+ph)*H2*.035);
  for(let x=W2;x>=0;x-=8)g.lineTo(x,H2*.70+Math.sin(x/W2*Math.PI*2+ph)*H2*.035);g.fill()};
 const front=tex(800,1296,(g,a,b)=>{wave(g,a,b,0);ctext(g,'Milch',a/2,330,225,'#1746F0');ctext(g,'frisch & einfach',a/2,490,56,C.ink,700);
  g.fillStyle='#1746F0';g.beginPath();g.moveTo(a/2,590);g.bezierCurveTo(a/2+20,650,a/2+85,700,a/2+85,760);g.arc(a/2,760,85,0,Math.PI);g.bezierCurveTo(a/2-85,700,a/2-20,650,a/2,590);g.fill();
  g.strokeStyle='#fff';g.lineWidth=13;g.lineCap='round';g.beginPath();g.arc(a/2,762,54,.25,1.25);g.stroke();
  ctext(g,'1 Liter',a/2,1130,92,'#fff')});
 const side=tex(800,1296,(g,a,b)=>{wave(g,a,b,0);ctext(g,'3,5 %',a/2,300,150,'#1746F0');ctext(g,'Fett',a/2,430,64,C.ink,700);
  g.fillStyle=C.ink;let x=200;while(x<600){const q=4+rnd()*13;g.fillRect(x,560,q,190);x+=q+5+rnd()*11}ctext(g,'1 Liter',a/2,1130,92,'#fff')});
 const m=t=>new THREE.MeshPhysicalMaterial({map:t,roughness:.38,clearcoat:.35,clearcoatRoughness:.3}),p=new THREE.MeshPhysicalMaterial({color:'#fbfaf5',roughness:.4,clearcoat:.3,side:2});
 const bl=new THREE.MeshPhysicalMaterial({color:'#1746F0',roughness:.35,clearcoat:.4,side:2});
 G.add(mesh(new RoundedBoxGeometry(w,h,w,5,.035),[m(side),m(side),p,p,m(front),m(front)],0,h/2,0));
 const a=w/2-.012,y0=h-.02,y1=h+gb,g=new THREE.BufferGeometry(),q=[];
 const tri=(...v)=>v.forEach(k=>q.push(...k));
 const A=[-a,y0,a],B=[a,y0,a],D=[a,y0,-a],E=[-a,y0,-a],L=[-a,y1,.015],M=[a,y1,.015],L2=[-a,y1,-.015],M2=[a,y1,-.015],PR=[a-.2,y0+gb*.62,0],PL=[-a+.2,y0+gb*.62,0];
 tri(A,B,M,A,M,L,D,E,L2,D,L2,M2,B,D,PR,B,PR,M,D,M2,PR,E,A,PL,A,L,PL,E,PL,L2);
 g.setAttribute('position',new THREE.Float32BufferAttribute(q,3));g.computeVertexNormals();G.add(mesh(g,p));
 G.add(mesh(new RoundedBoxGeometry(w-.02,.2,.05,3,.015),bl,0,y1+.08,0));
 const cap=new THREE.Group();cap.add(mesh(new THREE.CylinderGeometry(.17,.17,.12,48),bl,0,.07,0),mesh(new THREE.CylinderGeometry(.2,.2,.03,48),p,0,.0,0));
 for(let i=0;i<28;i++){const k=i/28*Math.PI*2;cap.add(mesh(new THREE.BoxGeometry(.012,.1,.014),bl,Math.cos(k)*.172,.07,Math.sin(k)*.172))}
 cap.position.set(0,y0+gb*.47,a*.54);cap.rotation.x=Math.atan2(gb,a);G.add(cap);
 const o=new THREE.Group();G.position.y=-(h+gb)/2;o.add(G);return o}

// ---------- Szene A
const sA=mkScene(.6),camA=new THREE.PerspectiveCamera(26,W/H,.1,100);camA.position.set(0,.9,11.6);camA.lookAt(0,.5,0);
sun(sA,3,5,6,2.3,4);{const l=new THREE.DirectionalLight('#7fa0ff',3.2);l.position.set(-5,2,-3);sA.add(l)}
const mA=milk();sA.add(mA);

// ---------- Szene B: Marktplan
const sB=mkScene(.55),camB=new THREE.PerspectiveCamera(34,W/H,.1,200);sun(sB,-9,20,9,2.4,19);
{const f=mesh(new RoundedBoxGeometry(12,.5,27,4,.22),std('#ffffff',{roughness:.75}),0,-.25,0);sB.add(f);
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(90,90),new THREE.ShadowMaterial({opacity:.16}));sh.rotation.x=-Math.PI/2;sh.position.y=-1.3;sh.receiveShadow=true;sB.add(sh);
 for(let i=-5;i<=5;i++)sB.add(Object.assign(mesh(new THREE.BoxGeometry(.02,.004,26.2),std('#e6e1d6'),i*1.05,.004,0),{castShadow:false}));
 for(let i=-12;i<=12;i++)sB.add(Object.assign(mesh(new THREE.BoxGeometry(11.2,.004,.02),std('#e6e1d6'),0,.004,i*1.05),{castShadow:false}))}
const pal=['#FF4326','#FFD21F','#1746F0','#12A150','#FF8A1F','#F45BA0','#6B3FE0','#23B5D3'].map(c=>new THREE.Color(c));
{const items=[];const rows=[[8,-1],[4.6,1],[1.2,-1],[-2.2,1],[-5.6,-1]];
 for(const [z,s] of rows){const x0=s*1.55,len=8.3;
  sB.add(mesh(new RoundedBoxGeometry(len,.14,1.3,3,.05),std('#2a3050'),x0,.07,z));sB.add(mesh(new RoundedBoxGeometry(len,1.7,.12,3,.05),std('#39406a'),x0,.9,z));
  for(const y of [.72,1.32])sB.add(mesh(new RoundedBoxGeometry(len,.06,1.15,2,.02),std('#dfe3f2'),x0,y,z));
  for(const y of [.14,.75,1.35])for(const d of [1,-1]){let x=x0-len/2+.2;while(x<x0+len/2-.35){const c=pal[Math.floor(rnd()*8)],n=2+Math.floor(rnd()*3),w=.2+rnd()*.14,h=.3+rnd()*.2;
   for(let k=0;k<n&&x<x0+len/2-.25;k++){items.push([x+w/2,y+h/2,z+d*.33,w*.9,h,.36,c]);x+=w}x+=.04}}}
 const im=new THREE.InstancedMesh(new RoundedBoxGeometry(1,1,1,2,.07),std('#fff',{roughness:.42}),items.length),mt=new THREE.Matrix4();
 items.forEach((i,k)=>{mt.compose(V(i[0],i[1],i[2]),new THREE.Quaternion(),V(i[3],i[4],i[5]));im.setMatrixAt(k,mt);im.setColorAt(k,i[6])});im.castShadow=im.receiveShadow=true;sB.add(im)}
{const k=mesh(new RoundedBoxGeometry(6.4,2.9,1.3,4,.12),std('#1746F0'),0,1.45,-11.9);sB.add(k);
 sB.add(mesh(new RoundedBoxGeometry(5.9,2.2,.1,3,.05),new THREE.MeshStandardMaterial({color:'#eaf3ff',emissive:'#cfe4ff',emissiveIntensity:.7}),0,1.35,-11.27))}
const mB=milk();mB.scale.setScalar(1.25);sB.add(mB);
const pts=[V(4.6,.16,11.4),V(4.6,.16,9.4),V(4.2,.16,6.4),V(0,.16,6.3),V(-4.3,.16,6.2),V(-4.5,.16,4),V(-4,.16,2.9),V(0,.16,2.9),V(4.1,.16,2.8),V(4.5,.16,1),V(4,.16,-.5),V(0,.16,-.5),V(-4.1,.16,-.6),V(-4.5,.16,-2.4),V(-4,.16,-3.9),V(0,.16,-3.9),V(4.1,.16,-4),V(4.5,.16,-6),V(3.6,.16,-7.8),V(1,.16,-8.1),V(0,.16,-9.2)];
const curve=new THREE.CatmullRomCurve3(pts,false,'centripetal'),tube=mesh(new THREE.TubeGeometry(curve,900,.17,12),new THREE.MeshStandardMaterial({color:C.tom,emissive:C.tom,emissiveIntensity:.35,roughness:.5}));sB.add(tube);
const head=mesh(new THREE.SphereGeometry(.42,40,30),std(C.tom,{roughness:.25}));sB.add(head);
const ring=[0,1].map(()=>{const r=new THREE.Mesh(new THREE.RingGeometry(.93,1,80),new THREE.MeshBasicMaterial({color:C.tom,transparent:true,side:2}));r.rotation.x=-Math.PI/2;r.position.set(0,.05,-9.95);sB.add(r);return r});

// ---------- Szene C: Einkaufswagen
const sC=mkScene(.75),camC=new THREE.PerspectiveCamera(27,W/H,.1,100);sun(sC,-3,8,5,2.2,5);
{const sh=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.ShadowMaterial({opacity:.2,color:'#5a3c00'}));sh.rotation.x=-Math.PI/2;sh.receiveShadow=true;sC.add(sh)}
const cart=new THREE.Group();sC.add(cart);
{const chrome=new THREE.MeshStandardMaterial({color:'#c9cfda',metalness:.95,roughness:.22}),red=std(C.tom,{roughness:.35}),rub=std('#1b1e2a',{roughness:.6});
 const bar=(a,b,r=.012,m=chrome)=>{const d=b.clone().sub(a),o=mesh(new THREE.CylinderGeometry(r,r,d.length(),10),m);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());cart.add(o);return o};
 const y0=.72,y1=1.72,cor=k=>{const X0=mix(-.78,-1.02,k),X1=mix(.86,1.2,k),Z=mix(.47,.62,k),y=mix(y0,y1,k);return [V(X0,y,-Z),V(X1,y,-Z*.88),V(X1,y,Z*.88),V(X0,y,Z)]};
 for(const [k,r] of [[0,.022],[.2,.01],[.4,.01],[.6,.01],[.8,.01],[1,.034]]){const c=cor(k);for(let i=0;i<4;i++)bar(c[i],c[(i+1)%4],r);if(k==1||k==0)c.forEach(p=>cart.add(mesh(new THREE.SphereGeometry(r,14,10),chrome,p.x,p.y,p.z)))}
 const a=cor(0),b=cor(1);for(let i=0;i<4;i++){const n=i%2?9:15;for(let j=0;j<=n;j++)bar(a[i].clone().lerp(a[(i+1)%4],j/n),b[i].clone().lerp(b[(i+1)%4],j/n),.009)}
 for(let j=0;j<=12;j++){bar(a[0].clone().lerp(a[1],j/12),a[3].clone().lerp(a[2],j/12),.009)}
 for(const s of [1,-1]){bar(V(-1.02,1.72,.6*s),V(-1.36,1.92,.6*s),.03);bar(V(-.78,.72,.47*s),V(-.95,.24,.5*s),.03);bar(V(-.95,.24,.5*s),V(1,.24,.42*s),.03);bar(V(.86,.72,.41*s),V(-.2,.24,.46*s),.022);
  for(const x of [-.9,.95]){cart.add(mesh(new THREE.CylinderGeometry(.13,.13,.07,32).rotateX(Math.PI/2),rub,x,.13,.46*s));cart.add(mesh(new THREE.CylinderGeometry(.05,.05,.09,20).rotateX(Math.PI/2),chrome,x,.13,.46*s))}}
 bar(V(-1.36,1.92,-.66),V(-1.36,1.92,.66),.055,red)}
const box=(w,h,d,bg,fg,label,px=120)=>{const t=tex(512,Math.round(512*h/w),(g,a,b)=>{g.fillStyle=bg;g.fillRect(0,0,a,b);g.fillStyle=fg;g.globalAlpha=.22;g.beginPath();g.arc(a*.5,b*.66,a*.36,0,7);g.fill();g.globalAlpha=1;
   g.beginPath();g.arc(a*.5,b*.66,a*.24,0,7);g.fill();ctext(g,label,a/2,b*.2,px,fg)}),m=std('#fff',{map:t}),p=std(bg);return mesh(new RoundedBoxGeometry(w,h,d,3,.018),[p,p,p,p,m,m])};
const lathe=(ps,m)=>mesh(new THREE.LatheGeometry(ps.map(p=>new THREE.Vector2(...p)),40),m);
const lab=(bg,fg,l,px=110)=>tex(1024,300,(g,a,b)=>{g.fillStyle=bg;g.fillRect(0,0,a,b);for(let i=0;i<3;i++)ctext(g,l,a*(i+.5)/3,b/2,px,fg)});
const can=(c,l)=>{const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.15,.15,.36,40),new THREE.MeshStandardMaterial({map:lab(c,'#fff',l,96),roughness:.35,metalness:.2})),mesh(new THREE.CylinderGeometry(.135,.15,.03,40),std('#d5dae4',{metalness:1,roughness:.25}),0,.195,0),mesh(new THREE.CylinderGeometry(.15,.135,.03,40),std('#d5dae4',{metalness:1,roughness:.25}),0,-.195,0));return g};
const bottle=(c,cap,l)=>{const g=new THREE.Group();g.add(lathe([[0,-.5],[.15,-.5],[.165,-.46],[.165,.12],[.14,.24],[.06,.4],[.055,.5],[0,.5]],new THREE.MeshPhysicalMaterial({color:c,roughness:.12,clearcoat:1})),mesh(new THREE.CylinderGeometry(.168,.168,.26,40,1,true),std('#fff',{map:lab('#fff',c,l)}),0,-.1,0),mesh(new THREE.CylinderGeometry(.066,.066,.09,24),std(cap),0,.53,0));return g};
const chips=(bg,l)=>{const w=.62,h=.8,g=new THREE.BoxGeometry(w,h,.01,26,32,1),p=g.attributes.position;for(let i=0;i<p.count;i++){const u=p.getX(i)/w*2,v=p.getY(i)/h*2,s=Math.sign(p.getZ(i))||1;const b=Math.pow(Math.max(0,(1-Math.abs(u)**3)*(1-Math.abs(v)**4)),.6);
   p.setZ(i,s*(.004+.15*b+.008*Math.sin(u*9+v*5)*b))}g.computeVertexNormals();
  const t=tex(512,660,(c,a,b)=>{c.fillStyle=bg;c.fillRect(0,0,a,b);c.fillStyle='#fff';c.fillRect(0,0,a,34);c.fillRect(0,b-34,a,34);ctext(c,l,a/2,200,132,'#fff');c.fillStyle=C.yel;for(const [x,y,r] of [[180,430,.4],[330,400,-.3],[260,500,.1]]){c.beginPath();c.ellipse(x,y,92,66,r,0,7);c.fill();c.strokeStyle='#e0a900';c.lineWidth=7;c.stroke()}});
  return mesh(g,new THREE.MeshPhysicalMaterial({map:t,roughness:.3,clearcoat:.6}))};
const orange=()=>mesh(new THREE.SphereGeometry(.17,36,28),std('#FF8A1F',{roughness:.55}));
const P=[ // Objekt, Zielplatz, Zieldrehung
 [box(.95,.95,.09,'#12A150','#fff','PIZZA',112),[-.05,1.24,-.3],[-.1,.05,.04]],
 [chips(C.tom,'CHIPS'),[-.52,1.22,.06],[-.18,.25,.2]],
 [can('#1746F0','LIMO'),[.12,.93,.24],[0,3.55,0]],
 [bottle('#7a1fd0',C.yel,'SAFT'),[.6,1.27,-.12],[.05,3.5,-.18]],
 [can('#F45BA0','LIMO'),[.48,.93,.22],[0,3.75,0]],
 [box(.62,.86,.2,C.yel,C.tom,'MÜSLI',118),[.2,1.42,-.04],[-.1,-.14,-.07]],
 [orange(),[-.24,.92,.3],[0,0,0]],
 [box(.6,.3,.06,'#6b3a20','#fff','SCHOKO',96),[.32,1.27,.33],[-.35,.1,.06]],
 [bottle('#12A150','#fff','SPRUDEL'),[-.72,1.42,-.24],[.05,3.55,.2]],
 [chips('#6B3FE0','FLIPS'),[.84,1.62,.08],[-.2,-.2,-.24]],
 [orange(),[-.12,1.34,.3],[0,0,0]],
 [box(.6,.3,.06,'#F45BA0','#fff','KEKSE',104),[-.4,1.72,.22],[-.5,.15,.16]]];
P.forEach(p=>{const o=p[0];p.q=[rnd()*8-4,rnd()*8-4,rnd()*6-3];p.dx=(rnd()-.5)*2.4;cart.add(o)});
const land=T.drops.map(d=>d+.3);
let tot=[0];T.prices.forEach(p=>tot.push(tot.at(-1)+p));

// ---------- 2D
const mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
const sub=mk(),g=sub.getContext('2d'),acc=mk(),ag=acc.getContext('2d',{willReadFrequently:true});document.body.append(acc);
const noise=(()=>{const c=mk(),x=c.getContext('2d'),d=x.createImageData(W,H);for(let i=0;i<d.data.length;i+=4){const v=rnd()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=9}x.putImageData(d,0,0);return c})();
function bg(a,b,cy=.56){const q=g.createRadialGradient(W/2,H*cy,60,W/2,H*cy,1250);q.addColorStop(0,a);q.addColorStop(1,b);g.fillStyle=q;g.fillRect(0,0,W,H)}
function soft(x,y,rx,ry,a,c='0,0,0'){g.save();g.translate(x,y);g.scale(1,ry/rx);const q=g.createRadialGradient(0,0,0,0,0,rx);q.addColorStop(0,`rgba(${c},${a})`);q.addColorStop(.5,`rgba(${c},${a*.45})`);q.addColorStop(1,`rgba(${c},0)`);g.fillStyle=q;g.beginPath();g.arc(0,0,rx,0,7);g.fill();g.restore()}
function shot(s,c){R.render(s,c);g.drawImage(R.domElement,0,0)}
function circle(x,y,r,f){if(r<=0)return;g.save();g.beginPath();g.arc(x,y,r,0,7);g.clip();f();g.restore()}
function words(t){for(const b of T.texts){if(t<b.in-.1||t>b.out+.35)continue;const px=112,lh=132;g.font=`700 ${px}px PJ`;g.letterSpacing='-4px';g.textBaseline='alphabetic';g.textAlign='left';const sp=g.measureText(' ').width+2;
 b.lines.forEach((l,i)=>{const ws=l.map(w=>g.measureText(w[0]).width),tw=ws.reduce((a,c)=>a+c,0)+sp*(l.length-1);let x=(W-tw)/2;const y=b.y+i*lh;
  l.forEach((w,j)=>{const e=spr((t-w[1])*1.15),o=inn(pr(t,b.out+i*.04,b.out+.24+i*.04));if(t>=w[1]&&o<1){g.save();g.globalAlpha=cl((t-w[1])/.1)*(1-o);g.translate(x,y+(1-e)*110-o*170);g.fillStyle=w[2]||b.color;g.fillText(w[0],0,0);g.restore()}x+=ws[j]+sp})})}
 g.letterSpacing='0px'}

function A(t){bg('#2450FF','#071560');
 const go=io(pr(t,T.cutB-.3,T.cutB+.25)),en=spr(t*1.1+.35);
 mA.position.set(0,-.5+Math.sin(t*2.1)*.05+go*1.4,-go*12);mA.rotation.set(.13+Math.sin(t*1.6)*.05-go*.6,-1.5+en*1.05+t*.42+io(pr(t,.85,1.75))*Math.PI*2+go*4,Math.sin(t*1.9)*.05-.05);
 const s=(1.1+.1*out(pr(t,.9,1.3)));mA.scale.setScalar(s);soft(W/2,1700,mix(330,120,go),42,.45*(1-go),'2,6,50');shot(sA,camA)}
function B(t){bg('#FFFDF7','#E9E2D2');const p=io(pr(t,T.cutB+.15,T.cutC-.55));
 const u=cl(p,.001,.999);tube.geometry.setDrawRange(0,Math.floor(900*u)*72);const h=curve.getPointAt(u);head.position.set(h.x,.42,h.z);
 const k=io(pr(t,T.cutB-.25,T.cutB+1.25)),z=io(pr(t,T.cutC-.85,T.cutC+.35));
 camB.position.copy(V(6.5,10,25).lerp(V(3.2,44,33),k).lerp(V(0,9.5,6),z));camB.lookAt(V(2,0,3).lerp(V(0,0,-6.6),k).lerp(V(0,2.6,-10),z));
 const hit=spr((t-(T.cutC-.62))*1.6);mB.position.set(0,1.75+.35*Math.sin(cl(pr(t,T.cutC-.62,T.cutC-.2))*Math.PI),-10);mB.rotation.y=-.35+t*.9;mB.scale.setScalar(1.15+.4*hit);
 ring.forEach((r,i)=>{const q=((t*1.1+i*.5)%1);r.scale.setScalar(1+q*2.2);r.material.opacity=(1-q)*.9});shot(sB,camB);
 const a=1-io(pr(t,T.cutC-.75,T.cutC-.4)),q=g.createLinearGradient(0,0,0,700);q.addColorStop(0,`rgba(250,246,237,${a})`);q.addColorStop(.62,`rgba(250,246,237,${a*.94})`);q.addColorStop(1,'rgba(250,246,237,0)');g.fillStyle=q;g.fillRect(0,0,W,760)}
function Cc(t){bg('#FFE467','#FFC400',.6);const e=spr((t-T.cutC-.02)*1.05);let sh=0,sq=0;land.forEach(l=>{if(t>l){const d=t-l;sh+=Math.exp(-14*d)*Math.sin(60*d)*.014;sq+=Math.exp(-12*d)*Math.sin(26*d)*.022}});
 cart.position.set(mix(-5.5,0,e),sh,0);cart.rotation.set(0,-.52+(t-T.cutC)*.1,(1-e)*.16);cart.scale.set(1+sq*.4,1-sq,1+sq*.4);
 P.forEach((p,i)=>{const o=p[0],q=pr(t,T.drops[i],land[i]);o.visible=q>0;const d=t-land[i],b=d>0?Math.abs(Math.sin(d*13))*Math.exp(-9*d)*.13:0,f=q*q;
  o.position.set(p[1][0]+p.dx*(1-q)*.5,p[1][1]+(1-f)*5.6+b,p[1][2]+(1-q)*.5);o.rotation.set(...p[2].map((r,k)=>r+(1-q)*p.q[k]))});
 const z=out(pr(t,T.cutC,8));camC.position.set(0,3.1,mix(13.2,11.6,z));camC.lookAt(0,1.78,0);price(t);shot(sC,camC);}
function price(t){const n=land.filter(l=>t>l).length;if(!n)return;const l=land[n-1],v=mix(tot[n-1],tot[n],out(pr(t,l,l+.1))),pop=1+.09*Math.exp(-14*(t-l))*Math.cos(20*(t-l)),a=spr((t-land[0])*1.3);
 g.save();g.globalAlpha=cl((t-land[0])/.08);g.translate(W/2,745+(1-a)*150);g.scale(pop,pop);g.letterSpacing='-10px';ctext(g,v.toFixed(2).replace('.',',')+' €',0,0,215,C.ink,800);g.restore();g.letterSpacing='0px'}

function draw(t){g.globalAlpha=1;g.clearRect(0,0,W,H);
 const wB=io(pr(t,T.cutB-.22,T.cutB+.3)),wC=io(pr(t,T.cutC-.2,T.cutC+.28));
 if(wB<1)A(t);if(wB>0&&wC<1)circle(W/2,1010,wB*1450,()=>B(t));
 if(wB>0&&wB<1){const go=io(pr(t,T.cutB-.3,T.cutB+.25));if(go<.97){R.render(sA,camA);g.drawImage(R.domElement,0,0)}}
 if(wC>0)circle(W/2,1010,wC*1450,()=>Cc(t));words(t)}
window.frame=(f,n=6)=>{const S=.55/T.fps;for(let i=0;i<n;i++){draw(Math.max(0,f/T.fps+(i/n-.5)*S));ag.globalAlpha=1/(i+1);ag.drawImage(sub,0,0)}ag.globalAlpha=1;ag.drawImage(noise,0,0);return acc.toDataURL('image/jpeg',.96)};
window.sfx={land,...T};window.ready=1;
