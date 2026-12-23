"""A fab bay for the yield and sampling story: an etch cluster tool (process step, not KLA), an
OHT rail carrying FOUPs, and a generic patterned-wafer inspector that receives the sampled lots.
Stylised; layout [assumed].

python3 tools/blender/yield.py src/yield/yield.glb
Units: 1 = 10 cm here (a bay, not a tool). Rail height RAIL_Z, load ports at y = -14.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from common import reset, group, box, cyl, torus, bake_ao_and_export, out_path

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


RAIL_Z = 34.0


def seams(grp, x0, x1, n, y, z, h):
    """Door panels with handles on a front face."""
    out, w = [], (x1 - x0) / n            # flat edges: these repeat a lot and stay in the background
    for k in range(n):
        cx = x0 + w * (k + 0.5)
        out += [box('d', grp, (w - 0.35, 0.25, h), (cx, y, z), bevel=0), box('h', grp, (0.25, 0.3, 1.6), (cx + w * 0.36, y - 0.2, z), bevel=0)]
    return out


def loadport(grp, name, x, y):
    """Load port: pillar, FOUP shelf with kinematic pins, door frame."""
    join(name, [box('p', grp, (6, 4, 8.4), (x, y, 4.2), bevel=0.2), box('s', grp, (5.4, 4.6, 0.5), (x, y - 0.1, 8.75), bevel=0.1),
                box('f1', grp, (0.5, 0.6, 6), (x - 2.9, y + 1.9, 11.6), bevel=0.05), box('f2', grp, (0.5, 0.6, 6), (x + 2.9, y + 1.9, 11.6), bevel=0.05),
                box('f3', grp, (6.3, 0.6, 0.5), (x, y + 1.9, 14.6), bevel=0.05), box('g', grp, (3.6, 0.2, 2.4), (x, y - 2.05, 4.6), bevel=0.05)]
         + [cyl(f'k{k}', grp, 0.18, 0.4, (x + 1.4 * math.cos(rad(90 + 120 * k)), y + 1.2 * math.sin(rad(90 + 120 * k)), 9.1), verts=12, bevel=0) for k in range(3)])


# ---- etch cluster: transfer chamber, three process chambers, front end with two load ports ----
etch = group('etch', (-34, 6, 0))
join('etch_frame', [cyl('f', etch, 9, 5, (0, 0, 5.5), verts=6, bevel=0.3), cyl('l', etch, 7.6, 0.6, (0, 0, 8.3), verts=6, bevel=0.15), cyl('v', etch, 2.4, 0.5, (0, 0, 8.8), bevel=0.1),
                    box('b', etch, (12, 12, 3), (0, 0, 1.5), bevel=0.2)] + bolts(etch, 6.6, 18, 8.7, 0.25))
for k in range(3):
    a = rad(45 + 90 * k)
    x, y = 13 * math.cos(a), 13 * math.sin(a)
    join(f'etch_ch_{k}', [cyl('c', etch, 5, 5.4, (x, y, 6.6), bevel=0.3), cyl('f1', etch, 5.5, 0.6, (x, y, 9.2), bevel=0.1), cyl('f2', etch, 5.5, 0.5, (x, y, 4.2), bevel=0.1),
                          box('s', etch, (5, 3.6, 2.6), (x * 0.68, y * 0.68, 6.4), rot=(0, 0, a), bevel=0.2)] + bolts(etch, 5.2, 10, 9.6, 0.24, x=x, y=y))
    join(f'etch_lid_{k}', [cyl('l', etch, 4.2, 1.4, (x, y, 10.3), bevel=0.2), box('m', etch, (4.4, 3.4, 2.6), (x, y, 12.2), rot=(0, 0, a), bevel=0.2),
                           torus('c1', etch, 2.6, 0.28, (x, y, 11.6)), cyl('t', etch, 0.5, 3, (x + 1.2, y, 14.4), bevel=0.05)])
    join(f'etch_pump_{k}', [cyl('p', etch, 2, 3.6, (x, y, 2.2), bevel=0.2), box('g', etch, (4.6, 4.6, 0.6), (x, y, 0.3), bevel=0.1)])
join('etch_gas', [box('g', etch, (7, 5, 17), (0, 17, 8.5), bevel=0.3)] + [cyl(f't{k}', etch, 0.28, 13, (-2 + k, 11.5, 14.5), rot=(rad(90), 0, 0), verts=12, bevel=0) for k in range(5)])
join('etch_efem', [box('e', etch, (22, 7, 15), (0, -14, 7.5), bevel=0.35), box('t', etch, (21, 6, 1.4), (0, -14, 15.6), bevel=0.2)] + seams(etch, -10.8, -8.4, 1, -17.55, 7.5, 13) + seams(etch, 8.4, 10.8, 1, -17.55, 7.5, 13))
box('etch_window', etch, (3.4, 0.3, 4), (0, -17.6, 11.4), bevel=0.08)
for x in (-5, 5):
    loadport(etch, f'etch_port_{x}', x, -19.5)

# ---- inspector: panelled enclosure, front end, signal lamp ----
insp = group('insp', (30, 6, 0))
join('insp_body', [box('b', insp, (22, 18, 17), (0, 2, 8.8), bevel=0.5), box('p', insp, (21, 17, 0.8), (0, 2, 0.4), bevel=0.05), box('t', insp, (14, 11, 2), (2, 3, 18.2), bevel=0.3)]
     + [cyl(f'v{k}', insp, 1.5, 0.6, (-2 + 4 * k, 3, 19.4), bevel=0.1) for k in range(3)] + [box(f's{k}', insp, (0.15, 13, 14), (11.05, 2, 8.8), bevel=0) for k in range(1)])
box('insp_band', insp, (22.2, 18.2, 0.5), (0, 2, 14.6), bevel=0.1)
box('insp_window', insp, (9, 0.4, 4), (4, -7.1, 16), bevel=0.1)
join('insp_efem', [box('e', insp, (22, 7, 13), (0, -11, 6.5), bevel=0.35)] + seams(insp, -10.8, -8.4, 1, -14.55, 6.5, 11) + seams(insp, 8.4, 10.8, 1, -14.55, 6.5, 11))
for x in (-5, 5):
    loadport(insp, f'insp_port_{x}', x, -16.5)
join('insp_lamp', [cyl('a', insp, 0.9, 3.4, (-8, 2, 20.4), bevel=0.1)])
cyl('insp_pole', insp, 0.35, 2.4, (-8, 2, 18.2), bevel=0)

# ---- overhead transport ----
rail = group('rail')
join('rail_track', [box(f'r{k}', rail, (170, 0.5, 1.2), (0, -14 + s * 1.1, RAIL_Z), bevel=0) for k, s in enumerate((-1, 1))] + [box(f't{k}', rail, (0.5, 2.6, 0.4), (-80 + 10 * k, -14, RAIL_Z + 0.7), bevel=0) for k in range(17)])
join('rail_hanger', [box(f'h{k}', rail, (0.5, 0.5, 8), (-80 + 20 * k, -14, RAIL_Z + 4.6), bevel=0) for k in range(9)])

# ---- the rest of the bay: two rows of closed tools behind, light strips above ----
bay = group('bay')
row, bands = [], []
for k in range(7):
    x, h, w = -78 + 26 * k, (17, 20, 15, 21, 16, 19, 17)[k], (20, 22, 18, 22, 21, 19, 20)[k]
    row += [box('t', bay, (w, 16, h), (x, 44, h / 2), bevel=0.4), box('u', bay, (w * 0.6, 9, 2.4), (x + 1, 45, h + 1.2), bevel=0.2)] + seams(bay, x - w / 2 + 0.5, x + w / 2 - 0.5, 3, 35.9, h * 0.45, h * 0.75)
    bands.append(box('b', bay, (w * 0.7, 0.2, 0.35), (x, 35.75, h * 0.9), bevel=0))
join('bay_tools', row)
join('bay_led', bands)

for i in range(1):          # the page clones it
    f = group(f'foup_{i}')
    join(f'foup_{i}_shell', [box('s', f, (4.4, 3.9, 3.8), (0, 0.1, 0), bevel=0.45)] + [box(f'r{k}', f, (0.3, 3.2, 3.2), (s * 2.25, 0.1, 0), bevel=0.05) for k, s in enumerate((-1, 1))]
         + [box(f'q{k}', f, (0.25, 0.3, 3.2), (-1.2 + 0.8 * k, 2.1, 0), bevel=0.04) for k in range(4)])
    join(f'foup_{i}_door', [box('d', f, (3.9, 0.35, 3.4), (0, -2.0, 0), bevel=0.1), cyl('k1', f, 0.35, 0.2, (-1, -2.25, 0), rot=(rad(90), 0, 0), bevel=0), cyl('k2', f, 0.35, 0.2, (1, -2.25, 0), rot=(rad(90), 0, 0), bevel=0)])
    join(f'foup_{i}_hoist', [box('f', f, (2.4, 2.4, 0.4), (0, 0, 2.2), bevel=0.08), box('g', f, (3, 2, 0.9), (0, 0, 2.95), bevel=0.15)])

bake_ao_and_export(out_path(os.path.abspath('yield.glb')))
