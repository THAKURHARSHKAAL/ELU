import sys; sys.path.insert(0,sys.argv[1]); from lib import *
random.seed(4)
def rose():
    red=bump(mat('petal',hexc('#c00a26'),.5,sheen=.15,sss=.08),60,.08); green=mat('leaf',hexc('#2f7a2c'),.45,sss=.1); stem=mat('stem',hexc('#3c7d2b'),.5)
    def petal(rad,h,w,curl,ang,open_,z):
        v=[];f=[];U=14;V=12
        for j in range(V+1):
            t=j/V
            for i in range(U+1):
                u=i/U*2-1
                a=u*w*(math.sin(min(1,t*1.25+.12)*math.pi*.5))
                edge=t-.10*u*u*t
                r=rad*(.35+.65*math.sin(t*1.5))+open_*t**2.2
                if t>.8: r+=curl*((t-.8)/.2)**2; 
                zz=z+h*edge-(curl*.8*((t-.8)/.2)**2 if t>.8 else 0)
                r+=.018*math.sin(u*7+ang*3)*t
                v.append((r*math.cos(a+ang),r*math.sin(a+ang),zz))
        for j in range(V):
            for i in range(U): p=j*(U+1)+i; f.append((p,p+1,p+U+2,p+U+1))
        mesh(v,f,red,True,2,.018)
    n=0
    for ring,(rad,h,w,curl,op,c) in enumerate([(.10,1.22,1.7,.0,.0,2),(.19,1.24,1.4,.02,.0,3),(.31,1.24,1.2,.05,.02,4),(.44,1.22,1.05,.10,.04,5),(.57,1.16,.98,.17,.08,5),(.70,1.05,.92,.26,.13,5),(.82,.86,.9,.34,.22,5)]):
        for i in range(c): petal(rad,h,w,curl,2*math.pi*i/c+ring*.7+random.uniform(-.1,.1),op,.02*-ring)
    for i in range(5):
        a=i*2*math.pi/5; v=[];f=[]
        for j in range(9):
            t=j/8; w=.16*math.sin(math.pi*(t*.85+.13)); r=.12+.75*t; z=-.10-.12*t-.35*t*t
            for s in(-1,0,1): v.append((r*math.cos(a)-s*w*math.sin(a),r*math.sin(a)+s*w*math.cos(a),z+.03*abs(s)))
        for j in range(8):
            for s in range(2): p=j*3+s; f.append((p,p+1,p+4,p+3))
        mesh(v,f,green,True,2,.015)
    ball((0,0,-.12),.22,green,(1,1,.8)); tube([(0,0,-.2),(.02,0,-.9),(.10,0,-1.7),(.0,0,-2.6)],.055,stem)
    for z,a in((-1.15,.5),(-1.6,3.5)):
        v=[];f=[]
        for j in range(13):
            t=j/12; w=.36*math.sin(math.pi*t**.8)**.9; r=.05+1.05*t; zz=z+.35*t-.45*t*t
            for s in range(-3,4): u=s/3; v.append((r*math.cos(a)-u*w*math.sin(a),r*math.sin(a)+u*w*math.cos(a),zz+.10*abs(u)+.015*math.cos(j*3)*abs(u)))
        for j in range(12):
            for s in range(6): p=j*7+s; f.append((p,p+1,p+8,p+7))
        mesh(v,f,green,True,2,.012)
    g=group([o for o in C.scene.objects]); g.rotation_euler=(math.radians(24),math.radians(-14),.4); g.location=(-.1,0,.55); studio(); cam((0,-9.6,1.8),(-.02,0,.12),75)
