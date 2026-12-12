"""Packaged-IC inspector, stylised after KLA's description of the ICOS T3/T7 series:
tray input, pick-and-place handling (up to four rows per cycle), 3D metrology + package
visual inspection (PVI), 2D inspection (SPECTRUM+), side inspection (5S), output to tape
(T7) or tray (T3) on a common platform. Layout and dimensions are [assumed].

python3 tools/blender/icos.py src/icos/icos.glb
Units: 1 = 10 mm. Flow runs along +X. Worktop at z = 0.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, torus, plane, bake_ao_and_export, out_path

reset()
rad = math.radians

PKG = 1.5          # 15 mm BGA body [assumed]
PKG_T = 0.12       # substrate + mold cap thickness
HOLD_Z = 9.0       # height at which the pick head presents a part to the up-looking cameras
GANTRY_Z = 22.0
X_TRAY, X_3D, X_2D, X_SIDE, X_OUT, X_REJ = -52, -22, 0, 18, 52, 36

# ---- cabinet + worktop ----
cab = group('cabinet')
box('cabinet_body', cab, (150, 70, 60), (0, 0, -30.6), bevel=0.6)
box('cabinet_top', cab, (152, 72, 1.2), (0, 0, -0.6), bevel=0.3)
box('cabinet_kick', cab, (146, 66, 6), (0, 0, -63), bevel=0.3)
for x in (-60, 60):
    box(f'cabinet_post_{x}', cab, (3, 3, 30), (x, 26, 15), bevel=0.3)
box('cabinet_lightbar', cab, (124, 3, 2), (0, 26, 31), bevel=0.3)
for k, c in enumerate((0, 1, 2)):   # signal tower
    cyl(f'cabinet_tower_{k}', cab, 1.0, 1.6, (68, 30, 34 + k * 1.7), bevel=0.05)
cyl('cabinet_tower_pole', cab, 0.4, 5, (68, 30, 31))

# ---- gantry (fixed beam) + pick head (moves along X) + nozzles (move in Z) ----
gan = group('gantry')
box('gantry_beam', gan, (130, 4, 3), (0, 10, GANTRY_Z + 4), bevel=0.3)
box('gantry_rail', gan, (128, 0.8, 0.8), (0, 7.6, GANTRY_Z + 4.6), bevel=0.05)
for x in (-64, 64):
    box(f'gantry_leg_{x}', gan, (4, 4, GANTRY_Z + 5), (x, 10, (GANTRY_Z + 5) / 2), bevel=0.3)

pick = group('pick', (X_TRAY, 0, 0))
box('pick_carriage', pick, (12, 6, 7), (0, 5.5, GANTRY_Z + 3), bevel=0.4)
box('pick_head', pick, (11, 3, 5), (0, 1.5, GANTRY_Z), bevel=0.3)
noz = group('nozzles', (0, 0, 0), parent=pick)
for i in range(4):   # four nozzles = four rows in one cycle ("Ultrafast Handling" option)
    x = (i - 1.5) * 2.4
    cyl(f'nozzles_shaft_{i}', noz, 0.22, 9, (x, 0, GANTRY_Z - 6.5), bevel=0.02)
    cyl(f'nozzles_cup_{i}', noz, 0.45, 0.5, (x, 0, GANTRY_Z - 11.2), r2=0.3, bevel=0.02)
    cyl(f'nozzles_motor_{i}', noz, 0.6, 2.4, (x, 0, GANTRY_Z - 2.0), bevel=0.05)

# ---- input tray stack ----
tray = group('tray_in', (X_TRAY, 0, 0))
TW, TD = 32.3, 13.6       # JEDEC tray 322.6 x 135.9 mm
for k in range(4):
    box(f'tray_in_{k}', tray, (TW, TD, 0.76), (0, 0, 0.4 + k * 0.78), bevel=0.08)
box('tray_in_elevator', tray, (TW + 2, TD + 2, 0.6), (0, 0, 0.0), bevel=0.1)
for sx in (-1, 1):
    box(f'tray_in_guide_{sx}', tray, (0.6, TD + 2, 5), (sx * (TW / 2 + 1), 0, 2.5), bevel=0.1)

# ---- 3D metrology station (looks up at the part from below) ----
s3 = group('station3d', (X_3D, 0, 0))
box('station3d_base', s3, (12, 12, 1.2), (0, 0, 0.6), bevel=0.2)
# laser line projector straight up, two cameras at +/- triangulation angle [assumed layout]
cyl('station3d_laser', s3, 0.9, 4.5, (0, 0, 3.4), bevel=0.05)
cyl('station3d_laser_lens', s3, 0.5, 0.8, (0, 0, 6.0), bevel=0.03)
for sx in (-1, 1):
    ang = rad(35) * sx
    d = 6.2
    px, pz = -math.sin(ang) * d, HOLD_Z - math.cos(ang) * d
    cyl(f'station3d_cam_{"l" if sx < 0 else "r"}', s3, 1.1, 3.4, (px, 0, pz), rot=(0, ang, 0), bevel=0.08)
    cyl(f'station3d_lens_{"l" if sx < 0 else "r"}', s3, 0.6, 1.6, (px * 0.72, 0, HOLD_Z - math.cos(ang) * d * 0.72), rot=(0, ang, 0), bevel=0.04)
    box(f'station3d_arm_{"l" if sx < 0 else "r"}', s3, (0.8, 0.8, pz), (px, 0, pz / 2), bevel=0.05)

# ---- 2D station (SPECTRUM+: colour 2D, flexible illumination) ----
s2 = group('station2d', (X_2D, 0, 0))
box('station2d_base', s2, (10, 10, 1.2), (0, 0, 0.6), bevel=0.2)
cyl('station2d_cam', s2, 1.3, 3.5, (0, 0, 2.9), bevel=0.08)
cyl('station2d_lens', s2, 0.8, 1.8, (0, 0, 5.4), bevel=0.05)
torus('station2d_ring_low', s2, 2.6, 0.35, (0, 0, 7.0))     # dark-field ring (grazing)
torus('station2d_ring_high', s2, 1.6, 0.3, (0, 0, 6.2))     # bright-field ring
cyl('station2d_post', s2, 0.35, 6, (2.6, 0, 3.6))

# ---- side inspection (5S): four 45-degree mirrors around the part + one camera ----
ss = group('station_side', (X_SIDE, 0, 0))
box('station_side_base', ss, (10, 10, 1.2), (0, 0, 0.6), bevel=0.2)
cyl('station_side_cam', ss, 1.2, 3.6, (0, 0, 2.9), bevel=0.08)
for k in range(4):
    a = rad(90 * k)
    r = 1.55
    box(f'station_side_mirror_{k}', ss, (0.12, 2.2, 1.4), (r * math.cos(a), r * math.sin(a), HOLD_Z - 0.2),
        rot=(0, rad(-45), a), bevel=0.02)
box('station_side_frame', ss, (5.2, 5.2, 0.4), (0, 0, HOLD_Z - 1.3), bevel=0.08)
cyl('station_side_post', ss, 0.35, HOLD_Z - 2, (2.4, 2.4, (HOLD_Z - 2) / 2))

# ---- reject bins ----
rej = group('reject', (X_REJ, 0, 0))
for k in range(3):
    box(f'reject_bin_{k}', rej, (5, 4, 1.6), (0, (k - 1) * 4.6, 0.8), bevel=0.15)

# ---- tape output (T7) ----
tape = group('tape', (X_OUT, 0, 0))
box('tape_track', tape, (6, 52, 0.8), (0, -4, 0.4), bevel=0.1)
box('tape_sealer', tape, (5, 4, 4), (0, -12, 2.8), bevel=0.25)
cyl('tape_reel', tape, 16.5, 2.4, (0, -34, 17), rot=(0, rad(90), 0), bevel=0.1)   # 13-inch reel
cyl('tape_reel_hub', tape, 4, 2.8, (0, -34, 17), rot=(0, rad(90), 0), bevel=0.1)
cyl('tape_cover_reel', tape, 5, 1.2, (3.2, -12, 7.5), rot=(0, rad(90), 0), bevel=0.05)
box('tape_stand', tape, (2, 3, 17), (0, -34, 8.5), bevel=0.2)

# ---- tray output (T3), same footprint: the page swaps tape <-> tray ----
tout = group('tray_out', (X_OUT, 0, 0))
for k in range(2):
    box(f'tray_out_{k}', tout, (TD, TW, 0.76), (0, 0, 0.4 + k * 0.78), bevel=0.08)
box('tray_out_elevator', tout, (TD + 2, TW + 2, 0.6), (0, 0, 0.0), bevel=0.1)

# ---- one device: substrate + mold cap. JS instances it and adds the solder balls itself ----
dev = group('device', (0, 0, 60))   # parked out of view; JS clones it
box('device_substrate', dev, (PKG, PKG, 0.04), (0, 0, 0.02), bevel=0.004)
box('device_mold', dev, (PKG - 0.06, PKG - 0.06, 0.08), (0, 0, 0.08), bevel=0.01)
cyl('device_pin1', dev, 0.04, 0.01, (-PKG / 2 + 0.15, PKG / 2 - 0.15, 0.125), verts=16, bevel=0)

# ---- operator console ----
con = group('console', (-78, -40, -60), rot=(0, 0, rad(-25)))
box('console_pedestal', con, (4, 4, 80), (0, 0, 40), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 92), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 92.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 82), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('icos.glb')))
