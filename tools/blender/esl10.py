"""E-beam patterned-wafer inspector, stylised after KLA's eSL10 description: electron column
(gun, condenser and objective lenses), detectors above the wafer, wafer on an XY stage inside a
vacuum chamber, load lock. Chamber and column are drawn cut open at the front.
Internal layout [assumed].

python3 tools/blender/esl10.py src/esl10/esl10.glb
Units: 1 = 10 mm. Wafer surface at WZ. The beam lands at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, wafer, bake_ao_and_export, out_path
from bbp import join, lathe, tube, bolts, front, chain, console, rad

WZ = 8.0
TOP = 21.0          # height of the chamber lid's underside
CUT = 165

reset()
# ---- frame + vacuum chamber, open at the front ----
base = group('base')
join('base_frame', [box('f0', base, (82, 64, 9), (0, 0, -4.6), bevel=0.4), box('f1', base, (84, 66, 1), (0, 0, -9.4), bevel=0.15)])
join('base_panel', [box('p', base, (18, 0.3, 6), (-29 + 19.4 * k, -32.1, -4.6), bevel=0.1) for k in range(4)])
join('base_vents', [box('v', base, (10, 0.3, 0.3), (-29 + 19.4 * k, -32.3, -6.2 + 0.7 * j), bevel=0) for k in (0, 3) for j in range(5)])
for i, x in enumerate((-34, 34)):
    for j, y in enumerate((-26, 26)):
        lathe(f'base_iso_{i}{j}', base, [(0, -14.5), (3.6, -14.5), (3.6, -13.7), (2.8, -13.5), (2.8, -11.6), (3.2, -11.4), (3.2, -9.8), (0, -9.8)], (x, y, 0), segs=40)
ch = group('chamber')
box('chamber_floor', ch, (54, 54, 2), (0, 0, 1), bevel=0.2)
join('chamber_back', [box('b0', ch, (54, 2.5, TOP), (0, 25.8, TOP / 2), bevel=0.2)] + [box('b1', ch, (1.6, 0.8, TOP - 4), (x, 24.2, TOP / 2), bevel=0.1) for x in (-16, 0, 16)])
join('chamber_left', [box('l0', ch, (2.5, 54, 5), (-25.8, 0, 2.5), bevel=0.2), box('l1', ch, (2.5, 54, 5), (-25.8, 0, TOP - 2.5), bevel=0.2),
                      box('l2', ch, (2.5, 16, TOP), (-25.8, 19, TOP / 2), bevel=0.2), box('l3', ch, (2.5, 6, TOP), (-25.8, -23.9, TOP / 2), bevel=0.2)])['no_ao'] = 1   # overlapping boxes bake black
box('chamber_right', ch, (2.5, 24, TOP), (25.8, 15, TOP / 2), bevel=0.2)
# lid: the back part whole, a ring flange carries the column
join('chamber_lid', [box('d0', ch, (54, 25, 2.4), (0, 14.6, TOP + 1.2), bevel=0.25), box('d1', ch, (54, 1.2, 1.2), (0, 26, TOP + 2.8), bevel=0.1)])
lathe('chamber_flange', ch, [(4.4, TOP), (9.5, TOP), (9.5, TOP + 2.4), (8.8, TOP + 3.2), (4.4, TOP + 3.2)], opening=CUT, segs=96)
bolts('chamber_boltring', ch, 8.2, 20, TOP + 3.35, r=0.3, h=0.35, skip=front(86))
join('chamber_seal', [box('s0', ch, (54, 0.35, 0.35), (0, -26.4, 2.1), bevel=0.05)])
for k in range(2):  # turbo pumps on the back of the lid
    lathe(f'chamber_pump_{k}', ch, [(0, 0), (3.6, 0), (3.6, 0.9), (2.9, 0.9), (2.9, 2.6), (3.2, 2.8), (3.2, 3.2), (2.9, 3.4), (2.9, 6.6), (3.2, 6.8), (3.2, 7.4), (2.2, 8.2), (0, 8.2)], (-17 + 34 * k, 16, TOP + 2.4), segs=48)

# ---- stage + wafer ----
join('chamber_rail', [box('r', ch, (1.8, 46, 0.7), (x, 0, 2.3), bevel=0.08) for x in (-17, 17)])
sy = group('stage_y')
join('stage_y_carriage', [box('y0', sy, (44, 36, 1.2), (0, 0, 3.7), bevel=0.2)] + [box('y1', sy, (4, 7, 0.9), (x, y, 2.9), bevel=0.1) for x in (-17, 17) for y in (-12, 12)])
join('stage_rail', [box('y2', sy, (42, 1.2, 0.5), (0, y, 4.5), bevel=0.06) for y in (-12, 12)])
chain('stage_cable', sy, (-20, 16.6, 4.7), (20, 16.6, 4.7), 26, (1.2, 2, 0.8))
sx = group('stage_x', parent=sy)
join('stage_x_carriage', [box('x0', sx, (36, 32, 1.0), (0, 0, 5.4), bevel=0.2)])
join('stage_mirror', [box('m0', sx, (32, 0.9, 1.4), (0, 15.4, 6.6), bevel=0.04), box('m1', sx, (0.9, 29, 1.4), (-17.5, 0, 6.6), bevel=0.04)])
lathe('stage_x_chuck', sx, [(0, 5.9), (16.4, 5.9), (16.4, 6.5), (15.7, 6.8), (15.7, 7.4), (15.4, 7.6), (14.6, 7.6), (14.6, 7.9), (0, 7.9)], segs=120)
wg = group('wafer', (0, 0, WZ), parent=sx)
wafer('wafer_disc', wg, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1

# ---- electron column: iron pole pieces and copper coils in section ----
col = group('column', (0, 0, WZ))
z = TOP - WZ
# objective lens hanging from the lid: conical iron yoke with the coil inside
lathe('column_objective', col, [(0.7, 2.6), (1.5, 2.6), (6.0, 9.2), (6.0, z), (5.2, z), (5.2, 9.5), (1.7, 4.3), (1.35, 5.0), (1.35, z), (0.7, z)], opening=CUT, segs=96)
lathe('coil_objective', col, [(1.7, 7.0), (3.0, 7.0), (4.9, 9.8), (4.9, 11.8), (1.7, 11.8)], opening=CUT - 8, segs=96)
lathe('column_liner', col, tube(1.0, 0.75, z, z + 25), opening=CUT, segs=48)
lathe('column_tube', col, tube(4.0, 3.6, z + 3.2, z + 25, [(z + 3.6, 0.4, 0.8), (z + 13.7, 0.35, 0.5), (z + 24.6, 0.4, 0.8)]), opening=CUT)
for k, zz in enumerate((z + 7.6, z + 19.4)):   # condenser lenses
    lathe(f'column_lens_{k}', col, [(1.1, zz - 0.5), (1.6, zz - 0.5), (1.6, zz - 2.4), (3.5, zz - 2.4), (3.5, zz + 2.4), (1.6, zz + 2.4), (1.6, zz + 0.5), (1.1, zz + 0.5), (1.1, zz + 3.0), (5.6, zz + 3.0), (5.6, zz - 3.0), (1.1, zz - 3.0)][::-1], opening=CUT, segs=96)
    lathe(f'coil_lens_{k}', col, [(1.7, zz - 2.1), (5.0, zz - 2.1), (5.0, zz + 2.1), (1.7, zz + 2.1)], opening=CUT - 8, segs=96)
lathe('column_aperture', col, [(0.28, z + 13.5), (3.6, z + 13.5), (3.6, z + 13.9), (0.28, z + 13.9)], opening=CUT, segs=64)
g = z + 25
lathe('column_gun', col, [(4.0, g), (5.6, g), (5.6, g + 0.9), (5.0, g + 1.1), (5.0, g + 9), (5.6, g + 9.2), (5.6, g + 10), (0, g + 10), (0, g + 9.3), (4.5, g + 9.3), (4.5, g + 0.8), (1.0, g + 0.8), (1.0, g)], opening=CUT)
bolts('column_boltring_gun', col, 5.3, 16, g + 10.1, r=0.18, skip=lambda a: False)
bolts('column_boltring_gunlow', col, 5.3, 16, g + 1.0, r=0.18, skip=front(84))
lathe('gun_insulator', col, [(0, g + 6.2), (1.0, g + 6.2), (1.0, g + 6.6), (1.7, g + 6.8), (1.7, g + 7.1), (1.2, g + 7.3), (1.2, g + 7.6), (2.1, g + 7.8), (2.1, g + 8.1), (1.5, g + 8.3), (1.5, g + 9.3), (0, g + 9.3)], segs=40)
lathe('gun_tip', col, [(0, g + 4.2), (0.5, g + 5.6), (0.5, g + 6.2), (0, g + 6.2)], segs=24)
lathe('column_anode', col, [(0.4, g + 2.6), (3.0, g + 1.9), (3.0, g + 2.3), (0.4, g + 3.0)], opening=CUT, segs=48)
lathe('gun_hv', col, [(0, 0), (1.4, 0), (1.4, 0.8), (1.0, 1.0), (1.3, 1.5), (1.0, 2.0), (1.3, 2.5), (1.0, 3.0), (0.7, 3.4), (0.7, 6), (0, 6)], (0, 0, g + 10), segs=32)
join('chamber_ionpump', [cyl('i0', col, 2.4, 6, (0, 8.6, z + 12), bevel=0.2), cyl('i1', col, 1.0, 5, (0, 5.4, z + 12), rot=(rad(90), 0, 0), bevel=0.05)])
det = group('detectors', (0, 0, WZ + 2.0))
for k in range(4):   # back half-ring of detector segments, open at the front like the lens
    a = 22 + 45.4 * k
    objs = [box('d', det, (0.16, 0.5, 0.22), (1.45 * math.cos(rad(a + q)), 1.45 * math.sin(rad(a + q)), 0), rot=(0, 0, rad(a + q)), bevel=0.02) for q in range(-18, 19, 4)]
    objs += [box('d', det, (1.1, 0.5, 0.16), (2.1 * math.cos(rad(a + q)), 2.1 * math.sin(rad(a + q)), 0.05), rot=(0, 0, rad(a + q)), bevel=0.02) for q in range(-18, 19, 6)]
    join(f'detectors_seg_{k}', objs)

# ---- load lock on the left ----
ll = group('loadlock', (-36, -6, 0))
join('loadlock_body', [box('b0', ll, (17, 24, 3), (0, 0, 2), bevel=0.3), box('b1', ll, (17, 24, 3), (0, 0, 17), bevel=0.3), box('b2', ll, (17, 3, 13), (0, 10.4, 9.5), bevel=0.2),
                       box('b3', ll, (17, 1.6, 4), (0, -11, 4.5), bevel=0.2)])
box('loadlock_window', ll, (15, 0.3, 9), (0, -11, 11), bevel=0.05)['no_ao'] = 1
join('loadlock_door', [box('d0', ll, (1, 17, 12), (-8.9, 0, 9.5), bevel=0.2), box('d1', ll, (0.6, 1, 5), (-9.6, -6, 9.5), bevel=0.15)])
join('loadlock_fork', [box('k0', ll, (14, 1.2, 0.3), (1, y, 7.6), bevel=0.06) for y in (-3, 3)] + [box('k1', ll, (2, 7.2, 0.5), (-5.5, 0, 7.5), bevel=0.08), cyl('k2', ll, 1.4, 5, (-5.5, 0, 5), bevel=0.1)])

console(loc=(54, -36, -14))
bake_ao_and_export(out_path(os.path.abspath('esl10.glb')))
