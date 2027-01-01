# ELU's avatars: simple 3D cartoon characters. python3 avatars.py <this folder> <out> <size> <samples> [full|head] names...
import sys; sys.path.insert(0,sys.argv[1]); from lib import *
HEAD=(1.0,.92,.95)
def join(objs,m,vox=.03,it=8,sub=1):
    """Melts several shapes into one soft toy-like one."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    C.view_layer.objects.active=objs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if len(objs)>1: bpy.ops.object.join()
    o=C.object; r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=vox; r.use_smooth_shade=True; s=o.modifiers.new('s','SMOOTH'); s.iterations=it; s.factor=.5
    o.data.materials.clear(); o.data.materials.append(m); return o
def soft(name,c,rough=.45,**k): return mat(name,hexc(c),rough,coat=k.pop('coat',.25),**k)
def skin(c): return mat('skin',hexc(c),.5,coat=.15,sss=.15)
def el(p,s,rot=(0,0,0)): return ball(p,1,None,s,rot)
def head(m,extra=()): return join([el((0,0,0),HEAD),*extra],m,.035,6)
def on(o,x,z,side=-1):
    ev=o.evaluated_get(C.evaluated_depsgraph_get()); _,p,n,_=ev.ray_cast(Vector((x,4*side,z)),Vector((0,-side,0))); return p,n
def disc(o,x,z,r,m,sx=1,sz=1,lift=0,deep=.25):
    p,n=on(o,x,z); b=ball(p+n*lift,r,m,(sx,deep,sz),seg=40); b.rotation_euler=(-n).to_track_quat('Y','Z').to_euler(); return b
def line(o,pts,r,m,lift=.008): return tube([tuple(on(o,x,z)[0]+on(o,x,z)[1]*lift) for x,z in pts],r,m)
def face(o,z=-.06,gap=.37,size=.15,smile='line',cheek='#ff8a9a',brow=None,lash=False,eye='#22160f',look=0,nose=None,wink=False):
    ink=mat('ink',hexc(eye),.1,coat=1); glow=mat('gl',(1,1,1),.3,emit=(1,1,1),es=1.3); ck=mat('ck',hexc(cheek),.7)
    for s in(-1,1):
        x=gap*s+look
        if wink and s==1: line(o,[(x-.15+.30*i/8,z-.02+.10*math.sin(math.pi*i/8)) for i in range(9)],.032,ink)
        else:
            disc(o,x,z,size,ink,.86,1.22,-.01,.28); disc(o,x+.045,z+.075,size*.34,glow,1,1,.028,.2); disc(o,x-.04,z-.08,size*.17,glow,1,1,.03,.2)
        if lash and not(wink and s==1): line(o,[(x+s*.10,z+.12),(x+s*.17,z+.17),(x+s*.21,z+.23)],.022,ink)
        if brow: line(o,[(x-.13,z+.30-(.02 if s<0 else -.02)),(x,z+.35),(x+.13,z+.30+(.02 if s<0 else -.02))],.030,mat('brow',hexc(brow),.6))
        disc(o,(gap+.22)*s,z-.25,.115,ck,1.25,.75,-.012,.14)
    if nose: disc(o,0,z-.15,.06,nose,1.15,.85,.01,.6)
    y=z-.30
    if smile=='open':
        red=mat('mouth',hexc('#7a1030'),.5); tong=mat('tg',hexc('#ff6f8f'),.4); v=[];f=[]
        for i in range(21):
            t=i/20*2-1; x=.17*t
            for k in range(5): p,n=on(o,x,y+.03-.19*(k/4)*math.sqrt(max(0,1-t*t))); v.append(tuple(p+n*.012))
        for i in range(20):
            for k in range(4): a=i*5+k; f.append((a,a+1,a+6,a+5))
        mesh(v,f,red,solid=.02); disc(o,0,y-.10,.075,tong,1.1,.6,.012,.12)
    else: line(o,[(.15*t,y-.02+.06*t*t) for t in [i/6-1 for i in range(13)]],.026,ink)
def shell(line_,grow=1.085,back=-.55,thick=.10,side=-.1):
    """Hair over the head: everything except the face. line_(x) is how low the hair comes on the forehead."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128,ring_count=80); o=C.object; o.scale=[h*grow for h in HEAD]; bpy.ops.object.transform_apply(scale=True)
    import bmesh; b=bmesh.new(); b.from_mesh(o.data)
    def cut(v):
        x,y,z=v.co
        if y<-.02: return z<line_(x) if abs(x)<.93 else z<side
        return z<back
    bmesh.ops.delete(b,geom=[v for v in b.verts if cut(v)],context='VERTS'); b.to_mesh(o.data); b.free(); s=o.modifiers.new('t','SOLIDIFY'); s.thickness=thick; s.offset=0; return o
