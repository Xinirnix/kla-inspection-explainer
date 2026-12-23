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
from common import reset, group, box, cyl, torus, wafer, plane, bake_ao_and_export, out_path
import bpy
import common

common.AO_SAMPLES = 32
common.AO_SIZE = 160
reset()
rad = math.radians
MR = 42          # module centre distance
ST = 40          # wafer station distance from the robot
L = 20.5         # robot link length
WZ = 14          # wafer handling height
PZ = 5           # module floor height


def join(name, objs):
    """Merge parts into one mesh, so the page gets few draw calls and one AO map."""
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            if m.type == 'BEVEL':
                m.segments = 1                              # joined parts stay light
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


# ---- frame + hub ----
base = group('base')
cyl('base_hub', base, 24, 8.7, (0, 0, 4.35), verts=8, bevel=0.4)
cyl('base_plate', base, 9, 0.5, (0, 0, 8.8), bevel=0.1)
join('base_bolts', [cyl('b', base, 0.35, 0.3, (20.5 * math.cos(rad(22.5 + 45 * k + d)), 20.5 * math.sin(rad(22.5 + 45 * k + d)), 8.75), verts=8, bevel=0) for k in range(8) for d in (-14, 0, 14)])
box('base_floor', base, (150, 150, 2), (0, 0, -1), bevel=0.3)

# ---- robot (SCARA-like): its wafer rides exactly at WZ ----
rob = group('robot', (0, 0, 8.7))
cyl('robot_column', rob, 5, 2, (0, 0, 1), bevel=0.2)
yaw = group('robot_yaw', (0, 0, 2), parent=rob)
join('robot_yaw_link', [box('l', yaw, (L, 4.4, 1.5), (L / 2, 0, 0.8), bevel=0.4), cyl('l', yaw, 4, 1.6, (0, 0, 0.8), bevel=0.15)])
join('robot_cap_a', [cyl('c', yaw, 2.6, 0.3, (0, 0, 1.7), bevel=0.05), cyl('c', yaw, 1.2, 0.5, (0, 0, 1.8), bevel=0.05)])
elb = group('robot_elbow', (L, 0, 1.6), parent=yaw)
join('robot_elbow_link', [box('l', elb, (L, 3.6, 1.1), (L / 2, 0, 0.6), bevel=0.35), cyl('l', elb, 2.4, 1.2, (0, 0, 0.6), bevel=0.15), cyl('l', elb, 2.0, 1.2, (L, 0, 0.6), bevel=0.15)])
cyl('robot_cap_b', elb, 1.5, 0.3, (0, 0, 1.3), bevel=0.05)
hand = group('robot_hand', (L, 0, 1.2), parent=elb)
join('robot_hand_blade', [box('h', hand, (5, 5, 0.36), (-1.5, 0, 0.18), bevel=0.1), box('h', hand, (2.4, 14, 0.36), (0, 0, 0.18), bevel=0.1)]   # fork: clears the chuck
     + [box('h', hand, (14, 1.7, 0.3), (6.5, s * 6.2, 0.18), bevel=0.08) for s in (-1, 1)])
hw = group('robot_wafer', (6, 0, 0.5), parent=hand)
wafer('robot_wafer_disc', hw, 15.0, 0.08, (0, 0, 0))['no_ao'] = 1


def module(name, ang):
    """Module on the ring, facing the robot. Walls sit in their own group, so the page can open it."""
    a = rad(ang)
    m = f'mod_{name}'
    g = group(m, (MR * math.cos(a), MR * math.sin(a), 0), rot=(0, 0, a))
    join(f'{m}_floor', [box('f', g, (36, 36, PZ), (0, 0, PZ / 2), bevel=0.4)])
    join(f'{m}_trim', [box('t', g, (0.4, 10, 0.4), (18.0, -8 + 16 * k, 1.4 + 0.8 * j), bevel=0.05) for k in range(2) for j in range(4)])
    join(f'{m}_deck', [box('d', g, (33, 33, 0.4), (0, 0, PZ + 0.1), bevel=0.05)])
    join(f'{m}_bolts', [cyl('b', g, 0.3, 0.2, (-15.5 + 10.3 * i, s * 15.5, PZ + 0.4), verts=8, bevel=0) for i in range(4) for s in (-1, 1)])
    sh = group(f'{m}_shell', parent=g)
    H = 17
    for k, (sx, sy, x, y) in enumerate(((0.8, 36, 17.6, 0), (36, 0.8, 0, 17.6), (36, 0.8, 0, -17.6))):
        n = ('back', 'l', 'r')[k]
        side = group(f'{m}_side_{n}', parent=sh)
        o = [box('w', side, (sx, sy, H), (x, y, PZ + H / 2), bevel=0.15)]
        ox, oy = (0.45 if k == 0 else 0), (0.45 if k == 1 else -0.45 if k == 2 else 0)
        for j in range(3):                                     # outer cover panels with gaps
            t = -11.6 + 11.6 * j
            o.append(box('w', side, (0.4, 11, H - 2) if k == 0 else (11, 0.4, H - 2), (x + ox if k == 0 else t, y + oy if k else t, PZ + H / 2 - 0.3), bevel=0.1))
        join(f'{m}_wall_{n}', o)
        box(f'{m}_rim_{n}', side, (1.4 if k == 0 else 36.4, 36.4 if k == 0 else 1.4, 0.5), (x, y, PZ + H + 0.2), bevel=0.12)
    front = group(f'{m}_side_front', parent=sh)
    join(f'{m}_wall_front', [box('w', front, (0.8, 36, 5.5), (-17.6, 0, PZ + 2.75), bevel=0.15), box('w', front, (0.8, 36, 4.4), (-17.6, 0, PZ + H - 2.2), bevel=0.15)])   # slot for the robot
    box(f'{m}_badge', front, (0.3, 14, 2), (-18.1, 0, PZ + H - 2.1), bevel=0.05)
    w = group(f'{m}_wafer', (ST - MR, 0, WZ), parent=g)
    wafer(f'{m}_wafer_disc', w, 15.0, 0.08, (0, 0, 0))['no_ao'] = 1
    return g, w


