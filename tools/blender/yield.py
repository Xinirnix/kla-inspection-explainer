"""A fab bay for the yield and sampling story: an etch cluster tool (process step, not KLA), an
OHT rail carrying FOUPs, and a generic patterned-wafer inspector that receives the sampled lots.
Stylised; layout [assumed].

python3 tools/blender/yield.py src/yield/yield.glb
Units: 1 = 10 cm here (a bay, not a tool). Rail height RAIL_Z, load ports at y = -14.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
RAIL_Z = 34.0

floor = group('floor')
box('floor_slab', floor, (140, 70, 1), (0, 4, -0.5), bevel=0.0)
for i in range(-6, 7):
    box(f'floor_tile_{i}', floor, (0.15, 70, 0.05), (i * 10, 4, 0.03), bevel=0.0)

etch = group('etch', (-34, 6, 0))
cyl('etch_frame', etch, 9, 9, (0, 0, 4.5), verts=6, bevel=0.3)
for k in range(4):
    a = rad(45 + 90 * k)
    if k == 3:
        continue
    cyl(f'etch_ch_{k}', etch, 5, 10, (13 * math.cos(a), 13 * math.sin(a), 5), bevel=0.3)
    cyl(f'etch_lid_{k}', etch, 4.2, 1.6, (13 * math.cos(a), 13 * math.sin(a), 10.8), bevel=0.2)
box('etch_efem', etch, (20, 7, 14), (0, -14, 7), bevel=0.4)
for x in (-5, 5):
    box(f'etch_port_{x}', etch, (6, 4, 9), (x, -19.5, 4.5), bevel=0.2)

insp = group('insp', (30, 6, 0))
box('insp_body', insp, (22, 18, 18), (0, 2, 9), bevel=0.6)
box('insp_band', insp, (22.2, 18.2, 1.2), (0, 2, 14), bevel=0.2)
box('insp_window', insp, (10, 0.4, 5), (3, -7.1, 10), bevel=0.1)
box('insp_efem', insp, (20, 7, 13), (0, -11, 6.5), bevel=0.4)
for x in (-5, 5):
    box(f'insp_port_{x}', insp, (6, 4, 9), (x, -16.5, 4.5), bevel=0.2)
box('insp_lamp', insp, (3, 3, 4), (-8, 2, 20), bevel=0.3)

rail = group('rail')
box('rail_track', rail, (120, 2.2, 1.2), (0, -14, RAIL_Z), bevel=0.1)
for x in range(-55, 60, 20):
    box(f'rail_hanger_{x}', rail, (0.6, 0.6, 6), (x, -14, RAIL_Z + 3.6), bevel=0.05)

for i in range(6):
    f = group(f'foup_{i}')
    box(f'foup_{i}_shell', f, (4.4, 4.2, 3.8), (0, 0, 0), bevel=0.5)
    box(f'foup_{i}_door', f, (3.8, 0.3, 3.2), (0, -2.15, 0), bevel=0.1)
    box(f'foup_{i}_flange', f, (2.4, 2.4, 0.5), (0, 0, 2.2), bevel=0.1)
    box(f'foup_{i}_hoist', f, (3, 2, 1.4), (0, 0, 3.4), bevel=0.2)

con = group('console', (4, -34, 0), rot=(0, 0, rad(0)), scale=0.9)
box('console_pedestal', con, (4, 4, 14), (0, 0, 7), bevel=0.3)
box('console_bezel', con, (20, 1.4, 13), (0, -0.7, 20), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 18.4, 11.5, (0, -1.5, 20.15), rot=(rad(78), 0, 0))

bake_ao_and_export(out_path(os.path.abspath('yield.glb')))