def torso(c,c2=None,leg='#3a4668',shoe='#ffffff',sk=None,arms=('down','down'),sleeve=None,skirt=None):
    """A small round body under the big head. arms: down, wave, hold, hip."""
    m=soft('cloth',c,.6,sheen=.3); hand=sk; lg=soft('leg',leg,.6); sh=soft('shoe',shoe,.35,coat=.6); sl=soft('sleeve',sleeve or c,.6)
    join([el((0,.02,-1.40),(.50,.40,.46)),el((0,.02,-1.72),(.47,.39,.32))],m,.03,6)
    cyl((0,.02,-.98),.20,.3,sk,(0,0,0),.03)
    for s in(-1,1):
        tube([(.21*s,.02,-1.8),(.22*s,.02,-2.05),(.22*s,.0,-2.25)],.185,lg); join([el((.23*s,-.09,-2.36),(.20,.30,.15))],sh,.03,4)
    if skirt: lathe([(.40,-1.55),(.50,-1.72),(.66,-2.0),(.62,-2.0),(.40,-1.7)],soft('skirt',skirt,.6,sheen=.3),96,(0,.02,0),wave=lambda a,z:1+.035*math.sin(a*10)*(1 if z<-1.8 else .2))
    P={'down':[(.44,0,-1.20),(.68,-.05,-1.42),(.74,-.16,-1.70)],'wave':[(.44,0,-1.22),(.86,-.08,-1.25),(1.06,-.22,-.86)],'hold':[(.44,-.05,-1.22),(.66,-.36,-1.45),(.30,-.62,-1.42)],'hip':[(.44,0,-1.20),(.84,-.02,-1.42),(.52,-.24,-1.68)]}
    for s,a in zip((-1,1),arms):
        q=[(x*s,y,z) for x,y,z in P[a]]; tube(q,.145,sl); ball(q[-1],.165,hand,seg=28)
        if a=='wave': ball((q[-1][0]-.14*s,q[-1][1]-.02,q[-1][2]+.06),.07,hand,seg=20)
    return m
def ears(z=-.08,x=.98,r=.17): return [el((x*s,.02,z),(.12,r*.8,r)) for s in(-1,1)]
def phones(c,pad='#2b2f4a'):
    w=soft('ph',c,.25,coat=1); d=soft('pad',pad,.4); tube([(1.19*math.cos(a),.02,1.14*math.sin(a)) for a in [math.pi*k/14 for k in range(15)]],.075,w)
    for s in(-1,1): cyl((1.15*s,.02,-.06),.30,.20,w,(0,math.pi/2,0),.07); cyl((1.05*s,.02,-.06),.28,.16,d,(0,math.pi/2,0),.06)
def glasses(o,c,z=-.06,gap=.37,r=.25):
    m=soft('gls',c,.25,coat=1)
    for s in(-1,1):
        p,n=on(o,gap*s,z); t=torus(p+n*.09,r,.032,m,(0,0,0),64); t.rotation_euler=n.to_track_quat('Z','Y').to_euler()
        tube([(s*(gap+r-.02),p.y-.02,z+.03),(s*.90,-.35,z+.06),(s*1.0,0,z+.05)],.028,m)
    p,_=on(o,0,z); tube([(-.13,p.y-.09,z+.04),(0,p.y-.11,z+.08),(.13,p.y-.09,z+.04)],.03,m)
def hood(c): torus((0,.06,-.98),.40,.13,soft('hood',c,.65,sheen=.3),(.12,0,0),64)
def cap(c,c2,back=False):
    m=soft('cap',c,.55,sheen=.2); shell(lambda x:.34,1.13,.22,.09,.26).data.materials.append(m); o=C.object; [setattr(p,'use_smooth',True) for p in o.data.polygons]; s=1 if back else -1
    b=cyl((0,1.02*s,.42),.66,.08,soft('brim',c2,.5),(.16,0,0),.035); b.scale=(1.05,.95,1); ball((0,0,1.08),.08,soft('btn',c2,.5),(1,1,.6))