def heart():
    pts=[]
    for i in range(140):
        t=2*math.pi*i/140; pts.append((16*math.sin(t)**3/14,(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))/14))
    # inflated heart, glass over glow
    gl=mat('g',hexc('#f0123f'),.03,trans=.55,ior=1.5,coat=1); 
    v=[];f=[];L=26
    for side in(1,-1):
        base=len(v)
        for k in range(L+1):
            s=k/L; 
            for x,y in pts: v.append((x*s,side*.52*math.sqrt(max(0,1-s**2.3)),y*s-.0))
        n=len(pts)
        for k in range(L):
            for i in range(n): a=base+k*n+i; b=base+k*n+(i+1)%n; f.append((a,b,b+n,a+n) if side<0 else (a,a+n,b+n,b))
    o=mesh(v,f,gl,True); C.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.004); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    x=o.modifiers.new('r','SMOOTH'); x.iterations=6; x.factor=.5
    gold=mat('gold',hexc('#ffc24a'),.16,1)
    ring=tube([(p[0]*1.03,-.0,p[1]*1.03) for p in pts+pts[:3]],.055,gold)
    for i in range(5): ball(((-1.35,.95),(1.4,.6),(1.2,-.75),(-1.15,-.8),(1.5,1.1))[i][:1]+(-.3,)+((-1.35,.95),(1.4,.6),(1.2,-.75),(-1.15,-.8),(1.5,1.1))[i][1:],(.08,.1,.07,.09,.05)[i],gold)
    g=group([o for o in C.scene.objects]); g.rotation_euler=(0,0,.45); studio(1.1); area((-1.6,-4,2.4),160,.8); cam((0,-7.6,.7),(0,0,-.05),75)
def ring():
    gold=mat('gold',hexc('#ffc45c'),.12,1); dia=mat('d',(1,1,1),0,trans=1,ior=2.2)
    torus((0,0,-.55),.98,.115,gold,(math.pi/2,0,0))
    # brilliant cut
    n=16; v=[(0,0,-.62)]; tr=[]; 
    R=.72
    for r,z,off in((R,0,0),(R,.05,0),(R*.80,.20,.5),(R*.56,.29,0)):
        for i in range(n): a=2*math.pi*(i+off)/n; v.append((r*math.cos(a),r*math.sin(a),z))
    f=[(0,1+(i+1)%n,1+i) for i in range(n)]
    for k in range(3):
        for i in range(n):
            a=1+k*n+i; b=1+k*n+(i+1)%n; c=a+n; d=b+n
            f+= [(a,b,d,c)] if k==0 else ([(a,b,c),(b,d,c)] if k==1 else [(a,b,d),(a,d,c)])
    f.append(tuple(1+3*n+i for i in range(n)))
    s=mesh(v,f,dia,False,loc=(0,0,1.02))
    for i in range(6):
        a=math.pi/6+i*math.pi/3; tube([(.12*math.cos(a),.12*math.sin(a),.42),(.45*math.cos(a),.45*math.sin(a),.72),(.74*math.cos(a),.74*math.sin(a),1.0),(.68*math.cos(a),.68*math.sin(a),1.14)],.04,gold); ball((.66*math.cos(a),.66*math.sin(a),1.13),.05,gold)
    torus((0,0,.62),.36,.035,gold); cyl((0,0,.42),.13,.16,gold)
    sm=mat('s',(1,1,1),0,trans=1,ior=2)
    for i in range(-5,6):
        if abs(i)<2: continue
        a=math.pi/2+i*.17; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.085,location=(1.08*math.cos(a),0,-.55+1.08*math.sin(a))); put(C.object,sm,False); torus((1.075*math.cos(a),0,-.55+1.075*math.sin(a)),.085,.018,gold,(0,math.pi/2-a,0),32)
    g=group([o for o in C.scene.objects]); g.rotation_euler=(.22,.16,.55); studio(1.2)
    for p,c in(((-2,-4,3),(1,1,1)),((2.5,-3,3.5),(.7,.85,1)),((0,2,4),(1,.8,.95)),((-3,1,1),(.6,.8,1))): area(p,120,.6,c,(0,0,1))
    cam((0,-7.4,2.6),(0,0,-.08),75)
