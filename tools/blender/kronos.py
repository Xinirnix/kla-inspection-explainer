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
from common import reset, group, box, cyl, torus, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
WZ = 6.0

base = group('base')
box('base_granite', base, (90, 70, 8), (0, 0, -4), bevel=0.4)
for x in (-38, 38):
    box(f'base_bridge_leg_{x}', base, (8, 14, 40), (x, 20, 20), bevel=0.4)
box('base_bridge', base, (84, 14, 8), (0, 20, 42), bevel=0.4)
for i, x in enumerate((-40, 40)):
    for j, y in enumerate((-30, 30)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -10), bevel=0.3)
for x in (-22, 22):
    box(f'base_rail_{x}', base, (2, 64, 1), (x, 0, 0.5), bevel=0.1)
box('base_zrail', base, (6, 2, 26), (0, 12.2, 26), bevel=0.2)     # Z slide plate on the bridge

sy = group('stage_y')
box('stage_y_carriage', sy, (52, 40, 2), (0, 0, 1.8), bevel=0.2)
sx = group('stage_x', parent=sy)
box('stage_x_carriage', sx, (40, 34, 1.6), (0, 0, 3.6), bevel=0.2)
cyl('stage_x_chuck', sx, 15.5, 1.2, (0, 0, 5.0), bevel=0.1)
fr = group('frame', (0, 0, WZ), parent=sx)          # tape frame for diced wafers
torus('frame_ring', fr, 19.5, 0.6, (0, 0, -0.3))
cyl('frame_tape', fr, 19.2, 0.05, (0, 0, -0.32), verts=96, bevel=0)['no_ao'] = 1

head = group('head', (0, 0, WZ))                     # moves in Z for autofocus
cyl('head_objective', head, 1.8, 4.0, (0, 0, 3.0), r2=0.9, bevel=0.05)
cyl('head_turret', head, 4.2, 1.2, (0, 0, 5.6), bevel=0.1)
cyl('head_tube', head, 2.4, 12, (0, 0, 12.2), bevel=0.1)
box('head_carriage', head, (8, 4, 14), (0, 9, 14), bevel=0.3)
box('head_camera', head, (7, 7, 6), (0, 0, 21), bevel=0.4)
box('head_af', head, (3, 3, 4), (3.6, 0, 6.6), bevel=0.2)      # autofocus sensor beside the objective
box('head_lamp', head, (6, 5, 5), (-6.5, 0, 14), bevel=0.3)

con = group('console', (52, -36, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('kronos.glb')))
