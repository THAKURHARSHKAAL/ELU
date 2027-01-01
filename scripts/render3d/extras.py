# SVIP crests, the treasure box, free gifts and the picture for empty pages. python3 extras.py <this folder> <out> <size> <samples> names...
import sys; ARG=sys.argv[:]; sys.argv=[ARG[0],ARG[1]]; sys.path.insert(0,ARG[1]); from avatars import *
def gem(loc,r,c,tall=1.0):
    """A cut stone, facing us."""
    x,y,z=loc; N=8; v=[(x,y-r*.42,z)]; f=[]
    for k,(q,d) in enumerate(((.52,-.42),(1,-.08),(.86,.10))):
        for i in range(N): a=2*math.pi*(i+.5)/N; v.append((x+r*q*math.cos(a),y+r*d,z+r*q*tall*math.sin(a)))
    for i in range(N):
        j=(i+1)%N; f.append((0,1+j,1+i)); f.append((1+i,1+j,9+j,9+i)); f.append((9+i,9+j,17+j,17+i))
    f.append(tuple(17+i for i in range(N)))
    return mesh(v,f,mat('gem'+c+str(random.random()),hexc(c),.06,trans=.25,ior=1.7,coat=1,emit=hexc(c),es=.35),smooth=False)
def feather(s,i,n,m,R):
    a=.25+1.15*i/max(1,n-1); L=R*(1.15-.22*abs(i-n*.45)); p=[(s*(1.0+.0*i),.12,-.25+.14*i)]
    for t in(.35,.7,1): p.append((s*(1.0+L*t*math.cos(a-.35*t)),.12+.05*t,-.25+.14*i+L*t*math.sin(a-.2*t)))
    return tube(p,.13,m,[.7,1.15,.95,.15])
def crest(n,a,b,c):
    """More at every level: laurel, wings, crown, more stones."""
    g=mat('gold',hexc('#ffc53d' if n>2 else '#c9d6e2' if n==1 else '#ffb07a' if n==0 else '#e8d27a'),.16,1); d=soft('deep',b,.25,coat=1); w=soft('wing',a,.3,coat=.7,metal=.15)
    hexa=lambda r:[(r*math.cos(math.pi/6+i*math.pi/3),r*math.sin(math.pi/6+i*math.pi/3)*1.06) for i in range(6)]
    extrude(hexa(1.02),.16,g,.08,(0,0,0),(math.pi/2,0,0)); extrude(hexa(.80),.10,d,.05,(0,-.20,0),(math.pi/2,0,0)); gem((0,-.34,.02),.58,c,1.1)
    for i in range(6): an=math.pi/6+i*math.pi/3; ball((.96*math.cos(an),-.26,1.02*math.sin(an)),.085,g)
    if n<=2:
        for s in(-1,1):
            tube([(s*.25,.05,-1.25),(s*1.0,.05,-.95),(s*1.35,.05,-.2),(s*1.22,.05,.55)],.04,g)
            for i in range(5+n): t=i/(4.0+n); an=-1.05+1.5*t; x,z=1.30*math.cos(an),1.25*math.sin(an)-.02; join([el((s*(x+.10),.02,z+.05),(.10,.05,.22),(0,s*(.9-.9*t),0))],w,.02,2)
    else:
        for s in(-1,1):
            for i in range(3+n): feather(s,i,3+n,w if i%2==0 else g,1.25+.10*n)
    if n>=2: o=crown(.98,.42+.03*n)
    if n>=5:
        for s in(-1,1): gem((s*.62,-.30,-.92),.20,a)
    gem((0,-.34,-1.08),.24 if n>1 else .18,c)
    if n>=4: star((0,-.3,1.95),.24,g)
def chest(opened):
    w=soft('wood','#8a4fd6',.35,coat=.8); d=soft('dk','#5a2aa6',.4,coat=.5); g=mat('gold',hexc('#ffc53d'),.16,1)
    cube((0,0,-.45),(1.1,.72,.52),w,(0,0,0),.12); [cube((x,0,-.45),(.10,.77,.56),g,(0,0,0),.05) for x in(-.72,.72)]; cube((0,0,.04),(1.14,.76,.07),g,(0,0,0),.04)
    before=set(D.objects); l=cyl((0,0,0),.74,2.2,w,(0,math.pi/2,0),.10); [ball((x,0,0),1,w,(.07,.72,.72)) for x in(-1.06,1.06)]; [cyl((x,0,0),.79,.20,g,(0,math.pi/2,0),.05) for x in(-.72,.72)]; cube((0,-.76,-.02),(.17,.06,.20),g,(0,0,0),.05); ball((0,-.83,.02),.06,d)
    lid=group([o for o in D.objects if o not in before and o.type!='LIGHT']); lid.location=(0,0,.10) if not opened else (0,.62,.55)
    lid.rotation_euler=(0,0,0) if not opened else (-1.15,0,0)
    if opened:
        gl=mat('glow',hexc('#fff0a8'),.4,emit=hexc('#ffe27a'),es=2.2); ball((0,-.02,.10),1,gl,(.95,.58,.16))
        for i,(x,y,z,c) in enumerate(((-.5,-.2,.42,'#ff5a9a'),(.02,-.3,.58,'#4bd3ff'),(.52,-.18,.40,'#7cf06a'))): gem((x,y,z),.28,c)
        for x,z in((-.95,.95),(.9,1.15),(.1,1.35)): star((x,-.2,z),.16,g)