def chai():
    clay=bump(mat('k',hexc('#b5562a'),.75),9,.25); tea=mat('t',hexc('#b0672f'),.35); gold=mat('gold',hexc('#e9b04a'),.2,1); foam=mat('f',hexc('#d9a877'),.6)
    w=lambda a,z:1+.012*math.sin(8*a)*(1 if -.7<z<.9 else 0)
    lathe([(0,-1.05),(.62,-1.05),(.68,-.98),(.66,-.8),(.80,-.2),(.98,.5),(1.08,.92),(1.13,1.0),(1.10,1.06),(1.02,1.03),(.95,.75),(.8,0),(.6,-.8),(0,-.85)],clay,128,wave=w,sub=1)
    for z,r in((-.45,.755),(.38,.965),(.48,.99)): torus((0,0,z),r,.022,clay)
    cyl((0,0,.72),.95,.02,tea)
    for i in range(46): a=random.uniform(0,6.28); r=random.uniform(.6,.9); ball((r*math.cos(a),r*math.sin(a),.735),random.uniform(.02,.06),foam,(1,1,.45),seg=16)
    lathe([(0,-1.22),(1.15,-1.22),(1.45,-1.12),(1.62,-.98),(1.6,-.94),(1.4,-1.06),(1.1,-1.14),(0,-1.14)],gold,128)
    star=mat('st',hexc('#6d3416'),.6)
    for i in range(8): a=i*math.pi/4; ball((1.1+.13*math.cos(a),-.72+.13*math.sin(a),-.93),.09,star,(1.3,.45,.45),(0,0,a),16)
    ball((1.1,-.72,-.9),.05,star)
    for k in range(3): cyl((-.95,-1.0+k*.05,-.95+k*.07),.06,.95,mat('cin',hexc('#8d4a1f'),.7),(0,math.pi/2,.35+k*.12),v=24)
    sm=D.materials.new('steam'); sm.use_nodes=True; nt=sm.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(1,1,1,1); b.inputs['Emission Color'].default_value=(1,1,1,1); b.inputs['Emission Strength'].default_value=.35
    lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.25; mp=nt.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value=0; mp.inputs[2].default_value=1; mp.inputs[3].default_value=.30; mp.inputs[4].default_value=0; nt.links.new(lw.outputs[1],mp.inputs[0]); nt.links.new(mp.outputs[0],b.inputs['Alpha'])
    for x,h in((-.3,.95),(.15,1.2),(.45,.85)): tube([(x,0,.9),(x+.16,0,.9+h*.3),(x-.14,0,.9+h*.6),(x+.1,0,.9+h)],.15,sm,[.3,1,.9,.1])
    studio(); cam((0,-8.8,4.2),(0,0,.28),75)