def chuck(name, g, r=5.0):
    join(f'mod_{name}_chuck', [cyl('c', g, r, 0.8, (-2, 0, WZ - 0.45), bevel=0.1), cyl('c', g, r * 0.62, 6.6, (-2, 0, PZ + 3.6), bevel=0.1),
                               cyl('c', g, r + 1.4, 1.2, (-2, 0, PZ + 0.9), bevel=0.15), box('c', g, (26, 7, 0.7), (-1, 0, PZ + 0.6), bevel=0.1)])


def rack(name, g, x, y):
    """Electronics box with cooling ribs and cables."""
    join(f'mod_{name}_rack', [box('r', g, (6, 7, 5), (x, y, PZ + 2.8), bevel=0.2)] + [box('r', g, (6.2, 0.18, 4), (x, y - 2.8 + 0.8 * j, PZ + 3), bevel=0) for j in range(8)])
    join(f'mod_{name}_cable', [cyl('k', g, 0.22, 9, (x - 7, y - 1 + 0.8 * j, PZ + 0.6), rot=(0, rad(90), 0), verts=12, bevel=0) for j in range(3)])


# front-side inspection: optical head on a bridge
gF, wF = module('front', 339)
chuck('front', gF)
join('mod_front_bridge', [box('b', gF, (4, 33, 2.4), (1.4, 0, 23), bevel=0.2)] + [box('b', gF, (4, 1.8, 17), (1.4, s * 16, PZ + 8.6), bevel=0.15) for s in (-1, 1)]
     + [box('b', gF, (0.5, 31, 0.6), (-0.7, 0, 23 + s * 0.7), bevel=0.05) for s in (-1, 1)])
join('mod_front_head', [box('h', gF, (4.4, 5.4, 6), (-2.9, 0, 23), bevel=0.3), box('h', gF, (4.6, 5.6, 0.2), (-2.9, 0, 24.5), bevel=0), box('h', gF, (4.6, 5.6, 0.2), (-2.9, 0, 25.1), bevel=0)])
join('mod_front_lens', [cyl('l', gF, 1.7, 1.4, (-2.9, 0, 19.4), bevel=0.08), cyl('l', gF, 1.4, 1.4, (-2.9, 0, 18.2), r2=1.7, bevel=0.05), cyl('l', gF, 1.85, 0.4, (-2.9, 0, 19.2), bevel=0.04)])
rack('front', gF, 13, 11)

# edge: spinning chuck + three cameras on an arc, aimed at top bevel, apex and bottom bevel
gE, wE = module('edge', 53)
chuck('edge', gE)
ex = group('mod_edge_optics', (-2 + 15 * math.cos(rad(45)), 15 * math.sin(rad(45)), WZ), parent=gE, rot=(0, 0, rad(45)))
for k, tilt in enumerate((52, 0, -52)):
    h = group(f'mod_edge_cam_{k}', (0, 0, 0), parent=ex, rot=(0, rad(-tilt), 0))   # looks at the wafer edge from +X
    join(f'mod_edge_cam_{k}_body', [box('b', h, (2.6, 1.7, 1.7), (5.6, 0, 0), bevel=0.12)] + [box('b', h, (0.12, 1.85, 1.85), (5.0 + 0.35 * j, 0, 0), bevel=0) for j in range(5)])
    join(f'mod_edge_cam_{k}_lens', [cyl('l', h, 0.62, 1.3, (3.7, 0, 0), rot=(0, rad(90), 0), verts=28, bevel=0.04), cyl('l', h, 0.36, 0.9, (2.7, 0, 0), rot=(0, rad(90), 0), r2=0.6, verts=28, bevel=0.03),
                                    cyl('l', h, 0.7, 0.25, (3.7, 0, 0), rot=(0, rad(90), 0), verts=28, bevel=0.02)])
    cyl(f'mod_edge_glass_{k}', h, 0.33, 0.05, (2.24, 0, 0), rot=(0, rad(90), 0), verts=40, bevel=0)
