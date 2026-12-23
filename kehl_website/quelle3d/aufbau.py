# Aufbau der mobilen Bar als Bildfolge. Aufruf: python aufbau.py <q|h> <Zielordner/> <Breite> <Höhe> <Samples> <Bild,Bild|alle>
import bpy,bmesh,math,sys,time,os,random
from mathutils import Vector
fmt,out,rx,ry,spp=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]); ANZ=239   # 239 Zeitpunkte; gebraucht werden die geraden und an schnellen Stellen alle, siehe js/app.js
frames=list(range(ANZ)) if sys.argv[6]=='alle' else [int(x) for x in sys.argv[6].split(',')]
random.seed(7); os.makedirs(out,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; D=bpy.data
# ---- Materialien
def mat(n,**k):
    m=D.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
    return m
def L(h): return tuple(((c/12.92) if c<=.04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in (0,2,4)))+(1,)
weiss=mat('weiss',Base_Color=L('f1f0ed'),Roughness=.28,Coat_Weight=.25,Coat_Roughness=.1)
schwarz=mat('schwarz',Base_Color=L('1b1b1c'),Roughness=.6); gummi=mat('gummi',Base_Color=L('161616'),Roughness=.75)
lack=mat('lack',Base_Color=L('0c0c0d'),Roughness=.12,Coat_Weight=1.); chrom=mat('chrom',Base_Color=(.83,.83,.82,1),Metallic=1.,Roughness=.1); stahl=mat('stahl',Base_Color=(.62,.62,.61,1),Metallic=1.,Roughness=.3)
kupfer=mat('kupfer',Base_Color=L('e09a72'),Metallic=1.,Roughness=.16); rotm=mat('rotmatte',Base_Color=L('c0392b'),Roughness=.7); papier=mat('papier',Base_Color=L('ecebe6'),Roughness=.7)
glas=mat('glas',Base_Color=(1,1,1,1),Roughness=0,IOR=1.45,Transmission_Weight=1.); klar=mat('klar',Base_Color=(1,1,1,1),Roughness=0,IOR=1.33,Transmission_Weight=1.)
def saft(h,tr=.9): return mat('saft'+h,Base_Color=L(h),Roughness=0,IOR=1.33,Transmission_Weight=tr)
def matt(h,r=.55,ss=.0): return mat('m'+h,Base_Color=L(h),Roughness=r,Subsurface_Weight=ss,Subsurface_Scale=.01)
# Glas wirft hellen statt schwarzen Schatten
def lichtdurch(m):
    t=m.node_tree; b=t.nodes['Principled BSDF']; o=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]; p=t.nodes.new('ShaderNodeLightPath'); x=t.nodes.new('ShaderNodeMixShader'); tr=t.nodes.new('ShaderNodeBsdfTransparent'); c=b.inputs['Base Color'].default_value; tr.inputs[0].default_value=[.55+.4*v for v in c[:3]]+[1]
    t.links.new(p.outputs['Is Shadow Ray'],x.inputs[0]); t.links.new(b.outputs[0],x.inputs[1]); t.links.new(tr.outputs[0],x.inputs[2]); t.links.new(x.outputs[0],o.inputs[0]); return m
schaum=matt('f4ead9',.8,.3)
def holz(n,c0,c1):
    m=mat(n,Roughness=.5); t=m.node_tree; b=t.nodes['Principled BSDF']; co=t.nodes.new('ShaderNodeTexCoord'); oi=t.nodes.new('ShaderNodeObjectInfo'); add=t.nodes.new('ShaderNodeVectorMath'); mu=t.nodes.new('ShaderNodeVectorMath'); mu.operation='SCALE'; mu.inputs['Scale'].default_value=37
    cb=t.nodes.new('ShaderNodeCombineXYZ'); l=t.links.new
    for i in range(3): l(oi.outputs['Random'],cb.inputs[i])
    l(cb.outputs[0],mu.inputs[0]); l(co.outputs['Object'],add.inputs[0]); l(mu.outputs[0],add.inputs[1]); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(60,60,3.2); l(add.outputs[0],mp.inputs[0])
    no=t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=1.6; no.inputs['Detail'].default_value=7; l(mp.outputs[0],no.inputs['Vector']); r=t.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].position=.3;e[1].position=.7;e[0].color=L(c0);e[1].color=L(c1); l(no.outputs[0],r.inputs[0])
    hs=t.nodes.new('ShaderNodeHueSaturation'); mr=t.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value=.78; mr.inputs[4].default_value=1.12; l(oi.outputs['Random'],mr.inputs[0]); l(mr.outputs[0],hs.inputs['Value']); l(r.outputs[0],hs.inputs['Color']); l(hs.outputs[0],b.inputs['Base Color']); return m