def cake():
    cream=mat('cream',hexc('#fff2e6'),.45,sss=.2); choc=mat('choc',hexc('#4a1f10'),.22,coat=.7); pink=mat('pink',hexc('#ff8fb4'),.4,sss=.2); gold=mat('g',hexc('#f0b64a'),.2,1); berry=mat('b',hexc('#d8102a'),.25,coat=.8); green=mat('gr',hexc('#3f8f35'),.5)
    cyl((0,0,-1.32),1.75,.10,gold,bevel=.04)
    cyl((0,0,-.80),1.35,.95,pink,bevel=.10); cyl((0,0,.12),.95,.9,cream,bevel=.10)
    def drip(R,z,n,m):
        cyl((0,0,z),R+.03,.10,m,bevel=.05)
        for i in range(n):
            a=2*math.pi*i/n+random.uniform(-.05,.05); l=random.uniform(.15,.42); x,y=(R+.02)*math.cos(a),(R+.02)*math.sin(a); tube([(x,y,z+.02),(x*1.01,y*1.01,z-l*.5),(x*1.01,y*1.01,z-l)],.065,m,[1,.8,1.1]); ball((x*1.01,y*1.01,z-l),.075,m,seg=16)
    drip(.95,.57,20,choc)
    for R,z,n in((1.38,-1.22,26),(.99,-.30,20),(.72,.68,12)):
        for i in range(n):
            a=2*math.pi*i/n
            lathe([(.13,0),(.15,.05),(.11,.12),(.05,.19),(0,.24)],cream,20,(R*math.cos(a),R*math.sin(a),z-.02),wave=lambda t,zz:1+.14*math.cos(6*t+zz*14))
    for i in range(6):
        a=i*math.pi/3+.3; ball((.40*math.cos(a),.40*math.sin(a),.80),.17,berry,(1,1,1.2),seg=24); cyl((.40*math.cos(a),.40*math.sin(a),1.0),.10,.03,green,r2=0,v=6)
    for i,(x,y,c) in enumerate(((0,0,'#5bc9e8'),(-.28,-.15,'#ffd34f'),(.26,-.18,'#b99cff'))):
        cyl((x,y,1.1),.055,.8,mat('c%d'%i,hexc(c),.35)); ball((x,y,1.66),.075,mat('fl%d'%i,(1,.6,.1),.5,emit=(1,.42,.06),es=9),(.8,.8,1.9),seg=16)
    for i in range(70):
        a=random.uniform(0,6.28); z=random.uniform(-1.05,-.45); o=cyl((1.36*math.cos(a),1.36*math.sin(a),z),.018,.10,mat('s%d'%i,hexc(random.choice(['#ffd34f','#5bc9e8','#ffffff','#8ee9a0','#b99cff'])),.4),(random.uniform(0,3),random.uniform(0,3),a),v=8)
    studio(.95); cam((0,-9,3.6),(0,0,.08),72)
