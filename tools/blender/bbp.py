"""Broadband-plasma patterned-wafer inspector, stylised after KLA's 39xx / 29xx description:
a broadband plasma light source with selectable (SR-DUV) wavelength bands, bright-field
optics, low-noise sensor, wafer on an XY stage scanned in swaths. Internal layout [assumed].

python3 tools/blender/bbp.py src/bbp/bbp.glb
Units: 1 = 10 mm. Wafer surface at WZ. The objective looks straight down at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, sphere, wafer, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
WZ = 6.0

# ---- granite base + bridge ----
base = group('base')
box('base_granite', base, (90, 70, 8), (0, 0, -4), bevel=0.4)
for x in (-38, 38):
    box(f'base_bridge_leg_{x}', base, (8, 14, 46), (x, 24, 23), bevel=0.4)
box('base_bridge', base, (84, 14, 8), (0, 24, 48), bevel=0.4)
for i, x in enumerate((-40, 40)):
    for j, y in enumerate((-30, 30)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -10), bevel=0.3)   # vibration isolators

# ---- XY stage: Y carriage on the granite, X carriage on top, chuck + wafer on X ----
for x in (-22, 22):
    box(f'base_rail_{x}', base, (2, 64, 1), (x, 0, 0.5), bevel=0.1)
sy = group('stage_y')
box('stage_y_carriage', sy, (52, 40, 2), (0, 0, 1.8), bevel=0.2)
sx = group('stage_x', parent=sy)
box('stage_x_carriage', sx, (40, 34, 1.6), (0, 0, 3.6), bevel=0.2)
cyl('stage_x_chuck', sx, 15.5, 1.2, (0, 0, 5.0), bevel=0.1)
wg = group('wafer', (0, 0, WZ), parent=sx)
wafer('wafer_disc', wg, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1

# ---- optics column on the bridge, looking down at the origin ----
col = group('column', (0, 0, WZ))
cyl('column_objective', col, 1.6, 4.0, (0, 0, 3.4), r2=1.0, bevel=0.05)
cyl('column_turret', col, 4.0, 1.2, (0, 0, 6.0), bevel=0.1)
for k in range(3):   # spare objectives on the turret
    a = rad(120 * k + 60)
    cyl(f'column_spare_{k}', col, 1.0, 3.0, (2.6 * math.cos(a), 2.6 * math.sin(a), 4.4), r2=0.7, bevel=0.04)
cyl('column_tube', col, 2.2, 14, (0, 0, 13.6), bevel=0.1)
box('column_splitter', col, (4.2, 4.2, 4.2), (0, 0, 22.6), bevel=0.15)       # beam-splitter cube housing
cyl('column_tube_upper', col, 1.8, 8, (0, 0, 28.7), bevel=0.08)
box('column_mount', col, (8, 6, 10), (0, 9, 30), bevel=0.3)

# illumination arm comes in from -X into the splitter
ill = group('illuminator', (0, 0, WZ))
cyl('illuminator_relay', ill, 1.4, 14, (-9.2, 0, 22.6), rot=(0, rad(90), 0), bevel=0.06)
cyl('illuminator_wheel_hub', ill, 0.6, 1.4, (-17, 0, 26.0), rot=(0, rad(90), 0))
lamp = group('lamp', (0, 0, WZ))
box('lamp_housing', lamp, (9, 9, 11), (-25, 0, 22.6), bevel=0.5)
cyl('lamp_window', lamp, 1.6, 0.6, (-20.4, 0, 22.6), rot=(0, rad(90), 0))
cyl('lamp_fins', lamp, 3.6, 3, (-25, 0, 29.6), verts=24, bevel=0.1)
# the plasma bulb sits inside the housing; JS makes it glow (only visible in the cutaway)
sphere('lamp_bulb', lamp, 1.3, (-25, 0, 22.6))
# filter wheel selects the wavelength band
wheel = group('filter_wheel', (-17, 0, WZ + 26.0))
cyl('filter_wheel_disc', wheel, 4.6, 0.4, (0, 0, 0), rot=(0, rad(90), 0), bevel=0.05)
for k in range(5):
    a = rad(72 * k)
    cyl(f'filter_wheel_glass_{k}', wheel, 1.15, 0.5, (0, 3.0 * math.cos(a), 3.0 * math.sin(a)), rot=(0, rad(90), 0), verts=32, bevel=0)

# sensor on top
sen = group('sensor', (0, 0, WZ))
box('sensor_body', sen, (7, 7, 6), (0, 0, 35.5), bevel=0.4)
box('sensor_heatsink', sen, (6, 6, 2), (0, 0, 39.6), bevel=0.2)

# ---- operator console ----
con = group('console', (52, -36, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('bbp.glb')))