def star(loc,r,m,rot=(math.pi/2,0,0),d=.04): return extrude([((r if i%2==0 else r*.48)*math.cos(math.pi/2+i*math.pi/5),(r if i%2==0 else r*.48)*math.sin(math.pi/2+i*math.pi/5)) for i in range(10)],d,m,.03,loc,rot)
def heart(loc,r,m,rot=(math.pi/2,0,0)):
    x,y,z=loc; q=[el((x+k*r*.42,y,z+r*.28),(r*.50,r*.34,r*.50)) for k in(-1,1)]+[el((x+k*r*.20*(1-t),y,z+r*(.15-.95*t)),(r*(.55-.45*t),r*(.32-.16*t),r*.25)) for t in[i/8 for i in range(9)] for k in(-1,1)]
    return join(q,m,r*.07,3)
# ---- people ----
def meera():
    s=skin('#dba075'); h=head(s,ears()); face(h,brow='#2a1a16',lash=True,smile='open'); k=soft('hair','#2b1a1d',.35,coat=.6)
    join([shell(lambda x:.50-.45*abs(x)**1.5+.10*(x>0)),el((.62,.25,.95),(.36,.34,.36)),el((-.62,.25,.95),(.36,.34,.36))],k); g=soft('g','#ffc84a',.2,metal=.8)
    for x in(-1,1): ball((1.05*x,-.06,-.34),.07,g); torus((.60*x,.24,.72),.24,.05,soft('tie','#ff5c9a',.4),(.0,.45*x,0),48)
    ball(on(h,0,.30)[0],.045,soft('bindi','#e8264f',.3)); torso('#ff6f9f',leg='#5a3bb0',shoe='#ffd24a',sk=s,arms=('down','wave')); star((0,-.43,-1.42),.15,soft('st','#ffe27a',.3),(math.pi/2-.1,0,0))
def arjun():
    s=skin('#cf9468'); h=head(s,ears()); face(h,brow='#1d1410',smile='open'); join([shell(lambda x:.30,1.05,-.5,.08),el((0,-.50,.42),(.55,.40,.16))],soft('hair','#1e1513',.4)); cap('#1fb6a6','#ffffff'); torso('#ffffff',leg='#2f6fe0',shoe='#ff7a3d',sk=s,arms=('wave','hip'),sleeve='#1fb6a6'); cube((0,-.40,-1.45),(.16,.03,.10),soft('n','#1fb6a6',.5),(-.1,0,0),.03)
def sana():
    s=skin('#e0aa80'); h=head(s); face(h,lash=True,brow='#3b2418'); m=soft('scarf','#8f6fe8',.7,sheen=.5); join([shell(lambda x:(-.74+.0*x if abs(x)>.74 else .50-.62*abs(x)**2.2) ,1.11,-1.2,.12,-1.2),*[el((.80*x,-.22-.0,-.42),(.20,.34,.44),(0,-.35*x,0)) for x in(-1,1)],el((0,-.28,-.90),(.50,.42,.20)),el((0,.10,-.98),(.56,.50,.26)),el((.20,-.30,-1.12),(.24,.16,.30),(0,.3,0))],m,.032,12)
    ball((.62,-.72,.58),.07,soft('pin','#ffd66b',.2,metal=.8)); torso('#6a4fc8',leg='#4b3a8c',shoe='#f4e9ff',sk=s,arms=('hold','hold'),skirt='#7d5fdc'); cube((0,-.66,-1.38),(.24,.05,.18),soft('book','#ffb04d',.5),(.25,0,0),.02); cube((0,-.72,-1.38),(.20,.02,.15),soft('page','#fff8ea',.7),(.25,0,0),.01)
def kabir():
    s=skin('#c0845a'); h=head(s,ears()); face(h,brow='#17110e',wink=True); k=soft('hair','#17110e',.4,coat=.5); join([shell(lambda x:.46-.20*abs(x)),*[el((.55*math.cos(a),-.28+.45*math.sin(a)*.6,.94+.10*(i%2)),(.30,.30,.24)) for i,a in enumerate([math.pi*2*j/7 for j in range(7)])]],k,.032,7)
    phones('#ffb52e'); torso('#26304f',leg='#5d6b92',shoe='#ffb52e',sk=s,arms=('down','down')); hood('#35426b'); cube((0,-.43,-1.45),(.05,.02,.13),soft('b','#ffb52e',.4),(-.1,0,0),.02); [cube((x,-.42,-1.47),(.04,.02,z),soft('b%d'%i,'#ffb52e',.4),(-.1,0,0),.02) for i,(x,z) in enumerate(((-.14,.07),(.14,.08)))]
