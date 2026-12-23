"""Overlay metrology tool, stylised after KLA's Archer 800 (imaging overlay, tunable
wavelength) and ATL100 (scatterometry overlay, tunable laser). The two are separate KLA tools;
this scene carries both heads on one stage so the page can swap between them. Layout [assumed].

python3 tools/blender/overlay.py src/overlay/overlay.glb
Units: 1 = 10 mm. Wafer surface at WZ. Both heads look down at the origin.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from common import reset, group, box, cyl, wafer, plane, torus, bake_ao_and_export, out_path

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
box('base_granite', base, (90, 70, 8), (0, 0, -4), bevel=0.4)
for x in (-38, 38):
    box(f'base_bridge_leg_{x}', base, (8, 14, 44), (x, 22, 22), bevel=0.4)
join('base_bridge', [box('b', base, (84, 14, 8), (0, 22, 46), bevel=0.4)] + [box(f'p{k}', base, (12, 0.5, 5), (-32 + 16 * k, 14.9, 46), bevel=0.15) for k in range(5)])
for i, x in enumerate((-40, 40)):
    for j, y in enumerate((-30, 30)):
        cyl(f'base_iso_{i}{j}', base, 3, 4, (x, y, -10), bevel=0.3)
for x in (-22, 22):
    box(f'base_rail_{x}', base, (2, 64, 1), (x, 0, 0.5), bevel=0.1)

sy = group('stage_y')
box('stage_y_carriage', sy, (52, 40, 2), (0, 0, 1.8), bevel=0.2)
sx = group('stage_x', parent=sy)
box('stage_x_carriage', sx, (40, 34, 1.6), (0, 0, 3.6), bevel=0.2)
cyl('stage_x_chuck', sx, 15.5, 1.2, (0, 0, 5.0), bevel=0.1)
wg = group('wafer', (0, 0, WZ), parent=sx)
wafer('wafer_disc', wg, 15.0, 0.08, (0, 0, -0.04))['no_ao'] = 1

# ---- imaging head (Archer): broadband lamp -> tunable filter wheel -> microscope -> camera ----
im = group('imaging', (0, 0, WZ))
barrel('imaging_objective', im, 1.9, 1.4, 5.4, 0.9)
join('imaging_turret', [cyl('t', im, 4.0, 1.2, (0, 0, 6.0), bevel=0.1), cyl('t2', im, 3.2, 0.5, (0, 0, 6.8), bevel=0.08)] + bolts(im, 3.6, 12, 5.35))
join('imaging_tube', [cyl('t', im, 2.4, 14, (0, 0, 13.6), bevel=0.1)] + [cyl(f'r{k}', im, 2.75, 0.7, (0, 0, z), bevel=0.08) for k, z in enumerate((8, 15.4, 19.4))] + bolts(im, 2.75, 8, 19.8, 0.18))
box('imaging_beamsplitter', im, (5.6, 5.6, 5), (0, 0, 12), bevel=0.3)['no_ao'] = 1
join('imaging_camera', fins(im, (6.6, 6.6, 6), (0, 0, 23.5), 6))
box('imaging_carriage', im, (8, 4, 18), (0, 8.5, 16), bevel=0.3)
join('imaging_lamp', fins(im, (8, 6, 6), (-15.4, 0, 12), 9, 0))
cyl('imaging_illum', im, 1.0, 8, (-7.5, 0, 12), rot=(0, rad(90), 0), bevel=0.05)
torus('imaging_cable', im, 5.5, 0.35, (0, 3.6, 25.5), rot=(0, rad(90), 0))
wh = group('wheel', (-10.5, 0, WZ + 12), parent=im)          # tunable filter wheel (spins to pick λ)
wh.location = (-10.5, 0, 12)
cyl('wheel_disc', wh, 4.2, 0.5, (0, 0, 0), rot=(0, rad(90), 0), bevel=0.05)
for k in range(8):
    a = k * math.pi / 4
    cyl(f'wheel_filter_{k}', wh, 0.8, 0.6, (0, 2.9 * math.cos(a), 2.9 * math.sin(a)), rot=(0, rad(90), 0), verts=24, bevel=0)['no_ao'] = 1

# ---- scatterometry head (ATL): tunable laser -> objective -> pupil camera ----
sc = group('scatter', (0, 0, WZ))
barrel('scatter_objective', sc, 2.3, 1.4, 5.4, 1.2)
join('scatter_flange', [cyl('t', sc, 3.4, 0.9, (0, 0, 5.8), bevel=0.1)] + bolts(sc, 3.0, 12, 5.35))
join('scatter_tube', [cyl('t', sc, 2.6, 10, (0, 0, 11), bevel=0.1)] + [cyl(f'r{k}', sc, 2.95, 0.7, (0, 0, z), bevel=0.08) for k, z in enumerate((7, 12.4, 15.6))])
join('scatter_pupilcam', fins(sc, (6.6, 6.6, 5), (0, 0, 19), 5))
box('scatter_carriage', sc, (8, 4, 18), (0, 8.5, 16), bevel=0.3)
join('scatter_laser', fins(sc, (12, 6, 5), (-16, 0, 9), 12, 0))
box('scatter_tuner', sc, (4, 6.4, 5.4), (-8, 0, 9), bevel=0.2)
cyl('scatter_fiber', sc, 0.5, 5, (-3.5, 0, 9), rot=(0, rad(90), 0), bevel=0)

con = group('console', (52, -36, -12), rot=(0, 0, rad(18)), scale=0.85)
box('console_pedestal', con, (4, 4, 34), (0, 0, 17), bevel=0.3)
box('console_bezel', con, (26, 1.6, 17), (0, -0.8, 42), rot=(rad(-12), 0, 0), bevel=0.4)
plane('console_screen', con, 24, 15, (0, -1.75, 42.15), rot=(rad(78), 0, 0))
box('console_keyboard', con, (20, 7, 0.8), (0, -7, 32), rot=(rad(-8), 0, 0), bevel=0.2)

bake_ao_and_export(out_path(os.path.abspath('overlay.glb')))
