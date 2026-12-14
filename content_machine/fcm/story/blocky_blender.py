"""Blender-Skript für Stil R „Klötzchen-3D“: rendert Figuren-Körper und Kulissen als PNG.

Aufruf (macht fcm.story.blocky automatisch):
    blender -b --factory-startup -P fcm/story/blocky_blender.py -- job.json

job.json:
    {"kind": "char", "fig": {...}, "variants": [{"name", "pose", "step", "back"}], "out": dir, "res": [w, h]}
    {"kind": "set", "name": "street"|"busstop"|"traumstrasse"|"traumbett", "seed": 0, "out": "bild.png", "res": [w, h],
     "uhr": "7:00", "klingelt": false, "decke": false, "hand": false, "fig": {...}, "face_png": "gesicht.png"}

Eigener Look: Kopf-Würfel mit abgerundeten Kanten, Gesicht kommt NICHT aus Blender, sondern wird später
im Renderer als 2D-Aufdruck auf die Vorderseite gelegt (Ecken stehen in <variante>.json).
"""
import json
import math
import random
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Euler, Vector

# ----------------------------------------------------------------- Grundlagen
_MATS = {}


def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexcol(h):
    h = h.lstrip("#")
    return (lin(int(h[0:2], 16)), lin(int(h[2:4], 16)), lin(int(h[4:6], 16)), 1.0)


def mat(h, rough=0.55, emit=0.0):
    key = (h, rough, emit)
    if key not in _MATS:
        m = bpy.data.materials.new("m" + h)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = hexcol(h)
        b.inputs["Roughness"].default_value = rough
        if emit:
            b.inputs["Emission Color"].default_value = hexcol(h)
            b.inputs["Emission Strength"].default_value = emit
        _MATS[key] = m
    return _MATS[key]


