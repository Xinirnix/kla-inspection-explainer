"""Laser-scanning patterned-wafer inspector, stylised after KLA's Voyager 1035 / Puma 9980
description: oblique laser illumination, dark-field collection optics with a Fourier-plane
filter, high-QE sensor, wafer on an XY stage. Internal layout [assumed].

python3 tools/blender/voyager.py src/voyager/voyager.glb
Units: 1 = 10 mm. Wafer surface at WZ. The laser spot sits at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, wafer, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
WZ = 6.0
INC = 70          # laser incidence from vertical (oblique)
LD = 24           # distance of the laser head from the spot

# ---- granite base + bridge ----
base = group('base')
box('base_granite', base, (90, 70, 8), (0, 0, -4), bevel=0.4)
for x in (-38, 38):
    box(f'base_bridge_leg_{x}', base, (8, 14, 46), (x, 24, 23), bevel=0.4)
box('base_bridge', base, (84, 14, 8), (0, 24, 48), bevel=0.4)
for i, x in enumerate((-40, 40)):
    for j, y in enumerate((-30, 30)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -10), bevel=0.3)
for x in (-22, 22):
    box(f'base_rail_{x}', base, (2, 64, 1), (x, 0, 0.5), bevel=0.1)

# ---- XY stage + wafer ----
sy = group('stage_y')
box('stage_y_carriage', sy, (52, 40, 2), (0, 0, 1.8), bevel=0.2)
sx = group('stage_x', parent=sy)
box('stage_x_carriage', sx, (40, 34, 1.6), (0, 0, 3.6), bevel=0.2)
cyl('stage_x_chuck', sx, 15.5, 1.2, (0, 0, 5.0), bevel=0.1)
wg = group('wafer', (0, 0, WZ), parent=sx)
wafer('wafer_disc', wg, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1

# ---- oblique laser head (from -X) and beam dump for the specular reflection (+X) ----
s, c = math.sin(rad(INC)), math.cos(rad(INC))
laser = group('laser', (-LD * s, 0, WZ + LD * c), rot=(0, rad(90 - INC), 0))
box('laser_head', laser, (12, 5, 5), (-6, 0, 0), bevel=0.4)
cyl('laser_expander', laser, 1.2, 4, (1.6, 0, 0), rot=(0, rad(90), 0), bevel=0.05)
box('laser_mount', laser, (3, 4, 10), (-6, 0, 6.5), bevel=0.2)
dump = group('dump', (LD * 0.7 * s, 0, WZ + LD * 0.7 * c), rot=(0, rad(-(90 - INC)), 0))
box('dump_body', dump, (5, 4, 4), (2, 0, 0), bevel=0.3)
cyl('dump_mouth', dump, 1.3, 0.6, (-0.2, 0, 0), rot=(0, rad(90), 0))

# ---- collection column: objective, Fourier plane, relay, sensor ----
col = group('column', (0, 0, WZ))
cyl('column_objective', col, 2.4, 4.0, (0, 0, 4.2), r2=1.4, bevel=0.05)
cyl('column_tube', col, 2.6, 7, (0, 0, 9.7), bevel=0.1)
cyl('column_relay', col, 2.0, 8, (0, 0, 21.0), bevel=0.08)
box('column_mount', col, (8, 6, 12), (0, 9, 24), bevel=0.3)
four = group('fourier', (0, 0, WZ + 15))
box('fourier_housing', four, (8, 8, 2.4), (0, 0, 0), bevel=0.2)
cyl('fourier_mask', four, 3.0, 0.12, (0, 0, 1.3), verts=64, bevel=0)['no_ao'] = 1
sen = group('sensor', (0, 0, WZ))
box('sensor_body', sen, (7, 7, 6), (0, 0, 28.0), bevel=0.4)
box('sensor_heatsink', sen, (6, 6, 2), (0, 0, 32.0), bevel=0.2)

# ---- operator console ----
con = group('console', (52, -36, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('voyager.glb')))
