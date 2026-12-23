"""Wafer-level-packaging inspector, stylised after KLA's Kronos 1190XR description: high
resolution optics over a wafer on an XY stage, handling bonded, thinned, warped and diced
(tape-frame) substrates. The optical head moves in Z for autofocus. The warpable wafer itself
is generated in JS (its shape is the live model). Layout [assumed].

python3 tools/blender/kronos.py src/kronos/kronos.glb
Units: 1 = 10 mm. Wafer surface at WZ. The objective looks down at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, wafer, plane, bake_ao_and_export, out_path
import bpy
import common

common.AO_SAMPLES = 32
common.AO_SIZE = 192
reset()
rad = math.radians
WZ = 6.0


def join(name, objs):
    """Merge parts into one mesh, so the page gets few draw calls and one AO map."""
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            if m.type == 'BEVEL':
                m.segments = 1 if len(objs) > 4 else 2      # small repeated parts stay light
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


base = group('base')
join('base_granite', [box('g', base, (90, 70, 7), (0, 0, -3.5), bevel=0.4), box('g', base, (86, 66, 2), (0, 0, -8), bevel=0.3)])
join('base_bolts', [cyl('b', base, 0.5, 0.2, (sx * 41, -30 + 12 * j, 0.05), verts=10, bevel=0) for sx in (-1, 1) for j in range(6)])
join('base_bridge', [box('l', base, (9, 13, 34), (x, 21, 17), bevel=0.4) for x in (-36, 36)] + [box('l', base, (12, 16, 1.6), (x, 21, 0.8), bevel=0.3) for x in (-36, 36)]
     + [box('l', base, (82, 13, 9), (0, 21, 37), bevel=0.4)])
join('base_panel', [box('p', base, (24, 0.5, 6), (-26 + 26 * k, 14.3, 37), bevel=0.1) for k in range(3)] + [box('p', base, (5.6, 0.5, 26), (x, 14.3, 17), bevel=0.1) for x in (-36, 36)])
for i, x in enumerate((-40, 40)):
    for j, y in enumerate((-30, 30)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -11), bevel=0.3)
join('base_rail', [box('r', base, (2, 64, 1), (x, 0, 0.5), bevel=0.1) for x in (-22, 22)])
join('base_motor', [box('m', base, (3.4, 64, 0.6), (0, 0, 0.3), bevel=0.05)] + [box('m', base, (3.6, 1.1, 0.3), (0, -30 + 2.4 * j, 0.7), bevel=0) for j in range(26)])
join('base_zrail', [box('z', base, (7, 1.6, 26), (0, 13.6, 27), bevel=0.2)] + [box('z', base, (0.7, 0.6, 25), (sx * 2.4, 12.6, 27), bevel=0.05) for sx in (-1, 1)])     # Z slide on the bridge

sy = group('stage_y')
join('stage_y_carriage', [box('c', sy, (52, 38, 1.4), (0, 0, 1.9), bevel=0.2)] + [box('c', sy, (5, 8, 1.2), (sx * 22, s * 13, 1.2), bevel=0.15) for sx in (-1, 1) for s in (-1, 1)])
join('stage_y_rail', [box('r', sy, (50, 1.4, 0.7), (0, s * 14, 2.8), bevel=0.06) for s in (-1, 1)])
sx = group('stage_x', parent=sy)
join('stage_x_carriage', [box('c', sx, (38, 34, 1.1), (0, 0, 3.7), bevel=0.2), box('c', sx, (35, 31, 0.3), (0, 0, 4.3), bevel=0.08)])
join('stage_bolts', [cyl('b', sx, 0.4, 0.3, (ax * 17, ay * 15, 4.4), verts=10, bevel=0) for ax in (-1, 1) for ay in (-1, 0, 1)])
join('stage_x_chuck', [cyl('k', sx, 15.6, 1.0, (0, 0, 5.1), bevel=0.1), cyl('k', sx, 13, 1.2, (0, 0, 4.7), bevel=0.05)])
fr = group('frame', (0, 0, WZ), parent=sx)          # tape frame for diced wafers
torus('frame_ring', fr, 19.5, 0.6, (0, 0, -0.3))
cyl('frame_tape', fr, 19.2, 0.05, (0, 0, -0.32), verts=96, bevel=0)['no_ao'] = 1


def barrel(g, x, y, z0, k=1.0):
    """Objective, tip at z0, pointing down."""
    c = lambda r, h, z, r2=None: cyl('o', g, r * k, h * k, (x, y, z0 + z * k), r2=(r2 * k if r2 else None), verts=48, bevel=0.03)
    return [c(0.55, 0.7, 0.35, 1.0), c(1.15, 0.9, 1.15), c(1.0, 0.2, 1.7), c(1.3, 1.5, 2.55), c(1.12, 0.2, 3.4), c(1.3, 0.8, 3.9)]


head = group('head', (0, 0, WZ))                     # moves in Z for autofocus
join('head_objective', barrel(head, 0, 0, 1.4, 1.2))
join('head_objective_ring', [cyl('r', head, 1.62, 0.24, (0, 0, 4.0), verts=48, bevel=0.02)])
cyl('head_objective_glass', head, 0.5, 0.04, (0, 0, 1.39), verts=48, bevel=0)
join('head_turret', [cyl('t', head, 3.1, 0.9, (0, 1.5, 7.3), bevel=0.12), cyl('t', head, 2.5, 0.7, (0, 1.0, 8.1), bevel=0.1)])
spare = []
for k in (1, 2, 3):                                  # other objectives on the turret, higher so they clear the wafer
    a = rad(-90 + 90 * k)
    spare += barrel(head, 1.9 * math.cos(a), 1.7 + 1.9 * math.sin(a), 4.6, 0.55)
join('head_spare', spare)
join('head_tube', [cyl('t', head, 2.1, 8.4, (0, 0, 11.6), bevel=0.1), cyl('t', head, 2.5, 0.5, (0, 0, 9.4), bevel=0.05), cyl('t', head, 2.5, 0.5, (0, 0, 13.4), bevel=0.05)])
join('head_carriage', [box('c', head, (8, 3.4, 15), (0, 10, 14), bevel=0.3), box('c', head, (5, 7, 3), (0, 5.4, 9.4), bevel=0.25), box('c', head, (5, 7, 2), (0, 5.4, 15), bevel=0.25)])
join('head_camera', [box('c', head, (5.6, 5.6, 4.6), (0, 0, 18), bevel=0.25)] + [box('c', head, (5.9, 5.9, 0.22), (0, 0, 18.2 + 0.55 * j), bevel=0) for j in range(4)])
join('head_camera_plug', [cyl('c', head, 0.5, 1.6, (x, 0, 21), verts=20, bevel=0.05) for x in (-1.4, 0, 1.4)])
join('head_af', [box('a', head, (1.7, 2.0, 3.4), (4.4, -0.2, 6.2), rot=(0, rad(24), 0), bevel=0.12), cyl('a', head, 0.5, 1.2, (3.55, -0.2, 4.2), rot=(0, rad(24), 0), verts=32, bevel=0.03)])      # autofocus sensor, looks at the same spot at an angle
join('head_afarm', [box('a', head, (3.6, 1.2, 0.9), (3.2, 1.6, 8.2), bevel=0.1)])
join('head_lamp', [cyl('l', head, 1.7, 6, (-5.4, 0, 11), rot=(0, rad(90), 0), bevel=0.1)] + [cyl('l', head, 1.95, 0.25, (-5 - 0.6 * j, 0, 11), rot=(0, rad(90), 0), bevel=0) for j in range(6)])

con = group('console', (64, -34, -12), rot=(0, 0, rad(16)))
box('console_pedestal', con, (3, 2, 30), (0, 1.4, 15), bevel=0.3)
box('console_bezel', con, (25.4, 1.3, 16.4), (0, -0.7, 34), rot=(rad(-10), 0, 0), bevel=0.35)
plane('console_screen', con, 24, 15, (0, -1.38, 34.1), rot=(rad(80), 0, 0))
box('console_keyboard', con, (18, 6, 0.6), (0, -6, 22.5), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('kronos.glb')))
