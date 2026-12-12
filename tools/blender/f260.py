"""Die sorting and inspection system, stylised after KLA's description of the ICOS F260:
diced wafer-level packages / bare die picked from a tape frame, inspected on all six sides
(visible-light cameras for top and bottom, short-wave IR for the four sidewalls, optional
laser-groove-crack module) and placed on tape or into trays. Layout is [assumed].

python3 tools/blender/f260.py src/f260/f260.glb
Units: 1 = 10 mm. Flow runs along +X. Worktop at z = 0.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, plane, bake_ao_and_export, out_path

reset()
rad = math.radians

HOLD_Z = 8.0        # height at which the picker presents a die to the stations
GANTRY_Z = 20.0
X_FRAME, X_TOP, X_BOT, X_SWIR, X_LGC, X_REJ, X_OUT = -38, -38, -4, 12, 26, 37, 48

cab = group('cabinet')
box('cabinet_body', cab, (130, 70, 60), (-2, 0, -30.6), bevel=0.6)
box('cabinet_top', cab, (132, 72, 1.2), (-2, 0, -0.6), bevel=0.3)
box('cabinet_kick', cab, (126, 66, 6), (-2, 0, -63), bevel=0.3)
for x in (-60, 56):
    box(f'cabinet_post_{x}', cab, (3, 3, 30), (x, 26, 15), bevel=0.3)
box('cabinet_lightbar', cab, (114, 3, 2), (-2, 26, 31), bevel=0.3)
for k in range(3):
    cyl(f'cabinet_tower_{k}', cab, 1.0, 1.6, (62, 30, 34 + k * 1.7), bevel=0.05)
cyl('cabinet_tower_pole', cab, 0.4, 5, (62, 30, 31))

# ---- wafer table: tape frame on an XY table, ejector below the pick point ----
tbl = group('table', (X_FRAME, 0, 0))
box('table_base', tbl, (46, 46, 1.6), (0, 0, 0.8), bevel=0.3)
fr = group('frame', (0, 0, 2.2), parent=tbl)        # moves XY to bring the next die under the picker
torus('frame_ring', fr, 19.5, 0.6, (0, 0, 0))
cyl('frame_tape', fr, 19.2, 0.05, (0, 0, -0.05), verts=96, bevel=0)['no_ao'] = 1
cyl('table_ejector', tbl, 0.8, 1.2, (0, 0, 1.9), bevel=0.05)

# ---- top-side camera over the pick point (visible light) ----
ct = group('cam_top', (X_TOP, 0, 0))
box('cam_top_arm', ct, (2, 2, 14), (0, -12, 7), bevel=0.2)
box('cam_top_bracket', ct, (2, 12, 1.6), (0, -6, 14.4), bevel=0.15)
cyl('cam_top_body', ct, 1.4, 4.0, (0, 0, 14.0), bevel=0.08)
cyl('cam_top_lens', ct, 0.9, 1.8, (0, 0, 11.2), bevel=0.05)
torus('cam_top_ring', ct, 2.2, 0.3, (0, 0, 9.8))

# ---- gantry + picker ----
gan = group('gantry')
box('gantry_beam', gan, (110, 4, 3), (2, 10, GANTRY_Z + 4), bevel=0.3)
box('gantry_rail', gan, (108, 0.8, 0.8), (2, 7.6, GANTRY_Z + 4.6), bevel=0.05)
for x in (-52, 56):
    box(f'gantry_leg_{x}', gan, (4, 4, GANTRY_Z + 5), (x, 10, (GANTRY_Z + 5) / 2), bevel=0.3)
pick = group('pick', (X_FRAME, 0, 0))
box('pick_carriage', pick, (8, 6, 7), (0, 5.5, GANTRY_Z + 3), bevel=0.4)
box('pick_head', pick, (6, 3, 5), (0, 1.5, GANTRY_Z), bevel=0.3)
noz = group('nozzle', (0, 0, 0), parent=pick)
cyl('nozzle_motor', noz, 0.7, 2.4, (0, 0, GANTRY_Z - 2.0), bevel=0.05)
cyl('nozzle_shaft', noz, 0.22, 8, (0, 0, GANTRY_Z - 6.5), bevel=0.02)
cyl('nozzle_cup', noz, 0.45, 0.5, (0, 0, GANTRY_Z - 10.7), r2=0.3, bevel=0.02)

# ---- bottom-side camera (visible light, looks up) ----
cb = group('cam_bot', (X_BOT, 0, 0))
box('cam_bot_base', cb, (8, 8, 1.2), (0, 0, 0.6), bevel=0.2)
cyl('cam_bot_body', cb, 1.3, 3.5, (0, 0, 2.9), bevel=0.08)
cyl('cam_bot_lens', cb, 0.8, 1.6, (0, 0, 5.3), bevel=0.05)
torus('cam_bot_ring', cb, 2.0, 0.3, (0, 0, 6.6))

# ---- SWIR sidewall station: four IR cameras look at the four sidewalls, IR light through the die ----
sw = group('swir', (X_SWIR, 0, 0))
box('swir_base', sw, (12, 12, 1.2), (0, 0, 0.6), bevel=0.2)
for k in range(4):
    a = rad(90 * k)
    d = 4.2
    px, py = d * math.cos(a), d * math.sin(a)
    cyl(f'swir_cam_{k}', sw, 0.8, 2.6, (px, py, HOLD_Z), rot=(0, rad(90), a), bevel=0.05)
    cyl(f'swir_lens_{k}', sw, 0.55, 1.0, (px * 0.66, py * 0.66, HOLD_Z), rot=(0, rad(90), a), bevel=0.03)
    box(f'swir_post_{k}', sw, (0.6, 0.6, HOLD_Z - 1.2), (px, py, (HOLD_Z - 1.2) / 2 + 1.2), bevel=0.05)
box('swir_lamp', sw, (2.4, 2.4, 1.2), (0, 0, 4.2), bevel=0.15)    # IR source below the die

# ---- laser-groove-crack module: oblique SWIR view of the die edge ----
lg = group('lgc', (X_LGC, 0, 0))
box('lgc_base', lg, (8, 8, 1.2), (0, 0, 0.6), bevel=0.2)
for sx in (-1, 1):
    ang = rad(40) * sx
    d = 4.6
    px, pz = -math.sin(ang) * d, HOLD_Z - math.cos(ang) * d
    cyl(f'lgc_cam_{sx}', lg, 0.9, 2.8, (px, 0, pz), rot=(0, ang, 0), bevel=0.05)
    box(f'lgc_arm_{sx}', lg, (0.6, 0.6, pz), (px, 0, pz / 2), bevel=0.05)

# ---- reject bin ----
rej = group('reject', (X_REJ, 0, 0))
for k in range(2):
    box(f'reject_bin_{k}', rej, (5, 4, 1.6), (0, (k - 0.5) * 4.6, 0.8), bevel=0.15)

# ---- tape output ----
tape = group('tape', (X_OUT, 0, 0))
box('tape_track', tape, (4, 52, 0.8), (0, -4, 0.4), bevel=0.1)
box('tape_sealer', tape, (4, 4, 4), (0, -12, 2.8), bevel=0.25)
reel = group('reel', (X_OUT, -34, 17))
cyl('reel_disc', reel, 16.5, 2.0, (0, 0, 0), rot=(0, rad(90), 0), bevel=0.1)
cyl('reel_hub', reel, 4, 2.6, (0, 0, 0), rot=(0, rad(90), 0), bevel=0.1)
for k in range(6):
    a = rad(60 * k)
    box(f'reel_window_{k}', reel, (2.2, 5, 1), (0, 9 * math.cos(a), 9 * math.sin(a)), rot=(a, 0, 0), bevel=0.2)
box('tape_stand', tape, (2, 3, 17), (0, -34, 8.5), bevel=0.2)

# ---- tray output (alternative) ----
tout = group('tray_out', (X_OUT, 0, 0))
for k in range(2):
    box(f'tray_out_{k}', tout, (13.6, 32.3, 0.76), (0, 0, 0.4 + k * 0.78), bevel=0.08)

# ---- operator console ----
con = group('console', (-70, -40, -60), rot=(0, 0, rad(-25)))
box('console_pedestal', con, (4, 4, 80), (0, 0, 40), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 92), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 92.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 82), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('f260.glb')))
