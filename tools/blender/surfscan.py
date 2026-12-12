"""Unpatterned-wafer inspector (stylised after KLA's Surfscan description: DUV laser,
oblique and normal illumination, scattered-light collectors, spinning wafer).
The internal layout is [assumed]: KLA does not publish it.

python3 tools/blender/surfscan.py src/surfscan/surfscan.glb
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import (reset, group, box, cyl, torus, sphere, dome, wafer, plane,
                    bake_ao_and_export, out_path)

reset()
rad = math.radians

SPZ = 0.0           # spindle group origin on the stage (parts below are spindle-local)
WZ = 4.6            # wafer surface, local to the spindle
WZW = SPZ + WZ      # wafer surface in world space: where the optics focus
INC = 70            # oblique incidence angle from the normal [assumed]

# ---- base, rail, enclosure ----
base = group('base')
box('base_slab', base, (80, 56, 5), (0, 0, -2.5), bevel=0.3)
box('base_rail_l', base, (56, 1.2, 0.8), (0, -4, 0.4))
box('base_rail_r', base, (56, 1.2, 0.8), (0, 4, 0.4))
box('base_leadscrew', base, (52, 0.6, 0.6), (0, 0, 0.3))
for i, x in enumerate((-38, 38)):
    for j, y in enumerate((-26, 26)):
        cyl(f'base_foot_{i}{j}', base, 2.2, 2, (x, y, -6), bevel=0.2)

enc = group('enclosure')
box('enclosure_back', enc, (80, 1, 40), (0, 27.5, 20), bevel=0.2)
box('enclosure_side_l', enc, (1, 56, 40), (-39.5, 0, 20), bevel=0.2)
box('enclosure_side_r', enc, (1, 56, 40), (39.5, 0, 20), bevel=0.2)
box('enclosure_top', enc, (80, 56, 1), (0, 0, 40.5), bevel=0.2)
box('enclosure_ffu', enc, (40, 30, 3), (0, 4, 38.5), bevel=0.3)   # fan-filter unit

# ---- radial stage -> spindle -> wafer (hierarchy) ----
stage = group('stage')
box('stage_carriage', stage, (14, 12, 1.6), (0, 0, 1.6), bevel=0.15)
box('stage_shoe_l', stage, (12, 2, 0.8), (0, -4, 1.0))
box('stage_shoe_r', stage, (12, 2, 0.8), (0, 4, 1.0))

spindle = group('spindle', (0, 0, SPZ), parent=stage)
cyl('spindle_motor', spindle, 3.2, 1.6, (0, 0, 3.2 - SPZ), bevel=0.1)
cyl('spindle_shaft', spindle, 1.0, 0.6, (0, 0, 4.2 - SPZ))
cyl('spindle_platter', spindle, 8.0, 0.3, (0, 0, 4.4 - SPZ), bevel=0.05)
for k in range(3):   # edge grippers hold the wafer by its bevel only
    a = rad(90 + 120 * k)
    box(f'spindle_grip_{k}', spindle, (1.4, 0.9, 0.5), (15.4 * math.cos(a), 15.4 * math.sin(a), 4.55 - SPZ),
        rot=(0, 0, a), bevel=0.08)
    box(f'spindle_arm_{k}', spindle, (8.2, 0.7, 0.25), (11.3 * math.cos(a), 11.3 * math.sin(a), 4.35 - SPZ),
        rot=(0, 0, a), bevel=0.05)

wgrp = group('wafer', (0, 0, WZ - SPZ), parent=spindle)  # wafer surface at WZW
wafer('wafer_disc', wgrp, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1   # it spins under the optics

# ---- optics ----
coll = group('collector', (0, 0, WZW))
dome('collector_dome', coll, 7.0, (0, 0, 0.9), thickness=0.25, hole=1.1, cut_z=0.0)
torus('collector_rim', coll, 7.1, 0.22, (0, 0, 0.95))
for k, (az, el) in enumerate(((0, 30), (120, 30), (240, 30), (60, 62), (180, 62), (300, 62))):
    a, e = rad(az), rad(el)
    d = 7.6
    pos = (d * math.cos(e) * math.cos(a), d * math.cos(e) * math.sin(a), 0.9 + d * math.sin(e))
    # detector port points at the spot
    cyl(f'collector_port_{k}', coll, 0.9, 2.2, pos,
        rot=(0, rad(90) - e, a), bevel=0.05)

det = group('detectors', (0, 0, WZW))
for k, (az, el) in enumerate(((0, 30), (120, 30), (240, 30), (60, 62), (180, 62), (300, 62))):
    a, e = rad(az), rad(el)
    d = 10.2
    pos = (d * math.cos(e) * math.cos(a), d * math.cos(e) * math.sin(a), 0.9 + d * math.sin(e))
    cyl(f'detectors_pmt_{k}', det, 1.1, 3.0, pos, rot=(0, rad(90) - e, a), bevel=0.1)

# oblique laser: comes in from -X at INC degrees from the normal, hits the spot at the origin
obl = group('laser_oblique', (0, 0, WZW))
dirv = (-math.sin(rad(INC)), 0, math.cos(rad(INC)))       # from spot toward the laser
for name, dist, r, h in (('laser_oblique_head', 21, 1.3, 7), ('laser_oblique_lens', 14.8, 0.75, 5.5),
                         ('laser_oblique_tip', 11.9, 0.4, 1.6)):
    cyl(name, obl, r, h, (dirv[0] * dist, 0, dirv[2] * dist), rot=(0, -rad(INC), 0), bevel=0.08)
box('laser_oblique_mount', obl, (2, 3, 6.5), (dirv[0] * 22, 0, dirv[2] * 22 - 4.2), bevel=0.15)

ni = group('laser_normal', (0, 0, WZW))
cyl('laser_normal_head', ni, 1.2, 6, (0, 0, 17.5), bevel=0.08)
cyl('laser_normal_lens', ni, 0.6, 4.4, (0, 0, 12.3), bevel=0.05)
box('laser_normal_bracket', ni, (1.2, 22.5, 1.2), (0, 11.5, 19.5), bevel=0.1)

# ---- operator console (front right, angled toward the viewer) ----
con = group('console', (50, -22, -8), rot=(0, 0, math.radians(14)), scale=0.75)
box('console_pedestal', con, (3, 3, 22), (0, 0, 11), bevel=0.2)
box('console_bezel', con, (18, 1.2, 11.5), (0, -0.5, 26), rot=(rad(-12), 0, 0), bevel=0.3)
plane('console_screen', con, 16.4, 10, (0, -1.2, 26.1), rot=(rad(78), 0, 0))
box('console_keyboard', con, (14, 5, 0.6), (0, -4.5, 19.5), rot=(rad(-8), 0, 0), bevel=0.15)

bake_ao_and_export(out_path(os.path.abspath('surfscan.glb')))
