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
import bpy
from common import reset, group, box, cyl, torus, plane, bake_ao_and_export, out_path

reset()
rad = math.radians


def join(name, parts):
    """Merge detail parts into one mesh, so one material and one AO map cover them."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = parts[0].data.name = name
    return parts[0]


def bolts(grp, r, n, z, d=0.22, x=0, y=0):
    return [cyl(f'b{k}', grp, d, 0.25, (x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n), z), verts=6, bevel=0) for k in range(n)]


def barrel(name, grp, r, z0, z1, tip):
    """Objective: tapered nose, knurled rings and a steel lens rim."""
    h = z1 - z0
    parts = [cyl('a', grp, r, h * 0.45, (0, 0, z1 - h * 0.225), bevel=0.05),
             cyl('n', grp, tip, h * 0.55, (0, 0, z0 + h * 0.275), r2=r * 0.94, bevel=0.03)]
    parts += [cyl(f'k{k}', grp, r * 1.06, h * 0.05, (0, 0, z1 - h * (0.08 + 0.1 * k)), bevel=0.02) for k in range(4)]
    return join(name, parts)


def fins(grp, size, loc, n, axis=2):
    """A camera or laser body: a core with cooling fins around it."""
    core = [box('c', grp, [s * (0.9 if i != axis else 1) for i, s in enumerate(size)], loc, bevel=0.15)]
    for k in range(n):
        s, l = list(size), list(loc)
        l[axis] += size[axis] * ((k + 0.5) / n - 0.5) * 0.8
        s[axis] = size[axis] * 0.8 / n * 0.5
        core.append(box(f'f{k}', grp, s, l, bevel=0.04))
    return core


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
    join(f'bonder_post_{x}', [box('p', bd, (3, 3, 34), (x, 0, 17), bevel=0.2), box('f', bd, (5, 5, 1), (x, 0, 0.5), bevel=0.15), box('r', bd, (1, 0.4, 24), (x, -1.7, 18), bevel=0.05)] + bolts(bd, 2.9, 4, 1.05, 0.3, x=x))
join('bonder_beam', [box('b', bd, (44, 5, 3), (0, 0, 34), bevel=0.3)] + [box(f'p{k}', bd, (8, 0.4, 1.8), (-15 + 10 * k, -2.6, 34), bevel=0.1) for k in range(4)])
up = group('upper', (-34, 0, 0))                    # upper chuck: moves down to bond
cyl('upper_chuck', up, 16, 2, (0, 0, 26), bevel=0.2)
join('upper_rod', [cyl('r', up, 1.2, 6, (0, 0, 30), bevel=0.05), cyl('f', up, 2.6, 0.8, (0, 0, 27.4), bevel=0.1)] + bolts(up, 2.1, 8, 27.9, 0.2))
cyl('upper_pin', up, 0.5, 2.4, (0, 0, 24.6), bevel=0.02)        # centre pin that starts the bond wave

# ---- irArcher-style IR overlay head over an XY stage ----
st = group('stage', (0, 0, 0))
box('stage_carriage', st, (36, 34, 2), (0, 0, 1.8), bevel=0.2)
cyl('stage_chuck', st, 15.5, 1.2, (0, 0, 4.4), bevel=0.1)
ir = group('ir', (0, 0, WZ))
barrel('ir_objective', ir, 1.9, 2.2, 6.2, 0.9)
join('ir_tube', [cyl('t', ir, 2.4, 12, (0, 0, 12.2), bevel=0.1), cyl('t2', ir, 3.4, 0.9, (0, 0, 6.8), bevel=0.1)] + [cyl(f'r{k}', ir, 2.8, 0.7, (0, 0, z), bevel=0.08) for k, z in enumerate((9.4, 17.4))] + bolts(ir, 3.0, 12, 6.3))
join('ir_camera', fins(ir, (6.6, 6.6, 6), (0, 0, 21), 6))
box('ir_focus', ir, (3, 3, 4), (3.6, 0, 7.4), bevel=0.2)
join('ir_lamp', fins(ir, (6, 5, 5), (-6.5, 0, 14), 7, 0))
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