eiche=holz('eiche','7d5130','c08d5c')
def glut(n,c,s):
    m=D.materials.new(n); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=c; e.inputs[1].default_value=s; o=t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0],o.inputs[0]); return m,e
led,ledE=glut('led',(.30,.10,1,1),0); birne,birneE=glut('birne',(1,.72,.42,1),0)
def bildmat(n,p,r=.5):
    m=mat(n,Roughness=r); t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=D.images.load(os.path.abspath(p)); m.node_tree.links.new(t.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); return m
# ---- Bausteine
def ob(n,me,m=None,par=None,loc=(0,0,0),rot=(0,0,0),s=1):
    o=D.objects.new(n,me); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=[math.radians(a) for a in rot]; o.scale=(s,)*3 if not hasattr(s,'__len__') else s; o.parent=par
    if m and not me.materials: me.materials.append(m)
    return o
def leer(loc=(0,0,0),par=None,rz=0,s=1): return ob('e',None,None,par,loc,(0,0,rz),s)
def box(sz,m,loc=(0,0,0),par=None,b=.004,rot=(0,0,0)):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=sz,verts=bm.verts); me=D.meshes.new('b'); bm.to_mesh(me); o=ob('box',me,m,par,loc,rot)
    if b: q=o.modifiers.new('b','BEVEL'); q.width=min(b,min(sz)*.4); q.segments=3
    for p in me.polygons: p.use_smooth=True
    if b: q=o.modifiers.new('w','WEIGHTED_NORMAL')
    return o
def dreh(pts,m,seg=48,sub=0):
    bm=bmesh.new(); vs=[bm.verts.new((max(r,0),0,z)) for r,z in pts]; es=[bm.edges.new((vs[i],vs[i+1])) for i in range(len(vs)-1)]
    bmesh.ops.spin(bm,geom=vs+es,cent=(0,0,0),axis=(0,0,1),angle=2*math.pi,steps=seg); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00001); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=D.meshes.new('d'); bm.to_mesh(me); me.materials.append(m)
    for p in me.polygons: p.use_smooth=True
    me['sub']=sub; return me
def setz(me,par,loc=(0,0,0),rot=(0,0,0),s=1):
    o=ob('d',me,None,par,loc,rot,s)
    if me.get('sub'): q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=me['sub']
    else: q=o.modifiers.new('e','EDGE_SPLIT'); q.split_angle=math.radians(38)
    return o
def rohr(a,b,r,m,par):
    a,b=Vector(a),Vector(b); d=b-a; me=dreh([(0,0),(r,0),(r,d.length),(0,d.length)],m,20); o=setz(me,par,a); o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('Z','Y'); return o
zyl=lambda r,h,m:dreh([(0,0),(r,0),(r,h),(0,h)],m)
# ---- Bewegung: rein = rollt von der Seite herein, hoch/quer = wächst von einer Kante aus, da = entsteht an seinem Platz
teile=[]
def kommt(o,t,d,art='da',w=0): teile.append((o,t,d,art,w,o.location.copy(),o.scale.copy())); return o
# ---- Gin-Flasche (Maße wie gin.py, 1 Einheit = 8,8 cm)
OUT=[(0,0),(.43,0),(.485,.025),(.5,.08),(.5,1.28),(.485,1.42),(.43,1.55),(.33,1.65),(.215,1.715),(.165,1.79),(.155,1.9),(.155,2.2),(.185,2.215),(.185,2.29),(.15,2.3)]
INN=[(.125,2.3),(.125,1.9),(.135,1.8),(.19,1.735),(.31,1.665),(.41,1.55),(.458,1.41),(.47,1.28),(.47,.16),(.44,.115),(0,.10)]
LIQ=[(0,.101),(.4405,.116),(.4715,.161),(.4715,1.28),(.4595,1.41),(.405,1.553),(.36,1.60),(0,1.60)]
fM=dreh(OUT+INN,glas,40,1); kM=dreh([(0,2.06),(.124,2.06),(.124,2.302),(.215,2.304),(.224,2.32),(.224,2.47),(.21,2.5),(0,2.502)],lack,32); lM=[dreh(LIQ,klar,40,1),None,dreh(LIQ,saft('5a0614',1.),40,1)]; lM[1]=lM[0]
def etikett(i):
    bm=bmesh.new(); uv=bm.loops.layers.uv.new(); n=60; A=4.38; r=.507; rows=[]
    for j in range(n+1): a=-A/2+A*j/n; rows.append([bm.verts.new((math.sin(a)*r,-math.cos(a)*r,z)) for z in(.28,1.20)])
    for j in range(n):
        f=bm.faces.new((rows[j][0],rows[j+1][0],rows[j+1][1],rows[j][1])); f.smooth=True
        for l,(u,v) in zip(f.loops,((j/n,0),((j+1)/n,0),((j+1)/n,1),(j/n,1))): l[uv].uv=(u,v)
    me=D.meshes.new('et'); bm.to_mesh(me); me.materials.append(bildmat('et%d'%i,'label%d.png'%i)); return me
