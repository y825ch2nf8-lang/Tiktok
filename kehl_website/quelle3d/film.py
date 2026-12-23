import bpy, math, random, sys, time
from mathutils import Vector
fmt,out,rx,ry,spp,a0,a1,st=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:9]); shot='aussen'
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='bar.glb', merge_vertices=True)
sc=bpy.context.scene; D=bpy.data
def lin(h): return tuple(((c/12.92) if c<=.04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in (0,2,4)))+(1,)
class N:                                                   # kleiner Helfer für Materialknoten
    def __init__(s,m):
        s.m=m; m.use_nodes=True; s.t=m.node_tree; s.t.nodes.clear(); s.o=s.n('ShaderNodeOutputMaterial')
    def n(s,k,inp={},**kw):
        x=s.t.nodes.new(k)
        for a,b in kw.items(): setattr(x,a,b)
        for a,b in inp.items(): s.set(x,a,b)
        return x
    def set(s,x,a,b):
        if isinstance(b,bpy.types.NodeSocket): s.t.links.new(b,x.inputs[a])
        else: x.inputs[a].default_value=b
    def out(s,x): s.t.links.new(x.outputs[0],s.o.inputs[0])
    def noise(s,scale,detail=4,rough=.55,stretch=(1,1,1)):
        c=s.n('ShaderNodeTexCoord'); m=s.n('ShaderNodeMapping',{'Vector':c.outputs['Object'],'Scale':stretch})
        return s.n('ShaderNodeTexNoise',{'Vector':m.outputs[0],'Scale':scale,'Detail':detail,'Roughness':rough}).outputs[0]
    def ramp(s,f,a,b,c0,c1):
        r=s.n('ShaderNodeValToRGB',{'Fac':f}); e=r.color_ramp.elements; e[0].position=a;e[1].position=b;e[0].color=c0;e[1].color=c1; return r.outputs[0]
    def rng(s,f,a,b,c,d): return s.n('ShaderNodeMapRange',{'Value':f,1:a,2:b,3:c,4:d}).outputs[0]
    def bump(s,h,st,dist): return s.n('ShaderNodeBump',{'Height':h,'Strength':st,'Distance':dist}).outputs[0]
g=lambda v:(v,v,v,1)
def paint(m,base,r0,r1,dirt=.5):
    k=N(m); big=k.noise(1.6,6,.6); fine=k.noise(38,4,.6); streak=k.noise(3,5,.6,(9,9,.7))
    dk=tuple(c*dirt for c in base[:3])+(1,)
    col=k.ramp(streak,.38,.62,dk,base)
    b=k.n('ShaderNodeBsdfPrincipled',{'Base Color':col,'Roughness':k.rng(fine,.3,.7,r0,r1),'Coat Weight':.15,'Coat Roughness':.25,'Normal':k.bump(big,.25,.02)}); k.out(b)
def glassy(m,col,ior=1.47,rough=0.,bump=None):
    k=N(m); i={'Base Color':col,'Roughness':rough,'IOR':ior,'Transmission Weight':1.}
    if bump: i['Normal']=k.bump(k.noise(bump,3),.35,.002)
    k.out(k.n('ShaderNodeBsdfPrincipled',i))
def emit(m,col,s): k=N(m); k.out(k.n('ShaderNodeEmission',{'Color':col,'Strength':s}))
def img(m): 
    for n in m.node_tree.nodes:
        if n.type=='TEX_IMAGE' and n.image: return n.image