def box(size, loc, color, bevel=0.06, parent=None, rot=(0, 0, 0), rough=0.55, emit=0.0, name="b"):
    """Quader mit echten Maßen (kein Objekt-Scale → Bevel bleibt gleichmäßig)."""
    sx, sy, sz = size
    me = bpy.data.meshes.new(name)
    v = [(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(v, [], f)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = Euler(rot)
    if parent is not None:
        ob.parent = parent
    me.materials.append(mat(color, rough, emit))
    if bevel > 0:
        md = ob.modifiers.new("bev", "BEVEL")
        md.width = min(bevel, min(size) * 0.45)
        md.segments = 3
        md.limit_method = "ANGLE"
        for p in me.polygons:
            p.use_smooth = True
        me.use_auto_smooth = True
        me.auto_smooth_angle = math.radians(35)
    return ob


def cyl(r, h, loc, color, parent=None, rot=(0, 0, 0), verts=24, name="c"):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat(color))
    if parent is not None:
        ob.parent = parent
        ob.location = loc
    bpy.ops.object.shade_smooth()
    return ob


def empty(loc, parent=None, name="e"):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    if parent is not None:
        ob.parent = parent
    return ob


def text(s, loc, size, color, parent=None, rot=(math.radians(90), 0, 0)):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.data.body = s
    ob.data.size = size
    ob.data.align_x = "CENTER"
    ob.data.align_y = "CENTER"
    ob.data.extrude = 0.005
    ob.data.materials.append(mat(color, 0.6))
    if parent is not None:
        ob.parent = parent
        ob.location = loc
    return ob


def setup_render(res, transparent, samples=48):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    try:
        sc.cycles.use_denoising = True
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.render.threads_mode = "AUTO"


def world_sky(top="#4FA8F0", bottom="#CFEAFF", strength=1.0):
    w = bpy.data.worlds.new("sky")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs[0])
    ramp.color_ramp.elements[0].position = 0.5
    ramp.color_ramp.elements[0].color = hexcol(bottom)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = hexcol(top)
    nt.links.new(ramp.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength
    nt.links.new(bg.outputs[0], out.inputs[0])


def sun(rot=(math.radians(50), math.radians(-12), math.radians(-35)), energy=4.2, angle=10):
    d = bpy.data.lights.new("sun", "SUN")
    d.energy = energy
    d.angle = math.radians(angle)
    ob = bpy.data.objects.new("sun", d)
    bpy.context.collection.objects.link(ob)
    ob.rotation_euler = Euler(rot)
    return ob


def camera(loc, rot, ortho=None, lens=35):
    cd = bpy.data.cameras.new("cam")
    if ortho:
        cd.type = "ORTHO"
        cd.ortho_scale = ortho
    else:
        cd.lens = lens
    ob = bpy.data.objects.new("cam", cd)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = Euler(rot)
    bpy.context.scene.camera = ob
    return ob


# ----------------------------------------------------------------- Figur
H0 = 2.12          # Unterkante Kopf
HEAD = (1.08, 0.98, 0.98)


def build_figure(fig, pose, step, back):
    """Baut die Figur um den Ursprung (Füße bei z=0, Blick nach -Y). Gibt (root, head_center) zurück."""
    skin = fig.get("skin", "#EDC09A")
    top_c = fig.get("top_c", "#5E7FA0")
    top2 = fig.get("top2", "#F1E6CF")
    pants = fig.get("pants_c", "#33415C")
    shoe = fig.get("shoe_c", "#2A2A2A")
    hair_c = fig.get("hair_c", "#4A3426")
    top = fig.get("top", "hoodie")
    root = empty((0, 0, 0), name="root")
    swing = {0: 0.0, 1: 1.0, 2: -1.0}[int(step) % 3]
    # Beine (Pivot an der Hüfte)
    for s in (-1, 1):
        hip = empty((0.25 * s, 0, 1.0), root, "hip")
        hip.rotation_euler = Euler((math.radians(26) * swing * s, 0, 0))
        box((0.44, 0.46, 0.84), (0, 0, -0.42), pants, 0.05, hip, name="leg")
        box((0.48, 0.6, 0.2), (0, -0.05, -0.9), shoe, 0.06, hip, name="shoe")
        box((0.5, 0.62, 0.05), (0, -0.05, -0.99), "#F4F4F4", 0.02, hip, name="sole")
    # Rumpf
    long_coat = top == "coat"
    tz0 = 0.62 if long_coat else 0.98
    box((1.12, 0.6, H0 - tz0 - 0.04), (0, 0, (H0 - 0.04 + tz0) / 2), top_c, 0.08, root, name="torso")
    front = -0.305
    if top == "hoodie":
        box((0.62, 0.04, 0.3), (0, front, 1.3), _shade(top_c, 0.88), 0.03, root, name="pocket")
        for s in (-1, 1):
            box((0.05, 0.03, 0.36), (0.14 * s, front - 0.01, 1.86), top2, 0.012, root, name="string")
        box((0.95, 0.32, 0.36), (0, 0.32, H0 - 0.02), _shade(top_c, 0.92), 0.1, root, name="hood")
    elif top in ("uniform", "vest"):
        for s in (-1, 1):
            box((0.3, 0.05, 0.22), (0.2 * s, front - 0.005, H0 - 0.16), top2, 0.03, root,
                rot=(0, math.radians(-28 * s), 0), name="collar")
        if fig.get("tag"):
            box((0.42, 0.03, 0.2), (0.27, front - 0.01, 1.75), "#FFFFFF", 0.02, root, name="tag")
            text(fig["tag"], (0.27, front - 0.03, 1.75), 0.085, "#1E1E24", root)
        box((1.14, 0.62, 0.08), (0, 0, 1.1), _shade(top_c, 0.7), 0.02, root, name="belt")
    elif top == "cardigan":
        box((0.3, 0.04, H0 - tz0 - 0.1), (0, front, (H0 + tz0) / 2 - 0.02), top2, 0.02, root, name="shirt")
        for i in range(3):
            cyl(0.04, 0.03, (0.2, front - 0.02, 1.25 + i * 0.26), "#3A2A1E", root, rot=(math.radians(90), 0, 0), verts=12)
    elif top == "coat":
        for s in (-1, 1):
            box((0.34, 0.06, 0.26), (0.22 * s, front - 0.01, H0 - 0.17), top2, 0.03, root,
                rot=(0, math.radians(-25 * s), 0), name="collar")
        for i in range(3):
            cyl(0.045, 0.03, (0.0, front - 0.02, 0.95 + i * 0.33), "#2A2020", root, rot=(math.radians(90), 0, 0), verts=12)
    elif top == "suit" or top == "shirt_tie":
        box((0.3, 0.04, 0.7), (0, front, H0 - 0.4), "#F4F4F6", 0.02, root, name="shirt")
        box((0.1, 0.03, 0.55), (0, front - 0.02, H0 - 0.45), top2, 0.02, root, name="tie")
    if fig.get("scarf"):
        box((1.0, 0.68, 0.2), (0, 0, H0 - 0.02), fig.get("scarf_c", "#C84B3A"), 0.08, root, name="scarf")
    # Arme (Pivot an der Schulter). r = Bildschirm-rechts = +X
    for s, side in ((1, "r"), (-1, "l")):
        sh = empty((0.72 * s, 0, H0 - 0.14), root, "shoulder")
        p = (pose or {}).get(side, "down")
        rx, ry = -math.radians(22) * swing * s, math.radians(-6) * s
        if p == "wave":
            rx, ry = math.radians(-12), math.radians(-128) * s
        elif p == "point":
            rx, ry = math.radians(-80), math.radians(-28) * s
        elif p == "hold":
            rx, ry = math.radians(-55), math.radians(-6) * s
        elif p == "cheek":
            rx, ry = math.radians(-35), math.radians(-150) * s
        sh.rotation_euler = Euler((rx, ry, 0))
        box((0.36, 0.42, 0.86), (0, 0, -0.42), top_c, 0.06, sh, name="arm")
        box((0.34, 0.38, 0.3), (0, 0, -0.98), skin, 0.06, sh, name="hand")
        if side == "r" and fig.get("prop") == "case" and p in ("down", "hold"):
            box((0.62, 0.5, 0.5), (0.05, -0.32, -1.0), "#B9874F", 0.03, sh, name="parcel")
            box((0.64, 0.06, 0.52), (0.05, -0.32, -1.0), "#E6D2A8", 0.0, sh, name="tape")
    # Hals + Kopf
    box((0.42, 0.4, 0.14), (0, 0, H0 - 0.02), skin, 0.03, root, name="neck")
    hz = H0 + HEAD[2] / 2
    box(HEAD, (0, 0, hz), skin, 0.16, root, name="head")
    for s in (-1, 1):                                                  # Ohren
        box((0.1, 0.22, 0.26), ((HEAD[0] / 2 + 0.03) * s, 0.02, hz - 0.02), _shade(skin, 0.93), 0.04, root, name="ear")
    hair(fig, root, hz, hair_c)
    if back:
        root.rotation_euler = Euler((0, 0, math.radians(180 - 16)))
    else:
        root.rotation_euler = Euler((0, 0, math.radians(16)))
    return root


def _shade(h, f):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return "#%02X%02X%02X" % (int(r * f), int(g * f), int(b * f))


def hair(fig, root, hz, c):
    kind = fig.get("hair", "short")
    W, D, Hh = HEAD
    top = hz + Hh / 2
    if kind == "bald":
        for s in (-1, 1):
            for j, (dy, dz) in enumerate(((0.12, 0.06), (0.3, -0.06))):
                box((0.09, 0.2, 0.17), ((W / 2 + 0.01) * s, dy, hz + dz), c, 0.04, root, name="tuft")
        box((W * 0.9, 0.1, 0.22), (0, D / 2 + 0.02, hz - 0.02), c, 0.04, root, name="tuftback")
        return
    if kind in ("hat", "cap"):
        hc = fig.get("hat_c", "#2E3446")
        cyl(0.6, 0.34, (0, 0.02, top + 0.1), hc, root, verts=28, name="cap")
        box((0.9, 0.42, 0.06), (0, -0.55, top - 0.02), _shade(hc, 0.8), 0.03, root, name="brim")
        box((0.5, 0.04, 0.14), (0, -0.58, top + 0.1), "#E8C84A", 0.02, root, name="badge")
        box((W + 0.06, D * 0.7, 0.2), (0, 0.18, top - 0.16), c, 0.05, root, name="hairback")
        return
    if kind == "beanie":
        hc = fig.get("hat_c", "#5E8F6A")
        box((W + 0.1, D + 0.1, 0.42), (0, 0, top + 0.05), hc, 0.16, root, name="beanie")
        box((W + 0.14, D + 0.14, 0.14), (0, 0, top - 0.14), _shade(hc, 0.85), 0.06, root, name="rim")
        cyl(0.13, 0.2, (0, 0, top + 0.32), "#F4F0E6", root, verts=16, name="pom")
        return
    # Grundplatte + Hinterkopf
    box((W + 0.08, D + 0.08, 0.3), (0, 0, top + 0.06), c, 0.08, root, name="hairtop")
    box((W + 0.08, 0.3, Hh * 0.75), (0, D / 2 - 0.08, hz + 0.08), c, 0.06, root, name="hairbackside")
    for s in (-1, 1):
        box((0.12, D * 0.8, 0.42), ((W / 2 + 0.02) * s, 0.06, top - 0.2), c, 0.04, root, name="sideburn")
    if kind == "short":
        for i, x in enumerate((-0.34, -0.08, 0.2)):
            box((0.3, 0.16, 0.22 + 0.05 * (i % 2)), (x, -D / 2 - 0.03, top - 0.08), c, 0.05, root, name="fringe")
        for i in range(4):
            box((0.22, 0.22, 0.16), (-0.36 + i * 0.24, -0.05 + (i % 2) * 0.12, top + 0.25), c, 0.05, root, name="spike")
    elif kind == "ponytail":
        box((W + 0.1, 0.14, 0.2), (0, -D / 2 - 0.02, top - 0.06), c, 0.05, root, name="fringe")
        box((0.32, 0.3, 0.75), (0, D / 2 + 0.16, hz - 0.12), c, 0.1, root, rot=(math.radians(-12), 0, 0), name="tail")
        box((0.36, 0.34, 0.1), (0, D / 2 + 0.1, hz + 0.24), "#F2C230", 0.03, root, name="scrunchie")
    elif kind == "bun":
        box((W + 0.1, 0.12, 0.16), (0, -D / 2 - 0.02, top - 0.04), c, 0.05, root, name="fringe")
        box((0.46, 0.46, 0.36), (0, 0.12, top + 0.32), c, 0.16, root, name="bun")
    elif kind == "slick":
        box((W + 0.1, 0.14, 0.18), (0, -D / 2 - 0.02, top - 0.03), c, 0.06, root, name="fringe")
    elif kind == "wild":
        r = random.Random(3)
        for i in range(9):
            box((0.3, 0.3, 0.3), (r.uniform(-0.5, 0.5), r.uniform(-0.3, 0.5), top + r.uniform(0.0, 0.35)), c, 0.08, root,
                rot=(r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), 0), name="wild")