eM=[etikett(i) for i in range(3)]
def gin(i,loc,par=None,rz=0):
    e=leer(loc,par,rz,.088); setz(fM,e); setz(lM[i],e); setz(kM,e); ob('et',eM[i],None,e); return e
# andere Flaschen, Gläser
FL=[(0,0),(.034,0),(.037,.004),(.037,.17),(.03,.2),(.015,.225),(.0135,.29),(.0155,.292),(.0155,.3),(0,.3)]
def flasche(h,hut,et):
    a=dreh(FL,mat('fl'+h,Base_Color=L(h),Roughness=.03,IOR=1.4,Transmission_Weight=.75),32); b=dreh([(0,.27),(.016,.27),(.016,.306),(0,.306)],matt(hut,.35),24); c=dreh([(.0376,.05),(.0376,.135)],matt(et,.6),32); return a,b,c
SORT=[flasche('d98a1f','b3261e','f0e4c4'),flasche('7a1420','1a1a1a','e8e2d6'),flasche('2f6b36','c9a03a','f3f0e6'),flasche('f1c33c','23492a','ffffff'),flasche('e4572e','ffffff','f6d9b8')]
def bunt(i,loc,par=None):
    e=leer(loc,par,random.uniform(-25,25)); [setz(m,e) for m in SORT[i%5]]; return e
def becherglas(r,h,w=.0016,b=.006): return dreh([(0,0),(r*.9,0),(r*.94,.002),(r,h),(r-w,h),(r*.94-w,b+.002),(r*.9-w,b),(0,b)],glas)
tumbler=becherglas(.041,.092); hoch=becherglas(.033,.15)
def fuell(r,b,h,m,k=.94): return dreh([(0,b+.0002),(r*k-.0017,b+.0004),(r*(k+(1-k)*.8)-.0017,h),(0,h)],m)
eis=mat('eis',Base_Color=(.96,.98,1,1),Roughness=.08,IOR=1.31,Transmission_Weight=1.)
def drink(art,loc,par=None):
    e=leer(loc,par)
    if art=='rot': setz(tumbler,e); setz(fuell(.041,.006,.058,saft('b3122a',.6)),e); setz(fuell(.0408,.0585,.084,schaum,.985),e); rohr((-.01,0,.08),(.035,.01,.125),.0012,matt('4d6b35'),e)
    if art=='sour': setz(tumbler,e); setz(fuell(.041,.006,.062,saft('e6a52a',.5)),e); setz(fuell(.0408,.0625,.08,schaum,.985),e); setz(zyl(.017,.003,matt('f08a1c')),e,(.028,0,.088),(70,0,20))
    if art=='spritz':
        setz(dreh([(0,0),(.036,0),(.036,.002),(.006,.006),(.0042,.02),(.0042,.09),(.012,.1),(.036,.118),(.044,.15),(.042,.185),(.036,.21),(.0348,.21),(.0408,.185),(.0428,.15),(.035,.12),(.01,.103),(0,.102)],glas),e); setz(dreh([(0,.1025),(.0098,.1035),(.0348,.1205),(.0424,.15),(.0408,.182),(0,.182)],saft('ff5a0a',.75)),e); setz(zyl(.03,.004,matt('f58a12')),e,(.012,-.012,.15),(75,0,30))
        for k in range(3): ob('eis',D.meshes.get('eisw') or box((.02,.02,.02),eis,(0,0,-50)).data,None,e,(random.uniform(-.015,.015),random.uniform(-.015,.015),.168+k*.006),(random.uniform(0,60),30*k,20))
    if art=='coupe': setz(dreh([(0,0),(.034,0),(.034,.002),(.005,.006),(.004,.09),(.02,.1),(.045,.118),(.05,.14),(.0488,.14),(.0438,.119),(.018,.102),(0,.101)],glas),e); setz(dreh([(0,.1015),(.018,.1022),(.0435,.1192),(.048,.135),(0,.137)],schaum),e); setz(zyl(.008,.003,matt('5a4a9c')),e,(.004,0,.137)); setz(zyl(.006,.003,matt('e8b63a')),e,(-.008,.006,.137))
    return e
