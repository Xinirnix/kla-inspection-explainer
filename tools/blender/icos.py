"""Packaged-IC inspector, stylised after KLA's description of the ICOS T3/T7 series:
tray input, pick-and-place handling (up to four rows per cycle), 3D metrology + package
visual inspection (PVI), 2D inspection (SPECTRUM+), side inspection (5S), output to tape
(T7) or tray (T3) on a common platform. Layout and dimensions are [assumed].

python3 tools/blender/icos.py src/icos/icos.glb
Units: 1 = 10 mm. Flow runs along +X. Worktop at z = 0.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, plane, bake_ao_and_export, out_path
import bpy
import common

common.AO_SAMPLES = 32
common.AO_SIZE = 160
reset()
rad = math.radians

PKG = 1.5          # 15 mm BGA body [assumed]
HOLD_Z = 9.0       # height at which the pick head presents a part to the up-looking cameras
GANTRY_Z = 22.0
DX = 2.4           # nozzle spacing = tray pocket pitch = tape pitch [assumed]
X_TRAY, X_3D, X_2D, X_SIDE, X_OUT, X_TOUT = -38, -13, 0, 4.8, 36, 47
X_REJ = (14.5, 20, 25.5)
X_REEL, Z_REEL = 60, 17.3


def join(name, objs):
    """Merge parts into one mesh, so the page gets few draw calls and one AO map."""
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            if m.type == 'BEVEL':
                m.segments = 1                              # joined parts stay light
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


def bolts(grp, pts, z, r=0.22):
    return [cyl('b', grp, r, 0.14, (x, y, z + 0.05), verts=10, bevel=0) for x, y in pts]


# ---- cabinet: worktop, panelled front, back wall ----
cab = group('cabinet')
box('cabinet_body', cab, (128, 58, 44), (3, 0, -23.4), bevel=0.6)
box('cabinet_top', cab, (130, 60, 1.2), (3, 0, -0.6), bevel=0.3)['no_ao'] = 1      # moving and swapped parts stand on it
join('cabinet_doors', [box('d', cab, (30.6, 0.6, 36), (-45 + 32 * k, -29.2, -23.5), bevel=0.25) for k in range(4)])
join('cabinet_trim', [box('t', cab, (8, 0.5, 0.9), (-45 + 32 * k, -29.8, -9), bevel=0.2) for k in range(4)]
     + [box('t', cab, (16, 0.3, 0.45), (-45 + 32 * k, -29.6, -34 - 1.1 * j), bevel=0.05) for k in range(4) for j in range(5)])
join('cabinet_wall', [box('w', cab, (25.4, 1.4, 34), (-48.5 + 25.8 * k, 28, 17), bevel=0.25) for k in range(5)])
join('cabinet_duct', [box('q', cab, (120, 1.6, 2.2), (3, 26.6, 5), bevel=0.2)]
     + [box('q', cab, (0.5, 0.5, 5), (-50 + 6 * k, 26.2, 2.5), bevel=0.05) for k in range(19)])
box('cabinet_lightbar', cab, (118, 0.8, 0.8), (3, 26.8, 33), bevel=0.2)
for k in range(3):   # signal tower
    cyl(f'cabinet_tower_{k}', cab, 1.0, 1.6, (62, 27, 39 + k * 1.7), bevel=0.05)
cyl('cabinet_tower_pole', cab, 0.4, 5, (62, 27, 36))
# tray shuttle rails: the trays index front to back under the pick line
join('cabinet_rails', [box('r', cab, (1.4, 34, 0.7), (x, 0, 0.3), bevel=0.1) for x in (X_TRAY - 10, X_TRAY + 10)]
     + [box('r', cab, (0.5, 34, 0.4), (x, 0, 0.8), bevel=0.05) for x in (X_TRAY - 10, X_TRAY + 10)])
hole = [cyl('h', cab, 0.16, 0.05, (-18 + 4 * i, y, 0.01), verts=8, bevel=0) for i in range(19) for y in (-20, -15, 15, 20)]
join('cabinet_holes', hole)

# ---- machined plate that carries the three inspection stations ----
sp = group('stations')
pl = [box('p', sp, (29, 13, 1.0), (-4.2, 0, 0.5), bevel=0.15)]
join('stations_plate', pl)
join('stations_bolts', bolts(sp, [(-17.8 + 3.4 * i, s * 5.9) for i in range(9) for s in (-1, 1)], 1.0))
join('stations_cable', [cyl('c', sp, 0.28, 9, (x, 9.8, 0.5), rot=(rad(90), 0, 0), verts=16, bevel=0) for x in (-14, -12, 0, 0.8, 5)])

# ---- gantry (fixed beam) + pick head (moves along X) + four nozzles, each with its own Z ----
gan = group('gantry')
box('gantry_beam', gan, (124, 4, 4), (3, 11, GANTRY_Z + 4), bevel=0.3)
join('gantry_rail', [box('r', gan, (122, 0.8, 0.7), (3, 8.7, GANTRY_Z + 4 + s * 1.3), bevel=0.05) for s in (-1, 1)])
join('gantry_leg', [box('l', gan, (4, 4, GANTRY_Z + 2), (x, 11, (GANTRY_Z + 2) / 2), bevel=0.3) for x in (-57, 63)]
     + [box('l', gan, (7, 7, 1), (x, 11, 0.5), bevel=0.2) for x in (-57, 63)])
# cable chain lying on the beam
join('gantry_chain', [box('c', gan, (1.5, 2.2, 1.1), (-52 + 1.75 * i, 11, GANTRY_Z + 6.7), bevel=0.15) for i in range(34)])

pick = group('pick', (X_TRAY, 0, 0))
join('pick_carriage', [box('c', pick, (12, 3, 7), (0, 6.6, GANTRY_Z + 3.5), bevel=0.35),
                       box('c', pick, (9, 2.6, 4), (0, 6.6, GANTRY_Z + 8.6), bevel=0.3)])
join('pick_head', [box('h', pick, (11, 5.4, 1), (0, 2.6, GANTRY_Z + 6), bevel=0.2),
                   box('h', pick, (11, 1.2, 9.5), (0, 4.7, GANTRY_Z + 1.5), bevel=0.2),
                   box('h', pick, (11, 4.6, 0.8), (0, 2.2, GANTRY_Z - 2.8), bevel=0.2)])
join('pick_drives', [box('d', pick, (1.9, 2.6, 5), ((i - 1.5) * DX, 2.4, GANTRY_Z + 2.8), bevel=0.2) for i in range(4)])
join('pick_accent', [box('a', pick, (1.2, 0.2, 0.5), ((i - 1.5) * DX, 1.05, GANTRY_Z + 4), bevel=0.05) for i in range(4)])
for i in range(4):   # four nozzles = four rows in one cycle ("Ultrafast Handling" option)
    n = group(f'noz_{i}', ((i - 1.5) * DX, 0, 0), parent=pick)
    join(f'nozzles_shaft_{i}', [cyl('s', n, 0.22, 10, (0, 0, GANTRY_Z - 6.0), verts=24, bevel=0.02),
                                cyl('s', n, 0.34, 1.6, (0, 0, GANTRY_Z - 9.6), verts=32, bevel=0.05),
                                cyl('s', n, 0.5, 0.35, (0, 0, GANTRY_Z - 8.8), verts=32, bevel=0.05)])
    join(f'nozzles_cup_{i}', [cyl('u', n, 0.42, 0.34, (0, 0, GANTRY_Z - 11.28), r2=0.3, verts=32, bevel=0.02),
                              cyl('u', n, 0.36, 0.2, (0, 0, GANTRY_Z - 11.0), verts=32, bevel=0.03),
                              cyl('u', n, 0.3, 0.7, (0, 0, GANTRY_Z - 10.7), verts=32, bevel=0.03)])
    join(f'nozzles_hose_{i}', [cyl('o', n, 0.14, 3.4, (0.42, 0.5, GANTRY_Z - 7), rot=(rad(14), 0, 0), verts=12, bevel=0)])


# ---- JEDEC trays, 322.6 x 135.9 mm, 12 x 5 pockets [assumed] ----
TW, TD = 32.3, 13.6
def jedec(name, g, z, ribs):
    o = [box('t', g, (TW, TD, 0.7), (0, 0, z), bevel=0.06)]
    if ribs:
        o += [box('t', g, (0.5, TD - 0.6, 0.24), ((i - 6) * DX, 0, z + 0.41), bevel=0.04) for i in range(13)]
        o += [box('t', g, (TW - 2, 0.6, 0.24), (0, (j - 2.5) * 2.5, z + 0.41), bevel=0.04) for j in range(6)]
        o += [box('t', g, (0.5, 5, 0.5), (s * (TW / 2 + 0.2), 0, z), bevel=0.08) for s in (-1, 1)]
    return join(name, o)


tray = group('tray_in', (X_TRAY, 0, 0))
join('tray_in_elevator', [box('e', tray, (TW + 3, TD + 2, 0.5), (0, 0, 1.1), bevel=0.1)])
for k in range(3):
    jedec(f'tray_in_{k}', tray, 1.72 + k * 0.8, k == 2)          # top surface at 3.67
join('tray_in_guide', [box('g', tray, (0.6, 2.2, 3.4), (sx * (TW / 2 + 1), sy * 5.4, 2.6), bevel=0.1) for sx in (-1, 1) for sy in (-1, 1)])

# ---- 3D metrology station (looks up at the part from below) ----
s3 = group('station3d', (X_3D, 0, 0))
join('station3d_base', [box('b', s3, (8, 6, 0.8), (0, 0.6, 1.4), bevel=0.15), box('b', s3, (3, 3.2, 2.6), (0, 0.4, 3), bevel=0.2)])
# laser line projector straight up, two cameras at +/- the triangulation angle [assumed layout]
join('station3d_laser', [box('l', s3, (0.62, 2.6, 2.2), (0, 0, 5.2), bevel=0.08), box('l', s3, (1.0, 2.9, 0.5), (0, 0, 4.4), bevel=0.08)])
box('station3d_laser_lens', s3, (0.16, 2.0, 0.1), (0, 0, 6.34), bevel=0.02)
# arc rail behind the cameras; the page swings each camera along it about the line on the part
arc = []
for k in range(17):
    a = rad(-64 + 8 * k)
    arc.append(box('a', s3, (0.8, 0.5, 0.5), (math.sin(a) * 5.4, 2.0, HOLD_Z - math.cos(a) * 5.4), rot=(0, -a, 0), bevel=0.03))
join('station3d_arc', arc)
join('station3d_arcpost', [box('p', s3, (0.7, 0.7, 5.6), (sx * 4.2, 2.2, 3.6), bevel=0.08) for sx in (-1, 1)])
for side in ('l', 'r'):
    c = group(f'cam3d_{side}', (0, 0, HOLD_Z), parent=s3)        # pivot on the laser line, camera hangs along -Z
    join(f'station3d_cam_{side}', [box('c', c, (0.95, 1.5, 2.0), (0, 0, -5.6), bevel=0.1)]
         + [box('c', c, (1.05, 1.6, 0.1), (0, 0, -6.5 + 0.24 * j), bevel=0) for j in range(4)]
         + [box('c', c, (0.6, 1.6, 0.8), (0, 1.3, -5.4), bevel=0.08)])
    join(f'station3d_barrel_{side}', [cyl('b', c, 0.44, 1.0, (0, 0, -4.2), verts=28, bevel=0.03), cyl('b', c, 0.36, 0.5, (0, 0, -3.5), verts=28, bevel=0.03),
                                      cyl('b', c, 0.48, 0.16, (0, 0, -4.0), verts=28, bevel=0.02)])
    cyl(f'station3d_lens_{side}', c, 0.29, 0.06, (0, 0, -3.24), verts=28, bevel=0.01)

# ---- 2D station (SPECTRUM+: colour 2D, flexible illumination) ----
s2 = group('station2d', (X_2D, 0, 0))
join('station2d_base', [box('b', s2, (4.4, 5, 0.8), (0, 0, 1.4), bevel=0.12), box('b', s2, (2.6, 2.6, 2.4), (0, 0, 2.8), bevel=0.15)]
     + [box('b', s2, (2.7, 2.7, 0.1), (0, 0, 2.0 + 0.3 * j), bevel=0) for j in range(5)])
join('station2d_barrel', [cyl('b', s2, 0.95, 0.7, (0, 0, 4.3), bevel=0.05), cyl('b', s2, 0.75, 0.9, (0, 0, 5.0), bevel=0.05), cyl('b', s2, 0.84, 0.24, (0, 0, 4.9), bevel=0.03)])
cyl('station2d_lens', s2, 0.6, 0.06, (0, 0, 5.46), bevel=0.01)
def ring(name, R, z):
    torus(f'station2d_ring_{name}', s2, R, 0.13, (0, 0, z))
    h = cyl(f'station2d_shell_{name}', s2, R + 0.34, 0.34, (0, 0, z - 0.14), bevel=0.04)
    cut = cyl('cut', s2, R - 0.3, 2, (0, 0, z), bevel=0)
    m = h.modifiers.new('hole', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cut
    bpy.context.view_layer.objects.active = h
    for x in list(h.modifiers):
        bpy.ops.object.modifier_apply(modifier=x.name)
    bpy.data.objects.remove(cut, do_unlink=True)
ring('low', 1.75, 7.6)      # dark-field ring: wide and close to the part, so its light grazes
ring('high', 1.0, 6.2)      # bright-field ring: next to the lens axis
join('station2d_post', [box('p', s2, (0.3, 0.3, 6), (sx * 1.6, 1.5, 4.6), bevel=0.04) for sx in (-1, 1)]
     + [box('p', s2, (0.24, 1.0, 0.2), (sx * 1.3, 1.1, 6.0), bevel=0.03) for sx in (-1, 1)])

# ---- side inspection (5S): four 45-degree mirrors around the part + one camera ----
ss = group('station_side', (X_SIDE, 0, 0))
join('station_side_base', [box('b', ss, (3.6, 5, 0.8), (0.2, 0, 1.4), bevel=0.12), box('b', ss, (2.2, 2.4, 2.4), (0, 0, 2.8), bevel=0.15)]
     + [box('b', ss, (2.3, 2.5, 0.1), (0, 0, 2.0 + 0.3 * j), bevel=0) for j in range(5)])
join('station_side_barrel', [cyl('b', ss, 0.85, 0.8, (0, 0, 4.4), bevel=0.05), cyl('b', ss, 0.7, 0.9, (0, 0, 5.1), bevel=0.05)])
cyl('station_side_lens', ss, 0.55, 0.06, (0, 0, 5.58), bevel=0.01)
fr = []
for k in range(4):
    a = rad(90 * k)
    r = 1.12
    box(f'station_side_mirror_{k}', ss, (0.06, 1.5, 0.6), (r * math.cos(a), r * math.sin(a), HOLD_Z + 0.05), rot=(0, rad(-45), a), bevel=0)
    fr.append(box('f', ss, (0.12, 1.6, 0.68), ((r + 0.07) * math.cos(a), (r + 0.07) * math.sin(a), HOLD_Z - 0.02), rot=(0, rad(-45), a), bevel=0.02))
    fr.append(box('f', ss, (0.16, 0.16, 1.3), ((r + 0.1) * math.cos(a), (r + 0.1) * math.sin(a), HOLD_Z - 0.85), rot=(0, 0, a), bevel=0.02))
fr += [box('f', ss, (2.8, 0.3, 0.24), (0, s * 1.25, HOLD_Z - 1.5), bevel=0.04) for s in (-1, 1)]
fr += [box('f', ss, (0.3, 2.8, 0.24), (s * 1.25, 0, HOLD_Z - 1.5), bevel=0.04) for s in (-1, 1)]
fr += [box('f', ss, (0.26, 0.26, 6), (s * 1.25, 1.25, 4.6), bevel=0.04) for s in (-1, 1)]
join('station_side_frame', fr)

# ---- reject bins: open boxes, one per defect type [assumed] ----
rej = group('reject')
for k, x in enumerate(X_REJ):
    w, d, h, t = 4.9, 7.0, 2.6, 0.18
    join(f'reject_bin_{k}', [box('r', rej, (w, d, t), (x, 0, 0.3), bevel=0.03)]
         + [box('r', rej, (t, d, h), (x + s * (w - t) / 2, 0, 0.3 + h / 2), bevel=0.05) for s in (-1, 1)]
         + [box('r', rej, (w, t, h), (x, s * (d - t) / 2, 0.3 + h / 2), bevel=0.05) for s in (-1, 1)]
         + [box('r', rej, (w + 0.3, 0.45, 0.2), (x, s * (d / 2 + 0.05), 0.3 + h), bevel=0.05) for s in (-1, 1)])
    box(f'reject_tag_{k}', rej, (3.0, 0.1, 0.9), (x, -d / 2 - 0.06, 1.5), bevel=0.02)
box('reject_plate', rej, (17.5, 9.4, 0.3), (20, 0, 0.12), bevel=0.05)

# ---- tape output (T7): the tape itself is built in JS, because it indexes ----
tape = group('tape')
join('tape_track', [box('t', tape, (17, 3.4, 0.6), (X_OUT + 1, 0, 0.35), bevel=0.08)]
     + [box('t', tape, (17, 0.3, 0.5), (X_OUT + 1, s * 1.65, 0.75), bevel=0.04) for s in (-1, 1)]
     + [box('t', tape, (3, 5.4, 0.4), (X_OUT - 5 + 11 * k, 0, 0.2), bevel=0.08) for k in range(2)])
join('tape_sealer', [box('s', tape, (3.4, 2.2, 3.6), (X_OUT + 8.4, 3.0, 3.0), bevel=0.2), box('s', tape, (2.2, 3.6, 1.0), (X_OUT + 8.4, 0.6, 3.2), bevel=0.15),
                     box('s', tape, (1.4, 2.6, 0.5), (X_OUT + 8.4, 0, 2.3), bevel=0.05)])
box('tape_shoe', tape, (1.6, 2.4, 0.28), (X_OUT + 8.4, 0, 1.56), bevel=0.04)
cr = group('cover_reel', (X_OUT + 4, 0, 9.2), parent=tape)
cyl('tape_cover_roll', cr, 2.7, 1.9, (0, 0, 0), rot=(rad(90), 0, 0), bevel=0.05)
join('tape_cover_flange', [cyl('f', cr, 3.2, 0.14, (0, s * 1.05, 0), rot=(rad(90), 0, 0), bevel=0.03) for s in (-1, 1)])
join('tape_stand', [box('s', tape, (1.4, 1.4, 9.4), (X_OUT + 4, 3.2, 4.7), bevel=0.15), cyl('s', tape, 0.4, 3.4, (X_OUT + 4, 1.8, 9.2), rot=(rad(90), 0, 0), verts=24),
                    box('s', tape, (3, 2.4, Z_REEL + 1), (X_REEL, 4.4, (Z_REEL + 1) / 2), bevel=0.25), cyl('s', tape, 1.0, 6.4, (X_REEL, 1.6, Z_REEL), rot=(rad(90), 0, 0), verts=32),
                    box('s', tape, (8, 6, 0.8), (X_REEL, 4.6, 0.4), bevel=0.2)])
rl = group('reel', (X_REEL, 0, Z_REEL), parent=tape)           # 13-inch reel, turned by the page
fl = []
for s in (-1, 1):
    f = cyl('f', rl, 16.5, 0.16, (0, s * 1.5, 0), rot=(rad(90), 0, 0), verts=96, bevel=0)
    for k in range(4):                                         # spoke windows
        a = rad(90 * k + 45)
        c = cyl('cut', rl, 3.3, 3, (math.cos(a) * 11.3, s * 1.5, math.sin(a) * 11.3), rot=(rad(90), 0, 0), verts=40, bevel=0)
        m = f.modifiers.new('w', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c
        bpy.context.view_layer.objects.active = f
        bpy.ops.object.modifier_apply(modifier='w')
        bpy.data.objects.remove(c, do_unlink=True)
    fl.append(f)
fl += [torus('f', rl, 16.4, 0.16, (0, s * 1.5, 0), rot=(rad(90), 0, 0)) for s in (-1, 1)]
join('tape_reel_flange', fl)
cyl('tape_reel_wound', rl, 9.0, 2.6, (0, 0, 0), rot=(rad(90), 0, 0), verts=96, bevel=0.05)
join('tape_reel_hub', [cyl('h', rl, 3.2, 3.4, (0, 0, 0), rot=(rad(90), 0, 0), bevel=0.1), cyl('h', rl, 1.3, 3.9, (0, 0, 0), rot=(rad(90), 0, 0), bevel=0.1)])

# ---- tray output (T3), same footprint: the page swaps tape <-> tray ----
tout = group('tray_out', (X_TOUT, 0, 0))
join('tray_out_elevator', [box('e', tout, (TW + 1, TD + 2, 0.5), (0, 0, 1.1), bevel=0.1)]
     + [box('e', tout, (1.4, TD + 2, 0.8), (s * 10, 0, 0.5), bevel=0.1) for s in (-1, 1)])
for k in range(2):
    jedec(f'tray_out_{k}', tout, 1.72 + k * 0.8, k == 1)         # top surface at 2.87

# ---- one device: substrate + mold cap. JS instances it and adds the solder balls itself ----
dev = group('device', (0, 0, 60))   # parked out of view; JS clones it
box('device_substrate', dev, (PKG, PKG, 0.04), (0, 0, 0.02), bevel=0.004)
box('device_mold', dev, (PKG - 0.06, PKG - 0.06, 0.08), (0, 0, 0.08), bevel=0.01)
cyl('device_pin1', dev, 0.04, 0.01, (-PKG / 2 + 0.15, PKG / 2 - 0.15, 0.125), verts=16, bevel=0)

# ---- operator console on an arm at the left end ----
con = group('console', (-66, -20, 0), rot=(0, 0, rad(18)))
box('console_pedestal', con, (2, 2, 22), (0, 1.5, 4), bevel=0.3)
box('console_bezel', con, (20, 1.2, 13.4), (0, -0.6, 17), rot=(rad(-10), 0, 0), bevel=0.3)
plane('console_screen', con, 18.6, 11.625, (0, -1.32, 17.1), rot=(rad(80), 0, 0))
box('console_keyboard', con, (16, 5, 0.5), (0, -5, 8), rot=(rad(-8), 0, 0), bevel=0.15)

bake_ao_and_export(out_path(os.path.abspath('icos.glb')))