def render_char(job):
    fig = job["fig"]
    W, H = job["res"]
    setup_render((W, H), transparent=True, samples=job.get("samples", 40))
    world_sky("#BFE3FF", "#FFFFFF", 0.75)
    sun()
    # Schattenfänger
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
    bpy.context.active_object.is_shadow_catcher = True
    # Kamera: orthografisch, leicht von oben; Füße (Ursprung) landen bei (0.5·W, FOOT·H)
    pitch = math.radians(10)
    ppu = job["ppu"]                                    # Pixel pro Einheit
    ortho = H / ppu
    foot_y = job["foot"]                                # Pixel-Zeile der Füße
    up_off = (foot_y - H / 2) / ppu                     # Ursprung so weit unter der Bildmitte
    u_z = math.cos(pitch)
    target = Vector((0, 0, up_off / u_z))
    d = Vector((0, math.cos(pitch), -math.sin(pitch)))  # Blickrichtung
    cam = camera(target - d * 30, (math.radians(90) - pitch, 0, 0), ortho=ortho)
    scene = bpy.context.scene
    out = {}
    for v in job["variants"]:
        for ob in list(bpy.data.objects):
            if ob.type in ("MESH", "FONT", "EMPTY") and not ob.is_shadow_catcher:
                bpy.data.objects.remove(ob, do_unlink=True)
        f = dict(fig, prop=fig.get("prop"))
        root = build_figure(f, v.get("pose"), v.get("step", 0), v.get("back", False))
        bpy.context.view_layer.update()
        scene.render.filepath = f"{job['out']}/{v['name']}.png"
        bpy.ops.render.render(write_still=True)
        quad = None
        if not v.get("back"):
            head = [o for o in bpy.data.objects if o.name.startswith("head")][0]
            mw = head.matrix_world
            hw, hd, hh = HEAD
            y = -hd / 2 - 0.001
            pts = [(-hw / 2 + 0.07, y, hh / 2 - 0.2), (hw / 2 - 0.07, y, hh / 2 - 0.2),
                   (hw / 2 - 0.07, y, -hh / 2 + 0.05), (-hw / 2 + 0.07, y, -hh / 2 + 0.05)]
            quad = []
            for p in pts:
                co = world_to_camera_view(scene, cam, mw @ Vector(p))
                quad.append([co.x * W, (1 - co.y) * H])
        out[v["name"]] = {"face": quad}
    with open(f"{job['out']}/faces.json", "w") as fh:
        json.dump(out, fh)