def zoya():
    s=skin('#e5b088'); h=head(s,ears()); face(h,lash=True,brow='#4a2413'); join([shell(lambda x:(.34+.10*math.cos(x*3)) if abs(x)<.72 else -.72,1.10,-.80),*[el((.86*x,.02,-.45),(.27,.46,.48)) for x in(-1,1)]],soft('hair','#6b2f1c',.35,coat=.6)); glasses(h,'#e8327f')
    torso('#f5f1ff',leg='#2c3152',shoe='#e8327f',sk=s,arms=('hip','down'),sleeve='#e8327f'); [cube((.24*x,-.34,-1.38),(.13,.05,.40),soft('coat%d'%x,'#e8327f',.55),(-.05,.10*x,.5*x),.04) for x in(-1,1)]
def imran():
    s=skin('#d39a6f'); h=head(s,ears()); face(h,z=.0,brow='#241610',smile='line'); k=soft('hair','#2a1a13',.45); join([shell(lambda x:.50-.10*abs(x))],k)
    b=[el((.78*math.sin(a),-.76*math.cos(a)*.86,-.56-.10*math.cos(a)),(.24,.20,.25)) for a in [-1.25,-.85,-.42,0,.42,.85,1.25]]; join(b,k,.03,6); join([el((x,-.93,-.17),(.17,.06,.05),(0,.25*(-1 if x<0 else 1),0)) for x in(-.12,.12)],k,.02,3)
    cyl((0,0,.80),.80,.36,soft('topi','#f7f3e8',.6),bevel=.10,r2=.66); torso('#2f9e6e',leg='#f3ead6',shoe='#8a5a33',sk=s,arms=('down','wave')); [ball((0,-.41+.02*i,-1.22-.14*i),.035,soft('bt%d'%i,'#ffe7a8',.3)) for i in range(3)]
def claire():
    s=skin('#f6c7a8'); h=head(s,ears()); face(h,lash=True,brow='#b5752b',eye='#1c3a5c'); k=soft('hair','#f2b64a',.35,coat=.5); join([shell(lambda x:.42-.35*abs(x)**2+.12*(x<0),1.09,-.75),*[el((.96*x,.10,-.52-.30*i),(.24-.03*i,.28-.03*i,.28)) for x in(-1,1) for i in range(3)]],k)
    m=soft('beret','#e5484d',.7,sheen=.4); join([el((.10,.05,.96),(.80,.76,.26),(0,.16,0)),el((.14,.05,1.24),(.06,.06,.12))],m,.03,5); torso('#ffffff',leg='#3e5f9e',shoe='#e5484d',sk=s,arms=('hold','hold'),skirt='#e5484d'); [cube((0,-.42,-1.28-.14*i),(.36-.02*i,.03,.03),soft('s%d'%i,'#3e5f9e',.5),(-.1,0,0),.02) for i in range(2)]
    cube((0,-.68,-1.42),(.24,.10,.16),soft('cam','#2a2d3a',.35,coat=.6),bevel=.05); cyl((0,-.82,-1.42),.11,.12,soft('lens','#9fd3ff',.1,coat=1),(math.pi/2,0,0),.03); cyl((0,-.80,-1.42),.14,.10,soft('ring','#d9dde8',.25,metal=.9),(math.pi/2,0,0),.02)
def jay():
    s=skin('#a66d48'); h=head(s,ears()); face(h,brow='#120c0a',smile='open'); k=soft('hair','#1a1211',.55)
    join([shell(lambda x:.46-.12*abs(x)),*[el((.80*math.cos(a)*math.cos(e),.10+.72*math.sin(a)*math.cos(e),.52+.62*math.sin(e)),(.29,)*3) for e in(.15,.75,1.35) for a in [2*math.pi*j/9+e for j in range(9)] if not(math.sin(a)*math.cos(e)<-.55 and e<.5)]],k,.035,5)
    torus((0,-.02,.42),1.02,.075,soft('band','#ff4d7d',.6),(.10,0,0),96); torso('#ffcf3f',leg='#232a45',shoe='#ff4d7d',sk=s,arms=('wave','wave')); torus((0,-.03,-1.06),.30,.035,soft('chain','#ffd66b',.2,metal=.9),(.35,0,0),64); star((0,-.42,-1.28),.10,soft('ch','#ffd66b',.2,metal=.9),(math.pi/2-.2,0,0))