arc = [box('a', ex, (0.7, 0.5, 0.9), (6.2 * math.cos(rad(t)), 1.35, 6.2 * math.sin(rad(t))), rot=(0, rad(-t), 0), bevel=0.04) for t in range(-64, 65, 8)]
join('mod_edge_arc', arc + [box('a', ex, (1.0, 0.6, 9.2), (6.8, 1.5, -4.2), bevel=0.1), box('a', ex, (3.4, 3, 0.6), (6.4, 1.2, -8.4), bevel=0.1)])
rack('edge', gE, 12, -11)

# backside: wafer held by its edge, sensor bar underneath looks up
gB, wB = module('back', 127)
for k in range(3):
    a = rad(120 * k + 60)
    c, s = math.cos(a), math.sin(a)
    join(f'mod_back_grip_{k}', [box('g', gB, (1.6, 1.6, 7.6), (-2 + 16.1 * c, 16.1 * s * 0.985, PZ + 4), rot=(0, 0, a), bevel=0.12), box('g', gB, (1.8, 0.9, 0.35), (-2 + 15.4 * c, 15.4 * s, WZ - 0.3), rot=(0, 0, a), bevel=0.05),
                                box('g', gB, (0.5, 0.9, 0.8), (-2 + 15.45 * c, 15.45 * s, WZ + 0.05), rot=(0, 0, a), bevel=0.05)])
bar = group('mod_back_bar', (-2, 0, 0), parent=gB)             # scans along X under the wafer
join('mod_back_sensor', [box('s', bar, (3.2, 31, 1.5), (0, 0, 8.4), bevel=0.15), box('s', bar, (1.6, 30.4, 0.6), (0, 0, 9.4), bevel=0.08)]
     + [box('s', bar, (3.4, 0.25, 1.6), (0, -14 + 2 * j, 8.4), bevel=0) for j in range(15)])
box('mod_back_window', bar, (0.7, 29.6, 0.1), (0, 0, 9.74), bevel=0)
join('mod_back_rail', [box('r', gB, (30, 1.0, 1.0), (-1, s * 13.4, PZ + 0.8), bevel=0.08) for s in (-1, 1)])
join('mod_back_carriage', [box('r', bar, (4.4, 2.2, 1.6), (0, s * 13.4, 7.1), bevel=0.12) for s in (-1, 1)])

# optical review: microscope head with a turret above the wafer
gR, wR = module('review', 201)
chuck('review', gR)
join('mod_review_arm', [box('a', gR, (4, 5, 21), (13, 0, PZ + 10.6), bevel=0.3), box('a', gR, (15, 4.4, 3), (6, 0, 25.6), bevel=0.3)])
join('mod_review_head', [box('h', gR, (5, 5, 5), (-2, 0, 26.6), bevel=0.3)] + [box('h', gR, (5.2, 5.2, 0.2), (-2, 0, 27.2 + 0.6 * j), bevel=0) for j in range(3)])
tu = [cyl('o', gR, 2.6, 1.0, (-2, 0, 23.4), bevel=0.1)]
for k in range(3):
    a = rad(120 * k + 180)
    x, y = -0.6 + 1.4 * math.cos(a), 1.4 * math.sin(a)
    tu += [cyl('o', gR, 0.75, 2.6, (x, y, 21.6), verts=32, bevel=0.05), cyl('o', gR, 0.4, 1.0, (x, y, 19.9), r2=0.72, verts=32, bevel=0.03)]
join('mod_review_objective', tu)
rack('review', gR, 12, 11.5)

# ---- load ports at the front (-Y): FOUPs with their wafers inside ----
for k, x in enumerate((-12.6, 12.6)):
    fp = group(f'foup_{k}', (x, -38, 0))
    join(f'foup_{k}_port', [box('p', fp, (24, 10, 9), (0, 0, 4.5), bevel=0.3), box('p', fp, (24, 1.2, 26), (0, 5, 13), bevel=0.2), box('p', fp, (20, 18, 1), (0, -4, 9.6), bevel=0.2)])
    box(f'foup_{k}_pod', fp, (20, 18, 15), (0, -5, 18), bevel=1.4)
    join(f'foup_{k}_top', [cyl('t', fp, 3.4, 0.6, (0, -5, 25.9), bevel=0.1), box('t', fp, (9, 2, 0.5), (0, -5, 26.3), bevel=0.1)])
    join(f'foup_{k}_stack', [cyl('s', fp, 8, 0.12, (0, -5, 11.8 + 1.0 * j), verts=32, bevel=0) for j in range(13)])['no_ao'] = 1

bake_ao_and_export(out_path(os.path.abspath('circl.glb')))