# ----------------------------------------------------------------- Kulissen
HOUSES = [("#F3E3C3", "#B4472F"), ("#CFE0EA", "#5A5F6E"), ("#F6D3B5", "#8A3B2A"), ("#E7E9D6", "#B4472F"),
          ("#DCCDEB", "#5A5F6E"), ("#D9EBCF", "#7A3A2A")]


def mat_metal(h, metallic=0.6, rough=0.3):
    key = (h, "metal", metallic, rough)
    if key not in _MATS:
        m = mat(h, rough).copy()
        m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = metallic
        _MATS[key] = m
    return _MATS[key]


def mat_check(a="#3F7FD0", b="#F2F2F2", scale=0.04):
    """Karo-Bettdecke mit Weltkoordinaten: alle Deckenteile haben dasselbe Muster."""
    key = ("check", a, b, scale)
    if key not in _MATS:
        m = bpy.data.materials.new("check")
        m.use_nodes = True
        nt = m.node_tree
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        ch = nt.nodes.new("ShaderNodeTexChecker")
        ch.inputs["Color1"].default_value = hexcol(a)
        ch.inputs["Color2"].default_value = hexcol(b)
        ch.inputs["Scale"].default_value = scale
        bs = nt.nodes["Principled BSDF"]
        bs.inputs["Roughness"].default_value = 0.85
        nt.links.new(geo.outputs["Position"], ch.inputs["Vector"])
        nt.links.new(ch.outputs["Color"], bs.inputs["Base Color"])
        _MATS[key] = m
    return _MATS[key]


def sphere(r, loc, material, parent=None, name="s"):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=32, ring_count=16)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(material)
    if parent is not None:
        ob.parent = parent
        ob.location = loc
    bpy.ops.object.shade_smooth()
    return ob


