import bpy,bmesh,math,sys,time,os
out,kinds,frames,spp=sys.argv[1],[int(x) for x in sys.argv[2].split(',')],(list(range(17)) if sys.argv[3]=='alle' else [int(x) for x in sys.argv[3].split(',')]),int(sys.argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; D=bpy.data
OUT=[(0,0),(.43,0),(.485,.025),(.5,.08),(.5,1.28),(.485,1.42),(.43,1.55),(.33,1.65),(.215,1.715),(.165,1.79),(.155,1.9),(.155,2.2),(.185,2.215),(.185,2.29),(.15,2.3)]
INN=[(.125,2.3),(.125,1.9),(.135,1.8),(.19,1.735),(.31,1.665),(.41,1.55),(.458,1.41),(.47,1.28),(.47,.16),(.44,.115),(0,.10)]
LIQ=[(0,.101),(.4405,.116),(.4715,.161),(.4715,1.28),(.4595,1.41),(.405,1.553),(.36,1.60),(0,1.60)]
def lathe(n,pts,m,sub=2,crease=False):
    bm=bmesh.new(); vs=[bm.verts.new((max(r,0),0,z)) for r,z in pts]; es=[bm.edges.new((vs[i],vs[i+1])) for i in range(len(vs)-1)]
    bmesh.ops.spin(bm,geom=vs+es,cent=(0,0,0),axis=(0,0,1),angle=2*math.pi,steps=64); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=D.meshes.new(n); bm.to_mesh(me); o=D.objects.new(n,me); sc.collection.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth=True
    if sub: q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=sub
    return o
def mat(n,**k):
    m=D.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
    return m,b
glas,_=mat('glas',Base_Color=(1,1,1,1),Roughness=0,IOR=1.5,Transmission_Weight=1)
root=D.objects.new('root',None); sc.collection.objects.link(root)
fl=lathe('flasche',OUT+INN,glas); fl.parent=root
liqm=[mat('l%d'%i,Base_Color=c,Roughness=0,IOR=1.33,Transmission_Weight=1)[0] for i,c in enumerate([(1,1,1,1),(1,1,1,1),(.16,.002,.008,1)])]
lq=lathe('gin',LIQ,liqm[0]); lq.parent=root
kork,_=mat('kork',Base_Color=(.02,.016,.014,1),Roughness=.42,Coat_Weight=.3)
k=lathe('kork',[(0,2.06),(.124,2.06),(.124,2.302),(.215,2.304),(.224,2.32),(.224,2.47),(.21,2.5),(0,2.502)],kork,1); k.parent=root
# Etikett als eigene Papierfläche
bm=bmesh.new(); uv=bm.loops.layers.uv.new(); n=120; A=4.38; r=.5035; z0,z1=.28,1.20; rows=[]
for i in range(n+1):
    a=-A/2+A*i/n; rows.append([bm.verts.new((math.sin(a)*r,-math.cos(a)*r,z)) for z in(z0,z1)])
for i in range(n):
    f=bm.faces.new((rows[i][0],rows[i+1][0],rows[i+1][1],rows[i][1])); f.smooth=True
    for l,(u,v) in zip(f.loops,((i/n,0),((i+1)/n,0),((i+1)/n,1),(i/n,1))): l[uv].uv=(u,v)
me=D.meshes.new('et'); bm.to_mesh(me); et=D.objects.new('et',me); sc.collection.objects.link(et); et.parent=root; q=et.modifiers.new('s','SOLIDIFY'); q.thickness=.0025; q.offset=1
em,eb=mat('papier',Roughness=.55); t=em.node_tree.nodes.new('ShaderNodeTexImage'); em.node_tree.links.new(t.outputs[0],eb.inputs['Base Color']); me.materials.append(em)
noi=em.node_tree.nodes.new('ShaderNodeTexNoise'); noi.inputs['Scale'].default_value=220; bu=em.node_tree.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.12; bu.inputs['Distance'].default_value=.002; em.node_tree.links.new(noi.outputs[0],bu.inputs['Height']); em.node_tree.links.new(bu.outputs[0],eb.inputs['Normal'])
bpy.ops.mesh.primitive_plane_add(size=12); bpy.context.object.is_shadow_catcher=True
# Innenseite des Etiketts oben ausblenden, sonst scheint ihre Kante schwarz durchs klare Glas
nt=em.node_tree; N=nt.nodes; V=nt.links; ge=N.new('ShaderNodeNewGeometry'); tr=N.new('ShaderNodeBsdfTransparent'); mx=N.new('ShaderNodeMixShader'); pr=N.new('ShaderNodeVectorMath'); pr.operation='MULTIPLY'; pr.inputs[1].default_value=(1,1,0)
dt=N.new('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; V.new(ge.outputs['Position'],pr.inputs[0]); V.new(pr.outputs[0],dt.inputs[0]); V.new(ge.outputs['True Normal'],dt.inputs[1])
def rech(op,x,y):
    m=N.new('ShaderNodeMath'); m.operation=op
    for i,q in enumerate((x,y)):
        if isinstance(q,(int,float)): m.inputs[i].default_value=q
        else: V.new(q,m.inputs[i])
    return m.outputs[0]
sx=N.new('ShaderNodeSeparateXYZ'); V.new(ge.outputs['Position'],sx.inputs[0])
innen=rech('MULTIPLY',rech('MAXIMUM',rech('LESS_THAN',dt.outputs['Value'],0),ge.outputs['Backfacing']),rech('GREATER_THAN',sx.outputs['Z'],.7))
V.new(innen,mx.inputs[0]); V.new(eb.outputs[0],mx.inputs[1]); V.new(tr.outputs[0],mx.inputs[2]); V.new(mx.outputs[0],[n for n in N if n.type=='OUTPUT_MATERIAL'][0].inputs[0])
def area(loc,rot,sz,e):
    l=D.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=sz; l.energy=e; o=D.objects.new('a',l); o.location=loc; o.rotation_euler=[math.radians(x) for x in rot]; sc.collection.objects.link(o)
area((-3.2,-1.6,2.2),(80,0,-62),(.9,3.6),150); area((3.0,-.6,2),(84,0,76),(.5,3.4),90); area((-.6,-2.6,5),(28,0,0),(2.4,1.6),110); area((.6,3,1.6),(-95,0,0),(2.6,3),60)
w=D.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.9,.95,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
cd=D.cameras.new('c'); co=D.objects.new('c',cd); sc.collection.objects.link(co); sc.camera=co; cd.lens=85; co.location=(0,-11.2,2.25); from mathutils import Vector
co.rotation_euler=(Vector((0,0,1.24))-co.location).to_track_quat('-Z','Y').to_euler(); cd.sensor_fit='VERTICAL'; cd.sensor_height=22
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=spp; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.02; cy.use_denoising=True; cy.max_bounces=14; cy.transmission_bounces=14; cy.film_transparent_glass=True; cy.film_transparent_roughness=.1; cy.sample_clamp_indirect=6
sc.render.film_transparent=True; sc.render.use_persistent_data=True; sc.render.resolution_x=720; sc.render.resolution_y=1286; sc.view_settings.view_transform='Khronos PBR Neutral'; sc.view_settings.exposure=-.95
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
for i in kinds:
    t.image=D.images.load(os.path.abspath('label%d.png'%i)); lq.data.materials[0]=liqm[i]
    for f in frames:
        p=f'{out}{i}-{f:02d}.png'
        if os.path.exists(p): continue
        root.rotation_euler.z=math.radians((f-8)*7); sc.render.filepath=p; t0=time.time(); bpy.ops.render.render(write_still=True); print('BILD',i,f,round(time.time()-t0,1),flush=True)
