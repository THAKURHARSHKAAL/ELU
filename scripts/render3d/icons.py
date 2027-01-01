# Banner, menu and room-cover icons. python3 icons.py <this folder> <out> <size> <samples> names...
import sys; ARG=sys.argv[:]; sys.argv=[ARG[0],ARG[1]]; sys.path.insert(0,ARG[1]); from avatars import *
R90=(math.pi/2,0,0)
def gold(r=.16): return mat('gold',hexc('#ffc23a'),r,1)
def rim(): return mat('rim',hexc('#ffdd7a'),.2,.8,coat=1)
def sh(n,c,r=.25,**k): return soft(n,c,r,coat=1,**k)
def coin(loc,rot,s=1):
    b=set(D.objects); cyl((0,0,0),.62,.15,gold(),R90,.04); torus((0,-.07,0),.52,.045,rim(),R90,64); star((0,-.08,0),.34,rim(),d=.03); g=group([o for o in D.objects if o not in b],'coin%s'%(loc,)); g.location=loc; g.rotation_euler=rot; g.scale=(s,)*3
def coins():
    for i in range(4): coin((-.55,.1,-.95+.19*i),(-math.pi/2,0,.3*i))
    for i in range(2): coin((.75,.25,-.95+.19*i),(-math.pi/2,0,.5*i))
    coin((.30,-.45,.02),(.05,.12,-.25),1.35)
def die(loc,rot,c,s):
    b=set(D.objects); cube((0,0,0),(.55,)*3,sh('d'+c,c),bevel=.17); w=sh('pip','#ffffff',.3)
    def pips(ax,sg,l):
        for u,v in l: p=[u*.27,v*.27]; p.insert(ax,sg*.545); q=[1,1,1]; q[ax]=.35; ball(p,.105,w,q,seg=24)
    pips(1,-1,[(0,0),(1,1),(-1,-1),(1,-1),(-1,1)]); pips(0,1,[(1,1),(-1,-1),(0,0)]); pips(2,1,[(1,1),(-1,-1)]); pips(0,-1,[(1,1),(-1,-1),(0,0)])
    g=group([o for o in D.objects if o not in b],'die'+c); g.location=loc; g.rotation_euler=rot; g.scale=(s,)*3
def dice(): die((-.42,0,-.28),(.35,.15,.55),'#ff4f6d',1.25); die((.78,-.25,.52),(.5,-.35,-.5),'#2f9bff',.85)
def mic():
    g=gold(); b=set(D.objects); ball((0,0,.72),.52,mat('mesh',hexc('#cfd8e6'),.25,.9),seg=32); [torus((0,0,.72),.525,.018,mat('wire',hexc('#8b97ab'),.3,.9),(a,0,0),64) for a in(0,.5,1.0,1.57,2.1,2.6)]; torus((0,0,.40),.40,.10,g,seg=64); lathe([(.0,-1.2),(.20,-1.2),(.24,-1.0),(.38,.34),(.0,.36)],sh('body','#7a3ff0')); ball((0,-.30,.05),.07,sh('on','#7dffca'),(1,.5,1.6),seg=20)
    q=group([o for o in D.objects if o not in b],'m'); q.rotation_euler=(.12,.55,0)
    star((-.85,-.1,.55),.24,g); star((.75,-.1,-.75),.18,g)
def note():
    m=sh('n','#ff4f9a'); b=[el((-.62,0,-.78),(.38,.26,.28),(0,-.35,0)),el((.58,0,-.58),(.38,.26,.28),(0,-.35,0))]; join(b,m,.025,4); tube([(-.30,0,-.72),(-.30,0,.72)],.10,m); tube([(.90,0,-.52),(.90,0,.92)],.10,m); extrude([(-.40,.55),(1.0,.75),(1.0,1.15),(-.40,.95)],.14,m,.05,(0,0,0),R90); ball((-.98,-.1,.55),.13,gold()); star((.28,-.1,.02),.17,gold())
def moon():
    P=[(math.cos(a),math.sin(a)) for a in [math.radians(40+i*280/40) for i in range(41)]]; I=[(.42+.80*math.cos(a),.30+.80*math.sin(a)) for a in [math.radians(322-i*(322-38)/40) for i in range(41)]]
    c=[(math.cos(math.radians(70+i*6.5)),math.sin(math.radians(70+i*6.5))) for i in range(41)]; d=[(.38+.78*math.cos(math.radians(305-i*4.2)),.10+.78*math.sin(math.radians(305-i*4.2))) for i in range(41)]
    extrude([(x*1.1,z*1.1) for x,z in c+d],.16,sh('moon','#ffd45c',.3),.10,(0,0,0),R90); star((.62,-.1,.45),.30,mat('s',hexc('#fff3c4'),.2,.2,coat=1)); star((.35,-.1,-.25),.17,mat('s2',hexc('#9fd8ff'),.2,.2,coat=1)); join([el((x,-.3,z),(r,.22,r*.75)) for x,z,r in((-.75,-.92,.32),(-.30,-.84,.42),(.20,-.92,.34))],soft('cl','#ffffff',.8,sheen=.5),.03,6)