def img_plane(png, size, loc, parent=None, rot=(0, 0, 0)):
    """Bild-Fläche in der XZ-Ebene (Blick von -Y), z. B. aufgedrucktes Gesicht."""
    w, h = size
    me = bpy.data.meshes.new("img")
    me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new()
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = c
    me.update()
    ob = bpy.data.objects.new("img", me)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = Euler(rot)
    if parent is not None:
        ob.parent = parent
    m = bpy.data.materials.new("img")
    m.use_nodes = True
    nt = m.node_tree
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(png)
    bs = nt.nodes["Principled BSDF"]
    bs.inputs["Roughness"].default_value = 0.6
    nt.links.new(t.outputs["Color"], bs.inputs["Base Color"])
    nt.links.new(t.outputs["Alpha"], bs.inputs["Alpha"])
    m.blend_method = "BLEND"
    me.materials.append(m)
    return ob


def alarm_clock(c, R, hhmm="7:00", ringing=False):
    """Klötzchen-Wecker (Zifferblatt Richtung -Y) mit zwei Glocken. Gibt das Wurzel-Objekt zurück."""
    root = empty(c, name="clock")
    if ringing:
        root.rotation_euler = Euler((0, math.radians(-10), 0))
    red = "#D8413A"
    rx = (math.radians(90), 0, 0)
    cyl(R, 0.4 * R, (0, 0, 0), red, root, rot=rx, verts=56, name="clockbody")
    cyl(R * 1.03, 0.14 * R, (0, -0.2 * R, 0), _shade(red, 0.82), root, rot=rx, verts=56, name="clockrim")
    face = cyl(0.86 * R, 0.06 * R, (0, -0.25 * R, 0), "#F7F3EA", root, rot=rx, verts=56, name="clockface")
    face.data.materials[0] = mat("#F7F3EA", 0.5, 0.25)
    y = -0.29 * R
    for i in range(12):
        a = math.radians(i * 30)
        big = i % 3 == 0
        rr = 0.7 * R
        box(((0.11 if big else 0.07) * R, 0.04 * R, (0.2 if big else 0.12) * R), (math.sin(a) * rr, y, math.cos(a) * rr),
            "#2A2A30", 0.01 * R, root, rot=(0, a, 0), name="tick")
    h, m = (int(v) for v in hhmm.split(":"))
    for ang, L, wdt in ((((h % 12) + m / 60) * 30, 0.42 * R, 0.1 * R), (m * 6, 0.62 * R, 0.07 * R)):
        a = math.radians(ang)
        box((wdt, 0.04 * R, L), (math.sin(a) * L * 0.42, y - 0.02 * R, math.cos(a) * L * 0.42), "#1E1E24", 0.01 * R,
            root, rot=(0, a, 0), name="hand")
    cyl(0.08 * R, 0.08 * R, (0, y - 0.05 * R, 0), red, root, rot=rx, verts=20, name="cap")
    gold = mat_metal("#F2C230")
    for s in (-1, 1):
        a = math.radians(38 * s)
        bx, bz = math.sin(a) * 1.0 * R, math.cos(a) * 1.0 * R
        box((0.08 * R, 0.08 * R, 0.3 * R), (math.sin(a) * 0.88 * R, 0.02 * R, math.cos(a) * 0.88 * R), "#1E1E24",
            0.01 * R, root, rot=(0, a, 0), name="stem")
        sphere(0.36 * R, (bx * 1.05, 0.02 * R, bz * 1.05), gold, root, name="bell")
        fa = math.radians(150 * s)                                        # Füße
        box((0.2 * R, 0.2 * R, 0.26 * R), (math.sin(fa) * 0.98 * R, 0, math.cos(fa) * 0.98 * R), "#1E1E24", 0.03 * R,
            root, rot=(0, fa, 0), name="foot")
    bpy.ops.mesh.primitive_torus_add(major_radius=0.42 * R, minor_radius=0.05 * R, location=(0, 0.06 * R, 1.08 * R),
                                     rotation=rx)
    hd = bpy.context.active_object
    hd.data.materials.append(mat("#1E1E24", 0.4))
    hd.parent = root
    hd.location = (0, 0.06 * R, 1.08 * R)
    kx = 0.22 * R if ringing else 0.0
    box((0.05 * R, 0.05 * R, 0.24 * R), (kx * 0.5, 0.02 * R, 1.08 * R), "#1E1E24", 0.01 * R, root,
        rot=(0, math.radians(30 if ringing else 0), 0), name="clapperarm")
    sphere(0.09 * R, (kx, 0.02 * R, 1.0 * R), mat("#1E1E24", 0.4), root, name="clapper")
    if ringing:                                                        # Vibrationsstriche
        for s in (-1, 1):
            for k in range(3):
                a = math.radians((50 + k * 22) * s)
                rr = 1.55 * R
                box((0.07 * R, 0.07 * R, 0.34 * R), (math.sin(a) * rr, -0.1 * R, math.cos(a) * rr), "#FFFFFF",
                    0.02 * R, root, rot=(0, a, 0), emit=1.2, name="vib")
    return root


