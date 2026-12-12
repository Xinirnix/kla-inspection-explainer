"""Shared helpers for the headless Blender model scripts (pip `bpy`).

Run a model script with:  python3 tools/blender/<model>.py <out.glb>
Every part is parented to an empty named G_<group>; the page animates those empties.
Only geometry and a baked ambient-occlusion map go into the GLB. Colours, metalness,
roughness and emissive glow are set in JS (src/<slug>/materials.js).
Units: 1 Blender unit = 10 mm (a 300 mm wafer is 30 units across).
"""
import math
import sys

import bpy  # must come first: it makes bmesh and mathutils importable
import bmesh
from mathutils import Vector

AO_SIZE = 256      # px per part, AO only
AO_SAMPLES = 96
AO_DISTANCE = 2.5   # contact shadows only (units); long-range AO would bake moving parts' shadows


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = AO_SAMPLES
    sc.render.bake.margin = 4
    world = bpy.data.worlds.new('W')
    sc.world = world
    world.light_settings.distance = AO_DISTANCE
    return sc


def group(name, loc=(0, 0, 0), parent=None, rot=(0, 0, 0), scale=1.0):
    """Create the G_<name> empty that JS animates."""
    e = bpy.data.objects.new(f'G_{name}', None)
    e.empty_display_size = 1
    e.location = loc
    e.rotation_euler = rot
    e.scale = (scale, scale, scale)
    bpy.context.scene.collection.objects.link(e)
    if parent is not None:
        e.parent = parent
    return e


def _finish(obj, name, grp, smooth=True, bevel=0.0):
    obj.name = name
    obj.data.name = name
    if bevel > 0:
        m = obj.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = 3
        m.limit_method = 'ANGLE'
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
        m = obj.modifiers.new('wn', 'WEIGHTED_NORMAL')
        m.keep_sharp = True
    # the location the part was created at is LOCAL to its group
    obj.parent = grp
    obj.matrix_parent_inverse.identity()
    return obj


def plane(name, grp, w, h, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (w, h, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, grp, smooth=False)


def box(name, grp, size, loc, rot=(0, 0, 0), bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, grp, smooth=False, bevel=bevel)


def cyl(name, grp, r, h, loc, rot=(0, 0, 0), verts=64, bevel=0.01, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=loc, rotation=rot)
    o = bpy.context.active_object
    return _finish(o, name, grp, smooth=True, bevel=bevel)


def torus(name, grp, R, r, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot,
                                     major_segments=64, minor_segments=12)
    return _finish(bpy.context.active_object, name, grp)


def sphere(name, grp, r, loc, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=48, ring_count=24)
    o = bpy.context.active_object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, name, grp)


def dome(name, grp, r, loc, thickness=0.15, hole=0.0, cut_z=0.0):
    """Hemispherical shell (open at the bottom), optional top hole: the collector mirror."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(0, 0, 0), segments=64, ring_count=32)
    o = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(o.data)
    kill = [v for v in bm.verts if v.co.z < cut_z - 1e-4 or (hole > 0 and math.hypot(v.co.x, v.co.y) < hole and v.co.z > 0)]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    m = o.modifiers.new('shell', 'SOLIDIFY')
    m.thickness = thickness
    m.offset = 1
    bpy.ops.object.modifier_apply(modifier='shell')
    o.location = loc
    return _finish(o, name, grp)


def wafer(name, grp, r, t, loc, notch=0.35):
    """Disc with the orientation notch cut at -Y."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=180, radius=r, depth=t, location=loc)
    o = bpy.context.active_object
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=notch, depth=t * 4, location=(loc[0], loc[1] - r, loc[2]))
    cutter = bpy.context.active_object
    m = o.modifiers.new('notch', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.object = cutter
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='notch')
    bpy.data.objects.remove(cutter, do_unlink=True)
    return _finish(o, name, grp, smooth=False)


def bake_ao_and_export(path):
    """Bake one AO map per mesh, wire it as glTF occlusion, export GLB."""
    sc = bpy.context.scene
    meshes = [o for o in sc.objects if o.type == 'MESH']
    for o in meshes:
        if o.name.endswith('_screen') or o.get('no_ao'):
            continue  # keeps its own 0..1 UVs; JS puts a live canvas texture on it
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
        bpy.ops.object.mode_set(mode='OBJECT')

        img = bpy.data.images.new(f'AO_{o.name}', AO_SIZE, AO_SIZE)
        mat = bpy.data.materials.new(f'M_{o.name}')
        mat.use_nodes = True
        nt = mat.node_tree
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        nt.nodes.active = tex
        o.data.materials.clear()
        o.data.materials.append(mat)

        sc.cycles.bake_type = 'AO'
        bpy.ops.object.bake(type='AO')
        img.pack()

        # glTF exporter reads occlusion from a "glTF Material Output" group via a Separate RGB R channel
        grp = bpy.data.node_groups.get('glTF Material Output')
        if grp is None:
            grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
            grp.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        gnode = nt.nodes.new('ShaderNodeGroup')
        gnode.node_tree = grp
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tex.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs[0], gnode.inputs['Occlusion'])
        print('baked', o.name, flush=True)

    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=False,
        export_apply=True, export_yup=True, export_materials='EXPORT',
        export_image_format='JPEG', export_jpeg_quality=80,
    )
    print('wrote', path)


def out_path(default):
    args = [a for a in sys.argv[1:] if a.endswith('.glb')]
    return args[0] if args else default