def flame():
    def f(s,c,y,z,es): return lathe([(.0,-.95*s),(.42*s,-.86*s),(.68*s,-.48*s),(.66*s,-.05*s),(.42*s,.42*s),(.20*s,.80*s),(.0,1.30*s)],mat('f'+c,hexc(c),.3,coat=1,emit=hexc(c),es=es),96,(0,y,z))
    f(1,'#ff4a2e',0,0,.15); [join([el((k*.58,0,-.40),(.30,.28,.46),(0,-k*.35,0)),el((k*.74,0,.02),(.13,.12,.28),(0,-k*.2,0))],mat('side%d'%k,hexc('#ff6a2a'),.3,coat=1),.03,6) for k in(-1,1)]; f(.66,'#ffa629',-.36,-.28,.4); f(.38,'#ffe27a',-.60,-.50,.7)
def rainbow():
    for i,c in enumerate(('#ff5470','#ffa13d','#ffd84d','#3ecf8e','#3f9bff','#8b5cf6')): R=1.25-.145*i; tube([(R*math.cos(a),0,-.45+R*math.sin(a)) for a in [math.pi*t/24 for t in range(25)]],.085,sh('r%d'%i,c))
    [join([el((k*.90+x,-.15,-.62+z),(r,.30,r*.8)) for x,z,r in((-.28,-.04,.28),(0,.10,.36),(.28,-.04,.28))],soft('c%d'%k,'#ffffff',.8,sheen=.5),.03,6) for k in(-1,1)]
def cricket():
    b=set(D.objects); cube((0,0,-.30),(.26,.10,.85),sh('bat','#f0bd78',.4),bevel=.09); cyl((0,0,.90),.10,.75,sh('grip','#12a36f',.5)); torus((0,0,.56),.11,.035,gold(),seg=48); cube((0,-.10,.05),(.18,.012,.22),sh('lab','#ff4f6d'),bevel=.01); q=group([o for o in D.objects if o not in b],'bat'); q.rotation_euler=(0,.62,0); ball((.72,-.25,-.62),.38,sh('ball','#d52f3f')); torus((.72,-.25,-.62),.383,.022,soft('seam','#ffffff'),(.3,.5,0),64)
def football():
    b=ball((0,0,0),1.05,sh('w','#ffffff',.3),seg=64); k=sh('k','#26334d',.3); p=(1+5**.5)/2; V=[Vector(v).normalized() for a in(-1,1) for v in((0,a,p),(0,a,-p),(a,p,0),(a,-p,0),(p,0,a),(-p,0,a))]; r=Matrix.Rotation(.45,4,'X')@Matrix.Rotation(.3,4,'Z') if 'Matrix' in globals() else None
    import mathutils; r=mathutils.Matrix.Rotation(.42,4,'X')@mathutils.Matrix.Rotation(.25,4,'Z')
    for v in V: v=r@v; o=cyl(tuple(v*1.01),.37,.10,k,tuple(v.to_track_quat('Z','Y').to_euler()),.03,5)
def books():
    for i,(c,w,a,x) in enumerate((('#3f7bff',1.05,.10,0),('#ff5a6e',.95,-.14,.05),('#ffb02e',.85,.18,-.05))):
        b=set(D.objects); cube((0,0,0),(w,.62,.20),sh('b%d'%i,c,.35),bevel=.06); cube((.06,-.04,0),(w*.97,.60,.13),soft('pg%d'%i,'#fff6e0',.8),bevel=.02); cube((-w*.6,-.625,0),(.05,.02,.17),gold(),bevel=.01); q=group([o for o in D.objects if o not in b],'k%d'%i); q.location=(x,0,-.72+.44*i); q.rotation_euler=(0,0,a)
    star((.1,-.1,.95),.36,gold())
def clapper():
    k=sh('k','#26334d',.35); w=sh('w','#ffffff',.35); cube((0,0,-.35),(1.05,.14,.66),k,bevel=.08); extrude([(-.26,.34),(.42,-.02),(-.26,-.38)],.05,gold(),.04,(0,-.20,-.38),R90)
    def bar(z,a):
        b=set(D.objects); cube((1.0,0,0),(1.05,.15,.16),k,bevel=.04); [extrude([(x,-.15),(x+.24,-.15),(x+.38,.15),(x+.14,.15)],.165,w,.005,(0,0,0),R90) for x in(.1,.62,1.14,1.6)]; q=group([o for o in D.objects if o not in b],'bar%s'%z); q.location=(-1.0,0,z); q.rotation_euler=(0,a,0)
    bar(.48,0); bar(.84,-.32)
