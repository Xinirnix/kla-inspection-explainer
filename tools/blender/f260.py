"""Die sorting and inspection system, stylised after KLA's description of the ICOS F260:
diced wafer-level packages / bare die picked from a tape frame, inspected on all six sides
(visible-light cameras for top and bottom, short-wave IR for the four sidewalls, optional
laser-groove-crack module) and placed on tape or into trays. Layout is [assumed].

python3 tools/blender/f260.py src/f260/f260.glb
Units: 1 = 10 mm. Flow runs along +X. Worktop at z = 0.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, wafer, plane, bake_ao_and_export, out_path
import bpy
import common

common.AO_SAMPLES = 32
common.AO_SIZE = 160
reset()
rad = math.radians

HOLD_Z = 8.0        # height at which the picker presents a die to the stations
GANTRY_Z = 22.0
X_FRAME, X_TOP, X_BOT, X_SWIR, X_LGC, X_REJ, X_OUT, X_TOUT = -34, -44, -7, 3, 14, 24, 36, 47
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
hole = [cyl('h', cab, 0.16, 0.05, (-18 + 4 * i, y, 0.01), verts=8, bevel=0) for i in range(19) for y in (-20, -15, 15, 20)]
join('cabinet_holes', hole)


# ---- wafer table: tape frame on an XY table, ejector below the pick point ----
tbl = group('table', (X_FRAME, 0, 0))
join('table_base', [box('t', tbl, (42, 44, 0.9), (0, 0, 0.45), bevel=0.2), box('t', tbl, (3, 40, 0.8), (-19, 0, 1.2), bevel=0.1), box('t', tbl, (3, 40, 0.8), (19, 0, 1.2), bevel=0.1)])
join('table_bolts', [cyl('b', tbl, 0.35, 0.3, (sx * 19, -18 + 7.2 * j, 1.7), verts=10, bevel=0) for sx in (-1, 1) for j in range(6)])
fr = group('frame', (0, 0, 2.2), parent=tbl)        # moves XY to bring the next die under the picker
torus('frame_ring', fr, 19.5, 0.6, (0, 0, 0))
cyl('frame_tape', fr, 19.2, 0.05, (0, 0, -0.05), verts=96, bevel=0)['no_ao'] = 1
cyl('table_ejector', tbl, 0.8, 1.2, (0, 0, 1.4), bevel=0.05)

# ---- top-side camera over the wafer, beside the pick point (visible light) ----
ct = group('cam_top', (X_TOP, 0, 0))
join('cam_top_arm', [box('a', ct, (2.2, 2.2, 19), (-1, 19.6, 9.5), bevel=0.2), box('a', ct, (2, 19, 1.6), (-1, 10.5, 18.4), bevel=0.15), box('a', ct, (4, 4, 0.8), (-1, 19.6, 0.4), bevel=0.15)])
join('cam_top_body', [box('b', ct, (2.6, 2.6, 4.4), (0, 0, 17.6), bevel=0.15)] + [box('b', ct, (2.75, 2.75, 0.12), (0, 0, 18 + 0.35 * j), bevel=0) for j in range(5)])
join('cam_top_barrel', [cyl('l', ct, 1.0, 1.8, (0, 0, 14.6), bevel=0.06), cyl('l', ct, 1.12, 0.3, (0, 0, 14.6), bevel=0.03), cyl('l', ct, 0.8, 0.9, (0, 0, 13.3), bevel=0.04)])
torus('cam_top_ring', ct, 1.7, 0.2, (0, 0, 11.6))
join('cam_top_shell', [cyl('l', ct, 2.1, 0.3, (0, 0, 11.95), bevel=0.05)] + [box('b', ct, (0.25, 0.25, 4), (sx * 1.8, 0, 13.8), bevel=0.03) for sx in (-1, 1)])

# ---- gantry (fixed beam) + pick head (moves along X) ----
gan = group('gantry')
box('gantry_beam', gan, (124, 4, 4), (3, 11, GANTRY_Z + 4), bevel=0.3)
join('gantry_rail', [box('r', gan, (122, 0.8, 0.7), (3, 8.7, GANTRY_Z + 4 + s * 1.3), bevel=0.05) for s in (-1, 1)])
join('gantry_leg', [box('l', gan, (4, 4, GANTRY_Z + 2), (x, 11, (GANTRY_Z + 2) / 2), bevel=0.3) for x in (-57, 63)]
     + [box('l', gan, (7, 7, 1), (x, 11, 0.5), bevel=0.2) for x in (-57, 63)])
# cable chain lying on the beam
join('gantry_chain', [box('c', gan, (1.5, 2.2, 1.1), (-52 + 1.75 * i, 11, GANTRY_Z + 6.7), bevel=0.15) for i in range(34)])

pick = group('pick', (X_FRAME, 0, 0))
join('pick_carriage', [box('c', pick, (12, 3, 7), (0, 6.6, GANTRY_Z + 3.5), bevel=0.35),
                       box('c', pick, (9, 2.6, 4), (0, 6.6, GANTRY_Z + 8.6), bevel=0.3)])
join('pick_head', [box('h', pick, (11, 5.4, 1), (0, 2.6, GANTRY_Z + 6), bevel=0.2),
                   box('h', pick, (11, 1.2, 9.5), (0, 4.7, GANTRY_Z + 1.5), bevel=0.2),
                   box('h', pick, (11, 4.6, 0.8), (0, 2.2, GANTRY_Z - 2.8), bevel=0.2)])
join('pick_drives', [box('d', pick, (2.2, 2.6, 5), ((i - 1) * 3, 2.4, GANTRY_Z + 2.8), bevel=0.2) for i in range(3)])
join('pick_accent', [box('a', pick, (1.3, 0.2, 0.5), ((i - 1) * 3, 1.05, GANTRY_Z + 4), bevel=0.05) for i in range(3)])
noz = group('nozzle', (0, 0, 0), parent=pick)
join('nozzle_shaft', [cyl('s', noz, 0.2, 9.4, (0, 0, GANTRY_Z - 5.7), verts=24, bevel=0.02), cyl('s', noz, 0.34, 1.6, (0, 0, GANTRY_Z - 8.6), verts=32, bevel=0.05), cyl('s', noz, 0.48, 0.3, (0, 0, GANTRY_Z - 7.7), verts=32, bevel=0.05)])
join('nozzle_cup', [cyl('u', noz, 0.13, 0.5, (0, 0, GANTRY_Z - 11.2), r2=0.2, verts=32, bevel=0.01), cyl('u', noz, 0.26, 0.6, (0, 0, GANTRY_Z - 10.65), verts=32, bevel=0.03)])

# ---- machined plate that carries the inspection stations ----
sp = group('stations')
join('stations_plate', [box('p', sp, (32, 15, 1.0), (4.2, 0, 0.5), bevel=0.15)])
join('stations_bolts', bolts(sp, [(-10.6 + 3.7 * i, s * 6.9) for i in range(9) for s in (-1, 1)], 1.0))
join('stations_cable', [cyl('c', sp, 0.28, 9, (x, 11, 0.5), rot=(rad(90), 0, 0), verts=16, bevel=0) for x in (-8, -7, 2, 3, 4, 14, 15)])

# ---- bottom-side camera (visible light, looks up) ----
cb = group('cam_bot', (X_BOT, 0, 0))
join('cam_bot_base', [box('b', cb, (4.6, 5, 0.8), (0, 0, 1.4), bevel=0.12), box('b', cb, (2.6, 2.6, 2.0), (0, 0, 2.6), bevel=0.15)] + [box('b', cb, (2.75, 2.75, 0.1), (0, 0, 2.0 + 0.3 * j), bevel=0) for j in range(5)])
join('cam_bot_barrel', [cyl('l', cb, 0.95, 0.7, (0, 0, 3.9), bevel=0.05), cyl('l', cb, 0.75, 1.0, (0, 0, 4.7), bevel=0.05), cyl('l', cb, 0.86, 0.24, (0, 0, 4.6), bevel=0.03)])
cyl('cam_bot_lens', cb, 0.6, 0.06, (0, 0, 5.22), bevel=0.01)
torus('cam_bot_ring', cb, 1.4, 0.16, (0, 0, 6.6))
join('cam_bot_shell', [torus('s', cb, 1.4, 0.24, (0, 0, 6.44))] + [box('b', cb, (0.25, 0.25, 4.6), (sx * 1.5, 0.6, 4.2), bevel=0.03) for sx in (-1, 1)])

# ---- SWIR sidewall station: four IR cameras look at the four sidewalls, light passes through the die ----
sw = group('swir', (X_SWIR, 0, 0))
join('swir_base', [box('b', sw, (9, 9, 0.7), (0, 0, 1.35), bevel=0.15), cyl('b', sw, 1.5, 1.4, (0, 0, 2.3), bevel=0.1)])
for k in range(4):
    a = rad(90 * k)
    p = group(f'swir_arm_{k}', (0, 0, HOLD_Z), parent=sw, rot=(0, 0, a))        # each arm looks along -X at the die
    c = lambda r, h, x, r2=None: cyl('l', p, r, h, (x, 0, 0), rot=(0, rad(90), 0), r2=r2, verts=32, bevel=0.02)
    join(f'swir_barrel_{k}', [c(0.2, 0.3, 1.05, 0.34), c(0.36, 0.5, 1.45), c(0.46, 0.16, 1.7), c(0.42, 0.7, 2.1), c(0.52, 0.2, 2.5)])
    join(f'swir_ring_{k}', [c(0.375, 0.06, 1.38), c(0.44, 0.06, 2.2)])
    cyl(f'swir_lens_{k}', p, 0.19, 0.03, (0.89, 0, 0), rot=(0, rad(90), 0), verts=40, bevel=0)
    join(f'swir_cam_{k}', [box('b', p, (1.9, 1.3, 1.3), (3.5, 0, 0), bevel=0.1)] + [box('b', p, (0.08, 1.42, 1.42), (3.0 + 0.25 * j, 0, 0), bevel=0) for j in range(6)])
    join(f'swir_post_{k}', [box('b', p, (0.6, 0.5, 6.0), (3.6, 0, -3.6), bevel=0.05), box('b', p, (1.4, 1.2, 0.3), (3.5, 0, -0.8), bevel=0.04)])

# ---- laser-groove-crack module: oblique view of the die edge ----
lg = group('lgc', (X_LGC, 0, 0))
join('lgc_base', [box('b', lg, (8.4, 5, 0.7), (0, 0, 1.35), bevel=0.15), cyl('b', lg, 0.8, 2.6, (0, 0, 2.8), bevel=0.08), cyl('b', lg, 0.55, 1.0, (0, 0, 4.4), bevel=0.05)])
for sx in (-1, 1):
    p = group(f'lgc_arm_{sx}', (0, 0, HOLD_Z), parent=lg, rot=(0, rad(38) * sx, 0))
    join(f'lgc_barrel_{sx}', [cyl('l', p, 0.3, 0.5, (0, 0, -1.9), r2=0.24, verts=28, bevel=0.02), cyl('l', p, 0.46, 1.2, (0, 0, -2.7), verts=28, bevel=0.03), cyl('l', p, 0.54, 0.2, (0, 0, -2.9), verts=28, bevel=0.02)])
    cyl(f'lgc_ring_{sx}', p, 0.48, 0.07, (0, 0, -2.4), verts=40, bevel=0)
    join(f'lgc_cam_{sx}', [box('b', p, (1.3, 1.3, 1.9), (0, 0, -4.3), bevel=0.1)] + [box('b', p, (1.42, 1.42, 0.08), (0, 0, -3.8 - 0.25 * j), bevel=0) for j in range(5)])
join('lgc_bridge', [box('b', lg, (0.5, 0.5, 6.4), (sx * 3.7, 1.6, 4.4), bevel=0.05) for sx in (-1, 1)] + [box('b', lg, (7.9, 0.5, 0.5), (0, 1.6, 7.4), bevel=0.05)] + [box('b', lg, (0.5, 1.2, 0.5), (sx * 2.6, 1.0, 4.7), bevel=0.05) for sx in (-1, 1)])

# ---- reject bin: open box ----
rej = group('reject')
w, d, h, t, x = 5.4, 8.0, 2.8, 0.18, X_REJ
join('reject_bin', [box('r', rej, (w, d, t), (x, 0, 0.3), bevel=0.03)]
     + [box('r', rej, (t, d, h), (x + s * (w - t) / 2, 0, 0.3 + h / 2), bevel=0.05) for s in (-1, 1)]
     + [box('r', rej, (w, t, h), (x, s * (d - t) / 2, 0.3 + h / 2), bevel=0.05) for s in (-1, 1)]
     + [box('r', rej, (w + 0.3, 0.45, 0.2), (x, s * (d / 2 + 0.05), 0.3 + h), bevel=0.05) for s in (-1, 1)])
box('reject_tag', rej, (3.2, 0.1, 0.9), (x, -d / 2 - 0.06, 1.6), bevel=0.02)

# ---- tape output: the tape itself is built in JS, because it indexes ----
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

# ---- JEDEC trays, 322.6 x 135.9 mm, 12 x 5 pockets [assumed] ----
DX = 2.4
TW, TD = 32.3, 13.6
def jedec(name, g, z, ribs):
    o = [box('t', g, (TW, TD, 0.7), (0, 0, z), bevel=0.06)]
    if ribs:
        o += [box('t', g, (0.5, TD - 0.6, 0.24), ((i - 6) * DX, 0, z + 0.41), bevel=0.04) for i in range(13)]
        o += [box('t', g, (TW - 2, 0.6, 0.24), (0, (j - 2.5) * 2.5, z + 0.41), bevel=0.04) for j in range(6)]
        o += [box('t', g, (0.5, 5, 0.5), (s * (TW / 2 + 0.2), 0, z), bevel=0.08) for s in (-1, 1)]
    return join(name, o)


# ---- tray output (alternative) ----
tout = group('tray_out', (X_TOUT, 0, 0))
join('tray_out_elevator', [box('e', tout, (TW + 1, TD + 2, 0.5), (0, 0, 1.1), bevel=0.1)]
     + [box('e', tout, (1.4, TD + 2, 0.8), (s * 10, 0, 0.5), bevel=0.1) for s in (-1, 1)])
for k in range(2):
    jedec(f'tray_out_{k}', tout, 1.72 + k * 0.8, k == 1)         # top surface at 2.87

# ---- operator console on an arm at the left end ----
con = group('console', (-66, -20, 0), rot=(0, 0, rad(18)))
box('console_pedestal', con, (2, 2, 22), (0, 1.5, 4), bevel=0.3)
box('console_bezel', con, (20, 1.2, 13.4), (0, -0.6, 17), rot=(rad(-10), 0, 0), bevel=0.3)
plane('console_screen', con, 18.6, 11.625, (0, -1.32, 17.1), rot=(rad(80), 0, 0))
box('console_keyboard', con, (16, 5, 0.5), (0, -5, 8), rot=(rad(-8), 0, 0), bevel=0.15)

bake_ao_and_export(out_path(os.path.abspath('f260.glb')))