def candy():
    m=soft('c','#ff5f9a',.15,coat=1); w=soft('w','#ffffff',.15,coat=1); ball((0,0,0),.72,m,(1,.9,1));
    for a in(.0,1.05,2.1): torus((0,0,0),.70,.055,w,(math.pi/2,0,a),96).scale=(1,1,.9)
    for s in(-1,1): lathe([(.10,0),(.22,.12),(.50,.52),(.46,.55),(.16,.15)],m,72,wave=lambda a,z:1+.14*math.sin(a*8)*(z>.3)).matrix_world=Matrix.Translation((s*.62,0,0))@Euler((0,s*math.pi/2,0)).to_matrix().to_4x4()
def balloon():
    for x,z,c,y in((-.62,.25,'#ffb52e',.2),(.62,.30,'#4bb8ff',.2),(0,.62,'#ff4f86',-.2)):
        m=soft('b'+c,c,.12,coat=1); join([ball((x,y,z),.62,None,(1,1,1.16)),el((x,y,z-.72),(.10,.10,.10))],m,.03,5); tube([(x,y,z-.78),(x*.6,y*.5,-.9),(0,0,-1.5)],.018,soft('s','#ffffff',.5))
    join([el((.10,-.05,-1.2),(.16,.06,.10),(0,.5,0)),el((-.10,-.05,-1.2),(.16,.06,.10),(0,-.5,0))],soft('r','#ff4f86',.3,coat=.6),.02,2)
def clover():
    m=soft('l','#2fbf6b',.25,coat=1); k=soft('v','#8ef0a8',.4); q=[]
    for i in range(4):
        a=math.pi/4+i*math.pi/2; c=(.60*math.cos(a),.60*math.sin(a))
        for t in(-.42,.42): q.append(el((c[0]*1.12+.55*t*-math.sin(a),0,.25+c[1]*1.12+.55*t*math.cos(a)),(.36,.17,.36)))
        q.append(el((c[0]*.62,0,.25+c[1]*.62),(.30,.15,.30)))
    o=join(q,m,.03,6); [tube([(0,-.17,.25),(.45*math.cos(a),-.20,.25+.45*math.sin(a)),(.85*math.cos(a),-.17,.25+.85*math.sin(a))],.03,k,[1,.9,.3]) for a in [math.pi/4+i*math.pi/2 for i in range(4)]]; tube([(0,0,.2),(.08,0,-.6),(.36,0,-1.15)],.075,m)
    ball((.50,-.24,.85),.10,mat('dew',(1,1,1),.05,trans=.6,coat=1))
def empty():
    """Bamboo the panda, looking out of an empty cardboard box."""
    panda()
    b=soft('box','#e8b777',.7,coat=.05); k=soft('boxin','#b9854a',.8,coat=.0)
    for x,y,sx,sy in((0,-.95,1.35,.05),(0,.75,1.35,.05),(-1.32,-.1,.05,.88),(1.32,-.1,.05,.88)): cube((x,y,-1.72),(sx,sy,.78),b,(0,0,0),.03)
    cube((0,-.1,-2.44),(1.35,.88,.05),k,(0,0,0),.02); cube((-.72,-1.18,-.95),(.62,.30,.035),b,(-.55,0,0),.02); cube((.72,-1.18,-.97),(.62,.30,.035),b,(-.75,0,0),.02); [cube((s*1.58,-.1,-1.05),(.30,.80,.035),b,(0,s*.6,0),.02) for s in(-1,1)]
    cube((0,-1.005,-1.72),(.16,.012,.78),soft('tape','#f7dcae',.5),(0,0,0),.005); heart((.72,-1.03,-1.75),.20,soft('hh','#ff6f91',.5),(math.pi/2,0,0))
CR=[('#eef4fa','#5f7488','#9fc3dd'),('#bff7ea','#1b6fc0','#2fe0c0'),('#ffe9a8','#a8560c','#ffb52e'),('#ffb9a8','#96102f','#ff4d5e'),('#e2d2ff','#46249e','#a56bff'),('#fff1c4','#b3125f','#ff6fc0')]
ALL2=dict(candy=candy,balloon=balloon,clover=clover,empty=empty,chest=lambda:chest(False),chest_open=lambda:chest(True),**{f'svip{i+1}':(lambda i=i:crest(i,*CR[i])) for i in range(6)})
out,size,smp=ARG[2],int(ARG[3]),int(ARG[4])
for n in ARG[5:] or ALL2:
    reset(size,smp); random.seed(2); ALL2[n](); g=group(list(C.scene.objects)); g.rotation_euler=(0,0,.10 if not n.startswith('svip') else 0); studio(1); area((0,-7,-.3),150,5)
    if n.startswith('svip'): cam((0,-14,.4),(0,0,.25),88)
    elif n=='empty': cam((0,-15,1.4),(0,0,-.75),112)
    elif n.startswith('chest'): cam((-2.6,-10,3.0),(0,0,.1 if n=='chest' else .35),88); g.rotation_euler=(0,0,0)
    else: cam((0,-12,.5),(0,0,-.05),95)
    render(f'{out}/{n}.png'); print('done',n,flush=True)
