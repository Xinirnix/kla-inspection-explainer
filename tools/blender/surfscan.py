"""Unpatterned-wafer inspector (stylised after KLA's Surfscan description: DUV laser,
oblique and normal illumination, scattered-light collectors, spinning wafer).
The internal layout is [assumed]: KLA does not publish it.

python3 tools/blender/surfscan.py src/surfscan/surfscan.glb
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, wafer, bake_ao_and_export, out_path
from bbp import join, lathe, tube, bolts, front, chain, console

reset()
rad = math.radians

SPZ = 0.0           # spindle group origin on the stage (parts below are spindle-local)
WZ = 4.6            # wafer surface, local to the spindle
WZW = SPZ + WZ      # wafer surface in world space: where the optics focus
INC = 70            # oblique incidence angle from the normal [assumed]

CUT = 184           # the collector is drawn cut open at the front, so the spot shows
PORTS = ((35, 30), (90, 30), (145, 30), (30, 62), (90, 62), (150, 62))   # detector azimuth, elevation (deg)

# ---- base, rail, enclosure ----
base = group('base')
box('base_slab', base, (80, 56, 5), (0, 0, -2.5), bevel=0.3)
join('base_frame', [box('f0', base, (82, 58, 1.2), (0, 0, -5.6), bevel=0.15)])
for y in (-4, 4):
    join(f'base_rail_{y}', [box('r0', base, (56, 1.8, 0.35), (0, y, 0.18), bevel=0.04), box('r1', base, (56, 1.0, 0.55), (0, y, 0.55), bevel=0.08)]
         + [cyl('b', base, 0.16, 0.16, (x, y + s * 0.7, 0.42), verts=10, bevel=0) for x in range(-26, 27, 4) for s in (-1, 1)])
join('base_motor', [box('m0', base, (52, 2.6, 0.3), (0, 0, 0.15), bevel=0.05)] + [box('m', base, (1.3, 2.2, 0.35), (-24.5 + 1.75 * k, 0, 0.4), bevel=0.03) for k in range(29)])
for i, x in enumerate((-36, 36)):
    for j, y in enumerate((-24, 24)):
        lathe(f'base_foot_{i}{j}', base, [(0, -10), (2.8, -10), (2.8, -9.3), (2.1, -9.1), (2.1, -7.6), (2.5, -7.4), (2.5, -6), (0, -6)], (x, y, 0), segs=36)
# optics tower at the back carries laser, collector and detectors
join('base_tower', [box('t0', base, (22, 5, 27), (0, 22, 13.5), bevel=0.4), box('t1', base, (24, 7, 1.4), (0, 22, 0.7), bevel=0.2), box('t2', base, (18, 0.3, 9), (0, 19.4, 8), bevel=0.1), box('t3', base, (18, 0.3, 9), (0, 19.4, 19), bevel=0.1)])
chain('base_cable', base, (-14, 24, 1), (-14, 24, 26), 20, (3, 1.6, 1.0))

enc = group('enclosure')
box('enclosure_back', enc, (80, 1, 40), (0, 27.5, 20), bevel=0.2)
box('enclosure_side_l', enc, (1, 56, 40), (-39.5, 0, 20), bevel=0.2)
box('enclosure_side_r', enc, (1, 56, 40), (39.5, 0, 20), bevel=0.2)

# ---- radial stage -> spindle -> wafer (hierarchy) ----
stage = group('stage')
join('stage_carriage', [box('c0', stage, (14, 12, 1.0), (0, 0, 1.9), bevel=0.15)] + [box('c1', stage, (3.4, 2.4, 0.8), (x, y, 1.1), bevel=0.1) for x in (-5, 5) for y in (-4, 4)]
     + [box('c2', stage, (0.4, 9, 0.7), (x, 0, 2.6), bevel=0.05) for x in (-6, 6)])
chain('stage_cable', stage, (-6.5, 7, 1.4), (6.5, 7, 1.4), 11, (1.05, 1.8, 0.8))

spindle = group('spindle', (0, 0, SPZ), parent=stage)
lathe('spindle_motor', spindle, [(0, 2.4), (4.2, 2.4), (4.2, 2.9), (3.6, 3.0), (3.6, 3.5), (3.3, 3.7), (1.2, 3.8), (1.2, 4.0), (0, 4.0)], segs=72)
lathe('spindle_platter', spindle, [(0, 3.95), (3.4, 3.95), (3.4, 4.2), (2.6, 4.35), (0, 4.35)], segs=72)
for k in range(3):   # edge grippers hold the wafer by its bevel only
    a = rad(90 + 120 * k)
    ca, sa = math.cos(a), math.sin(a)
    join(f'spindle_grip_{k}', [box('g0', spindle, (0.9, 1.3, 0.9), (15.55 * ca, 15.55 * sa, 4.45), rot=(0, 0, a), bevel=0.1), box('g1', spindle, (0.7, 1.0, 0.16), (15.2 * ca, 15.2 * sa, 4.76), rot=(0, 0, a), bevel=0.05)])
    join(f'spindle_arm_{k}', [box('a0', spindle, (12.6, 0.9, 0.26), (9.2 * ca, 9.2 * sa, 4.12), rot=(0, 0, a), bevel=0.05), box('a1', spindle, (3.4, 1.7, 0.2), (4.2 * ca, 4.2 * sa, 4.12), rot=(0, 0, a), bevel=0.05)])

wgrp = group('wafer', (0, 0, WZ - SPZ), parent=spindle)  # wafer surface at WZW
wafer('wafer_disc', wgrp, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1   # it spins under the optics

# ---- optics ----
coll = group('collector', (0, 0, WZW))
r0, th = 7.0, 0.28
n = 26
t0, t1 = rad(0), rad(80)                     # elevation of the shell: rim to the top opening
inner = [(r0 * math.cos(t0 + (t1 - t0) * i / n), 0.9 + r0 * math.sin(t0 + (t1 - t0) * i / n)) for i in range(n + 1)]
outer = [((r0 + th) * math.cos(t0 + (t1 - t0) * i / n), 0.9 + (r0 + th) * math.sin(t0 + (t1 - t0) * i / n)) for i in range(n, -1, -1)]
lathe('collector_dome', coll, inner + outer, opening=CUT, segs=128, smooth_deg=30)
lathe('collector_rim', coll, [(7.0, 0.6), (7.9, 0.6), (7.9, 1.0), (7.0, 1.0)], opening=CUT, segs=128)
bolts('collector_bolts', coll, 7.6, 24, 1.05, r=0.12, h=0.14, skip=front(94))
det = group('detectors', (0, 0, WZW))
for k, (az, el) in enumerate(PORTS):
    a, e = rad(az), rad(el)
    rot = (0, rad(90) - e, a)
    at = lambda q: (q * math.cos(e) * math.cos(a), q * math.cos(e) * math.sin(a), 0.9 + q * math.sin(e))
    lathe(f'collector_port_{k}', coll, tube(1.0, 0.72, -0.6, 1.5, [(0.0, 0.18, 0.4), (1.2, 0.2, 0.3)]), at(7.4), rot=rot, segs=40)
    lathe(f'detectors_pmt_{k}', det, [(0, -1.7), (0.72, -1.7), (0.72, -1.5), (1.15, -1.5), (1.15, -0.9), (1.3, -0.9), (1.3, -0.5), (1.15, -0.5), (1.15, 1.2), (1.3, 1.2), (1.3, 1.6), (0.9, 1.8), (0.4, 1.8), (0.4, 2.6), (0, 2.6)], at(10.6), rot=rot, segs=40)
    lathe(f'lit_ring_{k}', det, tube(1.2, 1.0, -0.2, 0.2), at(10.6), rot=rot, segs=40)['no_ao'] = 1
join('collector_mount', [box('m0', coll, (3, 9, 1.2), (0, 14.6, 1.6), bevel=0.15), box('m1', coll, (16, 1.2, 1.0), (0, 10.4, 1.6), bevel=0.15), box('m2', coll, (1.2, 6, 1.0), (-7.6, 7.6, 1.2), bevel=0.12), box('m3', coll, (1.2, 6, 1.0), (7.6, 7.6, 1.2), bevel=0.12)])

# oblique laser: comes in from -X at INC degrees from the normal, hits the spot at the origin
obl = group('laser_oblique', (0, 0, WZW))
dirv = (-math.sin(rad(INC)), 0, math.cos(rad(INC)))       # from spot toward the laser
prof = [(0, 11.1), (0.3, 11.1), (0.42, 11.9), (0.42, 12.6), (0.62, 12.6), (0.62, 13.2), (0.9, 13.4), (0.9, 14.4), (1.05, 14.4), (1.05, 14.8), (0.9, 14.8), (0.9, 15.2), (1.05, 15.2), (1.05, 15.6), (0.9, 15.6), (0.9, 17.2), (1.3, 17.4), (1.3, 18), (0, 18)]
lathe('laser_oblique_lens', obl, prof, rot=(0, -rad(INC), 0), segs=48)
local = lambda q, up=0: (dirv[0] * q + up * math.cos(rad(INC)), 0, dirv[2] * q + up * math.sin(rad(INC)))
join('laser_oblique_head', [box('h0', obl, (3.2, 3.2, 8), local(22), rot=(0, -rad(INC), 0), bevel=0.25)] + [box('h', obl, (3.7, 3.7, 0.3), local(19.5 + 0.8 * k), rot=(0, -rad(INC), 0), bevel=0.04) for k in range(7)])
join('laser_oblique_mount', [box('m0', obl, (2.4, 2.4, 9.5), (dirv[0] * 22, 1.5, dirv[2] * 22 - 6.2), bevel=0.15), box('m1', obl, (6, 5, 0.9), (dirv[0] * 22, 1.5, -4.1), bevel=0.12)])

ni = group('laser_normal', (0, 0, WZW))
lathe('laser_normal_lens', ni, [(0, 10.1), (0.3, 10.1), (0.42, 10.8), (0.42, 11.4), (0.75, 11.6), (0.75, 13), (0.9, 13), (0.9, 13.4), (0.75, 13.4), (0.75, 14.2), (1.15, 14.4), (1.15, 15), (0, 15)], segs=48)
join('laser_normal_head', [box('n0', ni, (3, 3, 6), (0, 0, 18), bevel=0.25)] + [box('n', ni, (3.5, 3.5, 0.3), (0, 0, 16 + 0.8 * k), bevel=0.04) for k in range(5)])
join('laser_normal_bracket', [box('k0', ni, (2, 20, 1.6), (0, 11.4, 20), bevel=0.15), box('k1', ni, (6, 4, 4), (0, 21, 19), bevel=0.2)])

console(loc=(52, -30, -10))
bake_ao_and_export(out_path(os.path.abspath('surfscan.glb')))
