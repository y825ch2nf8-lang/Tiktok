# Explosionsansicht „Schließfach“ für den breakdown-Skill.
# Aufruf: blender -b --factory-startup -P motion/blender/breakdown_fach.py -- <out_dir> [frames] [res] [samples]
# Ergebnis: <out_dir>/f_0001.png … (transparent) + parts.json (Bildschirmposition jedes Teils pro Frame, für Beschriftungen)
import bpy, sys, json, math, os
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/breakdown"
FRAMES = int(argv[1]) if len(argv) > 1 else 48
RES = int(argv[2]) if len(argv) > 2 else 900
SAMPLES = int(argv[3]) if len(argv) > 3 else 40
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = False
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = RES
sc.frame_start, sc.frame_end = 1, FRAMES
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Filmic"
sc.view_settings.look = "Medium High Contrast"

def mat(name, color, metal=0.0, rough=0.4, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 3.0
    return m

STEEL = mat("steel", (0.55, 0.58, 0.62), 0.9, 0.28)
DARK = mat("dark", (0.12, 0.13, 0.15), 0.8, 0.35)
BRASS = mat("brass", (0.85, 0.62, 0.25), 1.0, 0.22)
INNER = mat("inner", (0.07, 0.07, 0.08), 0.2, 0.7)

def box(name, size, loc, m, bevel=0.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bv = o.modifiers.new("bv", "BEVEL"); bv.width = bevel; bv.segments = 3
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o

def cyl(name, r, d, loc, rot, m):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=loc, rotation=rot, vertices=48)
    o = bpy.context.object; o.name = name; o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o

def group(name, objs):
    bpy.ops.object.empty_add(location=(0, 0, 0)); e = bpy.context.object; e.name = name
    for o in objs:
        o.parent = e
    return e

# Gehäuse (hohl: 5 Wände)
W, H, D, t = 1.6, 1.0, 1.8, 0.07
frame = group("Gehaeuse", [
    box("bk", (W, t, H), (0, D / 2, 0), STEEL),
    box("tp", (W, D, t), (0, 0, H / 2), STEEL),
    box("bt", (W, D, t), (0, 0, -H / 2), STEEL),
    box("lf", (t, D, H), (-W / 2, 0, 0), STEEL),
    box("rt", (t, D, H), (W / 2, 0, 0), STEEL),
])
# Tür mit Griff und Schlüsselloch
door = group("Tuer", [
    box("plate", (W - 0.04, 0.06, H - 0.04), (0, -D / 2 - 0.03, 0), STEEL, 0.02),
    box("rim", (W - 0.3, 0.02, H - 0.3), (0, -D / 2 - 0.07, 0), DARK, 0.01),
    cyl("griff", 0.05, 0.5, (0.45, -D / 2 - 0.13, 0), (0, math.pi / 2, 0), BRASS),
    cyl("loch", 0.09, 0.03, (-0.4, -D / 2 - 0.08, 0.05), (math.pi / 2, 0, 0), DARK),
])
# Schloss-Zylinder (gehört hinter das Schlüsselloch)
lock = group("Schloss", [
    cyl("zyl", 0.12, 0.35, (-0.4, -D / 2 + 0.2, 0.05), (math.pi / 2, 0, 0), BRASS),
    box("riegel", (0.5, 0.08, 0.12), (-0.62, -D / 2 + 0.3, 0.05), BRASS, 0.01),
])
# Kassette (leer)
cas = group("Kassette", [
    box("boden", (W - 0.22, D - 0.3, 0.05), (0, 0.05, -H / 2 + 0.12), DARK),
    box("vorn", (W - 0.22, 0.05, H - 0.4), (0, -D / 2 + 0.22, -0.08), DARK),
    box("hint", (W - 0.22, 0.05, H - 0.4), (0, D / 2 - 0.12, -0.08), DARK),
    box("l", (0.05, D - 0.3, H - 0.4), (-W / 2 + 0.13, 0.05, -0.08), DARK),
    box("r", (0.05, D - 0.3, H - 0.4), (W / 2 - 0.13, 0.05, -0.08), DARK),
    box("innen", (W - 0.32, D - 0.42, 0.01), (0, 0.05, -H / 2 + 0.15), INNER, 0),
])

# Explosion: zusammen → Teile fliegen auseinander (Frames 6..FRAMES-8)
def ease(x):
    x = max(0.0, min(1.0, x)); return 1 - (1 - x) ** 3
a0, a1 = 6, FRAMES - 8
moves = {
    door: (Vector((0.0, -1.6, 0.55)), (math.radians(-12), 0, math.radians(18))),
    lock: (Vector((-0.95, -0.9, 0.75)), (0, math.radians(35), math.radians(-25))),
    cas: (Vector((0.15, -0.9, -1.25)), (math.radians(8), 0, math.radians(-6))),
    frame: (Vector((0.0, 0.45, 0.0)), (0, 0, 0)),
}
for f in range(1, FRAMES + 1):
    k = ease((f - a0) / (a1 - a0))
    for o, (dv, dr) in moves.items():
        o.location = dv * k
        o.rotation_euler = (dr[0] * k, dr[1] * k, dr[2] * k)
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_euler", frame=f)

# Kamera, Licht
bpy.ops.object.camera_add(location=(4.6, -6.2, 3.1))
cam = bpy.context.object; sc.camera = cam
cam.data.lens = 68
bpy.ops.object.empty_add(location=(0, -0.4, 0)); tgt = bpy.context.object
tc = cam.constraints.new("TRACK_TO"); tc.target = tgt; tc.track_axis = "TRACK_NEGATIVE_Z"; tc.up_axis = "UP_Y"
for f in (1, FRAMES):  # langsame Kamerafahrt
    cam.location = (4.6, -6.2, 3.1) if f == 1 else (3.6, -6.8, 2.6)
    cam.keyframe_insert("location", frame=f)

def light(kind, loc, energy, color=(1, 1, 1), size=2.0):
    bpy.ops.object.light_add(type=kind, location=loc)
    l = bpy.context.object; l.data.energy = energy; l.data.color = color
    if kind == "AREA":
        l.data.size = size
    l.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return l
light("AREA", (3, -4, 5), 900, (1.0, 0.93, 0.85), 4)
light("AREA", (-5, -2, 2), 350, (0.55, 0.75, 1.0), 3)
light("AREA", (0, 5, 4), 500, (1.0, 0.55, 0.3), 3)

world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.25

# Bildschirmpositionen der Teile (für Beschriftungen in Remotion)
parts = {"Tuer": door, "Schloss": lock, "Kassette": cas, "Gehaeuse": frame}
anchor = {"Tuer": Vector((0.45, -D / 2 - 0.1, 0.35)), "Schloss": Vector((-0.4, -D / 2 + 0.1, 0.12)),
          "Kassette": Vector((0, -0.2, -H / 2 + 0.15)), "Gehaeuse": Vector((W / 2, 0.2, H / 2))}
track = []
for f in range(1, FRAMES + 1):
    sc.frame_set(f)
    row = {}
    for n, o in parts.items():
        p = o.matrix_world @ anchor[n]
        c = world_to_camera_view(sc, cam, p)
        row[n] = [round(c.x, 4), round(1 - c.y, 4)]
    track.append(row)
json.dump({"frames": FRAMES, "res": RES, "parts": track}, open(os.path.join(OUT, "parts.json"), "w"))

sc.render.filepath = os.path.join(OUT, "f_")
bpy.ops.render.render(animation=True)