def car():
    red=mat('paint',hexc('#e0101c'),.22,.35,coat=1); blk=mat('blk',hexc('#0b0d12'),.35); glass=mat('gl',hexc('#0a1420'),.03,.3,coat=1); rub=mat('rub',hexc('#111215'),.8); alloy=mat('al',hexc('#d5dae2'),.18,1); lamp=mat('la',(1,1,1),.1,emit=(.85,.95,1),es=5); tail=mat('ta',(1,.05,.05),.2,emit=(1,.02,.02),es=5); yel=mat('cal',hexc('#ffc400'),.4)
    # body from cross-sections along x (front = -x): x, half-width, sill z, belt z, hood z
    S=[(-2.18,.62,.30,.40,.44),(-2.10,.82,.20,.50,.56),(-1.85,.93,.17,.60,.68),(-1.3,.98,.17,.68,.78),(-.75,.97,.17,.70,.82),(-.2,.95,.17,.71,.84),(.5,.95,.17,.74,.86),(1.1,1.0,.17,.80,.92),(1.6,1.0,.18,.82,.95),(1.98,.95,.24,.80,.93),(2.12,.84,.34,.74,.84),(2.15,.7,.40,.66,.74)]
    v=[];f=[];P=[]
    for x,w,a,b,c in S:
        half=[(0,a),(w*.7,a),(w*.96,a+.06),(w,(a+b)/2),(w*.985,b),(w*.86,b+(c-b)*.62),(w*.5,c),(0,c+.015)]
        ringp=half+[(-y,z) for y,z in half[-2:0:-1]]; P=len(ringp)
        v+=[(x,y,z) for y,z in ringp]
    for i in range(len(S)-1):
        for j in range(P): a=i*P+j; b=i*P+(j+1)%P; f.append((a,b,b+P,a+P))
    f.append(tuple(range(P))[::-1]); f.append(tuple(len(v)-P+j for j in range(P)))
    body=mesh(v,f,red,True,3)
    def cut(x,s): 
        bpy.ops.mesh.primitive_cylinder_add(radius=.475,depth=.62,location=(x,s*.95,.36),rotation=(math.pi/2,0,0),vertices=64); o=C.object; o.hide_render=True; b=body.modifiers.new('c','BOOLEAN'); b.object=o; b.operation='DIFFERENCE'; o.display_type='WIRE'; return o
    cuts=[cut(x,s) for x in(-1.32,1.36) for s in(-1,1)]
    # cabin
    K=[(-.72,.80,.80),(-.35,.78,1.03),(.05,.70,1.24),(.45,.67,1.30),(.95,.68,1.24),(1.45,.72,1.02),(1.75,.78,.90)]
    v=[];f=[]
    for x,w,z in K:
        half=[(0,.7),(w+.08,.7),(w+.05,.84),(w*.97,z*.5+.42),(w*.88,z-.03),(w*.55,z+.012),(0,z+.02)]
        r=half+[(-y,q) for y,q in half[-2:0:-1]]; P=len(r); v+=[(x,y,q) for y,q in r]
    for i in range(len(K)-1):
        for j in range(P): a=i*P+j; b=i*P+(j+1)%P; f.append((a,b,b+P,a+P))
    f.append(tuple(range(P))[::-1]); f.append(tuple(len(v)-P+j for j in range(P)))
    mesh(v,f,glass,True,3)
    # roof skin and pillars
    v=[];f=[]
    for x,w,z in((.02,.60,1.262),(.4,.60,1.325),(.9,.60,1.285),(1.42,.63,1.07),(1.82,.70,.925)):
        for u in(-1,-.6,0,.6,1): v.append((x,u*w,z-.03*abs(u)**3))
    for i in range(4):
        for j in range(4): a=i*5+j; f.append((a,a+1,a+6,a+5))
    mesh(v,f,red,True,2,.03)
    for s in(-1,1):
        tube([(-.74,s*.80,.82),(-.35,s*.755,1.03),(.05,s*.665,1.25)],.028,red); 
        cube((-.42,s*1.02,.93),(.10,.11,.06),red,bevel=.05); 
        cube((-1.98,s*.62,.60),(.17,.17,.035),lamp,(0,.42,s*-.45),.03); cube((2.09,s*.58,.72),(.03,.26,.045),tail,bevel=.02)
        cube((-2.10,s*.56,.33),(.05,.20,.075),blk,bevel=.03); cube((.95,s*.985,.52),(.22,.03,.10),blk,(0,0,s*.05),.03); cube((0,s*.965,.17),(1.0,.04,.045),blk)
        cube((.3,s*.957,.62),(.09,.012,.016),alloy,bevel=.008)
        cyl((2.12,s*.38,.33),.075,.14,alloy,(0,math.pi/2,0))
    cube((-2.14,0,.25),(.08,.72,.03),blk); cube((2.08,0,.36),(.08,.62,.11),blk,bevel=.04)
    cube((1.98,0,1.12),(.16,.86,.022),blk,(0,-.12,0),.015)
    for s in(-1,1): cube((1.98,s*.55,1.0),(.06,.018,.13),blk)
    for x in(-1.32,1.36):
        for s in(-1,1):
            y=s*.86
            torus((x,y,.36),.315,.105,rub,(math.pi/2,0,0),64); cyl((x,y,.36),.33,.20,rub,(math.pi/2,0,0)); torus((x,y+s*.115,.36),.275,.022,alloy,(math.pi/2,0,0),64); cyl((x,y+s*.03,.36),.26,.13,blk,(math.pi/2,0,0)); cyl((x,y+s*.105,.36),.20,.01,mat('disc',hexc('#7c8088'),.3,1),(math.pi/2,0,0)); cyl((x,y+s*.13,.36),.055,.05,alloy,(math.pi/2,0,0))
            cube((x+.15,y+s*.112,.44),(.055,.015,.08),yel,(0,.5,0),.01)
            for k in range(5):
                a=k*2*math.pi/5+.3
                for d in(-.13,.13): cube((x+.155*math.cos(a+d*.6),y+s*.125,.36+.155*math.sin(a+d*.6)),(.125,.018,.017),alloy,(0,-a-d*.4,0),.008)
    g=group([o for o in C.scene.objects]); g.rotation_euler=(0,0,math.radians(38)); g.location=(0,0,-.62)
    studio(1.1); area((-3,-5,2.2),260,1.4); area((0,0,6),350,4)
    cam((0,-10.4,2.8),(0,0,-.05),76)