def swords():
    for s,c in((1,'#ff4f6d'),(-1,'#2f9bff')):
        b=set(D.objects); cube((0,0,.45),(.15,.05,.95),mat('bl%d'%s,hexc('#e6eefb'),.15,.85,coat=1),bevel=.045); cone((0,0,1.36),(0,0,1.66),.16,.0).data.materials.append(mat('tp%d'%s,hexc('#e6eefb'),.15,.85)); cube((0,0,-.54),(.42,.11,.085),gold(),bevel=.05); cyl((0,0,-.84),.095,.50,sh('h'+c,c)); ball((0,0,-1.14),.15,gold()); q=group([o for o in D.objects if o not in b],'s%d'%s); q.rotation_euler=(0,s*.72,0); q.location=(-s*.10,-.08*s,-.12)
    m=mat('bolt',hexc('#ffd24a'),.2,.2,coat=1,emit=hexc('#ffd24a'),es=.3); extrude([(.12,.62),(-.40,-.06),(-.04,-.06),(-.16,-.62),(.40,.12),(.05,.12)],.08,m,.05,(0,-.45,.05),R90)
def tasks():
    cube((0,0,-.05),(.85,.10,1.08),sh('bd','#12a36f'),bevel=.14); cube((0,-.11,-.10),(.68,.02,.86),soft('pp','#fffaf0',.7),bevel=.04); cube((0,-.14,.95),(.34,.10,.14),gold(),bevel=.07)
    for i,c in enumerate(('#12a36f','#ff8a3d','#3f9bff')): z=.45-.50*i; ball((-.40,-.16,z),.155,sh('c%d'%i,c),(1,.5,1)); tube([(-.47,-.25,z),(-.42,-.25,z-.06),(-.32,-.25,z+.07)],.028,sh('ck','#ffffff')); tube([(-.12,-.15,z),(.46-.12*(i%2),-.15,z)],.055,soft('ln','#cfd6e2'))
    star((.78,-.25,-.82),.36,gold())
def tick():
    b=sh('bl','#1f8bff',.2); extrude([((1.05 if i%2 else .90)*math.cos(2*math.pi*i/24),(1.05 if i%2 else .90)*math.sin(2*math.pi*i/24)) for i in range(24)],.16,b,.10,(0,0,0),R90); tube([(-.42,-.34,.02),(-.10,-.34,-.32),(.46,-.34,.36)],.115,sh('w','#ffffff',.2)); torus((0,-.20,0),.80,.03,rim(),R90)
def wallet():
    m=sh('wl','#1aa37a',.35); cube((-.25,.10,.36),(.62,.05,.46),sh('nt','#9fe8b8',.6),(0,.12,0),.03); coin((.45,.05,.55),(0,0,.1),.8); cube((0,0,-.25),(1.05,.26,.72),m,bevel=.16); cube((0,-.20,.22),(1.02,.11,.20),sh('wl2','#0d7a5a',.35),bevel=.09); cube((.80,-.28,-.28),(.34,.12,.22),gold(),bevel=.10); ball((.68,-.42,-.28),.09,sh('bt','#ffffff'),(1,.5,1))
def medal():
    for s,c in((-1,'#ff4f6d'),(1,'#3f7bff')): cube((s*.36,.1,.78),(.22,.05,.62),sh('rb'+c,c,.5),(0,s*.45,0),.04)
    cyl((0,0,-.35),.82,.20,gold(),R90,.06); torus((0,-.10,-.35),.68,.05,rim(),R90,96); star((0,-.13,-.35),.46,rim(),d=.07)
def bag():
    m=sh('bg','#ff5c8a',.35); cube((0,0,-.28),(.90,.42,.82),m,bevel=.17); cube((0,0,.34),(.93,.45,.15),sh('bg2','#ff85a8',.35),bevel=.09); tube([(-.42,-.1,.42),(-.40,-.1,1.0),(0,-.1,1.22),(.40,-.1,1.0),(.42,-.1,.42)],.07,gold()); heart((0,-.46,-.28),.34,sh('hh','#ffffff'))
A=dict(coins=coins,dice=dice,mic=mic,note=note,moon=moon,flame=flame,rainbow=rainbow,cricket=cricket,football=football,books=books,clapper=clapper,swords=swords,tasks=tasks,tick=tick,wallet=wallet,medal=medal,bag=bag)
TURN=dict(tasks=.28,wallet=.22,bag=.35,clapper=.15,books=.25,swords=0,tick=.18,medal=.15)
out,size,smp=ARG[2],int(ARG[3]),int(ARG[4])
for n in ARG[5:] or A:
    reset(size,smp); A[n](); g=group([o for o in C.scene.objects if o.parent is None]); g.rotation_euler=(0,0,TURN.get(n,0)); studio(1); area((0,-7,-.3),170,5); cam((0,-12,2.2),(0,0,.05),100); render(f'{out}/{n}.png'); print('done',n,flush=True)
