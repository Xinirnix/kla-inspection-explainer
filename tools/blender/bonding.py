"""Wafer-to-wafer bonding metrology, stylised after KLA's descriptions of PWG5 with XT option
(full-wafer shape, flatness and dual-sided nanotopography of thick and bonded wafers, post-bond
void detection) and irArcher 007 (SWIR overlay through the substrate on bonded wafers, focus
system for high-bow wafers). A bonder is sketched for context. Two KLA tools and a bonder on
one base; layout [assumed].

python3 tools/blender/bonding.py src/bonding/bonding.glb
Units: 1 = 10 mm. The bonder sits at x = -34, the IR overlay head at x = 0, the PWG at x = 40.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
WZ = 6.0

base = group('base')
box('base_granite', base, (150, 70, 8), (2, 0, -4), bevel=0.4)
for i, x in enumerate((-66, 70)):
    for j, y in enumerate((-30, 30)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -10), bevel=0.3)

# ---- bonder (context): lower chuck, upper chuck on a lift ----
bd = group('bonder', (-34, 0, 0))
cyl('bonder_lowchuck', bd, 16, 2, (0, 0, WZ - 1.1), bevel=0.2)
for x in (-20, 20):
    box(f'bonder_post_{x}', bd, (3, 3, 34), (x, 0, 17), bevel=0.2)
box('bonder_beam', bd, (44, 5, 3), (0, 0, 34), bevel=0.3)
up = group('upper', (-34, 0, 0))                    # upper chuck: moves down to bond
cyl('upper_chuck', up, 16, 2, (0, 0, 26), bevel=0.2)
cyl('upper_rod', up, 1.2, 6, (0, 0, 30), bevel=0.05)
cyl('upper_pin', up, 0.5, 2.4, (0, 0, 24.6), bevel=0.02)        # centre pin that starts the bond wave

# ---- irArcher-style IR overlay head over an XY stage ----
st = group('stage', (0, 0, 0))
box('stage_carriage', st, (36, 34, 2), (0, 0, 1.8), bevel=0.2)
cyl('stage_chuck', st, 15.5, 1.2, (0, 0, 4.4), bevel=0.1)
ir = group('ir', (0, 0, WZ))
cyl('ir_objective', ir, 1.8, 4.0, (0, 0, 4.2), r2=0.9, bevel=0.05)
cyl('ir_tube', ir, 2.4, 12, (0, 0, 12.2), bevel=0.1)
box('ir_camera', ir, (7, 7, 6), (0, 0, 21), bevel=0.4)
box('ir_focus', ir, (3, 3, 4), (3.6, 0, 7.4), bevel=0.2)
box('ir_lamp', ir, (6, 5, 5), (-6.5, 0, 14), bevel=0.3)
box('ir_mount', ir, (6, 4, 30), (0, 10, 12), bevel=0.3)

# ---- PWG-style station: wafer held upright between two interferometer heads ----
pw = group('pwg', (40, 0, 0))
box('pwg_plinth', pw, (30, 20, 3), (0, 0, 1.5), bevel=0.3)
torus('pwg_holder', pw, 15.8, 0.6, (0, 0, 20), rot=(rad(90), 0, 0))
for k in range(3):
    a = rad(-90 + (k - 1) * 50)
    box(f'pwg_clip_{k}', pw, (1.4, 2.4, 1.4), (15.2 * math.cos(a), 0, 20 + 15.2 * math.sin(a)), bevel=0.1)
box('pwg_stand', pw, (2, 2, 5), (0, 0, 4), bevel=0.1)
for sgn in (-1, 1):
    cyl(f'pwg_head_{"f" if sgn < 0 else "b"}', pw, 15, 8, (0, sgn * 9, 20), rot=(rad(90), 0, 0), bevel=0.4)
    cyl(f'pwg_ref_{"f" if sgn < 0 else "b"}', pw, 15.2, 0.4, (0, sgn * 4.8, 20), rot=(rad(90), 0, 0), bevel=0.05)['no_ao'] = 1
    box(f'pwg_leg_{"f" if sgn < 0 else "b"}', pw, (6, 4, 14), (0, sgn * 9, 7), bevel=0.3)

con = group('console', (72, -36, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('bonding.glb')))