for m in list(D.materials):
    n=m.name; im=img(m) if m.use_nodes else None
    if n.startswith('steel'): paint(m,(.040,.060,.084,1),.30,.5,.85)
    elif n.startswith('frame'): paint(m,(.022,.032,.044,1),.3,.55)
    elif n.startswith('black'): paint(m,(.012,.013,.014,1),.35,.55,.8)
    elif n.startswith('white'): paint(m,(.62,.58,.52,1),.4,.55,.85)
    elif n.startswith('std_4b4252'): paint(m,(.10,.095,.10,1),.35,.6)
    elif n.startswith('gold') or n.startswith('std_b9bec4'):
        k=N(m); k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':(.72,.46,.16,1) if n[0]=='g' else (.6,.62,.65,1),'Metallic':1.,'Roughness':k.rng(k.noise(30),.3,.7,.16,.34)}))
    elif n.startswith('wood'):
        k=N(m); a=k.noise(2.2,8,.62,(.8,9,9)); f=k.noise(14,6,.7,(.25,14,14))
        c1=k.ramp(a,.32,.68,(.23,.105,.04,1),(.58,.35,.17,1)); c2=k.ramp(f,.35,.6,(.45,.4,.36,1),g(1.))
        mx=k.n('ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); mx.inputs[0].default_value=.65; k.t.links.new(c1,mx.inputs[6]); k.t.links.new(c2,mx.inputs[7])
        k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':mx.outputs[2],'Roughness':k.rng(f,.3,.7,.26,.42),'Coat Weight':.35,'Coat Roughness':.18,'Normal':k.bump(f,.12,.004)}))
    elif n.startswith('glass'): glassy(m,(.985,.99,.99,1),1.5)
    elif n.startswith('bottle_'):
        h={'2f3336':'1d2a1c','3c5a34':'2f6a2c','5b1d28':'35040c','d9b45a':'f1dd8a','ff7a1c':'ff5a0c','e8452a':'d81f0c','ffa033':'ffa92e','7cc7a8':'a8e6d0','a33a40':'8a1220'}[n[7:13]]; glassy(m,lin(h),1.4)
    elif n.startswith('ice'): glassy(m,(.97,.985,1,1),1.31,.06,60)
    elif n.startswith('liquid'):
        k=N(m); c=k.n('ShaderNodeTexCoord'); z=k.n('ShaderNodeSeparateXYZ',{'Vector':c.outputs['Object']})
        col=k.ramp(k.rng(z.outputs[2],.1,.2,0,1),0,1,(.93,.10,.008,1),(1,.40,.05,1))
        k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':col,'Roughness':0.,'IOR':1.34,'Transmission Weight':.93}))
    elif n.startswith('basic_fff8b7'): emit(m,(1,.62,.28,1),7)
    elif n.startswith('basic_bfdcec'): emit(m,(.75,.88,1,1),2.4)
    elif n.startswith('std_2b3338'): emit(m,(.55,.7,.85,1),.16)
    elif n.startswith('std_d9bd97'): k=N(m); k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':(.62,.46,.30,1),'Roughness':.95,'Sheen Weight':.6}))
    elif n.startswith('std_f3ead8'): paint(m,(.72,.66,.55,1),.55,.7,.9)
    elif im and im.size[0]==im.size[1]==256 and n.startswith('std_map'):
        k=N(m); t=k.n('ShaderNodeTexImage'); t.image=D.images.load(bpy.path.abspath('//slice.png') if 0 else __import__('os').path.abspath('slice.png'),check_existing=True)
        k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':t.outputs[0],'Roughness':.22,'Subsurface Weight':.45,'Subsurface Radius':(.006,.003,.001),'Subsurface Scale':1.,'Coat Weight':.4,'Normal':k.bump(t.outputs[0],.5,.0008)}))
    elif n.startswith('std_f58a12'): glassy(m,(.9,.28,.02,1)); k=N(m); k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':(.85,.22,.01,1),'Roughness':.4,'Normal':k.bump(k.noise(400,2),.5,.0006)}))
    elif im:
        k=N(m); t=k.n('ShaderNodeTexImage'); t.image=im
        k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':t.outputs[0],'Roughness':.42,'Subsurface Weight':.0}))
# Geometrie: echte Wandstärke bei Gläsern, gebrochene Kanten bei allem Eckigen
for o in list(D.objects):
    if o.type!='MESH' or not o.material_slots: continue
    n=o.material_slots[0].material.name
    if n.startswith('basic_map'): D.objects.remove(o); continue
    if n.startswith(('glass','bottle','liquid')):
        import bmesh; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
        for at in ('custom_normal','sharp_edge','sharp_face'):
            if at in o.data.attributes: o.data.attributes.remove(o.data.attributes[at])
    if n.startswith('glass'):
        q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.0011; q.offset=-1
        for p in o.data.polygons: p.use_smooth=True
    elif n.split('_')[0].split('.')[0] in('frame','black','white','wood') and len(o.data.vertices)<=8:
        b=o.modifiers.new('b','BEVEL'); b.width=.006; b.segments=3; b.limit_method='NONE'
    elif n.startswith(('bottle','liquid')):
        for p in o.data.polygons: p.use_smooth=True
def mesh(name,mat,make):
    make(); o=bpy.context.object; o.name=name; o.data.materials.clear(); o.data.materials.append(mat); return o
P=bpy.ops.mesh
# Neonschrift als echte Leuchtröhre
f=D.fonts.load('sac.ttf'); cu=D.curves.new('neon','FONT'); cu.body='Vino & Spritz Bar'; cu.font=f; cu.size=.40; cu.align_x='CENTER'; cu.extrude=.004; cu.bevel_depth=.0035; cu.offset=-.001
ne=D.objects.new('neon',cu); sc.collection.objects.link(ne); ne.location=(0,-.17,1.96); ne.rotation_euler=(math.pi/2,0,0); m=D.materials.new('neon'); emit(m,(1,.42,.045,1),4.2); cu.materials.append(m)
# Boden: nasses Pflaster
gm=D.materials.new('boden'); k=N(gm); c=k.n('ShaderNodeTexCoord'); wob=k.n('ShaderNodeTexNoise',{'Vector':c.outputs['Object'],'Scale':2.2,'Detail':3}); ad=k.n('ShaderNodeVectorMath',{0:c.outputs['Object']},operation='ADD')
sc2=k.n('ShaderNodeVectorMath',{0:wob.outputs[1]},operation='SCALE'); sc2.inputs[3].default_value=.035; k.t.links.new(sc2.outputs[0],ad.inputs[1])
br=k.n('ShaderNodeTexBrick',{'Vector':ad.outputs[0],'Color1':g(.35),'Color2':g(.95),'Mortar':g(0),'Scale':1.,'Mortar Size':.011,'Mortar Smooth':.6,'Brick Width':.2,'Row Height':.12}); 
n1=k.noise(26,8,.7); wet=k.noise(.55,4,.55); tone=k.ramp(br.outputs[0],0,1,(.018,.015,.013,1),(.24,.20,.175,1))
mx=k.n('ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); mx.inputs[0].default_value=.8; k.t.links.new(tone,mx.inputs[6]); k.t.links.new(k.ramp(n1,.3,.7,g(.45),g(1.1)),mx.inputs[7])
h=k.n('ShaderNodeMath',{0:k.n('ShaderNodeMath',{0:br.outputs[1],1:-1.},operation='MULTIPLY').outputs[0],1:k.n('ShaderNodeMath',{0:n1,1:.45},operation='MULTIPLY').outputs[0]},operation='ADD').outputs[0]
k.out(k.n('ShaderNodeBsdfPrincipled',{'Base Color':mx.outputs[2],'Roughness':k.rng(wet,.42,.6,.10,.55),'Normal':k.bump(h,.55,.012),'Specular IOR Level':.6}))
mesh('boden',gm,lambda:P.primitive_plane_add(size=90,location=(0,0,0)))
# Hintergrund: Häuserzeile mit beleuchteten Fenstern, Hecke, alles in der Unschärfe
wm=D.materials.new('haus'); paint(wm,(.36,.29,.24,1),.7,.9,.7); win=D.materials.new('fenster'); emit(win,(1,.46,.13,1),1.1); roof=D.materials.new('dach'); paint(roof,(.035,.025,.022,1),.7,.9)
x=-26
while x<26:
    w=random.uniform(4,6.5); hh=random.uniform(5,7.5); y=17+random.uniform(-1,1.5)
    mesh('h',wm,lambda:P.primitive_cube_add(size=1,location=(x+w/2,y+3,hh/2),scale=(w,6,hh)))
    r=mesh('d',roof,lambda:P.primitive_cone_add(vertices=4,radius1=.7072,radius2=0,depth=1,location=(x+w/2,y+3,hh+1.3),rotation=(0,0,0))); r.rotation_euler[2]=math.pi/4; r.scale=(1,1,1); bpy.ops.object.transform_apply(location=False,rotation=True,scale=False); r.scale=(w*1.06,7.5,2.6)
    for fx in range(int(w//1.3)):
        for fz in range(int(hh//2.3)):
            if random.random()<.5: mesh('f',win,lambda:P.primitive_plane_add(size=1,location=(x+.9+fx*1.3,y-.02,1.5+fz*2.2),rotation=(math.pi/2,0,0),scale=(.8,1.2,1)))
    x+=w+.1
lf=D.materials.new('laub'); paint(lf,(.07,.11,.035,1),.6,.9,.5)
def tree(x,y,s):
    mesh('st',roof,lambda:P.primitive_cylinder_add(radius=.13*s,depth=2.6*s,location=(x,y,1.3*s)))
    b=mesh('kr',lf,lambda:P.primitive_ico_sphere_add(subdivisions=6,radius=1.7*s,location=(x,y,3.7*s))); t=D.textures.new('t','CLOUDS'); t.noise_scale=.5; t.noise_depth=4; q=b.modifiers.new('d','DISPLACE'); q.texture=t; q.strength=1.3*s; t2=D.textures.new('t2','VORONOI'); t2.noise_scale=.12; q=b.modifiers.new('d2','DISPLACE'); q.texture=t2; q.strength=.35
for a in((-7.5,6,1.1),(7.8,7,1.2),(-12,10,1.4),(12.5,9,1.3),(3,13,1.2),(-3,14,1.1)): tree(*a)
# Lichterketten mit einzelnen Glühbirnen
bulb=D.materials.new('birne'); emit(bulb,(1,.5,.15,1),38); cab=D.materials.new('kabel'); paint(cab,(.01,.01,.01,1),.5,.6)
P.primitive_uv_sphere_add(segments=20,ring_count=12,radius=.032); b0=bpy.context.object; b0.data.materials.append(bulb); b0.location=(0,0,-5)
for p in b0.data.polygons: p.use_smooth=True
def chain(a,b,sag=.5,step=.55):
    a,b=Vector(a),Vector(b); n=int((b-a).length/step); cu=D.curves.new('k','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.006; s=cu.splines.new('POLY'); s.points.add(n)
    for i in range(n+1):
        t=i/n; v=a.lerp(b,t); v.z-=sag*4*t*(1-t); s.points[i].co=(*v,1)
        if 0<i<n: q=b0.copy(); q.location=v+Vector((0,0,-.06)); sc.collection.objects.link(q)
    o=D.objects.new('k',cu); cu.materials.append(cab); sc.collection.objects.link(o)
for a,b in [((-3,-1.1,2.65),(-9,1.5,3.7)),((3,-1.1,2.65),(9,2,3.7)),((-9,1.5,3.7),(-10,-9,3.6)),((9,2,3.7),(9.5,-9,3.7)),((-9,4,4.1),(9,5,4)),((-9.5,8,4.2),(10,9,4.4)),((-3,-1.1,2.65),(-7,-9,3.6)),((3,-1.1,2.65),(7,-9,3.6))]: chain(a,b)
if shot=='drink':
    for a,b in [((-8,-9,2.9),(8,-10,3.1)),((-9,-13,3.6),(9,-14,3.3)),((-10,-18,4.6),(10,-19,4.4))]: chain(a,b,.6,.5)
    for ob in [q for q in D.objects if q.name.split('.')[0] in('h','d','f')]: ob.location.y=-ob.location.y-3; 
    for a in((-6,-15,1.1),(5.5,-17,1.2),(0.5,-21,1.2)): tree(*a)
# Stehtische
cl=D.materials.new('husse'); paint(cl,(.014,.014,.016,1),.75,.95,.8); can=D.materials.new('kerze'); emit(can,(1,.5,.16,1),14)
def table(x,y):
    cu=D.curves.new('p','CURVE'); 
    pts=[(.30,0),(.17,.35),(.12,.6),(.16,.85),(.34,1.08),(.36,1.11),(0,1.115)]; import bmesh; bm=bmesh.new(); vs=[bm.verts.new((r,0,z)) for r,z in pts]; es=[bm.edges.new((vs[i],vs[i+1])) for i in range(6)]
    bmesh.ops.spin(bm,geom=vs+es,cent=(0,0,0),axis=(0,0,1),angle=2*math.pi,steps=48); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0005); me=D.meshes.new('t'); bm.to_mesh(me); o=D.objects.new('t',me); me.materials.append(cl); o.location=(x,y,0); sc.collection.objects.link(o)
    for p in me.polygons: p.use_smooth=True
    q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=2
    mesh('kz',can,lambda:P.primitive_cylinder_add(radius=.03,depth=.05,location=(x+.05,y,1.15)))
for a in((-4.6,-2.6),(4.7,-2.2),(-5.6,1.4),(5.9,1.6),(-6.4,-5.4),(4.9,-5.0)): table(*a)
# Licht im Container
def area(loc,rot,sz,col,e):
    l=D.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=sz; l.color=col; l.energy=e; o=D.objects.new('a',l); o.location=loc; o.rotation_euler=rot; sc.collection.objects.link(o); o.visible_camera=False
area((0,-.75,2.3),(0,0,0),(3.6,.25),(1,.70,.40),95); area((-1.98,-.5,1.75),(0,-math.pi/2,0),(1.,.3),(.5,.07,1),22); area((1.98,-.5,1.75),(0,math.pi/2,0),(1.,.3),(.5,.07,1),22)
area((0,.0,1.98),(.5,0,0),(1.7,.05),(1,.8,.55),7); area((0,-1.75,2.32),(0,0,0),(3.6,.5),(1,.70,.42),70)
if shot=='aussen': area((-6,-8,5.5),(math.radians(50),0,math.radians(-38)),(1.2,1.2),(1,.72,.48),420)
else: area((-1.0,-.5,2.0),(math.radians(48),0,math.radians(-130)),(.5,.5),(1,.80,.6),9)
# Himmel zur blauen Stunde
w=D.worlds.new('w'); sc.world=w; w.use_nodes=True; t=w.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputWorld'); bg=t.nodes.new('ShaderNodeBackground'); r=t.nodes.new('ShaderNodeValToRGB'); s=t.nodes.new('ShaderNodeSeparateXYZ'); c=t.nodes.new('ShaderNodeTexCoord'); cln=t.nodes.new('ShaderNodeTexNoise'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,1,5); cln.inputs['Scale'].default_value=2.4; cln.inputs['Detail'].default_value=8
ma=t.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=.16; ma2=t.nodes.new('ShaderNodeMath'); ma2.inputs[1].default_value=-.08
L=t.links.new; L(c.outputs['Generated'],mp.inputs[0]); L(mp.outputs[0],cln.inputs['Vector']); L(cln.outputs[0],ma.inputs[0]); L(c.outputs['Generated'],s.inputs[0]); L(s.outputs[2],ma.inputs[2]); L(ma.outputs[0],ma2.inputs[0]); L(ma2.outputs[0],r.inputs[0]); L(r.outputs[0],bg.inputs[0]); L(bg.outputs[0],o.inputs[0])
e=r.color_ramp.elements; e[0].position=0; e[0].color=(.95,.36,.13,1); e[1].position=1; e[1].color=(.012,.028,.10,1)
for p,col in((.10,(.62,.24,.20,1)),(.24,(.20,.14,.26,1)),(.5,(.045,.07,.2,1))): q=e.new(p); q.color=col
bg.inputs[1].default_value=1.25

# ---- Film: t<0 Klappe geht auf (Bild 0..OP-1), danach Kamerafahrt an die Theke
OP,DR=60,42
O=D.objects; cl01=lambda v:max(0,min(1,v)); seg=lambda v,a,b:cl01((v-a)/(b-a)); sm=lambda v:v*v*(3-2*v)
def back(x): c=1.1; return 1+(c+1)*(x-1)**3+c*(x-1)**2
for n in('hatch','counter','sign'): O[n].rotation_mode='XYZ'
kids=lambda n:[O[n]]+list(O[n].children_recursive)
def hide(n,h):
    for q in kids(n): q.hide_render=h
base={n:O[n].scale.copy() for n in('vase0','vase1','spritz0','spritz1')}
em={}
for m in D.materials:
    if m.name.startswith(('neon','basic_')) and m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='EMISSION': em[m.name]=(n,n.inputs[1].default_value)
lam=[(l,l.energy) for l in D.lights if l.energy<100]
fr=[l for l in D.lights if l.energy>=100]
for l in fr: l.energy=260
struts=[(O[n],O[n].location.x) for n in('strut0','strut2')]
def state(t):
    h=back(seg(t,.10,.62)); c=back(seg(t,.42,.78)); s=back(seg(t,.50,.85)); l=seg(t,.30,.80)
    fl=l if (l>=1 or l<=0 or math.sin(l*47)>-.35) else l*.3
    O['hatch'].rotation_euler.x=-h*1.68; O['counter'].rotation_euler.x=(1-c)*1.5; hide('counter',c<.05); O['sign'].rotation_euler.x=-(1-s)*1.45
    for n,b in base.items():
        k=seg(t,.74,.9); k=back(k) if k>0 else 0; O[n].scale=b*max(k,.001); hide(n,k<=0)
    for k,(n,e) in em.items(): n.inputs[1].default_value=e*(fl if k.startswith('neon') else .02+.98*l)
    for q,e in lam: q.energy=e*l
    r=-h*1.68; k=.78; H=O['hatch'].location
    for q,x in struts:
        a=Vector((x,-1.16,1.62)); b=Vector((x,H.y+math.sin(r)*k,H.z-math.cos(r)*k)); q.rotation_mode='QUATERNION'; q.location=(a+b)/2; q.scale=(1,(b-a).length,1); q.rotation_quaternion=Vector((0,0,1)).rotation_difference((b-a).normalized()); q.scale=(1,1,(b-a).length); q.hide_render=h<.04
cd=D.cameras.new('c'); co=D.objects.new('c',cd); sc.collection.objects.link(co); sc.camera=co; cd.dof.use_dof=True; cd.dof.aperture_blades=9; cd.sensor_fit='HORIZONTAL'
# Ort, Blickpunkt, Brennweite, Blende, Schärfepunkt
K={'q':[((-4.6,-9.8,1.45),(-2.15,-1,1.75),35,2.8,(0,-1.25,1.4)),((-3.7,-8.7,1.45),(-1.75,-1,1.66),35,2.4,(0,-1.25,1.4)),((-1.5,-5.4,1.5),(-.45,-1.1,1.55),36,2.2,(.05,-1.3,1.35)),((.05,-3.3,1.42),(.02,-1.2,1.40),44,2.2,(.1,-1.36,1.3)),((.42,-2.35,1.36),(.03,-1.34,1.335),52,2.4,(.12,-1.38,1.3))],
   'h':[((-4.6,-11.2,1.5),(-.1,-1,2.25),60,2.8,(0,-1.25,1.4)),((-4.0,-10.4,1.5),(.0,-1,2.2),59,2.4,(0,-1.25,1.4)),((-1.9,-6.4,1.5),(.05,-1.1,1.85),44,2.2,(.05,-1.3,1.35)),((-.05,-3.5,1.44),(.10,-1.2,1.55),34,2.0,(.1,-1.36,1.3)),((.36,-2.45,1.38),(.11,-1.34,1.40),38,2.2,(.12,-1.38,1.3))]}[fmt]
def cam(u):                                    # u 0..1 Aufklappen, 1..4 Fahrt
    i=min(int(u),3); f=u-i
    def cr(j): return K[max(0,min(4,j))]
    def ip(p0,p1,p2,p3): return .5*((2*p1)+(-p0+p2)*f+(2*p0-5*p1+4*p2-p3)*f*f+(-p0+3*p1-3*p2+p3)*f**3)
    v=[]
    for q in range(5):
        P=[cr(i+d)[q] for d in(-1,0,1,2)]
        v.append(Vector([ip(*[p[a] for p in P]) for a in range(3)]) if q in(0,1,4) else ip(*P))
    co.location=v[0]; co.rotation_euler=(v[1]-v[0]).to_track_quat('-Z','Y').to_euler(); cd.lens=v[2]; cd.dof.aperture_fstop=v[3]; cd.dof.focus_distance=(v[4]-v[0]).length
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=spp; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.03; cy.use_denoising=True; cy.denoiser='OPENIMAGEDENOISE'; cy.max_bounces=10; cy.transmission_bounces=10; cy.diffuse_bounces=3; cy.glossy_bounces=3; cy.transparent_max_bounces=8; cy.sample_clamp_indirect=5; cy.caustics_refractive=False; cy.caustics_reflective=False
sc.render.use_persistent_data=True; sc.render.resolution_x=rx; sc.render.resolution_y=ry; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.55
sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=95
import os
for f in range(a0,a1,st):
    p=f'{out}{f:03d}.jpg'
    if os.path.exists(p): continue
    if f<OP: t=f/(OP-1); state(t); cam(sm(t)*.999)
    else: state(1); cam(1+3*(f-OP+1)/DR*.99999)
    sc.render.filepath=p; t0=time.time(); bpy.ops.render.render(write_still=True); print('BILD',f,round(time.time()-t0,1),flush=True)