def castle():
    st=bump(mat('stone',hexc('#e9dcc6'),.8),5,.3,'ShaderNodeTexVoronoi'); roof=mat('roof',hexc('#3f6fd8'),.35,coat=.3); gold=mat('gold',hexc('#ffc24a'),.2,1); win=mat('win',(1,.8,.35),.4,emit=(1,.62,.18),es=3); wood=bump(mat('wood',hexc('#6b3c1c'),.7),12,.3); grass=bump(mat('grass',hexc('#4f9a3c'),.9),30,.7); rock=bump(mat('rock',hexc('#8a7a68'),.95),3,.9); pink=mat('pk',hexc('#e5487f'),.5)
    lathe([(0,-2.1),(.25,-2.0),(.8,-1.6),(1.35,-1.25),(1.85,-.98),(2.0,-.86)],rock,40,wave=lambda a,z:1+.09*math.sin(5*a+z*4)+.06*math.sin(11*a-z*7)); lathe([(2.0,-.87),(2.03,-.80),(1.9,-.74),(0,-.70)],grass,64,wave=lambda a,z:1+.05*math.sin(5*a-3.4)+.03*math.sin(11*a))
    def tower(x,y,r,h,rh,base=-.75):
        cyl((x,y,base+h/2),r,h,st,r2=r*.93,v=40,bevel=.0); z=base+h; cyl((x,y,z+.05),r*1.18,.16,st,v=40)
        for i in range(10): a=i*2*math.pi/10; cube((x+r*1.1*math.cos(a),y+r*1.1*math.sin(a),z+.18),(.05,.07,.07),st,(0,0,a),.01)
        lathe([(r*1.12,0),(r*.72,rh*.30),(r*.36,rh*.64),(0,rh)],roof,40,(x,y,z+.12)); ball((x,y,z+.14+rh),.045,gold,seg=16); cyl((x,y,z+.27+rh),.012,.3,gold,v=8)
        mesh([(x,y,z+.42+rh),(x+.27,y-.02,z+.35+rh),(x,y,z+.27+rh)],[(0,1,2)],pink,False,solid=.012)
        for k,zz in enumerate((base+h*.45,base+h*.75)):
            for a in(-math.pi/2+.0,-math.pi/2+.9,-math.pi/2-.9): cube((x+r*.965*math.cos(a),y+r*.965*math.sin(a),zz),(.03,.05,.10),win,(0,0,a),.02)
    tower(0,.55,.52,2.5,1.15); tower(-.62,.30,.30,1.95,.8); tower(.66,.34,.28,1.7,.75); 
    for x,y in((-1.25,-.75),(1.25,-.75),(-1.25,1.0),(1.25,1.0)): tower(x,y,.31,1.25,.72)
    def wall(a,b,h=.78):
        (x1,y1),(x2,y2)=a,b; L=math.hypot(x2-x1,y2-y1); an=math.atan2(y2-y1,x2-x1); cx,cy=(x1+x2)/2,(y1+y2)/2; cube((cx,cy,-.75+h/2),(L/2,.10,h/2),st,(0,0,an),.01)
        for i in range(int(L/.22)): t=(i+.5)/int(L/.22); cube((x1+(x2-x1)*t,y1+(y2-y1)*t,-.75+h+.06),(.06,.11,.07),st,(0,0,an),.01)
    wall((-1.25,-.75),(1.25,-.75)); wall((-1.25,-.75),(-1.25,1.0)); wall((1.25,-.75),(1.25,1.0)); wall((-1.25,1.0),(1.25,1.0))
    cube((0,-.80,-.28),(.40,.16,.52),st,bevel=.02); cube((0,-.965,-.42),(.23,.02,.30),wood,bevel=.01); cyl((0,-.965,-.13),.23,.04,wood,(math.pi/2,0,0)); torus((0,-.97,-.13),.25,.035,gold,(math.pi/2,0,0),48)
    for i in range(5): cube((-.32+i*.16,-.80,.28),(.05,.17,.06),st,bevel=.01)
    for i in range(6): cube((0,-1.1-i*.10,-.72-i*.02),(.24,.05,.03),st,bevel=.01)
    tree=bump(mat('tree',hexc('#2f7d3a'),.9),14,.8)
    for x,y,s in((-1.65,-.2,.8),(1.68,.15,.9),(-.85,-1.25,.6),(.9,-1.28,.7),(1.55,-.95,.5)):
        for k in range(3): cyl((x,y,-.62+k*.17*s),.2*s-(k*.045*s),.30*s,tree,r2=0,v=16,bevel=0)
    g=group([o for o in C.scene.objects]); g.rotation_euler=(0,0,.42); g.location=(0,0,-.18); studio(1.15); cam((0,-11,4.0),(0,0,.40),66)
