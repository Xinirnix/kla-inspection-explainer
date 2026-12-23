"""Broadband-plasma patterned-wafer inspector, stylised after KLA's 39xx / 29xx description:
a broadband plasma light source with selectable (SR-DUV) wavelength bands, bright-field
optics, low-noise sensor, wafer on an XY stage scanned in swaths. Internal layout [assumed].
The optics are drawn cut open towards the front (-Y) so the lenses and the light show.

python3 tools/blender/bbp.py src/bbp/bbp.glb
Units: 1 = 10 mm. Wafer surface at WZ. The objective looks straight down at the origin.

voyager.py and esl10.py reuse the part builders below (lathe, bolts, platform, console).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, sphere, wafer, plane, bake_ao_and_export, out_path, _finish
import bpy
import bmesh

rad = math.radians
WZ = 6.0


# ---------- part builders ----------
def join(name, objs):
    """Several parts of one group as one mesh: one draw call, one AO map."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            if m.type == 'BEVEL' and len(objs) > 6:
                m.segments = 1          # rows of small parts: keep the file small
            bpy.ops.object.modifier_apply(modifier=m.name)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = o.data.name = name
    if len(objs) > 5:
        o['no_ao'] = 1
    return o


def lathe(name, grp, prof, loc=(0, 0, 0), rot=(0, 0, 0), opening=0, segs=60, smooth_deg=28):
    """Revolve a closed (r, z) outline around z. opening = degrees cut away towards -Y; the two
    cut faces become a separate mesh cut_<name>, so the page can give them the section colour."""
    full = opening <= 0
    a0 = rad(270 + opening / 2)
    span = rad(360 - opening)
    n = segs if full else max(8, int(segs * (360 - opening) / 360))
    bm = bmesh.new()
    rings = []
    for k in range(n if full else n + 1):
        a = a0 + span * k / n
        rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in prof])
    m = len(prof)
    for k in range(n):
        A, B = rings[k], rings[(k + 1) % len(rings)]
        for i in range(m):
            j = (i + 1) % m
            if prof[i][0] < 1e-6 and prof[j][0] < 1e-6:
                continue
            bm.faces.new((A[i], A[j], B[j], B[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if not full:   # an open shell: recalc can flip it, so orient by the outermost face
        f = max(bm.faces, key=lambda q: math.hypot(*q.calc_center_median()[:2]))
        c = f.calc_center_median()
        if f.normal.x * c.x + f.normal.y * c.y < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < rad(smooth_deg)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    _finish(o, name, grp)
    if not full:
        verts, faces = [], []
        for a in (a0, a0 + span):
            faces.append(list(range(len(verts), len(verts) + m)))
            verts += [(r * math.cos(a), r * math.sin(a), z) for r, z in prof]
        cm = bpy.data.meshes.new('cut_' + name)
        cm.from_pydata(verts, [], faces)
        co = bpy.data.objects.new('cut_' + name, cm)
        bpy.context.scene.collection.objects.link(co)
        co.location, co.rotation_euler = loc, rot
        _finish(co, 'cut_' + name, grp, smooth=False)
        co['no_ao'] = 1
    return o


def tube(ro, ri, z0, z1, rings=()):
    """Outline of a tube wall with raised rings: (z, half width, extra radius)."""
    out = [(ro, z0)]
    for z, w, dr in sorted(rings):
        out += [(ro, z - w), (ro + dr, z - w), (ro + dr, z + w), (ro, z + w)]
    out += [(ro, z1), (ri, z1), (ri, z0)]
    return out


def lens(name, grp, r, z, t=0.5, edge=0.12, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Biconvex glass element, centre thickness t."""
    n = 7
    top = [(r * i / n, z + edge / 2 + (t - edge) / 2 * (1 - (i / n) ** 2)) for i in range(n + 1)]
    bot = [(r * i / n, z - edge / 2 - (t - edge) / 2 * (1 - (i / n) ** 2)) for i in range(n, -1, -1)]
    o = lathe(name, grp, bot + top, loc, rot, segs=48, smooth_deg=60)
    o['no_ao'] = 1
    return o


def bolts(name, grp, R, n, z, r=0.16, h=0.16, skip=lambda a: False, rot=(0, 0, 0), loc=(0, 0, 0)):
    """Ring of socket-head bolts, joined."""
    objs = []
    for k in range(n):
        a = 360 / n * (k + 0.5)
        if skip(a):
            continue
        objs.append(cyl(f'{name}_{k}', grp, r, h, (R * math.cos(rad(a)), R * math.sin(rad(a)), z), verts=10, bevel=0))
    o = join(name, objs)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.rotation_euler, o.location = rot, loc
    return o


front = lambda half: (lambda a: abs((a - 270 + 180) % 360 - 180) < half)   # skip parts in the cut-open sector


def chain(name, grp, p0, p1, n, size):
    """Cable chain: a row of links between two points."""
    objs = []
    for k in range(n):
        t = k / (n - 1)
        objs.append(box(f'{name}_{k}', grp, size, tuple(a + (b - a) * t for a, b in zip(p0, p1)), bevel=0))
    return join(name, objs)


def platform(bridge=True):
    """Granite base with isolators, optics bridge, XY air-bearing stage, chuck and wafer."""
    base = group('base')
    box('base_granite', base, (90, 70, 8), (0, 0, -4), bevel=0.4)
    join('base_frame', [box('f0', base, (92, 72, 1.2), (0, 0, -8.6), bevel=0.15)]
         + [box(f'f{i}', base, (3, 3, 5), (x, y, -9), bevel=0.2) for i, (x, y) in enumerate([(-44, -34), (44, -34), (-44, 34), (44, 34)])])
    for i, x in enumerate((-40, 40)):
        for j, y in enumerate((-30, 30)):
            lathe(f'base_iso_{i}{j}', base, [(0, -14), (3.6, -14), (3.6, -13.2), (2.8, -13), (2.8, -11), (3.2, -10.8), (3.2, -9.2), (0, -9.2)], (x, y, 0), segs=40)
    if bridge:
        for x in (-38, 38):
            s = 1 if x > 0 else -1
            join(f'base_bridge_leg_{x}', [
                box('l0', base, (8, 14, 46), (x, 24, 23), bevel=0.4),
                box('l1', base, (10, 16, 1.6), (x, 24, 0.8), bevel=0.2),
                box('l2', base, (5.4, 0.3, 15), (x, 16.95, 13), bevel=0.1),
                box('l3', base, (5.4, 0.3, 15), (x, 16.95, 31), bevel=0.1),
                box('l4', base, (0.3, 9, 30), (x - s * 4.05, 24, 22), bevel=0.1)])
            join(f'base_rail_bolts_{x}', [cyl('b', base, 0.35, 0.3, (x + dx, 16.75, z), rot=(rad(90), 0, 0), verts=12, bevel=0)
                                          for dx in (-2.1, 2.1) for z in (6.5, 19.5, 24.5, 37.5)])
        join('base_bridge', [box('b0', base, (84, 14, 8), (0, 24, 48), bevel=0.4)]
             + [box(f'b{k}', base, (15, 0.3, 5.4), (-33.5 + 22.3 * k, 16.95, 48), bevel=0.1) for k in range(4)])
        chain('base_cable', base, (-30, 27, 52.6), (30, 27, 52.6), 34, (1.3, 4, 1.0))
    for x in (-22, 22):
        join(f'base_rail_{x}', [box('r0', base, (2.6, 64, 0.5), (x, 0, 0.25), bevel=0.05), box('r1', base, (1.5, 64, 0.8), (x, 0, 0.6), bevel=0.12)])
        join(f'base_railbolt_{x}', [cyl('b', base, 0.22, 0.2, (x + s * 1.05, y, 0.55), verts=10, bevel=0) for s in (-1, 1) for y in range(-30, 31, 6)])
    sy = group('stage_y')
    join('stage_y_carriage', [box('c0', sy, (52, 40, 1.3), (0, 0, 1.95), bevel=0.2)]
         + [box('c1', sy, (6, 9, 0.9), (x, y, 1.25), bevel=0.15) for x in (-22, 22) for y in (-14, 14)])
    join('stage_rail', [box('c2', sy, (50, 1.4, 0.6), (0, y, 2.8), bevel=0.08) for y in (-13, 13)] + [box('c3', sy, (50, 4, 0.35), (0, 0, 2.7), bevel=0.08)])
    chain('stage_cable', sy, (-24, 18.4, 3.0), (24, 18.4, 3.0), 30, (1.25, 2.2, 0.9))
    sx = group('stage_x', parent=sy)
    join('stage_x_carriage', [box('x0', sx, (38, 33, 1.0), (0, 0, 3.9), bevel=0.2)]
         + [box('x1', sx, (5, 3, 0.8), (x, y, 3.3), bevel=0.1) for x in (-15, 15) for y in (-13, 13)])
    # bar mirrors along two edges: the stage position is read with a laser interferometer [assumed]
    join('stage_mirror', [box('m0', sx, (32, 0.9, 1.5), (0, 15.6, 5.1), bevel=0.04), box('m1', sx, (0.9, 30, 1.5), (-18.3, 0, 5.1), bevel=0.04)])
    lathe('stage_x_chuck', sx, [(0, 4.4), (16.4, 4.4), (16.4, 4.9), (15.7, 5.1), (15.7, 5.5), (15.5, 5.62), (0, 5.62)], segs=120)
    wg = group('wafer', (0, 0, WZ), parent=sx)
    lathe('stage_x_chuck_top', sx, [(0, 5.6), (14.6, 5.6), (14.6, 5.9), (0, 5.9)], segs=96)
    wafer('wafer_disc', wg, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1


def console(loc=(52, -36, -14), turn=18):
    """Operator console: thin monitor on an arm, keyboard shelf, pedestal with a tower."""
    con = group('console', loc, rot=(0, 0, rad(turn)), scale=0.85)
    join('console_pedestal', [box('p0', con, (3.2, 2.4, 41), (0, 1.6, 20.5), bevel=0.3), box('p1', con, (18, 13, 1.2), (0, 0, 0.6), bevel=0.4),
                              box('p2', con, (9, 7, 15), (0, 2.8, 9), bevel=0.4)])
    join('console_vents', [box('v', con, (6, 0.2, 0.35), (0, -0.75, 4 + 0.9 * k), bevel=0) for k in range(9)])
    t = rad(-12)
    join('console_bezel', [box('b0', con, (25.6, 0.9, 16.6), (0, -0.8, 42), rot=(t, 0, 0), bevel=0.3),
                           box('b1', con, (15, 1.2, 9), (0, 0.2, 41.8), rot=(t, 0, 0), bevel=0.3)])
    plane('console_screen', con, 24, 15, (0, -1.31, 42.12), rot=(rad(78), 0, 0))
    k0 = rad(8)
    deck = [box('k0', con, (21, 7.5, 0.7), (0, -6.6, 31), rot=(k0, 0, 0), bevel=0.2), box('k1', con, (2, 7, 1), (0, -2.6, 30.8), bevel=0.2)]
    join('console_keyboard', deck)
    keys = []
    for r in range(4):
        for c in range(14):
            y = -8.6 + r * 1.1
            keys.append(box('k', con, (0.86, 0.86, 0.22), (-8.6 + c * 1.02 + (r % 2) * 0.25, y, 31.42 + (y + 6.6) * math.tan(k0)), rot=(k0, 0, 0), bevel=0))
    join('console_keys', keys)
    return con


# ---------- this machine ----------
def main():
    reset()
    platform()
    CUT = 165

    # objective, turret, column tube
    col = group('column', (0, 0, WZ))
    lathe('column_objective', col, [(0.95, 1.0), (1.15, 1.0), (2.1, 2.7), (2.1, 3.1), (2.35, 3.1), (2.35, 3.7), (2.1, 3.7), (2.1, 4.2), (2.35, 4.2), (2.35, 4.9),
                                    (2.0, 4.9), (2.0, 5.4), (1.5, 5.4), (1.5, 4.6), (1.75, 4.6), (1.75, 2.9), (0.95, 1.35)], opening=CUT)
    for k, (r, z, t) in enumerate(((0.8, 1.5, 0.62), (1.3, 2.35, 0.6), (1.62, 3.25, 0.62), (1.66, 4.2, 0.5))):
        lens(f'glass_obj_{k}', col, r, z, t)
    lathe('column_turret', col, [(1.55, 5.4), (4.9, 5.4), (5.2, 5.6), (5.2, 6.3), (4.9, 6.6), (3.4, 6.6), (3.4, 7.0), (1.55, 7.0)], opening=CUT, segs=96)
    bolts('column_boltring_turret', col, 4.6, 16, 6.66, skip=front(86))
    for k, a in enumerate((32, 90, 148)):   # spare objectives at the back of the turret
        lathe(f'column_spare_{k}', col, [(0, 2.4), (0.6, 2.4), (1.2, 3.6), (1.2, 4.0), (1.35, 4.0), (1.35, 4.5), (1.2, 4.5), (1.2, 5.4), (0, 5.4)],
              (3.5 * math.cos(rad(a)), 3.5 * math.sin(rad(a)), 0), segs=36)
    lathe('column_tube', col, tube(2.6, 2.2, 7.0, 20.5, [(7.5, 0.5, 0.7), (11, 0.18, 0.18), (11.6, 0.18, 0.18), (14, 0.7, 0.35), (17.2, 0.18, 0.18), (20.0, 0.5, 0.7)]), opening=CUT)
    lens('glass_tube_0', col, 2.15, 14, 0.8)
    lens('glass_tube_1', col, 2.15, 13.1, 0.5)
    bolts('column_boltring_low', col, 2.98, 12, 8.05, r=0.13, skip=front(84))
    bolts('column_boltring_top', col, 2.98, 12, 19.45, r=0.13, skip=front(84))
    # beam-splitter housing: open at the front, the cube and its coated diagonal inside
    join('column_splitter', [box('s0', col, (5.6, 0.5, 4.4), (0, 2.6, 22.7), bevel=0.08), box('s1', col, (5.6, 5.6, 0.4), (0, 0, 20.7), bevel=0.08),
                             box('s2', col, (5.6, 5.6, 0.4), (0, 0, 24.7), bevel=0.08), box('s3', col, (0.5, 5.6, 4.4), (2.55, 0, 22.7), bevel=0.08)])
    box('glass_cube', col, (3.6, 3.6, 3.5), (0, 0, 22.7), bevel=0.03)['no_ao'] = 1
    box('mirror_plate', col, (4.9, 3.5, 0.06), (0, 0, 22.7), rot=(0, rad(-45), 0), bevel=0)['no_ao'] = 1
    lathe('column_tube_upper', col, tube(2.2, 1.8, 24.9, 32.4, [(25.4, 0.45, 0.6), (28.7, 0.6, 0.3), (31.9, 0.45, 0.7)]), opening=CUT)
    lens('glass_upper', col, 1.75, 28.7, 0.7)
    join('column_mount', [box('m0', col, (8, 5, 12), (0, 8.6, 29), bevel=0.3), box('m1', col, (6, 6, 1.4), (0, 4.6, 26.2), bevel=0.2), box('m2', col, (10, 8, 1.4), (0, 10.5, 35.6), bevel=0.2),
                          box('m3', col, (5, 9, 1.4), (0, 6.5, 9.6), bevel=0.2), box('m4', col, (7, 2, 26), (0, 10.6, 21), bevel=0.3)])

    # illumination arm along X, cut open: the relay lenses
    ill = group('illuminator', (0, 0, WZ))
    lathe('illuminator_relay', ill, tube(1.95, 1.6, -15.4, -2.8, [(-14.9, 0.45, 0.6), (-11.6, 0.15, 0.15), (-11, 0.15, 0.15), (-8.6, 0.6, 0.3), (-5.6, 0.15, 0.15), (-3.3, 0.45, 0.6)]),
          (0, 0, 22.7), rot=(0, rad(90), 0), opening=CUT)
    for k, x in enumerate((-13.4, -8.6, -4.4)):
        lens(f'glass_relay_{k}', ill, 1.56, x, 0.6, loc=(0, 0, 22.7), rot=(0, rad(90), 0))
    # filter wheel: glass k = 0 sits in the beam, JS turns the wheel to the chosen band
    wheel = group('filter_wheel', (-17.2, 0, WZ + 25.7))
    lathe('filter_wheel_disc', wheel, [(0, -0.2), (4.5, -0.2), (4.7, -0.1), (4.7, 0.1), (4.5, 0.2), (0, 0.2)], rot=(0, rad(90), 0), segs=96)
    join('filter_wheel_rings', [lathe('t', wheel, tube(1.36, 1.12, -0.32, 0.32), (0, 3 * math.cos(rad(270 + 72 * k)), 3 * math.sin(rad(270 + 72 * k))), rot=(0, rad(90), 0), segs=32) for k in range(5)])
    cyl('filter_wheel_hub', wheel, 0.7, 1.4, (0, 0, 0), rot=(0, rad(90), 0), bevel=0.08)
    for k in range(5):
        a = rad(270 + 72 * k)
        cyl(f'filter_wheel_glass_{k}', wheel, 1.15, 0.5, (0, 3.0 * math.cos(a), 3.0 * math.sin(a)), rot=(0, rad(90), 0), verts=32, bevel=0)['no_ao'] = 1
    join('illuminator_wheel_motor', [cyl('w0', ill, 1.1, 2.6, (-19, 0, 25.7), rot=(0, rad(90), 0), bevel=0.1), box('w1', ill, (1.0, 1.2, 8), (-19.6, 1.8, 28), bevel=0.1)])

    # lamp house, open at the front: ellipsoidal mirror around the plasma bulb
    lamp = group('lamp', (0, 0, WZ))
    x0, z0 = -26.6, 22.7
    join('lamp_housing', [box('h0', lamp, (11.4, 0.5, 11), (x0, 4.6, z0), bevel=0.1), box('h1', lamp, (11.4, 9.4, 0.5), (x0, 0, z0 - 5.4), bevel=0.1),
                          box('h2', lamp, (11.4, 9.4, 0.5), (x0, 0, z0 + 5.4), bevel=0.1), box('h3', lamp, (0.5, 9.4, 11), (x0 - 5.5, 0, z0), bevel=0.1),
                          box('h4', lamp, (0.5, 9.4, 3.6), (x0 + 5.5, 0, z0 + 3.7), bevel=0.1), box('h5', lamp, (0.5, 9.4, 3.6), (x0 + 5.5, 0, z0 - 3.7), bevel=0.1)])
    join('lamp_fins', [box('f', lamp, (0.35, 8.6, 2.6), (x0 - 4.8 + 0.8 * k, 0, z0 + 6.9), bevel=0) for k in range(13)])
    n = 14
    inner = [(3.7 * math.sin(t), -4.0 * math.cos(t)) for t in [rad(10 + 80 * i / n) for i in range(n + 1)]]
    outer = [(r + 0.28 * (r / 3.7), z - 0.28) for r, z in inner[::-1]]
    lathe('mirror_lamp', lamp, inner + [(3.98, 0)] + outer, (x0 - 0.4, 0, z0), rot=(0, rad(90), 0), opening=CUT, segs=64, smooth_deg=40)
    sphere('lamp_bulb', lamp, 0.95, (x0 - 1.9, 0, z0))['no_ao'] = 1
    join('lamp_stem', [cyl('s', lamp, 0.22, 4, (x0 - 1.9, 0, z0 + s * 3), bevel=0) for s in (-1, 1)])
    lathe('lamp_window', lamp, tube(2.0, 1.45, 5.3, 6.3, [(5.9, 0.25, 0.35)]), (x0, 0, z0), rot=(0, rad(90), 0), segs=48)
    join('lamp_pump', [cyl('p0', lamp, 1.1, 5, (x0 - 8.4, 0, z0), rot=(0, rad(90), 0), bevel=0.1), cyl('p1', lamp, 1.5, 0.7, (x0 - 6.1, 0, z0), rot=(0, rad(90), 0), bevel=0.08)])
    join('lamp_mount', [box('t0', lamp, (9, 12, 1.2), (x0, 8, z0 - 6.4), bevel=0.15), box('t1', lamp, (7, 3, 8), (x0, 12.6, z0 - 2.6), bevel=0.2)])

    # sensor head
    sen = group('sensor', (0, 0, WZ))
    join('sensor_body', [box('b0', sen, (7, 7, 5), (0, 0, 35.2), bevel=0.35), box('b1', sen, (5.6, 5.6, 0.8), (0, 0, 32.4), bevel=0.1)])
    join('sensorfin', [box('f', sen, (0.3, 6.4, 2.2), (-3 + 0.67 * k, 0, 38.7), bevel=0) for k in range(10)])
    join('sensorport', [cyl('c', sen, 0.42, 1.2, (4, y, 35.2), rot=(0, rad(90), 0), verts=20, bevel=0.05) for y in (-1.8, 0, 1.8)])

    console()
    bake_ao_and_export(out_path(os.path.abspath('bbp.glb')))


if __name__ == '__main__':
    main()