def ella():
    s=skin('#efb893'); h=head(s,ears()); face(h,lash=True,brow='#8b3a62',smile='open',eye='#2b1740'); k=soft('hair','#ff7fb5',.35,coat=.6); join([shell(lambda x:.36+.06*math.cos(x*9)-.12*abs(x),1.10,-.55),*[el((1.06*x+.10*x*i,.16,.34-.34*i),(.28-.03*i,.28,.30)) for x in(-1,1) for i in range(4)]],k)
    for x in(-1,1): torus((1.0*x,.14,.52),.17,.06,soft('tie','#62e6cf',.4),(0,1.2*x,0),40)
    torso('#9d7bff',leg='#ffffff',shoe='#ff7fb5',sk=s,arms=('hold','down'),skirt='#62e6cf'); m=soft('mic','#dfe6f2',.25,metal=.9); cyl((-.28,-.72,-1.38),.06,.44,soft('grip','#2a2d3a',.4),(-.25,.15,0),.02); ball((-.24,-.80,-1.08),.15,m,seg=32)
def malik():
    s=skin('#b67c55'); h=head(s,ears()); face(h,z=-.02,brow='#1a100c'); k=soft('hair','#2b1710',.4,coat=.4); join([shell(lambda x:.52-.30*abs(x),1.08,-.5),*[el((.95*x,.20,-.25-.30*i),(.20,.26,.24)) for x in(-1,1) for i in range(3)],el((0,.55,.85),(.34,.34,.30))],k); join([el((0,-.82,-.66),(.22,.12,.16))],k,.02,4)
    torso('#c2452d',leg='#27324f',shoe='#6b4a2f',sk=s,arms=('hold','hold')); w=soft('wood','#e79a3c',.3,coat=.9); d=soft('dk','#4a2a18',.4); g=[el((-.34,-.60,-1.62),(.34,.10,.32)),el((.02,-.60,-1.50),(.24,.10,.23))]; join(g,w,.02,4); cyl((-.16,-.70,-1.56),.11,.03,d,(math.pi/2,0,0),.01); cube((.58,-.66,-1.30),(.42,.035,.05),d,(0,-.36,0),.02); cube((1.02,-.66,-1.13),(.12,.045,.085),w,(0,-.36,0),.03)
def leo():
    s=skin('#f3bf98'); h=head(s,ears()); face(h,brow='#8a4318',wink=True,smile='open',eye='#2a1a10'); k=soft('hair','#e06a22',.35,coat=.5); q=[shell(lambda x:.40+.10*math.cos(x*8)-.10*abs(x))]
    for a,b in((-.75,.9),(-.38,1.15),(0,1.28),(.38,1.15),(.75,.9)): bpy.ops.mesh.primitive_cone_add(radius1=.30,radius2=.05,depth=.62,location=(a,-.05,b),rotation=(.25,a*.9,0),vertices=32); q.append(C.object)
    join(q,k,.03,6); torso('#4b6bff',leg='#2a2f48',shoe='#7cf06a',sk=s,arms=('hold','hold')); hood('#3550d6'); p=soft('pad','#f4f6ff',.3,coat=.8); join([el((0,-.74,-1.42),(.26,.09,.13)),*[el((.22*x,-.74,-1.50),(.12,.09,.15),(0,.4*x,0)) for x in(-1,1)]],p,.02,4); [ball((x,-.84,z),.035,soft('p%d'%i,c,.2,coat=1)) for i,(x,z,c) in enumerate(((.15,-1.38,'#ff5a78'),(.22,-1.44,'#7cf06a'),(-.18,-1.41,'#2a2d3a')))]
def nova():
    s=skin('#f0c0a0'); h=head(s); face(h,lash=True,brow='#3b2a78',eye='#22195a'); join([shell(lambda x:.44-.40*abs(x)**1.6+.10*(x>0),1.06,-.7)],soft('hair','#6a4ddb',.3,coat=.7)); w=soft('suit','#f6f8ff',.3,coat=.8); o=soft('or','#ff8a3d',.35,coat=.6)
    g=mat('glass',(.8,.93,1),.03,coat=1); nt=g.node_tree; b=nt.nodes['Principled BSDF']; lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.22; mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value=.05; mr.inputs[4].default_value=.75; nt.links.new(lw.outputs['Facing'],mr.inputs[0]); nt.links.new(mr.outputs[0],b.inputs['Alpha']); g.surface_render_method='BLENDED'; ball((0,0,.02),1.27,g,seg=96).visible_shadow=False; torus((0,.02,-.98),.66,.13,w,(0,0,0),96); torus((0,.02,-.86),.70,.05,o,(0,0,0),96)
    for x in(-1,1): cyl((1.27*x,.02,0),.22,.16,w,(0,math.pi/2,0),.06); cyl((1.36*x,.02,0),.12,.08,o,(0,math.pi/2,0),.03)
    tube([(1.34,.02,.10),(1.36,.02,.6)],.03,w); ball((1.36,.02,.68),.085,mat('red',hexc('#ff4d6d'),.2,emit=hexc('#ff4d6d'),es=1.5)); torso('#f6f8ff',leg='#f6f8ff',shoe='#ff8a3d',sk=w,arms=('down','wave')); cube((0,-.42,-1.42),(.20,.05,.14),soft('pan','#2b3357',.3),(-.1,0,0),.03); [ball((x,-.49,-1.40),.04,mat('l%d'%i,hexc(c),.2,emit=hexc(c),es=1.2)) for i,(x,c) in enumerate(((-.10,'#62e6cf'),(0,'#ffd24a'),(.10,'#ff5a9a')))]