def crown():
    gold=mat('gold',hexc('#ffbf45'),.14,1); vel=mat('vel',hexc('#8a0a34'),.9,sheen=.15); g1=lambda c:mat('gem'+c,hexc(c),.02,trans=.45,ior=1.8,coat=1); pearl=mat('p',hexc('#fff6ea'),.18,coat=1,sss=.3); fur=bump(mat('fur',hexc('#fffaf2'),.95,sheen=1),25,.8)
    n=8; N=256; v=[];f=[]; R=1.25; K=16
    for i in range(N):
        a=2*math.pi*i/N; t=(a*n/(2*math.pi))%1; pk=abs(t-.5)*2; top=.32+.95*(1-pk)**1.5*(1.0 if int(a*n/(2*math.pi))%2==0 else .72)
        for k in range(K+1): s=k/K; z=-.5+(top+.5)*s; r=R*(1+.16*max(0,z+.1)**1.3); v.append((r*math.cos(a),r*math.sin(a),z))
    for i in range(N):
        for k in range(K): a=i*(K+1)+k; b=((i+1)%N)*(K+1)+k; f.append((a,b,b+1,a+1))
    mesh(v,f,gold,True,0,.07,bevel=0)
    for z,r in((-.50,.075),(-.12,.045)): torus((0,0,z),R+.03,r,gold)
    lathe([(R*1.0,-.62),(R*1.12,-.68),(R*1.15,-.78),(R*1.1,-.88),(R*.98,-.9),(R*.92,-.75),(R*.98,-.62)],fur,96)
    cols=['#e0122f','#1f6fe8','#12a05c','#e0122f','#8a3be0','#1f6fe8','#12a05c','#8a3be0']
    for i in range(n):
        a=2*math.pi*(i+.5)/n; big=i%2==0; h=.32+.95*(1 if big else .72); r=R*(1+.16*max(0,h+.1)**1.3); ball((r*math.cos(a),r*math.sin(a),h+.10),.12 if big else .095,pearl)
        r2=R*1.10; m=g1(cols[i]); ball((r2*math.cos(a),r2*math.sin(a),.28),.15,m,(.55,1,1.35),(0,0,a)); torus((r2*math.cos(a),r2*math.sin(a),.28),.165,.03,gold,(0,math.pi/2,a),48).scale=(1.3,1,1)
        b=2*math.pi*i/n; r3=R*1.045; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.10,location=(r3*math.cos(b),r3*math.sin(b),-.31)); put(C.object,mat('dd',(1,1,1),0,trans=.9,ior=2),False)
        for d in(-.13,.13,.26): ball((r3*math.cos(b+d),r3*math.sin(b+d),-.31),.042,pearl,seg=16)
    lathe([(1.17,-.45),(1.18,.1),(1.05,.5),(.7,.78),(.25,.86),(0,.84)],vel,96,wave=lambda a,z:1+.03*math.cos(8*a)*(1 if z>.1 else 0))
    g=group([o for o in C.scene.objects]); g.rotation_euler=(.12,-.12,.2); studio(1.1); area((-1.5,-5,2),160,.8); cam((0,-8.6,2.7),(0,0,.13),75)