def gemuese(loc,par=None):
    e=leer(loc,par); setz(becherglas(.034,.075),e); setz(fuell(.034,.006,.028,matt('e2c9a4',.7)),e)
    for k in range(9):
        a=k*2.4; r=.018*math.sqrt((k+.5)/9); c=['e8761c','5d9438','cf2b1f','e8761c','8fb552'][k%5]; box((.0105,.0105,.085+.015*random.random()),matt(c,.4,.2),(r*math.cos(a),r*math.sin(a),.068),e,.001,(8*math.sin(a),-8*math.cos(a),a*50))
    return e
# ================= Szene =================
W,T,H=1.52,.62,1.13; TH=.92
def modul(x,sx,i0):
    e=leer((x,0,0)); w=W; s=.05
    for q in(-1,1): box((s,T,TH-.09),weiss,(q*(w/2-s/2),0,.09+(TH-.09)/2),e); box((s-.001,.30,H-TH+.01),weiss,(q*(w/2-s/2),-T/2+.151,TH+(H-TH)/2-.005),e)
    box((w-2*s,T-.03,.03),weiss,(0,0,.115),e); box((w-2*s,.02,.74),schwarz,(0,-T/2+.045,.13+.37),e,.001)
    for q in(-1,1):
        for y in(-.22,.22):
            r=setz(dreh([(0,-.014),(.036,-.014),(.04,-.01),(.04,.01),(.036,.014),(0,.014)],gummi,32),e,(q*(w/2-.09),y,.04),(90,0,90)); box((.045,.05,.03),stahl,(q*(w/2-.09),y,.088),e,.003)
    kommt(e,-.15,.27,'rein',sx*4.4)
    n=34; st=(w-2*s)/n
    for i in range(n):
        o=box((st*.66,.016,.72),eiche,(-(w/2-s)+st*(i+.5),-T/2+.028,.13+.37),e,.0015); kommt(o,.135+(i+i0*n)*.0015,.055,'hoch',.36)
    b=w-2*s-.002; pl=box((b,T,.045),weiss,(0,0,TH-.0235),e); kommt(pl,.255+i0*.03,.045,'quer',b/2)
    ab=leer((-w/2,0,0),e); box((w,.30,.04),weiss,(w/2,-T/2+.15,H+.02),ab); box((w-2*s-.02,.012,.008),led,(w/2,-T/2+.03,H-.005),ab,0); kommt(ab,.30+i0*.03,.045,'quer',0); return e
