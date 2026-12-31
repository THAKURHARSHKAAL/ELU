import bpy, math, random, sys
from mathutils import Vector, Matrix, Euler
C=bpy.context; D=bpy.data
def reset(size=512, samples=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples; s.cycles.use_denoising=True; s.cycles.max_bounces=10; s.cycles.transparent_max_bounces=16; s.cycles.transmission_bounces=10
    s.cycles.caustics_refractive=False; s.cycles.caustics_reflective=False; s.cycles.sample_clamp_indirect=4
    s.render.resolution_x=s.render.resolution_y=size; s.render.film_transparent=True; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    s.view_settings.view_transform='Khronos PBR Neutral'; s.view_settings.exposure=-.15
    w=D.worlds.new('w'); s.world=w; w.use_nodes=True; nt=w.node_tree; nt.nodes.clear()
    # studio: soft gradient room so shiny things have something to mirror
    tc=nt.nodes.new('ShaderNodeTexCoord'); sep=nt.nodes.new('ShaderNodeSeparateXYZ'); r=nt.nodes.new('ShaderNodeValToRGB'); bg=nt.nodes.new('ShaderNodeBackground'); out=nt.nodes.new('ShaderNodeOutputWorld'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-1
    nt.links.new(tc.outputs['Generated'],sep.inputs[0]); nt.links.new(sep.outputs[2],mr.inputs[0]); nt.links.new(mr.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],bg.inputs[0]); nt.links.new(bg.outputs[0],out.inputs[0])
    e=r.color_ramp.elements; e[0].color=(.10,.13,.22,1); e[1].color=(.95,.97,1,1); x=e.new(.5); x.color=(.32,.40,.55,1); bg.inputs[1].default_value=.75
    return s
def cam(loc,target=(0,0,0),lens=70):
    c=D.cameras.new('c'); o=D.objects.new('c',c); C.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); c.lens=lens; C.scene.camera=o; return o
def area(loc,power,size=3,color=(1,1,1),target=(0,0,0)):
    l=D.lights.new('l','AREA'); l.energy=power; l.size=size; l.color=color; o=D.objects.new('l',l); C.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def studio(k=1): area((-4,-4,6),500*k,3,(1,.95,.88)); area((5,-2,3),220*k,4,(.8,.9,1)); area((0,5,4),420*k,3,(1,.9,1)); area((0,-6,0.5),60*k,5)
def mat(name,color,rough=.4,metal=0,trans=0,ior=1.45,coat=0,emit=None,es=1,sheen=0,sss=0,**k):
    m=D.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; I=b.inputs
    I['Base Color'].default_value=(*color,1); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal; I['Transmission Weight'].default_value=trans; I['IOR'].default_value=ior; I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.05
    I['Sheen Weight'].default_value=sheen; I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(.3,.12,.08)
    if emit: I['Emission Color'].default_value=(*emit,1); I['Emission Strength'].default_value=es
    return m
def bump(m,scale=20,strength=.3,kind='ShaderNodeTexNoise'):
    nt=m.node_tree; t=nt.nodes.new(kind); t.inputs['Scale'].default_value=scale; b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=strength; b.inputs['Distance'].default_value=.05
    nt.links.new(t.outputs[0],b.inputs['Height']); nt.links.new(b.outputs[0],nt.nodes['Principled BSDF'].inputs['Normal']); return m
def hexc(h):
    f=lambda c:(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4); return tuple(f(int(h[i:i+2],16)/255) for i in (1,3,5))
def put(o,m=None,smooth=True,bevel=0,sub=0):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=4; b.limit_method='ANGLE'
    if sub: b=o.modifiers.new('s','SUBSURF'); b.levels=b.render_levels=sub
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
    return o
def cube(loc,scale,m,rot=(0,0,0),bevel=.03,sub=0): bpy.ops.mesh.primitive_cube_add(size=2,location=loc,rotation=rot); o=C.object; o.scale=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return put(o,m,True,bevel,sub)
def ball(loc,r,m,scale=(1,1,1),rot=(0,0,0),seg=48): bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=loc,rotation=rot,segments=seg,ring_count=seg//2); o=C.object; o.scale=scale; return put(o,m)
def cyl(loc,r,h,m,rot=(0,0,0),bevel=.02,v=64,r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,location=loc,rotation=rot,vertices=v)
    else: bpy.ops.mesh.primitive_cone_add(radius1=r,radius2=r2,depth=h,location=loc,rotation=rot,vertices=v)
    return put(C.object,m,True,bevel)
def torus(loc,R,r,m,rot=(0,0,0),seg=128): bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,location=loc,rotation=rot,major_segments=seg,minor_segments=32); return put(C.object,m)
def mesh(verts,faces,m=None,smooth=True,sub=0,solid=0,loc=(0,0,0),bevel=0):
    me=D.meshes.new('m'); me.from_pydata(verts,[],faces); me.update(); o=D.objects.new('m',me); C.scene.collection.objects.link(o); o.location=loc
    if m: me.materials.append(m)
    if solid: x=o.modifiers.new('t','SOLIDIFY'); x.thickness=solid; x.offset=0
    if bevel: x=o.modifiers.new('b','BEVEL'); x.width=bevel; x.segments=3; x.limit_method='ANGLE'
    if sub: x=o.modifiers.new('s','SUBSURF'); x.levels=x.render_levels=sub
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return o
def lathe(profile,m,n=96,loc=(0,0,0),smooth=True,wave=None,sub=0):
    v=[];f=[]; k=len(profile)
    for i in range(n):
        a=2*math.pi*i/n
        for r,z in profile:
            rr=r*(wave(a,z) if wave else 1); v.append((rr*math.cos(a),rr*math.sin(a),z))
    for i in range(n):
        for j in range(k-1): a=i*k+j; b=((i+1)%n)*k+j; f.append((a,b,b+1,a+1))
    return mesh(v,f,m,smooth,sub,loc=loc)
def tube(pts,r,m,taper=None):
    c=D.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=8; s=c.splines.new('NURBS'); s.points.add(len(pts)-1); s.use_endpoint_u=True; s.order_u=4
    for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=taper[i] if taper else 1
    c.use_fill_caps=True
    o=D.objects.new('t',c); C.scene.collection.objects.link(o); c.materials.append(m); return o
def extrude(pts,depth,m,bevel=.03,loc=(0,0,0),rot=(0,0,0),holes=()):
    c=D.curves.new('c','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=depth; c.bevel_depth=bevel; c.bevel_resolution=4
    for q in (pts,*holes):
        s=c.splines.new('POLY'); s.points.add(len(q)-1); s.use_cyclic_u=True
        for i,p in enumerate(q): s.points[i].co=(*p,0,1)
    o=D.objects.new('e',c); C.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=rot; c.materials.append(m); return o
def group(objs,name='g'):
    e=D.objects.new(name,None); C.scene.collection.objects.link(e)
    for o in objs:
        if o.parent is None: o.parent=e
    return e
def render(path): C.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