def rocket():
    wh=mat('w',hexc('#f3f6fb'),.25,coat=.8); red=mat('r',hexc('#e5203a'),.25,.1,coat=1); met=mat('m',hexc('#aab2bf'),.25,1); blue=mat('b',hexc('#17345f'),.05,.2,coat=1); dark=mat('d',hexc('#262b36'),.4,.7); gold=mat('g',hexc('#ffc24a'),.2,1)
    lathe([(0,2.0),(.10,1.88),(.26,1.55),(.42,1.12),(.47,.95)],red,96,sub=1); lathe([(.47,.95),(.545,.5),(.57,0),(.54,-.55),(.44,-1.0)],wh,96,sub=1); lathe([(.44,-1.0),(.40,-1.12),(.30,-1.14),(0,-1.14)],dark,96); torus((0,0,.95),.475,.028,gold); torus((0,0,-1.0),.445,.03,gold); torus((0,0,-.62),.532,.022,red)
    lathe([(.20,-1.12),(.24,-1.22),(.36,-1.45),(.33,-1.45),(.2,-1.2)],met,64)
    for z,r in((.42,.19),(-.08,.14)):
        y=-.55 if z>0 else -.565; torus((0,y,z),r,.05,gold,(math.pi/2,0,0),64); ball((0,y+.02,z),r,blue,(1,.35,1))
    for i in range(4):
        a=math.pi/4+i*math.pi/2; o=extrude([(.42,-.35),(.62,-.55),(1.02,-1.15),(1.05,-1.62),(.92,-1.5),(.66,-1.12),(.40,-.98)],.03,red,.035); o.rotation_euler=(math.pi/2,0,a)
    def flame(sc,col,es,al):
        m=D.materials.new('fl'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Emission Color'].default_value=(*col,1); b.inputs['Emission Strength'].default_value=es
        lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.35; mp=nt.nodes.new('ShaderNodeMapRange'); mp.inputs[3].default_value=al; mp.inputs[4].default_value=0; nt.links.new(lw.outputs[1],mp.inputs[0]); nt.links.new(mp.outputs[0],b.inputs['Alpha'])
        lathe([(.22*sc,-1.40),(.34*sc,-1.62),(.30*sc,-1.95),(.16*sc,-2.4*(.8+.2*sc)),(0,-2.75*(.72+.28*sc))],m,48,sub=1)
    flame(1.15,(1,.22,.02),4,.8); flame(.72,(1,.6,.08),7,1); flame(.4,(1,.95,.7),12,1)
    g=group([o for o in C.scene.objects]); g.rotation_euler=(.12,.55,0); g.scale=(.86,)*3; g.location=(-.05,0,.16); studio(1.1); area((-2,-5,2),150,1); area((-1.2,-1.5,-2.2),120,.6,(1,.45,.1),(0,0,-1)); cam((0,-9.6,.5),(0,0,-.05),75)
ALL=dict(rose=rose,heart=heart,ring=ring,chai=chai,cake=cake,car=car,castle=castle,crown=crown,rocket=rocket)
out,size,smp=sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
for n in sys.argv[5:]: reset(size,smp); ALL[n](); render(f'{out}/{n}.png'); print('done',n,flush=True)
