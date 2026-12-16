"""Blender-Skript: rendert 3D-Standbilder („Plates“) für Fakten-Storys im 3D-Look (Cycles, CPU).

Aufruf (macht fcm.story.plates automatisch):
    blender -b --factory-startup -P fcm/story/plates_blender.py -- job.json

job.json: {"scene": "<name>", "out": "bild.png", "res": [1210, 2150], "samples": 64, "seed": 0}

Szenen (Bankraub): tresor_loch, geld, taeter_tunnel, bank_nacht, tiefgarage, tunnel, durchbruch, faecher,
aufgebrochen, feuer, quote, insider, kundin, polizei, ermittler.
Alles prozedural: eigene Figuren ohne Gesicht (Rücken-/Seitenansicht), keine Logos, kein echter Bankname.
"""
import json
import math
import random
import sys

import bpy
from mathutils import Vector

R = random.Random(0)
_M = {}


# ----------------------------------------------------------------- Grundlagen
def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexcol(h, a=1.0):
    h = h.lstrip("#")
    return (lin(int(h[0:2], 16)), lin(int(h[2:4], 16)), lin(int(h[4:6], 16)), a)


def mat(h, rough=0.6, metal=0.0, emit=0.0, noise=0.0, bump=0.0, scale=6.0, alpha=1.0):
    key = (h, rough, metal, emit, noise, bump, scale, alpha)
    if key in _M:
        return _M[key]
    m = bpy.data.materials.new("m%d" % len(_M))
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexcol(h)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = hexcol(h)
        b.inputs["Emission Strength"].default_value = emit
    if noise or bump:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = scale
        nz.inputs["Detail"].default_value = 8
        nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        if noise:
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.inputs["Factor"].default_value = noise
            mix.inputs[6].default_value = hexcol(h)
            dk = hexcol(h)
            mix.inputs[7].default_value = (dk[0] * 0.45, dk[1] * 0.45, dk[2] * 0.45, 1)
            nt.links.new(nz.outputs["Fac"], mix.inputs["Factor"])
            nt.links.new(mix.outputs[2], b.inputs["Base Color"])
        if bump:
            bp = nt.nodes.new("ShaderNodeBump")
            bp.inputs["Strength"].default_value = bump
            nt.links.new(nz.outputs["Fac"], bp.inputs["Height"])
            nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    _M[key] = m
    return m


