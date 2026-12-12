"""Reticle (photomask) inspector, stylised after KLA's Teron descriptions: a 6-inch reticle on
an XY stage under high-NA imaging optics, with a transmitted-light path from below for optical
reticles and reflected light for EUV reticles; a reticle pod at the load port. Layout [assumed].

python3 tools/blender/teron.py src/teron/teron.glb
Units: 1 = 10 mm. Reticle top surface at RZ. The objective looks down at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
RZ = 8.0

base = group('base')
box('base_granite', base, (70, 60, 8), (0, 0, -4), bevel=0.4)
for x in (-30, 30):
    box(f'base_bridge_leg_{x}', base, (6, 12, 40), (x, 18, 20), bevel=0.4)
box('base_bridge', base, (66, 12, 6), (0, 18, 41), bevel=0.4)
for i, x in enumerate((-32, 32)):
    for j, y in enumerate((-26, 26)):
        cyl(f'base_iso_{i}{j}', base, 2.6, 4, (x, y, -10), bevel=0.3)
box('base_lamp', base, (8, 8, 4), (0, 0, 2.2), bevel=0.3)          # transmitted light from below
cyl('base_condenser', base, 1.6, 2.4, (0, 0, 5.2), bevel=0.05)

sy = group('stage_y')
for x in (-12, 12):
    box(f'stage_y_rail_{x}', sy, (3, 34, 1.6), (x, 0, 4.6), bevel=0.15)
sx = group('stage_x', parent=sy)
box('stage_x_frame_a', sx, (22, 3, 1.2), (0, 9.2, 6.4), bevel=0.1)   # open frame: light passes through
box('stage_x_frame_b', sx, (22, 3, 1.2), (0, -9.2, 6.4), bevel=0.1)
box('stage_x_frame_c', sx, (3, 21.4, 1.2), (9.2, 0, 6.4), bevel=0.1)
box('stage_x_frame_d', sx, (3, 21.4, 1.2), (-9.2, 0, 6.4), bevel=0.1)
for k, (x, y) in enumerate(((-7.4, -7.4), (7.4, -7.4), (-7.4, 7.4), (7.4, 7.4))):
    cyl(f'stage_x_pin_{k}', sx, 0.4, 0.6, (x, y, 7.3), bevel=0.02)

head = group('head', (0, 0, RZ))
cyl('head_objective', head, 2.0, 4.0, (0, 0, 3.0), r2=1.0, bevel=0.05)
cyl('head_turret', head, 4.0, 1.2, (0, 0, 5.6), bevel=0.1)
cyl('head_tube', head, 2.6, 12, (0, 0, 12.2), bevel=0.1)
box('head_sensor', head, (8, 8, 6), (0, 0, 21), bevel=0.4)
box('head_reflect', head, (8, 5, 5), (-7, 0, 12), bevel=0.3)        # reflected-light illuminator
box('head_carriage', head, (8, 4, 16), (0, 8, 16), bevel=0.3)

pod = group('pod', (-24, -16, 0))
box('pod_port', pod, (14, 14, 6), (0, 0, 3), bevel=0.4)
box('pod_shell', pod, (10, 10, 3), (0, 0, 7.6), bevel=0.6)
box('pod_handle', pod, (4, 1, 1.2), (0, 0, 9.6), bevel=0.2)

con = group('console', (38, -30, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('teron.glb')))