def sleeper(fig, face_png, loc, tilt=28):
    """Kopf + Hoodie-Kragen der schlafenden Hauptfigur im Bett (Gesicht kommt als Bild mit geschlossenen Augen)."""
    root = empty(loc, name="sleeper")
    root.rotation_euler = Euler((math.radians(-tilt), 0, 0))
    skin = fig.get("skin", "#EDC09A")
    box(HEAD, (0, 0, 0), skin, 0.16, root, name="head")
    for s in (-1, 1):
        box((0.1, 0.22, 0.26), ((HEAD[0] / 2 + 0.03) * s, 0.02, -0.02), _shade(skin, 0.93), 0.04, root, name="ear")
    hair(fig, root, 0.0, fig.get("hair_c", "#4A3426"))
    box((1.25, 0.55, 0.42), (0, 0.15, -0.66), fig.get("top_c", "#3F7FD0"), 0.12, root, name="collar")
    if face_png:
        img_plane(face_png, (0.94, 0.73), (0, -HEAD[1] / 2 - 0.012, -0.075), root)
    return root


def house(x, y, w, h, wall, roof, r):
    box((w, 4.0, h), (x, y, h / 2), wall, 0.08)
    # Dach als zwei schräge Platten
    for s in (-1, 1):
        box((w + 0.5, 2.6, 0.32), (x, y + s * 1.05, h + 0.85), roof, 0.06, rot=(math.radians(36 * s), 0, 0))
    box((w + 0.5, 0.4, 0.3), (x, y, h + 1.7), _shade(roof, 0.85), 0.05)
    box((0.7, 0.7, 1.6), (x + w * 0.28, y + 0.6, h + 1.6), "#8A6A5A", 0.05)          # Schornstein
    # Fenster
    for wx in (-0.27, 0.27):
        for wz in (0.3, 0.68):
            if wx > 0 and wz < 0.5:
                continue
            fx, fz = x + w * wx, h * wz
            box((1.25, 0.12, 1.15), (fx, y - 2.02, fz), "#FFFFFF", 0.04)
            box((1.0, 0.1, 0.92), (fx, y - 2.06, fz), "#8EC9EE", 0.02, rough=0.15)
            box((0.08, 0.1, 0.92), (fx, y - 2.1, fz), "#FFFFFF", 0.0)
            box((1.0, 0.1, 0.08), (fx, y - 2.1, fz), "#FFFFFF", 0.0)
    door = r.choice(["#C0392B", "#2E6DA4", "#3B7D4A", "#D8A03A"])
    box((1.0, 0.14, 1.9), (x + w * 0.27, y - 2.04, 0.95), door, 0.04)
    box((1.3, 0.4, 0.14), (x + w * 0.27, y - 2.2, 2.0), "#FFFFFF", 0.03)
    cyl(0.06, 0.08, (x + w * 0.27 + 0.33, y - 2.14, 0.95), "#E8C84A", rot=(math.radians(90), 0, 0), verts=10)


def tree(x, y, s, col_, r):
    box((0.5 * s, 0.5 * s, 2.4 * s), (x, y, 1.2 * s), "#7A4B2C", 0.05)
    for i in range(6):
        sz = r.uniform(1.4, 2.1) * s
        box((sz, sz, sz), (x + r.uniform(-1, 1) * s, y + r.uniform(-0.8, 0.8) * s, (2.6 + r.uniform(0, 1.6)) * s),
            _shade(col_, r.uniform(0.85, 1.05)), 0.12, rot=(0, 0, r.uniform(-0.3, 0.3)))


def cloud(x, z, s, r):
    for i in range(5):
        sz = r.uniform(1.6, 2.6) * s
        box((sz, sz * 0.8, sz * 0.8), (x + (i - 2) * 1.6 * s, 60 + r.uniform(-2, 2), z + r.uniform(-0.6, 0.8) * s),
            "#FFFFFF", 0.3, rough=0.9, emit=0.35)


