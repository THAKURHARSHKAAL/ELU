import sys; sys.path.insert(0,sys.argv[1]); from lib import *
def body(top,bot,tail=-1,shape='bubble',rough=.22):
    objs=[]
    if shape=='star':
        pts=[]
        for i in range(10):
            a=math.pi/2+i*math.pi/5; r=1.34 if i%2==0 else .86; pts.append((r*math.cos(a),r*math.sin(a)*.98))
        o=extrude(pts,.22,None or mat('x',(1,1,1)),.30,rot=(math.pi/2,0,0)); o.select_set(True); C.view_layer.objects.active=o; bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); objs.append(o); vox,it=.035,26
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48); o=C.object; o.scale=(1.18,.86,.94) if shape=='bubble' else ((1.0,.84,1.04) if shape=='tall' else (1.14,.86,.98)); objs.append(o); vox,it=.03,18
        a=Vector((.32*tail,0,-.6)); b=Vector((.66*tail,0,-1.26)); d=b-a
        bpy.ops.mesh.primitive_cone_add(radius1=.40,radius2=.05,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler(),vertices=48); objs.append(C.object)
        if shape=='cat':
            for s in(-1,1):
                a=Vector((.58*s,0,.55)); b=Vector((.86*s,0,1.28)); d=b-a; bpy.ops.mesh.primitive_cone_add(radius1=.42,radius2=.07,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler(),vertices=48); objs.append(C.object)
    bpy.ops.object.select_all(action='DESELECT')
    for x in objs: x.select_set(True)
    C.view_layer.objects.active=objs[0]
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if len(objs)>1: bpy.ops.object.join()
    o=C.object; r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=vox; r.use_smooth_shade=True; sm=o.modifiers.new('s','SMOOTH'); sm.iterations=it; sm.factor=.5; ss=o.modifiers.new('ss','SUBSURF'); ss.levels=ss.render_levels=1
    m=mat('body',(1,1,1),rough,coat=.9,sss=.12); nt=m.node_tree; tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-1; mr.inputs[2].default_value=1; cr=nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=(*hexc(bot),1); cr.color_ramp.elements[1].color=(*hexc(top),1)
    nt.links.new(tc.outputs['Object'],sp.inputs[0]); nt.links.new(sp.outputs[2],mr.inputs[0]); nt.links.new(mr.outputs[0],cr.inputs[0]); nt.links.new(cr.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
    o.data.materials.clear(); o.data.materials.append(m); return o
def face(o,z=.12,look=(.05,.02),smile='open',cheek='#ff8fb8',gap=.40,size=.205,wink=False):
    dg=C.evaluated_depsgraph_get(); ev=o.evaluated_get(dg)
    def on(x,zz): 
        h,p,n,_=ev.ray_cast(Vector((x,-4,zz)),Vector((0,1,0))); return p,n
    def disc(x,zz,r,m,sx=1,sz=1,lift=.0,deep=.22):
        p,n=on(x,zz); b=ball(p+n*lift,r,m,(sx,deep,sz),seg=40); b.rotation_euler=(-n).to_track_quat('Y','Z').to_euler(); return b
    white=mat('ew',(1,1,1),.12,coat=1); ink=mat('ink',hexc('#0c1a2b'),.12,coat=1); ck=mat('ck',hexc(cheek),.6); red=mat('mouth',hexc('#7a1030'),.5); tong=mat('tg',hexc('#ff6f8f'),.4); glow=mat('gl',(1,1,1),.3,emit=(1,1,1),es=1.2)
    for s in(-1,1):
        if wink and s==1:
            pts=[]
            for i in range(9): x=gap*s+(-.15+.30*i/8); zz=z+.09*math.sin(math.pi*i/8)-.02; p,n=on(x,zz); pts.append(tuple(p+n*.015))
            tube(pts,.034,ink)
        else:
            disc(gap*s,z,size,white,1,1.16,0,.30); disc(gap*s+look[0],z+look[1],size*.60,ink,1,1.12,.047,.22); disc(gap*s+look[0]+.045,z+look[1]+.065,size*.19,glow,1,1,.075,.2)
        disc(.70*s*(gap/.40),z-.26,.115,ck,1.3,.8,.0,.10)
    pts=[]
    for i in range(13): t=i/12*2-1; x=.21*t; zz=z-.27+.10*t*t; p,n=on(x,zz); pts.append(tuple(p+n*.012))
    if smile=='open':
        v=[];f=[]
        for i in range(17):
            t=i/16*2-1; x=.21*t; 
            for zz in (z-.20,z-.20-.21*math.sqrt(max(0,1-t*t))): p,n=on(x,zz); v.append(tuple(p+n*.012))
        for i in range(16): f.append((2*i,2*i+1,2*i+3,2*i+2))
        mesh(v,f,red,solid=.02); disc(.0,z-.35,.095,tong,1,.55,.012,.10)
    else: tube(pts,.030,ink)
def limb(a,b,c,m,r=.105): tube([a,b,c],r,m); ball(c,r*1.5,m,seg=24)
def elu():
    o=body('#7ff0d6','#1f7fe0'); face(o,.13,(.055,.02),'line'); gold=mat('g',hexc('#ffc84a'),.25,coat=1)
    ball((.98,-.25,.78),.13,gold); ball((1.16,-.25,.52),.07,gold)
def mimi():
    o=body('#ffb3d6','#e8327f',1,'cat'); face(o,.08,(-.05,.02),'line','#ff5f8a'); pk=mat('i',hexc('#ffd6e6'),.6); w=mat('w',hexc('#f6f8ff'),.25,coat=1); d=mat('d',hexc('#3a2a6b'),.3,coat=.6); mint=mat('mm',hexc('#62e6cf'),.25,coat=1)
    pts=[(1.22*math.cos(a),0,.12+1.16*math.sin(a)) for a in [math.pi*(k/12) for k in range(13)]]; tube(pts,.085,w)
    for s in(-1,1): cyl((1.19*s,0,.10),.34,.24,w,(0,math.pi/2,0),.07); cyl((1.10*s,0,.10),.30,.24,d,(0,math.pi/2,0),.09); torus((1.32*s,0,.10),.20,.03,mint,(0,math.pi/2,0),48)
    note=mat('n',hexc('#ffd24a'),.2,.2,coat=1); 
    ball((-1.35,-.5,1.02),.12,note,(1.25,1,.9),(0,.4,0)); cyl((-1.245,-.5,1.26),.028,.5,note); tube([(-1.245,-.5,1.5),(-1.12,-.5,1.44),(-1.03,-.5,1.28)],.04,note)
def sunny():
    o=body('#ffe46b','#ff9a1f',1,'star'); face(o,.06,(.0,.03),'open','#ff7f6b',.31,.175); m=mat('mm',hexc('#dfe6f2'),.25,1); d=mat('d',hexc('#28304a'),.35,coat=.6); y=mat('arm',hexc('#ffb52e'),.25,coat=.8)
    limb((.72,-.32,-.22),(1.12,-.62,-.42),(1.02,-.92,-.12),y,.10); cyl((.92,-1.0,.0),.075,.62,d,(-.1,-.55,0),.03,r2=.11); h=ball((.74,-1.03,.32),.19,m,seg=40); bump(m,40,.6,'ShaderNodeTexVoronoi'); torus((.79,-1.02,.22),.165,.03,mat('gr',hexc('#e8327f'),.3,coat=1),(-.1,-.55,0),48)
def zed():
    o=body('#c6a6ff','#5a35d6',-1,'tall'); face(o,.16,(.03,-.03),'open','#ff7fd0',.36,.19,True); d=mat('pad',hexc('#1c2340'),.3,coat=.8); arm=mat('arm',hexc('#8a63f0'),.25,coat=.8)
    limb((-.85,-.30,-.25),(-1.02,-.75,-.50),(-.58,-1.0,-.55),arm); limb((.85,-.30,-.25),(1.02,-.75,-.50),(.58,-1.0,-.55),arm)
    cube((0,-1.05,-.58),(.42,.12,.19),d,(-.35,0,0),.11); 
    for s in(-1,1): ball((.40*s,-1.06,-.68),.20,d,(1,.7,1.15),(0,.35*s,0))
    for i,(x,z,c) in enumerate(((.33,-.50,'#ff5a78'),(.22,-.58,'#62e6cf'),(.44,-.58,'#ffd24a'),(.33,-.66,'#5bc9ff'))): ball((x,-1.225+.35*(z+.58),z),.052,mat('bt%d'%i,hexc(c),.2,coat=1),(1,.7,1),seg=20)
    w=mat('w',hexc('#eef2ff'),.3); cube((-.31,-1.215,-.58),(.115,.03,.035),w,(-.35,0,0),.015); cube((-.31,-1.215,-.58),(.035,.03,.115),w,(-.35,0,0),.015)
    gold=mat('g',hexc('#ffc84a'),.15,1); v=[];f=[];N=60
    for i in range(N):
        a=2*math.pi*i/N; t=(a*5/(2*math.pi))%1; h=.12+.30*(1-abs(t-.5)*2); v+= [(.40*math.cos(a),.40*math.sin(a),0),(.46*math.cos(a),.46*math.sin(a),h)]
    for i in range(N): a=2*i; b=2*((i+1)%N); f.append((a,b,b+1,a+1))
    c=mesh(v,f,gold,True,0,.05,(.22,0,1.0)); c.rotation_euler=(0,.24,0)
ALL=dict(elu=elu,mimi=mimi,sunny=sunny,zed=zed)
P=dict(elu=(0,-1.5,0,1.12,-.10),mimi=(-2.0,.25,.34,.88,.16),sunny=(2.02,.15,.30,.86,-.18),zed=(.95,1.5,1.32,.80,-.12))
out,size,smp=sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
for n in sys.argv[5:]:
    s=reset(size,smp)
    if n in ('crew','icon'):
        import types
        for k in ('zed','mimi','sunny','elu'):
            before=set(D.objects); ALL[k](); g=group([o for o in D.objects if o not in before and o.type!='LIGHT'],k); x,y,z,sc,r=P[k]
            if n=='icon': x*= .62; z=z*1.0+(.32 if k in('mimi','sunny') else .1)
            g.location=(x,y,z); g.scale=(sc,)*3; g.rotation_euler=(0,0,r)
        studio(1.7); area((0,-7,2.5),160,4)
        if n=='crew': s.render.resolution_x=int(size*1.5); cam((0,-15,1.2),(.04,0,.38),76)
        else: cam((0,-15,1.2),(0,0,.34),96)
    else:
        ALL[n](); group([o for o in C.scene.objects]).rotation_euler=(0,0,{'elu':.12,'mimi':-.12,'sunny':-.10,'zed':.10}[n]); studio(1.05); area((0,-7,2),70,4); cam((0,-10,.8),(0,0,.02),86)
    render(f'{out}/{n}.png'); print('done',n,flush=True)
