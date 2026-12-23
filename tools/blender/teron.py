"""Reticle (photomask) inspector, stylised after KLA's Teron descriptions: a 6-inch reticle on
an XY stage under high-NA imaging optics, with a transmitted-light path from below for optical
reticles and reflected light for EUV reticles; a reticle pod at the load port. Layout [assumed].

python3 tools/blender/teron.py src/teron/teron.glb
Units: 1 = 10 mm. Reticle top surface at RZ. The objective looks down at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from common import reset, group, box, cyl, plane, bake_ao_and_export, out_path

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


RZ = 8.0

base = group('base')
box('base_granite', base, (70, 60, 8), (0, 0, -4), bevel=0.4)
for x in (-30, 30):
    box(f'base_bridge_leg_{x}', base, (6, 12, 40), (x, 18, 20), bevel=0.4)
join('base_bridge', [box('b', base, (66, 12, 6), (0, 18, 41), bevel=0.4)] + [box(f'p{k}', base, (11, 0.4, 3.6), (-24 + 16 * k, 11.9, 41), bevel=0.12) for k in range(4)])
for i, x in enumerate((-32, 32)):
    for j, y in enumerate((-26, 26)):
        cyl(f'base_iso_{i}{j}', base, 2.6, 4, (x, y, -10), bevel=0.3)
box('base_lamp', base, (8, 8, 4), (0, 0, 2.2), bevel=0.3)          # transmitted light from below
cyl('base_condenser', base, 1.6, 2.4, (0, 0, 5.2), bevel=0.05)

sy = group('stage_y')
for x in (-12, 12):
    join(f'stage_y_rail_{x}', [box('r', sy, (3, 34, 1.6), (x, 0, 4.6), bevel=0.15), box('g', sy, (0.8, 34, 0.4), (x, 0, 5.5), bevel=0.05)] + [cyl(f's{k}', sy, 0.3, 0.2, (x + 1.05, -15 + 5 * k, 5.45), verts=6, bevel=0) for k in range(7)])
sx = group('stage_x', parent=sy)
box('stage_x_frame_a', sx, (22, 3, 1.2), (0, 9.2, 6.4), bevel=0.1)   # open frame: light passes through
box('stage_x_frame_b', sx, (22, 3, 1.2), (0, -9.2, 6.4), bevel=0.1)
box('stage_x_frame_c', sx, (3, 21.4, 1.2), (9.2, 0, 6.4), bevel=0.1)
box('stage_x_frame_d', sx, (3, 21.4, 1.2), (-9.2, 0, 6.4), bevel=0.1)
for k, (x, y) in enumerate(((-7.4, -7.4), (7.4, -7.4), (-7.4, 7.4), (7.4, 7.4))):
    cyl(f'stage_x_pin_{k}', sx, 0.4, 0.6, (x, y, 7.3), bevel=0.02)

head = group('head', (0, 0, RZ))
barrel('head_objective', head, 2.0, 1.0, 5.0, 1.0)
join('head_turret', [cyl('t', head, 4.0, 1.2, (0, 0, 5.6), bevel=0.1), cyl('t2', head, 3.2, 0.5, (0, 0, 6.4), bevel=0.08)] + bolts(head, 3.6, 12, 4.95))
join('head_tube', [cyl('t', head, 2.6, 12, (0, 0, 12.2), bevel=0.1)] + [cyl(f'r{k}', head, 2.95, 0.7, (0, 0, z), bevel=0.08) for k, z in enumerate((8.4, 15.6))])
join('head_sensor', fins(head, (7.4, 7.4, 6), (0, 0, 21), 6))
join('head_reflect', fins(head, (8, 5, 5), (-7, 0, 12), 8, 0))        # reflected-light illuminator
box('head_carriage', head, (8, 4, 16), (0, 8, 16), bevel=0.3)

pod = group('pod', (-24, -16, 0))
join('pod_port', [box('p', pod, (20, 20, 5), (0, 0, 2.5), bevel=0.5), box('s', pod, (17, 0.4, 2.4), (0, -10.1, 2.6), bevel=0.1)])
join('pod_plate', [box('p', pod, (18, 18, 1), (0, 0, 5.5), bevel=0.25)] + [box(f'r{k}', pod, (17.2, 0.5, 0.5), (0, s * 8.4, 6.2), bevel=0.05) for k, s in enumerate((-1, 1))]
     + [cyl(f'l{k}', pod, 0.45, 0.5, (x, y, 6.1), bevel=0.05) for k, (x, y) in enumerate(((-8.3, -6), (8.3, -6), (-8.3, 6), (8.3, 6)))])
for k, (x, y) in enumerate(((-7, -7), (7, -7), (-7, 7), (7, 7))):
    cyl(f'pod_pin_{k}', pod, 0.5, 1.1, (x, y, 6.5), bevel=0.05)
# lid, held open above the mask: a clear shell with ribs, frame and handle
lid = group('podlid', (-24, -16, 0))
box('podlid_shell', lid, (18, 18, 4), (0, 0, 21), bevel=0.8)
join('podlid_frame', [box(f'a{k}', lid, (18.4, 0.7, 0.7), (0, s * 9, 19), bevel=0.1) for k, s in enumerate((-1, 1))] + [box(f'b{k}', lid, (0.7, 18.4, 0.7), (s * 9, 0, 19), bevel=0.1) for k, s in enumerate((-1, 1))]
     + [box(f'c{k}', lid, (0.5, 14, 0.4), (-6 + 6 * k, 0, 23.1), bevel=0.05) for k in range(3)] + [box('h1', lid, (6, 1.4, 0.8), (0, 0, 25), bevel=0.2), box('h2', lid, (0.8, 1.2, 1.8), (-2.4, 0, 24), bevel=0.1), box('h3', lid, (0.8, 1.2, 1.8), (2.4, 0, 24), bevel=0.1)])

con = group('console', (38, -30, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('teron.glb')))
