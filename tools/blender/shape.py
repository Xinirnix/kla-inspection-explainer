"""Dimensional (CD and shape) metrology, stylised after KLA's SpectraShape 12k (optical CD:
broadband light at an angle, spectrum analysed by a model) and Axion T2000 (X-ray CD: X-rays
pass through the wafer and scatter off the hole array; the wafer tilts to read the depth
profile). Two separate KLA tools; this scene carries both heads on one edge-grip stage and the
page shows one at a time. Layout [assumed].

python3 tools/blender/shape.py src/shape/shape.glb
Units: 1 = 10 mm. Wafer surface at WZ. Both heads look at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, wafer, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
WZ = 12.0

base = group('base')
box('base_granite', base, (90, 70, 8), (0, 0, -4), bevel=0.4)
for x in (-38, 38):
    box(f'base_bridge_leg_{x}', base, (8, 14, 50), (x, 22, 25), bevel=0.4)
box('base_bridge', base, (84, 14, 8), (0, 22, 52), bevel=0.4)
for i, x in enumerate((-40, 40)):
    for j, y in enumerate((-30, 30)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -10), bevel=0.3)
for x in (-22, 22):
    box(f'base_rail_{x}', base, (2, 64, 1), (x, 0, 0.5), bevel=0.1)
box('base_shield', base, (30, 30, 1.2), (0, 0, 1.0), bevel=0.2)   # floor shielding under the X-ray path

# XY stage with an open frame + tilt cradle holding the wafer at its edge (transmission needs an open back)
sy = group('stage_y')
box('stage_y_carriage', sy, (52, 40, 2), (0, 0, 2.6), bevel=0.2)
for x in (-18, 18):
    box(f'stage_y_post_{x}', sy, (3, 6, 7), (x, 0, 7), bevel=0.2)
tilt = group('tilt', (0, 0, WZ), parent=sy)       # rotates about X to tilt the wafer
torus('tilt_ring', tilt, 15.6, 0.5, (0, 0, -0.2))
for x in (-16.2, 16.2):
    cyl(f'tilt_trunnion_{x}', tilt, 1.0, 2.4, (x, 0, -0.2), rot=(0, rad(90), 0), bevel=0.05)
for k in range(3):
    a = rad(90 + 120 * k)
    box(f'tilt_grip_{k}', tilt, (1.4, 1.4, 0.8), (15.2 * math.cos(a), 15.2 * math.sin(a), -0.1), rot=(0, 0, a), bevel=0.1)
wg = group('wafer', (0, 0, 0), parent=tilt)
wafer('wafer_disc', wg, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1

# ---- optical CD head: light source arm and spectrometer arm at ±65 degrees (ellipsometry-style) ----
op = group('optical', (0, 0, WZ))
for sgn, nm in ((-1, 'source'), (1, 'spectrometer')):
    a = rad(65) * sgn
    d = 16
    px, pz = d * math.sin(a), d * math.cos(a)
    box(f'optical_{nm}', op, (4, 4, 10), (px, 0, pz), rot=(0, a, 0), bevel=0.3)
    cyl(f'optical_{nm}_lens', op, 1.2, 3, (px * 0.62, 0, pz * 0.62), rot=(0, a, 0), bevel=0.05)
box('optical_arc', op, (40, 3, 2), (0, 0, 12.5), bevel=0.3)
box('optical_mount', op, (6, 6, 24), (0, 9, 24), bevel=0.3)
cyl('optical_normal', op, 1.4, 8, (0, 0, 12), bevel=0.05)        # normal-incidence channel

# ---- X-ray head: source under the wafer, area detector above ----
xr = group('xray', (0, 0, WZ))
box('xray_source', xr, (8, 8, 7), (0, 0, -8.5), bevel=0.4)
cyl('xray_optic', xr, 1.2, 2.6, (0, 0, -4.2), bevel=0.05)
box('xray_tube', xr, (5, 16, 5), (0, -12, -8.5), bevel=0.3)
cyl('xray_flight', xr, 2.0, 22, (0, 0, 14), bevel=0.05)          # evacuated flight tube
box('xray_detector', xr, (12, 12, 4), (0, 0, 27), bevel=0.4)
plane('xray_screen', xr, 9, 9, (0, 0, 24.95), rot=(rad(180), 0, 0))
box('xray_mount', xr, (6, 6, 24), (0, 9, 26), bevel=0.3)

con = group('console', (52, -36, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('shape.glb')))