def crown(z=.95,r=.52,c='#ffc53d',tilt=0,x=0):
    g=mat('gold',hexc(c),.16,1); v=[];f=[];N=60
    for i in range(N): a=2*math.pi*i/N; t=(a*5/(2*math.pi))%1; h=.20+.32*(1-abs(t-.5)*2); v+=[(r*math.cos(a),r*math.sin(a),0),(r*1.16*math.cos(a),r*1.16*math.sin(a),h)]
    for i in range(N): a=2*i; b=2*((i+1)%N); f.append((a,b,b+1,a+1))
    o=mesh(v,f,g,True,0,.06,(x,0,z)); o.rotation_euler=(0,tilt,0); t=torus((x,0,z+.03),r*1.01,.065,g); t.rotation_euler=(0,tilt,0)
    for i,cc in enumerate(('#ff4d7d','#4bd3ff','#7cf06a')): a=-math.pi/2+(i-1)*.62; ball((x+r*1.08*math.cos(a),r*1.08*math.sin(a),z+.13-(.0)),.075,mat('gem%d'%i,hexc(cc),.05,coat=1,emit=hexc(cc),es=.25))
def rayan():
    s=skin('#d9a277'); h=head(s,ears()); face(h,brow='#1b110d',smile='open'); join([shell(lambda x:.48+.16*x-.12*abs(x)),el((-.35,-.55,.72),(.42,.30,.24),(0,-.3,0))],soft('hair','#1b110d',.3,coat=.7)); crown(.86,.56,tilt=.0)
    torso('#1d2547',leg='#1d2547',shoe='#12172e',sk=s,arms=('hip','wave')); extrude([(-.20,.02),(0,-.34),(.20,.02)],.02,soft('sh','#ffffff',.5),.02,(0,-.40,-1.10),(math.pi/2-.05,0,0)); m=soft('bow','#ffc53d',.3,coat=.6); [join([el((.11*x,-.46,-1.13),(.12,.05,.085),(0,.3*x,0))],m,.015,3) for x in(-1,1)]; ball((0,-.49,-1.13),.05,m)
    k=soft('cape','#d6264f',.6,sheen=.4); join([el((0,.38,-1.55),(.66,.10,.72))],k,.03,6)
# ---- animals and friends ----
def paws(c): return soft('paw',c,.7,sheen=.5)
def cone(p,q,r1,r2): a,b=Vector(p),Vector(q); d=b-a; bpy.ops.mesh.primitive_cone_add(radius1=r1,radius2=r2,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler(),vertices=40); return C.object
def muzzle(h,c,z=-.34,r=(.34,.16,.24),nose='#3a2230'):
    p,_=on(h,0,z); join([el((0,p.y+.02,z),r)],soft('muz',c,.7,sheen=.4),.02,4); n=soft('nose',nose,.2,coat=1); ball((0,p.y-r[1]+.0,z+r[2]*.52),.085,n,(1.25,.7,.85)); i=mat('inkm',hexc('#2a1a20'),.3); y=p.y-r[1]-.005
    for s in(-1,1): tube([(0,y,z+.03),(.05*s,y+.0,z-.06),(.13*s,y+.03,z-.03)],.02,i)
def animal_face(h,z=.06,gap=.38,size=.15,cheek='#ff9aa8',**k):
    ink=mat('ink',hexc('#1d1320'),.1,coat=1); glow=mat('gl',(1,1,1),.3,emit=(1,1,1),es=1.3); ck=mat('ck',hexc(cheek),.7)
    for s in(-1,1): disc(h,gap*s,z,size,ink,.9,1.15,-.01,.3); disc(h,gap*s+.045,z+.07,size*.34,glow,1,1,.03,.2); disc(h,gap*s-.04,z-.07,size*.17,glow,1,1,.032,.2); disc(h,(gap+.26)*s,z-.25,.12,ck,1.2,.75,-.01,.14)