def _obj(o, material, bevel=0.0, smooth=False, subd=0):
    if material is not None:
        o.data.materials.append(material)
    if bevel:
        md = o.modifiers.new("bv", "BEVEL")
        md.width = bevel
        md.segments = 3
    if subd:
        md = o.modifiers.new("sd", "SUBSURF")
        md.levels = subd
        md.render_levels = subd
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def box(size, loc, material, rot=(0, 0, 0), bevel=0.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return _obj(o, material, bevel)


def cyl(r, h, loc, material, rot=(0, 0, 0), verts=32, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=verts)
    return _obj(bpy.context.object, material, smooth=smooth)


def sph(r, loc, material, scale=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, rotation=rot, segments=32, ring_count=16)
    o = bpy.context.object
    o.scale = scale
    return _obj(o, material, smooth=True)


def limb(a, b, r, material):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl(r, d.length, (a + b) / 2, material, verts=20)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    sph(r, a, material)
    sph(r, b, material)
    return o


def text(s, loc, size, material, rot=(math.radians(90), 0, 0), extrude=0.01):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.data.body = s
    o.data.size = size
    o.data.align_x = "CENTER"
    o.data.align_y = "CENTER"
    o.data.extrude = extrude
    o.data.materials.append(material)
    return o


def light(kind, loc, energy, color="#FFFFFF", size=0.5, rot=(0, 0, 0), spot=45):
    data = bpy.data.lights.new("L", kind)
    data.energy = energy
    data.color = hexcol(color)[:3]
    if kind == "AREA":
        data.size = size
    elif kind in ("POINT", "SPOT"):
        data.shadow_soft_size = size
    if kind == "SPOT":
        data.spot_size = math.radians(spot)
        data.spot_blend = 0.4
    o = bpy.data.objects.new("L", data)
    o.location = loc
    o.rotation_euler = rot
    bpy.context.collection.objects.link(o)
    return o


def camera(loc, look, lens=30, dof=None, fstop=2.8):
    data = bpy.data.cameras.new("C")
    data.lens = lens
    o = bpy.data.objects.new("C", data)
    bpy.context.collection.objects.link(o)
    o.location = loc
    d = Vector(look) - Vector(loc)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    if dof:
        data.dof.use_dof = True
        data.dof.focus_distance = dof
        data.dof.aperture_fstop = fstop
    bpy.context.scene.camera = o
    return o


def world(color="#0B0D12", strength=0.3, fog=0.0, fog_color="#9AA4B0"):
    w = bpy.data.worlds.new("W")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = hexcol(color)
    bg.inputs["Strength"].default_value = strength
    if fog:
        vol = w.node_tree.nodes.new("ShaderNodeVolumePrincipled")
        vol.inputs["Density"].default_value = fog
        vol.inputs["Color"].default_value = hexcol(fog_color)
        w.node_tree.links.new(vol.outputs[0], w.node_tree.nodes["World Output"].inputs["Volume"])


def fog_box(center, size, density=0.05, color="#B0B4BA"):
    o = box(size, center, None, bevel=0)
    m = bpy.data.materials.new("fog")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Density"].default_value = density
    vol.inputs["Color"].default_value = hexcol(color)
    nt.links.new(vol.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    o.data.materials.append(m)
    return o


def setup(res, samples):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False                    # Blender-Build ohne OIDN → Entrauschen danach mit OpenCV
    sc.cycles.max_bounces = 6
    sc.cycles.volume_bounces = 1
    sc.cycles.volume_step_rate = 4.0
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    try:
        sc.view_settings.look = "AgX - Punchy" if sc.view_settings.view_transform == "AgX" else "Medium High Contrast"
    except Exception:
        pass


# ----------------------------------------------------------------- Figuren (ohne Gesicht)
_PN = [0]


def _mball(name, material, elems):
    """Weiche Knet-Figur: Metaball-Kapseln/Ellipsoide verschmelzen zu einer glatten Form."""
    mb = bpy.data.metaballs.new(name)
    mb.resolution = 0.03
    mb.render_resolution = 0.012
    mb.threshold = 0.6
    o = bpy.data.objects.new(name, mb)
    bpy.context.collection.objects.link(o)
    for kind, a, b, r, sz in elems:
        e = mb.elements.new()
        a = Vector(a)
        if kind == "cap":
            b = Vector(b)
            d = b - a
            e.type = "CAPSULE"
            e.co = (a + b) / 2
            e.size_x = max(d.length / 2, 0.001)
            e.rotation = d.to_track_quat("X", "Z")
        else:
            e.type = "ELLIPSOID"
            e.co = a
            e.size_x, e.size_y, e.size_z = sz
        e.radius = r
        e.stiffness = 2.0
    mb.materials.append(material)
    return o


def person(loc, rot_z=0.0, top="#2B2E35", pants="#1E2026", skin="#E2B08C", hat=None, hat_c="#F26B1D",
           hair="#8A8A90", bun=False, coat=False, arms="down", walk=0.0, bag=False, mark=None, scale=1.0):
    """Stilisierte Knet-Figur ohne Gesicht, Front in -Y (rot_z=pi → Rücken zur Kamera)."""
    _PN[0] += 1
    n = "P%d" % _PN[0]
    before = set(bpy.data.objects)
    bpy.ops.object.empty_add(location=(0, 0, 0))
    root = bpy.context.object
    mt, mp, ms = mat(top, 0.85, noise=0.15, scale=40, bump=0.08), mat(pants, 0.8, noise=0.1, scale=40), mat(skin, 0.5)
    legs, shoes = [], []
    for s in (-1, 1):
        sw = walk * s
        knee = (s * 0.11, sw * 0.12 - 0.02, 0.5)
        foot = (s * 0.11, sw * 0.25, 0.12)
        legs += [("cap", (s * 0.11, 0, 0.95), knee, 0.19, None), ("cap", knee, foot, 0.17, None)]
        shoes.append(box((0.14, 0.27, 0.11), (s * 0.11, sw * 0.25 - 0.06, 0.055), mat("#18181C", 0.45), bevel=0.04))
    _mball(n + "pants", mp, legs + [("ell", (0, 0, 1.0), None, 0.34, (0.82, 0.55, 0.5))])
    body = [("ell", (0, 0, 1.28), None, 0.4, (0.78, 0.5, 0.92)), ("ell", (0, 0, 1.08), None, 0.3, (0.85, 0.6, 0.45))]
    if coat:
        body.append(("cap", (0, 0, 1.25), (0, 0, 0.62), 0.38, None))
    hands = []
    for s in (-1, 1):
        sh = Vector((s * 0.23, 0, 1.5))
        if arms == "head":
            el, ha = Vector((s * 0.4, -0.06, 1.62)), Vector((s * 0.17, -0.06, 1.84))
        elif arms == "torch" and s == 1:
            el, ha = Vector((0.33, -0.22, 1.3)), Vector((0.25, -0.48, 1.36))
        else:
            el, ha = Vector((s * 0.31, -walk * s * 0.12, 1.15)), Vector((s * 0.31, -walk * s * 0.22, 0.88))
        body += [("cap", sh, el, 0.16, None), ("cap", el, ha, 0.145, None)]
        hands.append(("ell", ha, None, 0.14, (0.55, 0.55, 0.7)))
    _mball(n + "top", mt, body)
    _mball(n + "skin", ms, hands + [("cap", (0, 0, 1.6), (0, 0, 1.7), 0.13, None),
                                     ("ell", (0, -0.01, 1.86), None, 0.36, (0.6, 0.64, 0.7))])
    if hat == "beanie":
        _mball(n + "hat", mat(hat_c, 0.9, noise=0.2, scale=60, bump=0.3), [("ell", (0, 0.01, 1.97), None, 0.37, (0.6, 0.63, 0.6))])
        cyl(0.188, 0.1, (0, 0.01, 1.9), mat(hat_c, 0.9, noise=0.2, scale=60, bump=0.3))
    elif hat == "fedora":
        cyl(0.34, 0.02, (0, 0, 2.0), mat(hat_c, 0.7))
        cyl(0.19, 0.17, (0, 0, 2.08), mat(hat_c, 0.7))
        _mball(n + "hair", mat(hair, 0.8, noise=0.3, scale=80, bump=0.4), [("ell", (0, 0.035, 1.9), None, 0.37, (0.62, 0.63, 0.6))])
    else:
        hs = [("ell", (0, 0.035, 1.93), None, 0.375, (0.62, 0.64, 0.62))]
        if bun:
            hs.append(("ell", (0, 0.17, 2.06), None, 0.2, (0.6, 0.6, 0.6)))
        _mball(n + "hair", mat(hair, 0.8, noise=0.3, scale=80, bump=0.4), hs)
    if bag:
        box((0.42, 0.28, 0.32), (0.45, 0.05, 0.78), mat("#15161A", 0.55, noise=0.2, scale=30), bevel=0.06)
        limb((0.3, 0.05, 0.92), (0.45, 0.05, 1.0), 0.015, mat("#15161A", 0.5))
    if mark:
        text(mark, (0, 0.255, 1.3), 0.3, mat("#F4F4F4", 0.6), rot=(math.radians(90), 0, math.radians(180)), extrude=0.005)
    for o in set(bpy.data.objects) - before:
        if o is not root and o.parent is None:
            o.parent = root
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    root.scale = (scale, scale, scale)
    return root


# ----------------------------------------------------------------- Bausteine
def lockers(origin, cols, rows, w=0.3, h=0.24, axis="x", open_p=0.0, full_p=None, seed=0, face=-1):
    """Wand aus Schließfächern. axis x: Wand entlang X (Front zeigt -Y*face)."""
    rnd = random.Random(seed)
    steel, dark, inner = mat("#B7BEC6", 0.22, 0.9), mat("#26292E", 0.4, 0.7), mat("#0C0D10", 0.9)
    knob, glow = mat("#D9DDE2", 0.2, 1.0), mat("#4BFF8A", 0.5, emit=3.0)
    ox, oy, oz = origin
    bpy.ops.mesh.primitive_cube_add(size=1)
    proto = bpy.context.object
    proto.scale = (w - 0.012, 0.035, h - 0.012) if axis == "x" else (0.035, w - 0.012, h - 0.012)
    bpy.ops.object.transform_apply(scale=True)
    _obj(proto, steel, 0.006)
    proto.hide_render = True
    frame = box((cols * w + 0.06, 0.3, rows * h + 0.06) if axis == "x" else (0.3, cols * w + 0.06, rows * h + 0.06),
                (ox + (cols * w / 2 if axis == "x" else 0), oy + (0.16 * -face if axis == "x" else cols * w / 2), oz + rows * h / 2),
                dark, bevel=0.01)
    for r_ in range(rows):
        for c_ in range(cols):
            cx = ox + (c_ + 0.5) * w if axis == "x" else ox
            cy = oy if axis == "x" else oy + (c_ + 0.5) * w
            cz = oz + (r_ + 0.5) * h
            is_open = rnd.random() < open_p
            if full_p is not None:
                if rnd.random() < full_p:
                    g = box((w - 0.03, 0.01, h - 0.03) if axis == "x" else (0.01, w - 0.03, h - 0.03), (cx, cy - 0.022 * face, cz) if axis == "x" else (cx - 0.022 * face, cy, cz), glow, bevel=0)
                    continue
            if is_open:
                box((w - 0.03, 0.02, h - 0.03) if axis == "x" else (0.02, w - 0.03, h - 0.03), (cx, cy + 0.01 * face, cz) if axis == "x" else (cx + 0.01 * face, cy, cz), inner, bevel=0)
                d = proto.copy()
                bpy.context.collection.objects.link(d)
                d.hide_render = False
                ang = math.radians(rnd.uniform(70, 125))
                if axis == "x":
                    hx = cx - w / 2
                    d.location = (hx + math.cos(ang) * w / 2, cy - 0.03 * face - math.sin(ang) * w / 2 * face, cz)
                    d.rotation_euler = (0, 0, ang * face)
                else:
                    hy = cy - w / 2
                    d.location = (cx - 0.03 * face - math.sin(ang) * w / 2 * face, hy + math.cos(ang) * w / 2, cz)
                    d.rotation_euler = (0, 0, -ang * face)
            else:
                d = proto.copy()
                bpy.context.collection.objects.link(d)
                d.hide_render = False
                d.location = (cx, cy - 0.005 * face, cz) if axis == "x" else (cx - 0.005 * face, cy, cz)
                kn = cyl(0.024, 0.045, (cx + w * 0.3, cy - 0.03 * face, cz) if axis == "x" else (cx - 0.03 * face, cy + w * 0.3, cz),
                         knob, rot=(math.radians(90), 0, 0) if axis == "x" else (0, math.radians(90), 0), verts=12)


def concrete(h="#7D8186", scale=3.0):
    return mat(h, 0.85, noise=0.25, bump=0.15, scale=scale)


def room(w, d, hgt, floor_m, wall_m, ceil_m=None):
    box((w, d, 0.2), (0, 0, -0.1), floor_m, bevel=0)
    box((w, 0.2, hgt), (0, d / 2, hgt / 2), wall_m, bevel=0)
    box((0.2, d, hgt), (-w / 2, 0, hgt / 2), wall_m, bevel=0)
    box((0.2, d, hgt), (w / 2, 0, hgt / 2), wall_m, bevel=0)
    if ceil_m:
        box((w, d, 0.2), (0, 0, hgt + 0.1), ceil_m, bevel=0)


def fire_mat():
    """Volumen-Flamme: Kegelmaske (unten breit, oben spitz) × Rauschen, leuchtet orange."""
    m = bpy.data.materials.new("fire")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    L = nt.links.new
    N = nt.nodes.new

    def math_(op, a, b=None, val=None):
        n = N("ShaderNodeMath")
        n.operation = op
        n.use_clamp = op in ("SUBTRACT",)
        L(a, n.inputs[0])
        if b is not None:
            L(b, n.inputs[1])
        elif val is not None:
            n.inputs[1].default_value = val
        return n.outputs[0]
    tc, sep = N("ShaderNodeTexCoord"), N("ShaderNodeSeparateXYZ")
    L(tc.outputs["Generated"], sep.inputs[0])
    cx = math_("SUBTRACT", sep.outputs["X"], val=0.5)
    cy = math_("SUBTRACT", sep.outputs["Y"], val=0.5)
    cx.node.use_clamp = cy.node.use_clamp = False
    r = math_("SQRT", math_("ADD", math_("MULTIPLY", cx, cx), math_("MULTIPLY", cy, cy)))
    t = math_("ADD", math_("MULTIPLY", r, val=2.2), math_("MULTIPLY", sep.outputs["Z"], val=0.9))
    mask = math_("SUBTRACT", N("ShaderNodeValue").outputs[0], t)
    mask.node.inputs[0].links and None
    vn = mask.node.inputs[0].links[0].from_node
    vn.outputs[0].default_value = 1.0
    mask = math_("POWER", mask, val=1.6)
    nz = N("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 4.5
    nz.inputs["Detail"].default_value = 8
    nz.inputs["Roughness"].default_value = 0.65
    nz.inputs["Distortion"].default_value = 1.2
    L(tc.outputs["Object"], nz.inputs["Vector"])
    nr = N("ShaderNodeMapRange")
    nr.inputs[1].default_value, nr.inputs[2].default_value = 0.45, 0.62
    L(nz.outputs["Fac"], nr.inputs[0])
    dens = math_("MULTIPLY", mask, nr.outputs[0])
    vol = N("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = hexcol("#1E140E")
    vol.inputs["Emission Color"].default_value = hexcol("#FF5212")
    L(math_("MULTIPLY", dens, val=5.0), vol.inputs["Density"])
    L(math_("MULTIPLY", dens, val=110.0), vol.inputs["Emission Strength"])
    L(vol.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    return m


def floor_hole(center, r=0.55, depth=1.2, glow="#FFB866"):
    """Boden mit unregelmäßigem Loch: Bodenplatte per Boolean, Erdgrube darunter, Licht von unten."""
    cx, cy = center
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0.001))
    fl = bpy.context.object
    fl.data.materials.append(mat("#8A8E93", 0.7, noise=0.3, bump=0.2, scale=2.5))
    bpy.ops.object.modifier_add(type="SOLIDIFY")
    fl.modifiers["Solidify"].thickness = 0.25
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=2, location=(cx, cy, 0), vertices=14)
    cut = bpy.context.object
    for v in cut.data.vertices:
        f = 1 + R.uniform(-0.22, 0.22)
        v.co.x *= f
        v.co.y *= f * 0.9
    md = fl.modifiers.new("hole", "BOOLEAN")
    md.object = cut
    md.operation = "DIFFERENCE"
    cut.hide_render = True
    cut.hide_viewport = True
    earth = mat("#4A3524", 0.95, noise=0.5, bump=0.6, scale=8)
    cyl(r * 1.25, depth, (cx, cy, -depth / 2 - 0.25), earth, verts=24)
    o = cyl(r * 1.2, depth, (cx, cy, -depth / 2 - 0.24), earth, verts=24)
    for p in o.data.polygons:
        p.flip()
    light("POINT", (cx, cy, -0.7), 900, glow, size=0.3)
    light("POINT", (cx, cy, 0.35), 60, glow, size=0.6)
    for i in range(22):                                   # Schutt
        a = R.uniform(0, 2 * math.pi)
        d = r * R.uniform(1.0, 1.9)
        s = R.uniform(0.03, 0.09)
        box((s, s * 1.3, s * 0.8), (cx + math.cos(a) * d, cy + math.sin(a) * d * 0.9, s * 0.35),
            mat("#9A9EA3", 0.8, noise=0.3, scale=20), rot=(R.random(), R.random(), R.random()), bevel=0.01)


def cash_bundle(loc, rot_z=0.0, color="#C9A6D8"):
    o = box((0.16, 0.078, 0.022), loc, mat(color, 0.55, noise=0.35, scale=90, bump=0.05), rot=(0, 0, rot_z), bevel=0)
    box((0.034, 0.0805, 0.0235), loc, mat("#EDE6D3", 0.5), rot=(0, 0, rot_z), bevel=0)
    return o


def cash_pile(center, n=60, spread=0.45, seed=1):
    rnd = random.Random(seed)
    cols = ["#C98A4B", "#6FA36B", "#D8B15A", "#5D86B5", "#C98A4B", "#6FA36B"]
    k = 0
    for gx in range(-3, 4):                                # ordentliche Stapel wie im Tresor
        for gy in range(-2, 3):
            if rnd.random() < 0.25:
                continue
            hgt = rnd.randint(2, 9)
            c = rnd.choice(cols)
            rz = rnd.uniform(-0.12, 0.12)
            for l in range(hgt):
                cash_bundle((center[0] + gx * spread * 0.4 + rnd.uniform(-0.01, 0.01), center[1] + gy * spread * 0.24 + rnd.uniform(-0.01, 0.01),
                             center[2] + 0.011 + l * 0.0225), rz + rnd.uniform(-0.04, 0.04), c)
                k += 1



def car(loc, color="#2C3036", rot_z=0.0):
    bpy.ops.object.empty_add(location=loc)
    root = bpy.context.object
    body, glass = mat(color, 0.25, 0.6), mat("#141820", 0.05, 0.2)
    parts = [box((1.8, 4.2, 0.55), (0, 0, 0.55), body, bevel=0.15), box((1.6, 2.2, 0.5), (0, -0.2, 1.05), glass, bevel=0.18)]
    for x in (-0.82, 0.82):
        for y in (-1.35, 1.35):
            parts.append(cyl(0.33, 0.25, (x, y, 0.33), mat("#101012", 0.6), rot=(0, math.radians(90), 0)))
    parts.append(box((0.5, 0.05, 0.12), (-0.6, -2.11, 0.65), mat("#FFF4D0", 0.2, emit=4)))
    parts.append(box((0.5, 0.05, 0.12), (0.6, -2.11, 0.65), mat("#FFF4D0", 0.2, emit=4)))
    for p in parts:
        p.parent = root
    root.rotation_euler = (0, 0, rot_z)
    return root


def snow(n, region, seed=3):
    rnd = random.Random(seed)
    m = mat("#FFFFFF", 0.5, emit=0.6)
    (x0, x1), (y0, y1), (z0, z1) = region
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.018, subdivisions=1)
    proto = bpy.context.object
    proto.data.materials.append(m)
    proto.hide_render = True
    for i in range(n):
        d = proto.copy()
        bpy.context.collection.objects.link(d)
        d.hide_render = False
        d.location = (rnd.uniform(x0, x1), rnd.uniform(y0, y1), rnd.uniform(z0, z1))


# ----------------------------------------------------------------- Szenen
def vault_base(open_p=0.0, hole=True, seed=0, full_p=None, dim=False):
    world("#05060A", 0.05)
    wall = concrete("#5E636B", 2.0)
    box((14, 0.3, 4), (0, 3.6, 2), wall, bevel=0)
    box((0.3, 10, 4), (-3.2, 0, 2), wall, bevel=0)
    box((0.3, 10, 4), (3.2, 0, 2), wall, bevel=0)
    box((14, 12, 0.2), (0, 0, 3.4), concrete("#4E5258"), bevel=0)
    lockers((-2.4, 3.42, 0.25), 16, 12, 0.3, 0.24, "x", open_p, full_p, seed)
    lockers((-3.02, -1.5, 0.25), 16, 12, 0.3, 0.24, "y", open_p, full_p, seed + 1, face=1)
    lockers((3.02, -1.5, 0.25), 16, 12, 0.3, 0.24, "y", open_p, full_p, seed + 2, face=-1)
    if hole:
        floor_hole((0.2, 1.2))
    else:
        box((12, 12, 0.2), (0, 0, -0.1), mat("#8A8E93", 0.7, noise=0.3, bump=0.2, scale=2.5), bevel=0)
    for x in (-1.6, 1.6):
        light("AREA", (x, 1.0, 3.25), 25 if dim else 90, "#D8E6FF", size=1.2, rot=(0, 0, 0))
        box((1.2, 0.18, 0.04), (x, 1.0, 3.29), mat("#EAF2FF", 0.2, emit=6), bevel=0)


def sc_tresor_loch():
    vault_base(open_p=0.0, seed=1, dim=True)
    camera((0.55, -0.9, 1.05), (0.2, 1.3, 0.05), lens=22, dof=2.4, fstop=3.2)


def sc_geld():
    world("#05060A", 0.05)
    box((3, 3, 0.1), (0, 0, -0.05), mat("#1B1C20", 0.4, 0.2), bevel=0)
    cash_pile((0, 0, 0), 70, 0.38, seed=4)
    light("SPOT", (0.3, -0.4, 1.6), 260, "#FFE2B0", size=0.1, spot=45, rot=(math.radians(15), 0, math.radians(30)))
    light("AREA", (-1.0, 0.9, 0.7), 30, "#7FA8FF", size=1.0, rot=(math.radians(70), 0, math.radians(-140)))
    camera((0.3, -0.7, 0.62), (0, 0.05, 0.05), lens=30, dof=0.85, fstop=2.0)


def tunnel_geo(length=10, seed=0):
    earth = mat("#5A4029", 0.95, noise=0.55, bump=0.8, scale=5)
    wood = mat("#8A6236", 0.8, noise=0.4, bump=0.3, scale=25)
    bpy.ops.mesh.primitive_cylinder_add(radius=1.05, depth=length, location=(0, length / 2 - 1, 0.95), rotation=(math.radians(90), 0, 0), vertices=48, end_fill_type="NOTHING")
    t = bpy.context.object
    t.scale = (1.0, 1.08, 1.0)
    for p in t.data.polygons:
        p.flip()
    t.data.materials.append(earth)
    md = t.modifiers.new("d", "DISPLACE")
    tex = bpy.data.textures.new("n", "CLOUDS")
    tex.noise_scale = 0.35
    md.texture = tex
    md.strength = 0.12
    t.modifiers.new("s", "SUBSURF").levels = 2
    box((1.5, length, 0.2), (0, length / 2 - 1, 0.0), mat("#4A3524", 0.95, noise=0.5, bump=0.5, scale=6), bevel=0)
    lamp = mat("#FFE0A0", 0.3, emit=25)
    for i in range(int(length / 1.3)):
        y = i * 1.3
        for s in (-1, 1):
            box((0.1, 0.1, 1.7), (s * 0.78, y, 0.85), wood, bevel=0.01)
        box((1.75, 0.12, 0.1), (0, y, 1.72), wood, bevel=0.01)
        sph(0.035, (0.3 * (1 if i % 2 else -1), y + 0.4, 1.6), lamp)
        light("POINT", (0.3 * (1 if i % 2 else -1), y + 0.4, 1.52), 9, "#FFC877", size=0.05)
    fog_box((0, length / 2 - 1, 0.95), (2.0, length, 2.0), 0.035, "#C8B49A")


def sc_tunnel():
    world("#000000", 0.0)
    tunnel_geo(12)
    box((0.3, 0.25, 0.3), (0.35, 1.6, 0.15), mat("#BFC3C8", 0.5, 0.5), bevel=0.04)
    sh = limb((-0.4, 1.0, 0.05), (-0.25, 1.3, 1.0), 0.02, mat("#7A5A3A", 0.7))
    box((0.22, 0.04, 0.28), (-0.42, 0.97, 0.12), mat("#8E959C", 0.3, 0.8), rot=(math.radians(-20), 0, 0), bevel=0.01)
    person((0.05, 3.6, 0.1), math.pi, top="#2B2E35", hat="beanie", walk=0.35, scale=0.8)
    camera((0.25, -0.6, 0.75), (0.0, 4, 0.95), lens=22, dof=4.2, fstop=3.5)


def sc_taeter_tunnel():
    world("#000000", 0.0)
    tunnel_geo(10)
    person((0.05, 1.9, 0.1), math.pi, hat="beanie", bag=True, walk=0.25, mark="?", scale=0.85)
    camera((-0.2, -0.35, 1.0), (0.05, 3, 1.15), lens=24, dof=2.3, fstop=2.2)


def sc_durchbruch():
    world("#000000", 0.0)
    earth = mat("#3E2C1D", 0.95, noise=0.55, bump=0.8, scale=5)
    box((4, 4, 0.2), (0, 0, -0.1), earth, bevel=0)
    for (x, y) in ((-1.0, 0), (1.0, 0), (0, -1.0), (0, 1.0)):
        box((0.9 if y == 0 else 2.9, 0.9 if x == 0 else 2.9, 2.0), (x * 1.0, y * 1.0, 1.0), earth, bevel=0)
    bpy.ops.mesh.primitive_plane_add(size=3, location=(0, 0, 2.0))
    ce = bpy.context.object
    ce.data.materials.append(concrete("#8A8E93", 3))
    bpy.ops.object.modifier_add(type="SOLIDIFY")
    ce.modifiers["Solidify"].thickness = 0.3
    bpy.ops.mesh.primitive_cylinder_add(radius=0.42, depth=2, location=(0, 0, 2), vertices=12)
    cut = bpy.context.object
    for v in cut.data.vertices:
        v.co.x *= 1 + R.uniform(-0.25, 0.25)
    md = ce.modifiers.new("h", "BOOLEAN")
    md.object = cut
    md.operation = "DIFFERENCE"
    cut.hide_render = True
    light("SPOT", (0, 0, 3.6), 900, "#D6E4FF", size=0.2, spot=40)
    lockers((-1.2, 0.9, 2.3), 8, 4, 0.3, 0.24, "x", 0.0, None, 5)
    ld = mat("#9AA3AD", 0.4, 0.7)
    for s in (-1, 1):
        limb((s * 0.18, 0.25, 0), (s * 0.18, 0.1, 2.2), 0.02, ld)
    for i in range(7):
        limb((-0.18, 0.25 - i * 0.02, 0.3 + i * 0.3), (0.18, 0.25 - i * 0.02, 0.3 + i * 0.3), 0.015, ld)
    fog_box((0, 0, 1.2), (1.1, 1.1, 2.4), 0.09, "#DCE6F5")
    camera((0.12, -0.3, 0.25), (0.0, 0.25, 2.6), lens=14, dof=2.0, fstop=4)


def sc_faecher():
    vault_base(open_p=0.0, hole=False, seed=3)
    
    camera((-1.9, -2.0, 1.2), (1.2, 3.0, 1.7), lens=18)


def sc_aufgebrochen():
    vault_base(open_p=0.55, hole=True, seed=7)
    pm = mat("#EEE8DA", 0.7)
    for i in range(40):
        box((0.21, 0.297, 0.002), (R.uniform(-2.5, 2.5), R.uniform(-0.5, 3.0), 0.01 + i * 0.0005), pm, rot=(0, 0, R.uniform(0, 3.14)), bevel=0)
    for i in range(6):
        box((0.12, 0.09, 0.06), (R.uniform(-2, 2), R.uniform(0, 2.8), 0.03), mat("#7A1F2B", 0.4), rot=(0, 0, R.random() * 3), bevel=0.01)
    camera((1.9, -0.4, 1.35), (-1.0, 3.2, 1.25), lens=20, dof=3.2, fstop=3.5)


def sc_feuer():
    vault_base(open_p=0.45, hole=True, seed=9, dim=True)
    fm = fire_mat()
    spots = [(-1.3, 1.0), (-0.6, 2.4), (0.9, 2.2), (1.5, 0.7), (-1.6, 2.9), (0.3, 3.0), (1.9, 2.8), (-0.9, 0.2), (1.2, 1.5)]
    for i, (x, y) in enumerate(spots):
        h = R.uniform(0.9, 1.6)
        w = R.uniform(0.55, 0.9)
        o = box((w, w, h), (x, y, h / 2), None, bevel=0)
        o.data.materials.append(fm)
        o.rotation_euler = (0, 0, R.uniform(0, 3))
        light("POINT", (x, y, 0.4), 22, "#FF7A1A", size=0.25)
    fog_box((0, 1.2, 2.4), (6.2, 6, 2.2), 0.12, "#2A2A2E")
    camera((0.6, -1.9, 1.25), (0.0, 1.5, 0.8), lens=22, dof=3.2, fstop=3)


def sc_quote():
    vault_base(open_p=0.0, hole=False, seed=11, full_p=0.56)
    
    camera((0.9, 0.3, 1.45), (-0.6, 3.4, 1.5), lens=20, dof=3.3, fstop=3.5)


def sc_insider():
    world("#000000", 0.0)
    box((10, 10, 0.1), (0, 0, -0.05), mat("#1A1B1F", 0.3, 0.1), bevel=0)
    person((0, 0.6, 0), math.pi, hat="beanie", mark="?")
    light("SPOT", (0, -0.6, 4.0), 1100, "#FFE7C2", size=0.15, spot=28, rot=(math.radians(18), 0, 0))
    light("AREA", (0, 2.5, 2.2), 40, "#FF6A2A", size=2.0, rot=(math.radians(-70), 0, 0))
    fog_box((0, 0.5, 2), (5, 5, 4.2), 0.03, "#CFCFD4")
    camera((0.0, -2.9, 1.5), (0, 0.6, 1.25), lens=35, dof=3.5, fstop=2.0)


def sc_kundin():
    vault_base(open_p=0.12, hole=False, seed=13)
    person((-1.2, 1.9, 0), math.radians(-150), top="#7A4E9C", pants="#3A3540", hair="#C9C9CF", bun=True, arms="head")
    camera((0.9, -0.9, 1.55), (-1.7, 2.6, 1.45), lens=26, dof=3.4, fstop=2.4)


def street_base(blaulicht=False):
    world("#0A1024", 0.25)
    wet = mat("#1A1D24", 0.12, 0.3, noise=0.4, scale=1.5)
    box((40, 40, 0.2), (0, 0, -0.1), wet, bevel=0)
    box((40, 3, 0.15), (0, 5.5, 0.075), concrete("#5E636B"), bevel=0)
    fac = concrete("#6B6E78", 1.5)
    box((14, 1, 9), (0, 7.5, 4.5), fac, bevel=0)
    win_on, win_off = mat("#FFD58A", 0.4, emit=4), mat("#1B2233", 0.15, 0.4)
    for r_ in range(3):
        for c_ in range(6):
            x, z = -5 + c_ * 2, 3.2 + r_ * 2
            box((1.1, 0.1, 1.2), (x, 6.98, z), win_on if (r_ * 6 + c_) % 4 == 1 else win_off, bevel=0.02)
    box((2.2, 0.1, 2.6), (0, 6.98, 1.3), mat("#20283A", 0.2, 0.5), bevel=0.02)
    text("BANK", (0, 6.9, 2.95), 0.55, mat("#E9F0FF", 0.3, emit=5))
    for x in (-5.5, 5.5):
        limb((x, 4.6, 0), (x, 4.6, 4.2), 0.07, mat("#2A2D33", 0.4, 0.6))
        sph(0.18, (x, 4.6, 4.3), mat("#FFE2A6", 0.3, emit=12))
        light("POINT", (x, 4.4, 4.1), 300, "#FFC87A", size=0.3)
    snow(450, ((-6, 6), (-1, 6.5), (0.2, 7)))
    if blaulicht:
        car((3.2, 1.8, 0), "#E9ECEF", math.radians(80))
        bar = box((0.9, 0.25, 0.12), (3.2, 1.8, 1.55), mat("#2C6BFF", 0.3, emit=25), bevel=0.03)
        light("POINT", (3.2, 1.6, 1.8), 900, "#2C6BFF", size=0.2)
        light("POINT", (-4.0, 0.5, 1.5), 500, "#2C6BFF", size=0.5)
        tape = mat("#F2C21B", 0.5)
        for (a, b) in (((-3.5, 4.2, 0.95), (3.5, 4.4, 0.9)),):
            limb(a, b, 0.01, tape)
        for x in (-3.5, 3.5):
            limb((x, 4.3, 0), (x, 4.3, 1.0), 0.03, mat("#D9DDE2", 0.4, 0.6))
    light("AREA", (0, -3, 6), 250, "#7E94D8", size=6, rot=(math.radians(40), 0, 0))


def sc_bank_nacht():
    street_base(False)
    camera((1.6, -5.2, 1.3), (0, 6.5, 3.2), lens=24)


def sc_polizei():
    street_base(True)
    camera((-1.4, -4.6, 1.1), (0.6, 6.5, 2.4), lens=22)


def sc_tiefgarage():
    world("#000000", 0.0)
    floor_m = mat("#55595F", 0.35, 0.1, noise=0.35, bump=0.1, scale=1.2)
    box((16, 20, 0.2), (0, 4, -0.1), floor_m, bevel=0)
    box((16, 20, 0.3), (0, 4, 2.75), concrete("#6E7278"), bevel=0)
    box((16, 0.3, 3), (0, 13, 1.5), concrete("#72767C"), bevel=0)
    stripe_y, stripe_k = mat("#E8C33A", 0.6), mat("#18181C", 0.6)
    for x in (-3.0, 3.0):
        for y in (2, 7, 12):
            box((0.5, 0.5, 2.6), (x, y, 1.3), concrete("#9A9EA3"), bevel=0.02)
            for i in range(4):
                box((0.52, 0.52, 0.1), (x, y, 0.15 + i * 0.2), stripe_y if i % 2 == 0 else stripe_k, bevel=0)
    neon = mat("#EAFFF4", 0.2, emit=18)
    for y in (1, 5, 9):
        for x in (-1.5, 1.5):
            cyl(0.035, 1.4, (x, y, 2.55), neon, rot=(math.radians(90), 0, 0), verts=12)
            light("AREA", (x, y, 2.5), 70, "#E9FFF4", size=0.5, rot=(0, 0, 0))
    line = mat("#E9E9E4", 0.5)
    for x in (-2.0, 0.6, 3.2):
        box((0.1, 4.5, 0.005), (x, 9.5, 0.003), line, bevel=0)
    car((-0.7, 9.5, 0), "#2C3036")
    box((1.6, 1.6, 0.02), (1.9, 6.5, 0.012), mat("#7A5A3A", 0.8, noise=0.4, scale=20), bevel=0)
    for i in range(10):
        sph(R.uniform(0.08, 0.18), (1.9 + R.uniform(-0.9, 0.9), 7.6 + R.uniform(-0.3, 0.3), 0.05), mat("#4A3524", 0.95, noise=0.5, bump=0.6, scale=8))
    text("P -1", (-3.0, 1.74, 1.9), 0.28, mat("#FFFFFF", 0.3, emit=2))
    box((0.8, 0.02, 0.4), (-3.0, 1.74, 1.9), mat("#2E6DA4", 0.4), bevel=0.02)
    camera((0.6, -1.5, 1.35), (0.6, 8, 0.9), lens=22, dof=8, fstop=5)


def sc_ermittler():
    vault_base(open_p=0.5, hole=True, seed=15)
    person((0.9, 0.2, 0), math.radians(-135), top="#3A3F4A", pants="#22252B", hat="fedora", hat_c="#22252B", coat=True, arms="torch")
    light("SPOT", (0.75, -0.2, 1.38), 300, "#FFF4D6", size=0.02, spot=22, rot=(math.radians(55), 0, math.radians(20)))
    light("POINT", (-2.5, -1.5, 1.8), 220, "#2C6BFF", size=0.5)
    tape = mat("#F2C21B", 0.5)
    limb((-2.9, 0.6, 1.0), (2.9, 0.9, 0.95), 0.012, tape)
    
    camera((2.1, -2.4, 1.75), (0.2, 1.2, 0.5), lens=24, dof=2.9, fstop=2.8)


SCENES = {k[3:]: v for k, v in globals().items() if k.startswith("sc_")}


def main():
    job = json.load(open(sys.argv[sys.argv.index("--") + 1]))
    global R
    R = random.Random(job.get("seed", 0))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup(job.get("res", [1210, 2150]), job.get("samples", 64))
    SCENES[job["scene"]]()
    bpy.context.scene.render.filepath = job["out"]
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