def render_set(job):
    W, H = job["res"]
    r = random.Random(job.get("seed", 0))
    setup_render((W, H), transparent=False, samples=job.get("samples", 64))
    world_sky("#3E9BEA", "#CFEAFF", 1.0)
    sun(energy=3.4)
    name = job["name"]
    # Boden: Straße vorn, Gehweg, Rasen, Häuserreihe
    box((200, 40, 0.2), (0, -14, -0.1), "#5B5F66", 0.0, rough=0.8)             # Straße
    box((200, 6.0, 0.32), (0, -17.3, 0.0), "#C9CDD3", 0.04, rough=0.7)           # Gehweg gegenüber (vorn)
    for i in range(-40, 41):
        box((0.05, 6.0, 0.02), (i * 2.0, -17.3, 0.165), "#A9AEB6", 0.0)
    box((200, 0.5, 0.36), (0, -14.05, 0.0), "#E9EBEE", 0.05)
    for i in range(-12, 13):
        box((2.2, 0.35, 0.02), (i * 5.0, -9.5, 0.005), "#F2D24A", 0.0)
    box((200, 6.4, 0.32), (0, -1.6, 0.0), "#C9CDD3", 0.04, rough=0.7)            # Gehweg (Fläche bei z=0.16)
    for i in range(-40, 41):
        box((0.05, 6.4, 0.02), (i * 2.0, -1.6, 0.165), "#A9AEB6", 0.0)
    box((200, 0.5, 0.36), (0, -4.95, 0.0), "#E9EBEE", 0.05)                      # Bordstein
    box((200, 14, 0.24), (0, 8.6, 0.0), "#79C64F", 0.0, rough=0.9)               # Rasen
    for i in range(-30, 31):                                                     # Zaun
        box((0.16, 0.16, 0.9), (i * 0.9, 1.85, 0.6), "#FFFFFF", 0.03)
    box((60, 0.12, 0.12), (0, 1.85, 0.85), "#FFFFFF", 0.02)
    box((60, 0.12, 0.12), (0, 1.85, 0.45), "#FFFFFF", 0.02)
    xs = -21 + (job.get("seed", 0) * 3.7) % 6
    i = job.get("seed", 0)
    while xs < 22:
        w = r.uniform(6.2, 7.4)
        wall, roof = HOUSES[i % len(HOUSES)]
        house(xs + w / 2, 11.5, w, r.uniform(5.4, 6.6), wall, roof, r)
        xs += w + r.uniform(1.6, 2.6)
        i += 1
    for tx, c_ in ((-9.5, "#6DBE45"), (8.5, "#E2632B"), (-1.5, "#79C64F")):
        tree(tx + r.uniform(-1.5, 1.5), 5.5 + r.uniform(-1, 1), r.uniform(0.85, 1.05), c_, r)
    if name == "traumstrasse":                 # Wolken neben dem Riesenwecker (nicht davor); von oben gar keine
        clouds = () if job.get("decke") else (-22, 21)
    else:
        clouds = (-12, 2, 14)
    for cx in clouds:
        cloud(cx + r.uniform(-3, 3), 34 + r.uniform(-3, 5), r.uniform(1.4, 2.0), r)
    # Laterne
    box((0.22, 0.22, 5.5), (-6.8, -4.1, 2.75), "#4A4E58", 0.04)
    box((0.9, 0.5, 0.35), (-6.4, -4.1, 5.55), "#4A4E58", 0.05)
    if name == "busstop":
        # Bus an der Haltestelle (hinter den Figuren, auf der Straße)
        bx, by = 2.0, -11.6
        box((12.5, 3.0, 3.6), (bx, by, 2.2), "#F2C230", 0.25)
        box((12.6, 3.02, 0.5), (bx, by, 0.75), "#3A3E46", 0.1)
        for k in range(5):
            box((1.9, 0.1, 1.4), (bx - 4.6 + k * 2.3, by - 1.52, 2.85), "#9ED2F2", 0.06, rough=0.1)
        box((1.3, 0.1, 2.5), (bx + 5.2, by - 1.52, 1.9), "#7FB3D8", 0.06, rough=0.1)          # Tür
        box((3.0, 0.1, 0.55), (bx - 3.6, by - 1.53, 3.85), "#1E1E24", 0.04)
        text("7  Rathaus", (bx - 3.6, by - 1.6, 3.85), 0.32, "#FFB23A", None)
        for wx in (bx - 4.2, bx + 4.0):
            cyl(0.6, 0.5, (wx, by - 1.3, 0.6), "#1E1E24", rot=(math.radians(90), 0, 0), verts=24)
        # Haltestellenschild
        box((0.16, 0.16, 3.6), (-5.2, -15.0, 1.8), "#8A8E96", 0.03)
        cyl(0.55, 0.08, (-5.2, -15.08, 3.75), "#2E9E4A", rot=(math.radians(90), 0, 0), verts=32)
        cyl(0.47, 0.09, (-5.2, -15.1, 3.75), "#F2D24A", rot=(math.radians(90), 0, 0), verts=32)
        text("H", (-5.2, -15.18, 3.75), 0.6, "#2E9E4A", None)
    if name == "traumstrasse":
        # Riesenwecker statt Sonne, weit hinter den Häusern (bleibt bei jedem cam_x im Bild)
        alarm_clock((0.0, 140.0, 61.0), 17.0, job.get("uhr", "7:00"), bool(job.get("klingelt")))
        if job.get("decke"):
            # Auflösung: die Stadt steht auf einer riesigen Bettdecke, Kissen-Hügel am Horizont, Wecker auf dem Nachttisch
            box((1400, 1400, 0.4), (0, 300, -0.5), "#FFFFFF", 0.0).data.materials[0] = mat_check()
            for fx, fy, fw, rz in ((-150, 60, 70, 0.3), (140, 40, 60, -0.4), (-40, -120, 90, 0.1), (60, 230, 80, 0.6)):
                b_ = box((fw * 3, fw, fw * 0.35), (fx, fy, 0), "#FFFFFF", fw * 0.15, rot=(0, 0, rz))
                b_.data.materials[0] = mat_check()
            for px, pw in ((-120, 170), (110, 190)):
                box((pw, 70, 55), (px, 250, 20), "#F4F4F2", 22, rough=0.9)
            box((70, 46, 42), (0, 140, 21.0), "#C9925A", 1.5)                       # Nachttisch
            box((74, 50, 3), (0, 140, 42.5), _shade("#C9925A", 0.9), 1.0)
    if name == "traumbett":
        bx = 1.15 + job.get("bett_x", 0.0)
        wood = "#B07A4A"
        for lx in (-1.05, 1.05):                                                  # Beine
            for ly in (-3.85, -0.45):
                box((0.18, 0.18, 0.5), (bx + lx, ly, 0.41), _shade(wood, 0.8), 0.03)
        box((2.4, 3.7, 0.3), (bx, -2.15, 0.75), wood, 0.06)                          # Rahmen
        box((2.6, 0.28, 2.0), (bx, -0.2, 1.16), wood, 0.1)                           # Kopfteil
        box((2.6, 0.24, 1.0), (bx, -4.05, 0.66), wood, 0.08)                         # Fußteil
        box((2.25, 3.5, 0.3), (bx, -2.15, 1.04), "#F2F2F2", 0.1, rough=0.85)          # Matratze
        box((1.6, 0.75, 0.46), (bx, -0.72, 1.4), "#FFFFFF", 0.2, rough=0.9, rot=(math.radians(-18), 0, 0))  # Kissen
        sleeper(job.get("fig", {}), job.get("face_png"), (bx, -1.18, 1.86))
        d_ = box((2.4, 2.55, 0.42), (bx, -2.55, 1.32), "#FFFFFF", 0.18)               # Decke
        d_.data.materials[0] = mat_check(scale=1.1)
        for sx in (-0.45, 0.45):                                                   # Hausschuhe
            box((0.38, 0.72, 0.22), (bx - 1.95 + sx * 0.6, -4.3, 0.27), "#9ED2F2", 0.09, rough=0.9)
        nx = bx - 1.95
        box((0.95, 0.85, 1.1), (nx, -0.55, 0.71), "#C9925A", 0.06)                    # Nachttisch
        box((1.02, 0.92, 0.08), (nx, -0.55, 1.3), _shade("#C9925A", 0.9), 0.03)
        ringing = bool(job.get("klingelt")) and not job.get("hand")
        alarm_clock((nx, -0.62, 1.68), 0.3, job.get("uhr", "7:09"), ringing)
        if job.get("hand"):                                                       # Arm aus der Decke auf dem Wecker
            box((0.3, 0.3, 1.05), (nx + 0.4, -0.85, 1.8), job.get("fig", {}).get("top_c", "#3F7FD0"), 0.08,
                rot=(0, math.radians(-50), 0))
            box((0.34, 0.34, 0.24), (nx + 0.02, -0.66, 2.1), job.get("fig", {}).get("skin", "#EDC09A"), 0.07)
        if not ringing:                                                           # Schnarch-Zs
            for k, (zx, zz, zs) in enumerate(((-0.25, 2.75, 0.32), (-0.05, 3.2, 0.42), (0.2, 3.72, 0.54))):
                text("Z", (bx + zx, -1.4, zz), zs, "#FFFFFF").data.materials[0] = mat("#FFFFFF", 0.6, 0.8)
    # Kamera: auf Augenhöhe vom Gehweg in Richtung Häuser
    cx = job.get("cam_x", 0.0)
    cy = -24.0 if name == "busstop" else -6.8
    if name == "traumstrasse" and job.get("decke"):                      # von oben: Stadt auf der Bettdecke
        camera((cx, -90.0, 70.0), (math.radians(90 - 24.5), 0, 0), lens=26)
    elif name == "traumstrasse" and job.get("blick") == "wecker":          # Tele-Blick hoch auf den Riesenwecker
        camera((cx, cy, 5.0), (math.radians(90 + 19.0), 0, 0), lens=72)     # über die Dächer: Dachkante unten
    elif name == "traumstrasse":                                           # Blick etwas höher: Wecker ganz am Himmel
        camera((cx, cy, 2.9), (math.radians(90), 0, 0), lens=job.get("lens", 30))
    else:
        camera((cx, cy, 2.9), (math.radians(85), 0, 0), lens=job.get("lens", 30))
    bpy.context.scene.render.filepath = job["out"]
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:]
    job = json.load(open(argv[0]))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if job["kind"] == "char":
        render_char(job)
    else:
        render_set(job)