def panda():
    w=paws('#fbfbff'); b=paws('#2a2b38'); h=head(w); [join([el((.72*s,.05,.78),(.30,.20,.30))],b,.025,4) for s in(-1,1)]; [disc(h,.40*s,.03,.27,b,.85,1.1,-.01,.16).rotation_euler.rotate_axis('Y',.35*s) for s in(-1,1)]
    white=mat('ew',(1,1,1),.12,coat=1)
    ink=mat('ink',hexc('#0f0b12'),.1,coat=1); glow=mat('gl',(1,1,1),.3,emit=(1,1,1),es=1.3)
    for s in(-1,1): disc(h,.37*s,.05,.145,white,1,1.05,.035,.25); disc(h,.37*s,.05,.105,ink,1,1.05,.06,.25); disc(h,.37*s+.035,.09,.038,glow,1,1,.085,.25); disc(h,.66*s,-.24,.11,mat('ck',hexc('#ff9fb0'),.7),1.2,.75,-.01,.14)
    muzzle(h,'#ffffff',z=-.32); torso('#fbfbff',leg='#2a2b38',shoe='#2a2b38',sk=b,arms=('down','wave'),sleeve='#2a2b38'); tube([(-.15,-.55,-1.0),(.0,-.60,-.95)],.01,b); torus((0,.02,-1.04),.36,.10,soft('sc','#3fc58a',.7,sheen=.4),(.1,0,0),64); cube((.18,-.42,-1.28),(.10,.05,.20),soft('sc2','#3fc58a',.7,sheen=.4),(-.1,.2,0),.04)
def cat():
    m=paws('#ffb36b'); h=head(m,[cone((.58*s,.02,.62),(.80*s,.02,1.28),.40,.08) for s in(-1,1)]); p=paws('#ffd9e0'); [join([cone((.60*s,-.20,.70),(.76*s,-.12,1.12),.22,.04)],p,.02,3) for s in(-1,1)]; animal_face(h); muzzle(h,'#fff4e6',nose='#ff7a8f'); d=paws('#e5813a'); [line(h,[(x,.80-.1*abs(x)*3),(x,.62),(x*.9,.46)],.05,d) for x in(-.22,0,.22)]
    i=mat('wh',hexc('#fffaf2'),.4); [tube([(.34*s,-.98,-.34-.07*k),(.72*s,-1.0,-.30-.12*k),(1.02*s,-.86,-.24-.18*k)],.014,i) for s in(-1,1) for k in(0,1)]
    torso('#ff6f91',leg='#ffb36b',shoe='#fff4e6',sk=m,arms=('down','wave')); ball((0,-.46,-1.10),.10,mat('bell',hexc('#ffc53d'),.2,.9)); torus((0,.02,-1.02),.33,.06,soft('col','#5b4bd6',.4),(.1,0,0),64)
def bear():
    m=paws('#a8703f'); h=head(m,[el((.72*s,.05,.74),(.30,.20,.30)) for s in(-1,1)]); [join([el((.73*s,-.10,.76),(.17,.10,.17))],paws('#e8b98a'),.02,3) for s in(-1,1)]; animal_face(h); muzzle(h,'#f2d3ae',r=(.38,.19,.27)); torso('#3fb6f0',leg='#a8703f',shoe='#a8703f',sk=m,arms=('hold','hold'),sleeve='#a8703f'); heart((0,-.72,-1.38),.24,soft('ht','#ff4d6d',.25,coat=1),(math.pi/2,0,0))
def bunny():
    m=paws('#fdeef4'); h=head(m,[el((.38*s,.05,1.35),(.20,.13,.62),(0,.16*s,0)) for s in(-1,1)]); [join([el((.38*s,-.07,1.35),(.11,.07,.46),(0,.16*s,0))],paws('#ff9fc0'),.02,3) for s in(-1,1)]; animal_face(h); muzzle(h,'#ffffff',nose='#ff6f9a'); cube((0,-1.03,-.50),(.085,.03,.075),soft('th','#ffffff',.2,coat=1),(0,0,0),.02)
    torso('#8fe3c8',leg='#fdeef4',shoe='#fdeef4',sk=m,arms=('hold','hold'),skirt='#6fd3b4'); join([cone((0,-.70,-1.62),(.05,-.72,-1.20),.03,.13)],soft('car','#ff8a2b',.5),.015,3); [cone((.05,-.72,-1.18),(.05+.10*k,-.72,-.98),.05,.02).data.materials.append(soft('lf%d'%k,'#48b35a',.5)) for k in(-1,0,1)]