A=modul(-W/2-.004,-1,0); B=modul(W/2+.004,1,1)
ledL=[]
for x in(-W/2,W/2):
    l=D.lights.new('led','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=1.3,.05; l.color=(.36,.14,1); o=D.objects.new('led',l); o.location=(x,-.2,H-.012); sc.collection.objects.link(o); ledL.append(l)
# Regale dahinter, darin Flaschen und Gläser, oben die Gin-Reihe
def regal(x,t,sx,i0):
    e=leer((x,1.12,0)); w,h,d,s=1.12,1.49,.36,.03; n,m=3,4; cw=(w-s)/n; ch=(h-s)/m
    for z in(s/2,h-s/2): box((w,d,s),weiss,(0,0,z),e,.002)
    for i in range(n+1): box((s,d-.002,h-2*s),weiss,(-w/2+s/2+i*cw,0,h/2),e,0)
    for j in range(1,m): box((w-.004,d-.006,s-.002),weiss,(0,0,s/2+j*ch),e,0)
    box((w-.01,.008,h-.01),weiss,(0,d/2-.005,h/2),e,0)
    for j in(2,3):
        for i in range(n):
            f=leer((-w/2+s+cw*(i+.5)-s/2,0,s+j*ch+.001),e); art=(i+j+(x>0))%3
            for a in range(4):
                for b in range(2):
                    p=((a-1.5)*.082,-.09+b*.1,0)
                    if art==0: b or (setz(hoch,f,(p[0],-.03,0)),setz(hoch,f,(p[0],-.03,.152)))
                    elif art==1: bunt(a+i+j,p,f)
                    else: gin((a+i)%3,p,f,random.uniform(-12,12))
    kommt(e,t,.17,'roll',6.2 if sx>0 else -3.8)
    for a in range(11): kommt(gin([0,0,1,2][(a//3)%4],(-w/2+.08+a*.096,-.05,h+.001),e,random.uniform(-10,10)),.485+(a+i0*11)*.0032,.04)
regal(-.66,.325,-1,0); regal(.66,.335,1,1)
# Matten, Lampen, Barwerkzeug, Obst
O=H+.04
def lampe(x,t,s):
    e=leer((x,-.12,O),None,0); setz(dreh([(0,0),(.08,0),(.08,.012),(.02,.022),(0,.022)],chrom),e); g=(-s*.07,.03,.23); k=(s*.09,-.02,.40)
    for q in(-.008,.008): rohr((q,0,.02),(g[0]+q,g[1],g[2]),.004,chrom,e); rohr((g[0]+q,g[1],g[2]),(k[0]+q,k[1],k[2]),.004,chrom,e)
    rohr((g[0]-.014,g[1],g[2]),(g[0]+.014,g[1],g[2]),.012,chrom,e); h=leer(k,e); h.rotation_euler=(math.radians(18),math.radians(-s*22),0); setz(dreh([(.018,.03),(.022,.0),(.03,-.02),(.068,-.075),(.0665,-.0755),(.028,-.021),(.019,-.001)],chrom),h); setz(dreh([(0,.03),(.018,.03)],chrom),h); setz(dreh([(0,-.018),(.015,-.022),(.024,-.042),(.02,-.06),(0,-.07)],birne,24,1),h)
    l=D.lights.new('l','SPOT'); l.spot_size=math.radians(125); l.spot_blend=.6; l.color=(1,.74,.45); l.shadow_soft_size=.03; o=D.objects.new('l',l); o.parent=h; o.location=(0,0,-.078); sc.collection.objects.link(o); kommt(e,t,.05); return l
lampL=[lampe(-.72,.585,1),lampe(.78,.60,-1)]
for x,m,t in((-1.1,gummi,.555),(-.2,gummi,.565),(.42,rotm,.575)): kommt(box((.42,.12,.008),gummi,(x,-.17,O+.004),None,.003),t,.04); kommt(box((.40,.26,.01),m,(x,.08,TH+.005),None,.003),t+.008,.04)
def schale(x,c,t):
    e=leer((x,.06,TH+.001)); setz(dreh([(0,0),(.05,0),(.1,.055),(.098,.057),(.048,.004),(0,.004)],lack),e); f=dreh([(0,-.031),(.012,-.028),(.027,-.013),(.029,0),(.027,.013),(.012,.028),(0,.031)],matt(c,.35,.2),24,1)
    for k,(a,r,z) in enumerate([(i*60,.052,.05) for i in range(6)]+[(30,.0,.045)]+[(i*120+20,.028,.092) for i in range(3)]): setz(f,e,(r*math.cos(math.radians(a)),r*math.sin(math.radians(a)),z),(k*50,k*70,0))
    kommt(e,t,.045)
schale(-.62,'6f9d2c',.615); schale(-.86,'e9a21b',.605)
sh=leer((.02,-.17,O)); setz(dreh([(0,0),(.03,0),(.032,.004),(.046,.17),(.045,.172),(.028,.006),(0,.006)],kupfer),sh); setz(dreh([(0,.0),(.0,.0)] and [(.043,.15),(.046,.172),(.04,.2),(.034,.262),(.03,.268),(0,.269)],kupfer),sh); kommt(sh,.63,.045)
st=leer((-.47,-.17,O)); setz(dreh([(0,0),(.034,0),(.038,.14),(.0365,.14),(.033,.004),(0,.004)],lack),st)
for k in range(26): a=k*2.4; r=.026*math.sqrt(k/26); rohr((r*.6*math.cos(a),r*.6*math.sin(a),.01),(r*1.25*math.cos(a),r*1.25*math.sin(a),.225),.0028,schwarz,st)
kommt(st,.625,.045)
for i,(k,x) in enumerate(((0,-1.27),(1,-1.17),(2,-1.07))): kommt(gin(k,(x,-.17,O+.009),None,(8,0,-8)[i]),.635+i*.01,.045)
ka=leer((1.26,-.16,O),None,-14); box((.15,.05,.012),lack,(0,0,.006),ka); q=box((.148,.003,.13),papier,(0,0,.075),ka,0,(-8,0,0))
me=D.meshes.new('k'); me.from_pydata([(-.07,0,-.06),(.07,0,-.06),(.07,0,.06),(-.07,0,.06)],[],[(0,1,2,3)]); u=me.uv_layers.new(); [setattr(u.data[i],'uv',v) for i,v in enumerate(((0,0),(1,0),(1,1),(0,1)))]; me.materials.append(bildmat('logo','karte.png')); ob('k',me,None,ka,(0,-.0024,.076),(-8,0,0)); kommt(ka,.665,.045)
# Kaffeetheke rechts
C=leer((2.20,-.02,0),None,-24); kw=1.05
for q in(-1,1): box((.045,.6,.86),weiss,(q*(kw/2-.0225),0,.43),C)
box((kw-.09,.02,.78),schwarz,(0,-.262,.45),C,.001); box((kw,.62,.04),eiche,(0,0,.88),C); n=24; w0=(kw-.09)/n
for i in range(n): box((w0*.66,.016,.77),eiche,(-(kw-.09)/2+w0*(i+.5),-.28,.45),C,.0015)
kommt(C,.695,.16,'roll',2.7)
K=leer((0,.02,.90),C); kb=.74
def profil(pts,b,m,x,par,bev=.006):
    bm=bmesh.new(); v=[[bm.verts.new((s*b/2,y,z)) for y,z in pts] for s in(-1,1)]; n=len(pts); bm.faces.new(v[0]); bm.faces.new(v[1][::-1])
    for i in range(n): bm.faces.new((v[0][i],v[1][i],v[1][(i+1)%n],v[0][(i+1)%n]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=D.meshes.new('p'); bm.to_mesh(me); o=ob('p',me,m,par,(x,0,0)); q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=3; o.modifiers.new('w','WEIGHTED_NORMAL'); [setattr(p,'use_smooth',True) for p in me.polygons]
profil([(.24,.05),(.24,.50),(-.06,.50),(-.16,.42),(-.10,.33),(.02,.30),(.02,.14),(.02,.05)],kb-.05,lack,0,K); profil([(.02,.13),(.026,.31),(.02,.31),(.014,.13)],kb-.06,chrom,0,K,.001)
for q in(-1,1): profil([(.25,.045),(.25,.515),(-.07,.515),(-.18,.42),(-.06,.17),(-.25,.11),(-.25,.05)],.02,lack,q*(kb/2-.01),K); rohr((q*(kb/2-.01),-.07,.52),(q*(kb/2-.01),-.185,.42),.009,chrom,K); rohr((q*(kb/2-.01),-.185,.42),(q*(kb/2-.01),-.06,.17),.009,chrom,K)
box((kb-.03,.26,.055),chrom,(0,-.12,.085),K,.012); 
for i in range(22): box((kb-.09,.005,.004),schwarz,(0,-.235+i*.0108,.1135),K,0)
rohr((-kb/2,-.25,.1),(kb/2,-.25,.1),.013,chrom,K); rohr((-kb/2,-.17,.53),(kb/2,-.17,.53),.008,chrom,K); rohr((-kb/2,.23,.55),(kb/2,.23,.55),.008,chrom,K)
for x in(-.32,.32):
    for y in(-.18,.18): setz(zyl(.022,.05,chrom),K,(x,y,0))
for x in(-.17,.17):
    setz(dreh([(0,.25),(.036,.25),(.04,.262),(.04,.31),(.034,.335),(0,.335)],chrom),K,(x,-.085,0)); setz(dreh([(0,.215),(.03,.218),(.036,.232),(.036,.252),(0,.252)],chrom),K,(x,-.085,0)); rohr((x,-.12,.235),(x+.01,-.255,.222),.0125,lack,K); rohr((x-.012,-.085,.217),(x-.012,-.085,.195),.005,chrom,K); rohr((x+.012,-.085,.217),(x+.012,-.085,.195),.005,chrom,K)
    for k in range(4): setz(zyl(.009,.004,chrom),K,(x-.045+k*.03,-.133,.375),(58,0,0))
for x in(-.345,.345): rohr((x,-.12,.36),(x,-.2,.33),.006,chrom,K); rohr((x,-.2,.33),(x*1.02,-.22,.16),.006,chrom,K)
bM=dreh([(0,0),(.027,0),(.038,.092),(.04,.094),(.038,.097),(.036,.093),(.026,.004),(0,.004)],schwarz,32); hM=[dreh([(.0285,.012),(.0372,.08)],matt(c),32) for c in('b3261e','e4a11b','f1efe9')]
for i in range(9):
    for z in range(1 if i%4==3 else 2): c=leer((-.31+i*.077,.04+.07*(i%2),.502+z*.022),K); setz(bM,c); setz(hM[i%3],c,s=1.015)
mi=leer((-.44,-.16,.901),C); setz(dreh([(0,0),(.04,0),(.044,.01),(.036,.1),(.039,.115),(.0375,.115),(.0345,.1),(.042,.011),(0,.004)],chrom),mi); rohr((.04,0,.085),(.07,0,.07),.004,chrom,mi); rohr((.07,0,.07),(.043,0,.025),.004,chrom,mi)
# Stehtisch links mit Fingerfood
Q=leer((-2.02,-.42,0)); setz(dreh([(0,0),(.30,0),(.30,.012),(.03,.03),(.028,1.06),(0,1.06)],stahl),Q); setz(dreh([(0,1.06),(.36,1.06),(.365,1.065),(.365,1.09),(.36,1.095),(0,1.095)],weiss,96),Q); kommt(Q,.735,.15,'roll',-2.7)
br=leer((0,0,1.096),Q); setz(dreh([(0,0),(.26,0),(.262,.004),(.262,.016),(.258,.02),(0,.02)],eiche,96),br); i=0
for a,r in [(0,0)]+[(k*60,.092) for k in range(6)]+[(k*30+15,.19) for k in range(12)]:
    g=gemuese((r*math.cos(math.radians(a)),r*math.sin(math.radians(a)),.021),br); kommt(g,.86+i*.003,.04); i+=1
# Fertige Drinks auf der Ablage
for i,(a,x,y) in enumerate((('spritz',-.30,-.2),('coupe',-.16,-.19),('rot',.22,-.21),('sour',.36,-.19),('spritz',.5,-.21),('coupe',1.0,-.2),('rot',1.12,-.2))): kommt(drink(a,(x,y,O+(.008 if -.41<x<.01 else 0))),.915+i*.007,.04)
# ---- Boden, Licht, Kamera
bpy.ops.mesh.primitive_plane_add(size=60); bo=bpy.context.object; bo.data.materials.append(mat('boden',Base_Color=(.62,.62,.61,1),Roughness=.7)); bo.is_shadow_catcher=True
def area(loc,ziel,sz,e,c=(1,1,1)):
    l=D.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=sz; l.energy=e; l.color=c; o=D.objects.new('a',l); o.location=loc; o.rotation_euler=(Vector(ziel)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o); return l
haupt=area((-4.2,-3.8,4.6),(0,0,.7),(2.6,2.6),520,(1,.965,.92)); fuell2=area((5,-3.5,2.8),(.6,0,.8),(1.2,3.5),150,(.92,.96,1)); [area((x,.35,2.5),(x,1.2,1.0),(1.1,.15),16,(1,.95,.88)) for x in(-.66,.66)]; kante=area((1.5,4.2,3.8),(0,.2,.9),(5,1.2),170)
w=D.worlds.new('w'); sc.world=w; w.use_nodes=True; [lichtdurch(m) for m in D.materials if m.use_nodes and 'Principled BSDF' in m.node_tree.nodes and m.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value>.4]; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(.95,.97,1,1)
cd=D.cameras.new('c'); co=D.objects.new('c',cd); sc.collection.objects.link(co); sc.camera=co; cd.clip_end=100
# Kamera: Zeit, Winkel, Höhe, Entfernung, Blickpunkt (x,y,z)
WEG={'q':[(0,-30,1.55,6.6,(0,0,.5)),(.34,-20,1.6,5.9,(0,.1,.6)),(.66,-7,1.75,5.1,(0,.2,.84)),(1,3,1.75,7.0,(.1,0,.66))],
     'h':[(0,-30,1.6,5.7,(0,0,.62)),(.34,-23,1.6,5.6,(0,.2,.76)),(.50,-17,1.75,5.1,(-.1,.45,1.05)),(.66,-9,1.72,3.8,(-.35,.1,1.1)),(.83,1,1.7,4.8,(1.25,0,1.0)),(1,1,1.9,7.3,(.1,0,.78))]}[fmt]
cd.lens=42 if fmt=='q' else 50; cd.sensor_width=36
if fmt=='h': cd.sensor_fit='HORIZONTAL'
glatt=lambda x:x*x*(3-2*x)
def kam(t):                                                # eine durchgehende weiche Fahrt (Hermite, ohne Halt an den Zwischenpunkten)
    P=[(p[0],[*p[1:4],*p[4]]) for p in WEG]; n=len(P); T_=[a for a,_ in P]; k=max(i for i in range(n-1) if T_[i]<=t); h=T_[k+1]-T_[k]; u=(t-T_[k])/h
    def st(i,c): return 0 if i in(0,n-1) else (P[i+1][1][c]-P[i-1][1][c])/(T_[i+1]-T_[i-1])
    v=[(2*u**3-3*u*u+1)*P[k][1][c]+(u**3-2*u*u+u)*h*st(k,c)+(-2*u**3+3*u*u)*P[k+1][1][c]+(u**3-u*u)*h*st(k+1,c) for c in range(6)]
    z=Vector(v[3:]); r=math.radians(v[0]); co.location=(z.x+math.sin(r)*v[2],z.y-math.cos(r)*v[2],v[1]); co.rotation_euler=(z-co.location).to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=spp; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.03; cy.use_denoising=True; cy.transparent_max_bounces=64; cy.max_bounces=9; cy.transmission_bounces=9; cy.film_transparent_glass=True; cy.sample_clamp_indirect=4; cy.caustics_reflective=False; cy.caustics_refractive=False
sc.render.film_transparent=True; sc.render.use_persistent_data=True; sc.render.resolution_x=rx; sc.render.resolution_y=ry; sc.view_settings.view_transform='Khronos PBR Neutral'; sc.view_settings.exposure=-.12; sc.view_settings.look='None'; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
kinder=lambda o:[o]+list(o.children_recursive)
alle=[(p,[c for c in kinder(p[0]) if c.type!='EMPTY']) for p in teile]
for f in frames:
    p=f'{out}{f:03d}.png'
    if os.path.exists(p): continue
    t=f/(ANZ-1); zu=set()
    for (o,t0,d,art,w,ziel,sk),ks in alle:
        x=max(0,min(1,(t-t0)/d)); weich=x*x*x*(x*(6*x-15)+10); aus=1-(1-x)**4; o.location=ziel
        if art=='rein': o.location=ziel+Vector((w*(1-weich),0,0))
        elif art=='roll': o.location=ziel+Vector((w*(1-x*x*(3-2*x)),0,0))
        elif art=='hoch': o.scale=(sk[0],sk[1],max(aus,.001)); o.location.z=ziel.z-w*(1-aus)
        elif art=='quer': o.scale=(max(weich,.001),sk[1],sk[2]); o.location.x=ziel.x-w*(1-weich)
        else: o.scale=[max(aus,.001)*c for c in sk]
        if x<=0: zu.update(k.name for k in ks)
    for (o,*_),ks in alle:
        for k in ks: k.hide_render=k.name in zu
    an=max(0,min(1,(t-.665)/.05)); ledE.inputs[1].default_value=18*an; birneE.inputs[1].default_value=22*an
    for l in ledL: l.energy=11*an
    for l in lampL: l.energy=9*an
    ab=glatt(max(0,min(1,(t-.6)/.35))); bg.inputs[1].default_value=.46-.12*ab; haupt.energy=470-110*ab
    kam(t); sc.render.filepath=p; z=time.time(); bpy.ops.render.render(write_still=True); print('BILD',f,round(time.time()-z,1),flush=True)
