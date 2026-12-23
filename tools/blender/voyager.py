"""Laser-scanning patterned-wafer inspector, stylised after KLA's Voyager 1035 / Puma 9980
description: oblique laser illumination, dark-field collection optics with a Fourier-plane
filter, high-QE sensor, wafer on an XY stage. Internal layout [assumed]. The collection column
is drawn cut open towards the front, with a gap at the Fourier plane so the mask shows.

python3 tools/blender/voyager.py src/voyager/voyager.glb
Units: 1 = 10 mm. Wafer surface at WZ. The laser spot sits at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, bake_ao_and_export, out_path
from bbp import join, lathe, tube, lens, bolts, front, platform, console, WZ, rad

INC = 70          # laser incidence from vertical (oblique)
LD = 24           # distance of the laser head from the spot
CUT = 165

reset()
platform()

# ---- oblique laser head (from -X) and beam dump for the specular reflection (+X) ----
s, c = math.sin(rad(INC)), math.cos(rad(INC))
laser = group('laser', (-LD * s, 0, WZ + LD * c), rot=(0, rad(90 - INC), 0))
join('laser_head', [box('h0', laser, (11, 5, 5), (-6.5, 0, 0), bevel=0.4), box('h1', laser, (0.9, 5.6, 5.6), (-1.4, 0, 0), bevel=0.15), box('h2', laser, (0.7, 5.6, 5.6), (-11.6, 0, 0), bevel=0.15)])
join('laser_fins', [box('f', laser, (0.3, 4.6, 0.9), (-10.4 + 0.8 * k, 0, 2.8), bevel=0.03) for k in range(10)])
lathe('laser_expander', laser, [(0, -1), (1.7, -1), (1.7, 0.2), (1.25, 0.4), (1.25, 1.4), (1.45, 1.4), (1.45, 1.8), (1.25, 1.8), (1.25, 2.2), (1.45, 2.2), (1.45, 2.6), (1.25, 2.6), (1.05, 3.6), (0.7, 3.6), (0.7, 3.2), (0, 3.2)],
      rot=(0, rad(90), 0), segs=48)
join('laser_mount', [box('m0', laser, (3, 3, 7), (-6.5, 4, 4.5), bevel=0.2), box('m1', laser, (6, 1, 6), (-6.5, 2.9, 1), bevel=0.15)])
dump = group('dump', (LD * 0.7 * s, 0, WZ + LD * 0.7 * c), rot=(0, rad(-(90 - INC)), 0))
join('dump_body', [box('d0', dump, (4.4, 3.6, 3.6), (2.6, 0, 0), bevel=0.3)] + [box('d', dump, (0.25, 4.4, 4.4), (1.2 + 0.7 * k, 0, 0), bevel=0.03) for k in range(5)])
lathe('dump_mouth', dump, tube(1.5, 1.0, -0.6, 0.6, [(0.3, 0.2, 0.3)]), rot=(0, rad(90), 0), segs=40)

# ---- collection column: objective, open Fourier plane, relay, sensor ----
col = group('column', (0, 0, WZ))
lathe('column_objective', col, [(1.75, 2.2), (2.0, 2.2), (3.2, 4.0), (3.2, 4.5), (3.45, 4.5), (3.45, 5.2), (3.2, 5.2), (3.2, 5.6), (3.45, 5.6), (3.45, 6.3), (3.1, 6.3), (3.1, 6.8),
                                (2.75, 6.8), (2.75, 4.2), (1.75, 2.6)], opening=CUT)
for k, (r, z, t) in enumerate(((1.7, 2.9, 0.8), (2.5, 4.3, 0.9), (2.7, 5.7, 0.7))):
    lens(f'glass_obj_{k}', col, r, z, t)
lathe('column_tube', col, tube(3.15, 2.8, 6.8, 13.2, [(7.3, 0.5, 0.7), (9.6, 0.18, 0.18), (10.2, 0.18, 0.18), (12.7, 0.5, 0.8)]), opening=CUT)
bolts('column_boltring_low', col, 3.55, 14, 7.86, r=0.13, skip=front(84))
bolts('column_boltring_mid', col, 3.6, 14, 13.26, r=0.13, skip=front(84))
lathe('column_relay', col, [(2.75, 18.6), (3.2, 18.6), (3.95, 18.6), (3.95, 19.6), (3.2, 19.6), (3.2, 21.2), (2.1, 23.2), (2.1, 24.2), (2.7, 24.2), (2.7, 25.0), (1.7, 25.0), (1.7, 23.0), (2.75, 21.0)], opening=CUT)
bolts('column_boltring_relay', col, 3.6, 14, 19.66, r=0.13, skip=front(84))
lens('glass_relay_0', col, 2.7, 19.8, 0.9)
lens('glass_relay_1', col, 1.65, 23.9, 0.5)
join('column_mount', [box('m0', col, (7, 3, 22), (0, 9.4, 19), bevel=0.3), box('m1', col, (5, 6, 1.6), (0, 6.2, 10), bevel=0.2), box('m2', col, (5, 6, 1.6), (0, 6.2, 22), bevel=0.2),
                      box('m3', col, (9, 9, 1.6), (0, 11, 29.5), bevel=0.2)])
join('column_posts', [cyl('p', col, 0.28, 5.4, (3.5 * math.cos(rad(a)), 3.5 * math.sin(rad(a)), 15.9), verts=20, bevel=0) for a in (35, 145)])
four = group('fourier', (0, 0, WZ + 15))
lathe('fourier_ring', four, [(2.95, -0.35), (3.3, -0.35), (3.3, 0.3), (2.95, 0.3)], segs=96)
join('fourier_housing', [box('h0', four, (9.6, 1.2, 1.0), (0, 3.9, 0), bevel=0.15), box('h1', four, (1.3, 5.5, 1.0), (-4.2, 1.2, 0), bevel=0.15), box('h2', four, (1.3, 5.5, 1.0), (4.2, 1.2, 0), bevel=0.15),
                         cyl('h3', four, 0.55, 3, (-6.2, 0.4, 0), rot=(0, rad(90), 0), bevel=0.06), cyl('h4', four, 0.55, 3, (6.2, 0.4, 0), rot=(0, rad(90), 0), bevel=0.06),
                         box('h5', four, (1.4, 2.6, 0.9), (0, 5.8, 0), bevel=0.1)])
cyl('fourier_mask', four, 3.0, 0.12, (0, 0, 0), verts=96, bevel=0)['no_ao'] = 1
sen = group('sensor', (0, 0, WZ))
join('sensor_body', [box('b0', sen, (7, 7, 5), (0, 0, 27.8), bevel=0.35), box('b1', sen, (5.6, 5.6, 0.8), (0, 0, 25.2), bevel=0.1)])
join('sensorfin', [box('f', sen, (0.3, 6.4, 2.2), (-3 + 0.67 * k, 0, 31.3), bevel=0.04) for k in range(10)])
join('sensorport', [cyl('c', sen, 0.42, 1.2, (4, y, 27.8), rot=(0, rad(90), 0), verts=20, bevel=0.05) for y in (-1.8, 0, 1.8)])

console()
bake_ao_and_export(out_path(os.path.abspath('voyager.glb')))
