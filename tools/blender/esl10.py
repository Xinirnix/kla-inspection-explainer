"""E-beam patterned-wafer inspector, stylised after KLA's eSL10 description: electron column
(gun, condenser and objective lenses), detectors above the wafer, wafer on an XY stage inside a
vacuum chamber, load lock. The chamber is drawn open at the front and right (cutaway).
Internal layout [assumed].

python3 tools/blender/esl10.py src/esl10/esl10.glb
Units: 1 = 10 mm. Wafer surface at WZ. The beam lands at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, wafer, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
WZ = 8.0
TOP = 26.0          # chamber lid height

# ---- frame + vacuum chamber (open at -Y front and +X right) ----
base = group('base')
box('base_frame', base, (80, 64, 10), (0, 0, -5), bevel=0.4)
for i, x in enumerate((-34, 34)):
    for j, y in enumerate((-26, 26)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -12), bevel=0.3)
ch = group('chamber')
box('chamber_floor', ch, (52, 52, 2), (0, 0, 1), bevel=0.2)
box('chamber_back', ch, (52, 2.5, TOP), (0, 25, TOP / 2), bevel=0.2)
box('chamber_left', ch, (2.5, 52, TOP), (-25, 0, TOP / 2), bevel=0.2)
box('chamber_lid', ch, (52, 52, 2.5), (0, 0, TOP + 1.25), bevel=0.3)
for k, y in enumerate((-25, 25)):
    box(f'chamber_flange_{k}', ch, (54, 1, 1.2), (0, y, TOP + 2.8), bevel=0.1)
for k in range(2):  # turbo pumps hanging under the frame
    cyl(f'chamber_pump_{k}', ch, 3.2, 10, (-14 + 28 * k, -18, -15), bevel=0.2)

# ---- stage + wafer ----
sy = group('stage_y')
box('stage_y_carriage', sy, (44, 36, 2), (0, 0, 3.4), bevel=0.2)
sx = group('stage_x', parent=sy)
box('stage_x_carriage', sx, (36, 32, 1.6), (0, 0, 5.2), bevel=0.2)
cyl('stage_x_chuck', sx, 15.5, 1.2, (0, 0, 6.8), bevel=0.1)
wg = group('wafer', (0, 0, WZ), parent=sx)
wafer('wafer_disc', wg, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1

# ---- electron column ----
col = group('column', (0, 0, WZ))
cyl('column_objective', col, 4.2, 9, (0, 0, 7.5), r2=1.6, bevel=0.06)       # inside the chamber
cyl('column_tube', col, 3.6, 40, (0, 0, 40), bevel=0.1)
cyl('column_gun', col, 5.2, 9, (0, 0, 63), bevel=0.3)
cyl('column_gun_cap', col, 3.6, 2.4, (0, 0, 68.6), bevel=0.2)
cyl('column_hv', col, 1.2, 8, (4.5, 0, 70), rot=(0, rad(35), 0), bevel=0.1)
for k, z in enumerate((27, 36, 47)):
    torus(f'column_lens_{k}', col, 4.3, 1.2, (0, 0, z))
cyl('column_ion_pump', col, 2.6, 6, (0, 6.4, 56), bevel=0.2)
det = group('detectors', (0, 0, WZ + 2.4))
for k in range(4):
    a = rad(45 + 90 * k)
    box(f'detectors_seg_{k}', det, (2.6, 1.0, 0.5), (2.6 * math.cos(a), 2.6 * math.sin(a), 0), rot=(0, 0, a + rad(90)), bevel=0.08)

# ---- load lock on the left ----
ll = group('loadlock', (-36, -6, 0))
box('loadlock_body', ll, (16, 22, 16), (0, 0, 10), bevel=0.4)
box('loadlock_door', ll, (1, 14, 10), (-8.4, 0, 10), bevel=0.2)
box('loadlock_window', ll, (0.2, 8, 4), (-8.95, 0, 12), bevel=0)

# ---- operator console ----
con = group('console', (52, -36, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('esl10.glb')))