def tiger():
    m=paws('#ff9a2e'); h=head(m,[el((.74*s,.05,.72),(.27,.18,.28)) for s in(-1,1)]); [join([el((.75*s,-.09,.74),(.15,.09,.16))],paws('#fff2dc'),.02,3) for s in(-1,1)]; animal_face(h); muzzle(h,'#fff6e8',r=(.38,.18,.26)); d=paws('#3a2018'); [line(h,[(x,.86-.12*abs(x)*3),(x*.95,.66),(x*.85,.50)],.055,d) for x in(-.25,0,.25)]; [line(h,[(.93*s,z),(.84*s,z-.02),(.74*s,z-.02)],.045,d) for s in(-1,1) for z in(.14,-.06)]
    torso('#e5303f',leg='#26304f',shoe='#ffffff',sk=m,arms=('hip','wave')); star((0,-.43,-1.42),.17,soft('st','#ffd84a',.25,coat=.8),(math.pi/2-.1,0,0))
def penguin():
    b=paws('#2c4f8f'); w=paws('#ffffff'); h=head(b); p,_=on(h,0,0); join([el((.34*s,-.46,-.02),(.44,.50,.52)) for s in(-1,1)]+[el((0,-.50,-.35),(.56,.46,.40))],w,.03,6); f=D.objects[C.object.name]; animal_face(f,z=.04,gap=.34); o=soft('beak','#ffa92e',.3,coat=.7); join([el((0,-1.03,-.20),(.17,.16,.09)),el((0,-1.0,-.28),(.12,.11,.06))],o,.02,3)
    torso('#ffffff',leg='#ffa92e',shoe='#ffa92e',sk=b,arms=('down','wave'),sleeve='#2c4f8f'); torus((0,.02,-1.02),.38,.12,soft('sc','#ff5c7a',.7,sheen=.4),(.1,0,0),64); cube((-.20,-.44,-1.30),(.11,.05,.22),soft('sc2','#ff5c7a',.7,sheen=.4),(-.1,-.15,0),.04); join([el((0,.02,.90),(.72,.68,.36))],soft('hat','#ff5c7a',.8,sheen=.5),.03,5); torus((0,.0,.68),.78,.13,w,(.04,0,0),96); ball((0,0,1.36),.19,w)
def robot():
    w=soft('rb','#dfe9f7',.25,coat=1); t=soft('tl','#18c0b4',.3,coat=.8); h=cube((0,0,0),(1.0,.80,.82),w,(0,0,0),.36); h.modifiers['b'].segments=10; s=cube((0,-.70,-.02),(.76,.16,.54),soft('scr','#101a33',.55,coat=.15),(0,0,0),.15); s.modifiers['b'].segments=8; g=mat('led',hexc('#5ff5e0'),.3,emit=hexc('#5ff5e0'),es=2.2); pk=mat('led2',hexc('#ff7fb5'),.3,emit=hexc('#ff7fb5'),es=1.2)
    for x in(-1,1): ball((.34*x,-.87,.06),.13,g,(1,.25,1.2)); ball((.56*x,-.86,-.20),.08,pk,(1.3,.25,.7)); cyl((1.06*x,0,0),.28,.22,t,(0,math.pi/2,0),.06)
    tube([(.18*k,-.875,-.20-.10*(1-k*k)) for k in [i/5-1 for i in range(11)]],.03,g); cyl((0,0,.98),.05,.36,w); ball((0,0,1.24),.13,mat('bulb',hexc('#ffc53d'),.2,emit=hexc('#ffc53d'),es=1.3))
    torso('#18c0b4',leg='#9fb3cf',shoe='#18c0b4',sk=w,arms=('down','wave'),sleeve='#9fb3cf'); heart((0,-.44,-1.42),.17,pk,(math.pi/2-.1,0,0))
ALL={k:v for k,v in list(globals().items()) if k in 'meera arjun sana kabir zoya imran claire jay ella malik leo nova rayan panda cat bear bunny tiger penguin robot'.split()}
if __name__=='__main__':
    out,size,smp,kind=sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]
    for n in sys.argv[6:] or ALL:
        s=reset(size,smp); ALL[n](); group([o for o in C.scene.objects]).rotation_euler=(0,0,.10); studio(1.0); area((0,-7,-.3),190,5)
        tall={'bunny':.35,'penguin':.12,'robot':.1,'rayan':.1}.get(n,0)
        if kind in('full','both'): cam((0,-15,.3),(0,0,-.52+tall*.4),112-tall*26); render(f'{out}/{n}-full.png')
        if kind in('head','both'): cam((0,-13,.3),(0,0,-.10+tall*.7),150-tall*60); render(f'{out}/{n}-head.png')
        print('done',n,flush=True)
