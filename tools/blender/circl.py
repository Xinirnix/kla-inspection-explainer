"""All-surface cluster, stylised after KLA's CIRCL description: four modules (front-side
inspection, edge inspection/profile/review, backside inspection/review, optical review) around
a central wafer-handling robot, with load ports. Module roofs are left off (cutaway).
Layout and dimensions [assumed].

python3 tools/blender/circl.py src/circl/circl.glb
Units: 1 = 10 mm. Robot at the origin; modules on a ring of radius MR.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import reset, group, box, cyl, wafer, plane, bake_ao_and_export, out_path

reset()
rad = math.radians
MR = 42          # module centre distance
ST = 40          # wafer station distance from the robot
L = 20.5         # robot link length
WZ = 14          # wafer handling height

# ---- frame + hub ----
base = group('base')
cyl('base_hub', base, 24, 12, (0, 0, 6), verts=8, bevel=0.4)
box('base_floor', base, (150, 150, 2), (0, 0, -1), bevel=0.3)

# ---- robot (SCARA-like) ----
rob = group('robot', (0, 0, 12))
cyl('robot_column', rob, 5, 2, (0, 0, 1), bevel=0.2)
yaw = group('robot_yaw', (0, 0, 2), parent=rob)
cyl('robot_yaw_hub', yaw, 4, 1.6, (0, 0, 0.8), bevel=0.15)
box('robot_yaw_link', yaw, (L, 4.4, 1.6), (L / 2, 0, 0.8), bevel=0.4)
elb = group('robot_elbow', (L, 0, 1.6), parent=yaw)
cyl('robot_elbow_joint', elb, 2.4, 1.4, (0, 0, 0.7), bevel=0.15)
box('robot_elbow_link', elb, (L, 3.6, 1.2), (L / 2, 0, 0.6), bevel=0.35)
hand = group('robot_hand', (L, 0, 1.2), parent=elb)
box('robot_hand_blade', hand, (16, 5, 0.4), (6, 0, 0.2), bevel=0.1)
hw = group('robot_wafer', (6, 0, 0.5), parent=hand)
wafer('robot_wafer_disc', hw, 15.0, 0.08, (0, 0, 0))['no_ao'] = 1


def module(name, ang):
    """Open-topped module box on the ring, facing the robot; returns its group."""
    a = rad(ang)
    g = group(f'mod_{name}', (MR * math.cos(a), MR * math.sin(a), 0), rot=(0, 0, a))
    box(f'mod_{name}_floor', g, (36, 36, 10), (0, 0, 5), bevel=0.4)
    box(f'mod_{name}_wall_back', g, (1.2, 36, 22), (17.4, 0, 21), bevel=0.2)
    box(f'mod_{name}_wall_l', g, (36, 1.2, 22), (0, 17.4, 21), bevel=0.2)
    box(f'mod_{name}_wall_r', g, (36, 1.2, 22), (0, -17.4, 21), bevel=0.2)
    box(f'mod_{name}_wall_front_t', g, (1.2, 36, 10), (-17.4, 0, 27), bevel=0.2)   # slot below for the robot
    box(f'mod_{name}_badge', g, (0.3, 14, 3), (-18.1, 0, 28), bevel=0.05)
    w = group(f'mod_{name}_wafer', (ST - MR, 0, WZ), parent=g)
    wafer(f'mod_{name}_wafer_disc', w, 15.0, 0.08, (0, 0, 0))['no_ao'] = 1
    return g, w


# front-side inspection: laser/optical head on a bridge
gF, wF = module('front', 45)
box('mod_front_bridge', gF, (4, 34, 3), (-2, 0, 25), bevel=0.2)
box('mod_front_head', gF, (6, 6, 6), (-2, 0, 21), bevel=0.3)
cyl('mod_front_chuck', gF, 9, 3.6, (-2, 0, 12), bevel=0.2)
# edge: spinning chuck + three cameras looking at top bevel, apex and bottom bevel
gE, wE = module('edge', 135)
cyl('mod_edge_chuck', gE, 6, 3.6, (-2, 0, 12), bevel=0.2)
for k, (dz, tilt) in enumerate(((4, 45), (0, 0), (-4, -45))):
    h = group(f'mod_edge_cam_{k}', (-2 + 15 + 3.2, -4 + 4 * k, WZ + dz), parent=gE, rot=(0, rad(tilt), 0))
    box(f'mod_edge_cam_{k}_body', h, (4, 2.4, 2.4), (1.6, 0, 0), bevel=0.2)
    cyl(f'mod_edge_cam_{k}_lens', h, 0.8, 1, (-0.6, 0, 0), rot=(0, rad(90), 0), bevel=0.05)
# backside: wafer held by its edge, sensor bar underneath
gB, wB = module('back', 225)
for k in range(3):
    a = rad(120 * k)
    box(f'mod_back_grip_{k}', gB, (2, 2, 5), (-2 + 15.6 * math.cos(a), 15.6 * math.sin(a), WZ - 2.2), bevel=0.2)
box('mod_back_sensor', gB, (5, 30, 2), (-2, 0, 11), bevel=0.3)
# optical review: microscope objective above
gR, wR = module('review', 315)
cyl('mod_review_chuck', gR, 9, 3.6, (-2, 0, 12), bevel=0.2)
box('mod_review_arm', gR, (4, 4, 14), (10, 0, 22), bevel=0.3)
box('mod_review_head', gR, (14, 6, 5), (3, 0, 27), bevel=0.3)
cyl('mod_review_objective', gR, 1.6, 6, (-2, 0, 22), r2=0.9, bevel=0.05)

# ---- load ports (FOUPs) at the front (-Y) ----
for k, x in enumerate((-16, 16)):
    fp = group(f'foup_{k}', (x, -46, 0))
    box(f'foup_{k}_port', fp, (24, 10, 12), (0, 0, 6), bevel=0.3)
    box(f'foup_{k}_pod', fp, (20, 20, 18), (0, -2, 21), bevel=1.2)

# ---- operator console ----
con = group('console', (60, -56, -2), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('circl.glb')))
