# The New Year and ranking pictures: lion guardian, trophies, castle, couple, friends, frames and the icons of the bottom bar. python3 royal.py <this folder> <out> <size> <samples> names...
import sys; ARG=sys.argv[:]; sys.argv=[ARG[0],ARG[1]]; sys.path.insert(0,ARG[1]); from avatars import *
def gold(r=.18): return mat('gold',hexc('#ffc23a'),r,1)
def gem(loc,r,c): return ball(loc,r,mat('gem'+c,hexc(c),.05,coat=1,trans=.2,emit=hexc(c),es=.4),(1,.6,1),seg=32)
def crown_at(y,z,r,c='#ff3f6f'):
    g=gold(); torus((0,y,z),r,.07,g); n=7; v=[]
    for i in range(n):
        a=2*math.pi*i/n-math.pi/2; x,w=r*math.cos(a),y+r*math.sin(a); o=cone((x,w,z-.02),(x*1.18,y+(w-y)*1.18,z+.50),.17,.03); put(o,g); ball((x*1.2,y+(w-y)*1.2,z+.54),.075,g,seg=24); gem((x*1.06,y+(w-y)*1.06,z+.02),.07,c if i%2 else '#35d0ff')
def wings(m,m2,x0=.9,z0=-1.0,y=.45,R=1.5,n=6):
    for s in(-1,1):
        for row,(k,mm,L0) in enumerate(((n,m,R),(n-1,m2,R*.66),(n-2,m,R*.40))):
            for i in range(k):
                a=-.25+1.55*i/(k-1); L=L0*(1.05-.35*abs(i/(k-1)-.55)); p=[(s*x0*.7,y-.10*row,z0+.1*i)]
                for t in(.35,.7,1): p.append((s*(x0*.7+L*t*math.cos(a-.3*t)),y-.10*row+.06*t,z0+.1*i+L*t*math.sin(a+.05*t)))
                tube(p,.20,mm,[.8,1.25,1.2,.45])
def star_burst(R,m,n=16,y=1.0,z=0):
    for i in range(n):
        a=2*math.pi*i/n; r=R*(1 if i%2 else .72); o=cone((.3*math.cos(a),y,z+.3*math.sin(a)),(r*math.cos(a),y,z+r*math.sin(a)),.10,.0); put(o,m)
def guardian():
    """ELU's ranking guardian: a little golden lion with wings and a crown."""
    m=paws('#ffbe4a'); k=soft('mane','#c9581c',.6,sheen=.5); h=head(m,[el((.74*s,-.02,.74),(.24,.16,.25)) for s in(-1,1)]); animal_face(h); muzzle(h,'#fff1d6',nose='#5a2a1c')
    join([el((1.02*math.sin(a),.22,1.0*math.cos(a)),(.34,.34,.34)) for a in [2*math.pi*i/14 for i in range(14)]]+[el((0,.35,0),(.95,.55,.95))],k,.04,7)
    crown_at(.02,1.02,.52); torso('#0f8a63',leg='#0b5f47',shoe='#ffc83a',sk=m,arms=('hip','hip'),sleeve='#12a577')
    g=gold(); extrude([(-.30,.24),(0,.32),(.30,.24),(.27,-.10),(0,-.34),(-.27,-.10)],.03,g,.03,(0,-.44,-1.42),(math.pi/2-.08,0,0)); gem((0,-.52,-1.42),.13,'#ff3f6f'); [ball((s*.56,0,-1.14),.24,g,(1,1,.7)) for s in(-1,1)]
    w=mat('wing',hexc('#ffe9a8'),.28,.35,coat=.8); wings(w,mat('wing2',hexc('#ffc23a'),.2,.9),1.2,-1.05,.5,2.0,7)
def trophy():
    g=gold(.12); lathe([(.0,-1.0),(.62,-1.0),(.62,-.86),(.34,-.78),(.16,-.60),(.14,-.25),(.30,-.10),(.66,.10),(.86,.50),(.92,1.05),(.86,1.05),(.78,.55),(.0,.15)],g,96)
    for s in(-1,1): tube([(s*.80,0,.85),(s*1.30,0,.95),(s*1.34,0,.40),(s*.98,0,.10),(s*.62,0,.12)],.075,g)
    star((0,-.86,.62),.30,mat('st',hexc('#fff3c4'),.2,.3,coat=1),(math.pi/2+.22,0,0)); cyl((0,0,-1.20),.78,.34,soft('base','#0f6b4e',.25,coat=1),(0,0,0),.05); ball((0,0,1.02),.78,mat('glow',hexc('#ffe9a0'),.4,emit=hexc('#ffe27a'),es=1.2),(1,1,.08))
def castle(p1='#ff9cc6',p2='#ffd7e8',roof='#e8457f',win='#fff0a8'):
    w=soft('wall',p2,.5); w2=soft('wall2',p1,.5); r=soft('roof',roof,.3,coat=.8); g=gold(); y=mat('win',hexc(win),.4,emit=hexc(win),es=1.5)
    def tower(x,d,R,z0,h,m,hat=1.0,flag=True):
        cyl((x,d,z0+h/2),R,h,m,(0,0,0),.03); torus((x,d,z0+h),R*1.06,R*.13,g,seg=64); cyl((x,d,z0+h+hat*.5),R*1.22,hat,r,(0,0,0),.02,64,.02); ball((x,d,z0+h+hat+.04),R*.14+.02,g,seg=24)
        for k in range(max(1,int(h/.8))): q=ball((x,d-R*.98,z0+h-.38-.75*k),R*.26,y,(1,.3,1.5),seg=24)
    cube((0,.2,-.55),(1.45,.55,.75),w,bevel=.06); [cube((-1.35+.45*i,-.33,.28),(.12,.10,.12),w2,bevel=.03) for i in range(7)]
    tower(-1.55,.0,.42,-1.3,2.2,w2,1.0); tower(1.55,.0,.42,-1.3,2.2,w2,1.0); tower(-.72,.35,.36,-.2,1.9,w,1.0); tower(.72,.35,.36,-.2,1.9,w,1.0); tower(0,.45,.50,0,2.5,w2,1.35)
    d=soft('door','#b0305f',.4,coat=.5); q=ball((0,-.38,-.80),.40,d,(1,.18,1.45)); torus((0,-.40,-.80),.42,.05,g,(math.pi/2,0,0)).scale=(1,1.45,1); heart((0,-.52,.12),.26,soft('hh','#ff3f7f',.2,coat=1))
    for x in(-2.0,-1.2,-.7,.7,1.2,2.0): join([el((x,-.45,-1.28),(.36,.28,.22)),el((x+.16,-.55,-1.22),(.2,.2,.2))],soft('bush%s'%x,'#ff8fbd' if abs(x)>1 else '#ffb9d6',.7,sheen=.4),.04,5)
    join([el((x,0,-1.42),(.75,.55,.24)) for x in(-1.9,-1,0,1,1.9)],soft('cloud','#ffffff',.9,sheen=.5),.05,8)
def pose(fn,x,rot,s=1,z=0):
    before=set(D.objects); fn(); g=group([o for o in D.objects if o not in before],'p'+str(x)); g.location=(x,0,z); g.rotation_euler=(0,0,rot); g.scale=(s,)*3; return g
def prince():
    s=skin('#d9a277'); h=head(s,ears()); face(h,brow='#1b110d'); join([shell(lambda x:.48+.16*x-.12*abs(x)),el((-.35,-.55,.72),(.42,.30,.24),(0,-.3,0))],soft('hair','#2a1a16',.3,coat=.7)); crown_at(.05,.96,.46,'#35d0ff')
    torso('#ffffff',leg='#3d4f9f',shoe='#2b3470',sk=s,arms=('down','hold'),sleeve='#ffffff'); g=gold(); [ball((k*.56,0,-1.14),.22,g,(1,1,.6)) for k in(-1,1)]; [ball((0,-.42+.01*i,-1.22-.16*i),.04,g,seg=20) for i in range(3)]; join([el((0,.38,-1.60),(.66,.10,.74))],soft('cape','#4b6bff',.6,sheen=.4),.03,6)
def princess():
    s=skin('#eab68f'); h=head(s); face(h,lash=True,brow='#6b3a22',smile='line'); k=soft('hair','#7a3f26',.35,coat=.6); join([shell(lambda x:(.40+.10*math.cos(x*3)) if abs(x)<.74 else -.70,1.10,-.80),*[el((.96*x,.12,-.50-.28*i),(.25-.02*i,.30,.30)) for x in(-1,1) for i in range(3)]],k); crown_at(.05,.98,.42)
    torso('#ff8fc2',leg='#ffe3f0',shoe='#ff5c9a',sk=s,arms=('hold','down'),skirt='#ff6fae'); lathe([(.50,-1.70),(.95,-2.38),(.90,-2.40),(.42,-1.70)],soft('gown','#ffb3d6',.6,sheen=.5),120,wave=lambda a,z:1+.05*math.sin(a*12)*(z<-2)); heart((0,-.44,-1.38),.14,soft('ht','#ffffff',.2,coat=1),(math.pi/2-.1,0,0))
def couple_():
    pose(prince,-.98,.22); pose(princess,.98,-.22); m=mat('hg',hexc('#ff4f8d'),.15,coat=1,emit=hexc('#ff4f8d'),es=.25); heart((0,-.2,1.35),.50,m); heart((-.70,0,1.95),.20,m); heart((.72,0,1.90),.24,m)
def santa_hat(c='#e5303f'):
    join([el((0,.02,.86),(.76,.72,.36)),el((.26,.02,1.20),(.46,.44,.34)),el((.66,.02,1.36),(.28,.26,.22)),el((.94,.0,1.22),(.17,.17,.17))],soft('hat',c,.75,sheen=.6),.035,8); torus((0,.0,.66),.80,.16,soft('fur','#ffffff',.95,sheen=.8),(.05,0,0),96); ball((1.04,-.02,1.02),.19,soft('pom','#ffffff',.95,sheen=.8))
def duo():
    pose(panda,-.95,.15); pose(tiger,.95,-.15)
    for t in(-.95,.95):
        before=set(D.objects); santa_hat('#12a36f' if t<0 else '#e5303f'); group([o for o in D.objects if o not in before],'h%s'%t).location=(t,0,.06)
def icon_house(snow=True):
    w=soft('w','#ffe7b0',.5); r=soft('r','#12a36f',.3,coat=.9); g=gold(); cube((0,0,-.30),(.85,.60,.62),w,bevel=.10); o=extrude([(-1.2,.20),(0,1.15),(1.2,.20),(1.0,.02),(0,.80),(-1.0,.02)],.66,r,.07,(0,0,0),(math.pi/2,0,0)); cube((0,-.60,-.48),(.25,.06,.42),soft('d','#c4462a',.4),bevel=.06); ball((.14,-.68,-.48),.05,g); [torus((0,-.64,.34),.20,.06,g,(math.pi/2,0,0),48)]; ball((0,-.58,.34),.19,mat('win',hexc('#fff0a8'),.3,emit=hexc('#ffe27a'),es=1.2),(1,.2,1))
    if snow: join([el((x,-.05,z),(.28,.72,.12)) for x,z in((-.85,.52),(-.45,.86),(0,1.18),(.45,.86),(.85,.52))],soft('snow','#ffffff',.9,sheen=.6),.04,6)
def icon_pad():
    m=soft('pad','#12a36f',.25,coat=1); d=soft('dk','#ffffff',.3,coat=.8); join([el((-.72,0,-.05),(.50,.28,.58)),el((.72,0,-.05),(.50,.28,.58)),el((0,0,.18),(.85,.26,.40))],m,.03,6); cube((-.55,-.30,.18),(.24,.06,.075),d,bevel=.03); cube((-.55,-.30,.18),(.075,.06,.24),d,bevel=.03)
    for x,z,c in((.55,.42,'#ffd24a'),(.80,.18,'#ff5c7a'),(.30,.18,'#4bc8ff'),(.55,-.06,'#ffffff')): ball((x,-.28,z),.115,soft('b'+c,c,.2,coat=1),(1,.6,1))
    star((0,-.28,.30),.17,gold()); torus((0,0,.58),.30,.05,gold(),(math.pi/2,0,0),64)
def icon_star():
    g=mat('g',hexc('#ffc23a'),.18,.55,coat=1); star((0,0,0),1.05,g,d=.16).data.bevel_depth=.14; star((0,-.30,0),.55,mat('g2',hexc('#fff0b0'),.2,.2,coat=1),d=.05); [ball((x,-.1,z),r,soft('p%s'%x,c,.2,coat=1)) for x,z,r,c in((-.95,.75,.16,'#12a36f'),(1.0,.62,.13,'#ff5c7a'),(.82,-.86,.16,'#4bc8ff'))]
def icon_chat():
    m=soft('m','#12a36f',.25,coat=1); w=soft('w','#ffffff',.25,coat=1); a=join([el((-.18,.15,.22),(.92,.34,.66)),el((-.72,.15,-.42),(.22,.18,.22),(0,.6,0))],m,.03,7); join([el((.38,-.30,-.25),(.66,.26,.46)),el((.80,-.30,-.68),(.16,.14,.16))],w,.025,7); [ball((.38+.24*k,-.56,-.25),.075,gold(),seg=24) for k in(-1,0,1)]; heart((-.38,-.20,.40),.22,soft('h','#ffd24a',.2,coat=1))
def icon_me(hat=True):
    panda(); [D.objects.remove(o) for o in list(D.objects) if o.type!='LIGHT' and max((o.matrix_world@Vector(c)).z for c in o.bound_box)<-.62 and o.type in('MESH','CURVE')]; santa_hat('#e5303f') if hat else crown_at(.02,.90,.46)
METAL=dict(g=('#ffc23a','#ff3f6f','#fff0b0'),s=('#d3dfea','#3aa0ff','#ffffff'),b=('#e0945a','#12a36f','#ffd9b8'))
def leaf(x,z,a,L,m,y=-.05):
    o=join([el((0,0,0),(L,.07,L*.38)),el((L*.55,0,0),(L*.62,.05,L*.20))],m,.02,3); o.location=(x,y,z); o.rotation_euler=(0,-a,0); return o
def ring_frame(k,top):
    """Goes around a picture on the podium."""
    c,j,l=METAL[k]; g=mat('g',hexc(c),.16,1); lm=mat('l',hexc(l),.25,.6,coat=1); torus((0,0,0),1.14,.10,g,(math.pi/2,0,0)); torus((0,-.06,0),1.27,.045,lm,(math.pi/2,0,0)); [ball((1.27*math.cos(a),-.1,1.27*math.sin(a)),.06,lm,seg=20) for a in [2*math.pi*i/20 for i in range(20)]]
    for s in(-1,1):
        for i in range(6 if top>1 else 5): a=-1.25+.36*i; leaf(s*1.34*math.cos(a),1.34*math.sin(a),(a+1.25) if s>0 else math.pi-(a+1.25),.24+.02*i,g if i%2 else lm)
    if top>2:
        for s in(-1,1):
            for i in range(5): a=.12+.24*i; L=.95-.12*abs(i-2); tube([(s*1.2,.10,-.35+.16*i),(s*(1.2+L*.5*math.cos(a)),.12,-.35+.16*i+L*.6*math.sin(a)),(s*(1.2+L*math.cos(a)),.12,-.30+.16*i+L*math.sin(a+.25))],.11,lm if i%2 else g,[.9,1.2,.3])
    for a in(0,math.pi): pass
    gem((0,-.20,-1.24),.20,j); torus((0,-.14,-1.24),.20,.045,g,(math.pi/2,0,0),48)
    if top>1: before=set(D.objects); crown_at(0,0,.42,j); o=[x for x in D.objects if x not in before]; [x.data.materials.__setitem__(0,g) for x in o if x.data.materials and x.data.materials[0].name.startswith('gold')]; q=group(o,'cr'); q.location=(0,-.02,1.26); q.rotation_euler=(.25,0,0)
    else: gem((0,-.2,1.26),.17,j); torus((0,-.14,1.26),.18,.045,g,(math.pi/2,0,0),48)
def card_frame(k,top):
    """Goes around a room's picture."""
    c,j,l=METAL[k]; g=mat('g',hexc(c),.18,1); lm=mat('l',hexc(l),.25,.6,coat=1); R,q=1.22,.30; P=[]
    for cx,cz,a0 in((R-q,R-q,0),(-R+q,R-q,1),(-R+q,-R+q,2),(R-q,-R+q,3)): P+=[(cx+q*math.cos(math.pi/2*(a0+t/8)),cz+q*math.sin(math.pi/2*(a0+t/8))) for t in range(9)]
    def loop(f,r,m,y): c=D.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=8; s=c.splines.new('POLY'); s.use_cyclic_u=True; s.points.add(len(P)-1); [setattr(s.points[i],'co',(x*f,y,z*f,1)) for i,(x,z) in enumerate(P)]; o=D.objects.new('t',c); C.scene.collection.objects.link(o); c.materials.append(m)
    loop(1,.085,g,0); loop(1.075,.035,lm,-.05)
    for sx in(-1,1):
        for sz in(-1,1):
            for i,(dx,dz,a) in enumerate(((-.42,.10,2.9),(-.12,.13,2.3),(.10,-.10,-1.0),(.10,-.42,-1.5))): an=math.atan2(sz*math.sin(a),sx*math.cos(a)); leaf(sx*(1.17+dx),sz*(1.17+dz),an,.20,g if i%2 else lm,-.10)
            gem((sx*1.20,-.16,sz*1.20),.11,j)
    gem((0,-.14,-1.28),.13,j); torus((0,-.10,-1.28),.14,.035,g,(math.pi/2,0,0),48)
    if top>2: before=set(D.objects); crown_at(0,0,.30,j); o=[x for x in D.objects if x not in before]; q=group(o,'cr'); q.location=(0,-.05,1.27); q.scale=(.9,.9,.8); q.rotation_euler=(.25,0,0)
ALL3=dict(**{f'ring{i+1}':(lambda k=k,t=t:ring_frame(k,t)) for i,(k,t) in enumerate((('g',3),('s',2),('b',1)))},**{f'card{i+1}':(lambda k=k,t=t:card_frame(k,t)) for i,(k,t) in enumerate((('g',3),('s',2),('b',1)))},guardian=guardian,trophy=trophy,castle=castle,couple=couple_,duo=duo,nav_room=icon_house,nav_game=icon_pad,nav_moments=icon_star,nav_chats=icon_chat,nav_me=icon_me,nav_room2=lambda:icon_house(False),nav_me2=lambda:icon_me(False))
CAM=dict(**{f'ring{i}':((0,-14,0),(0,0,.12),92) for i in(1,2,3)},**{f'card{i}':((0,-14,0),(0,0,0),100) for i in(1,2,3)},guardian=((0,-16,.5),(0,0,-.35),88),trophy=((0,-12,1.6),(0,0,-.08),95),castle=((0,-15,1.6),(0,0,.75),82),couple=((0,-17,.3),(0,0,-.30),96),duo=((0,-17,.3),(0,0,-.35),96),nav_me2=((0,-13,.3),(0,0,.28),112),nav_me=((0,-13,.3),(.05,0,.28),112))
out,size,smp=ARG[2],int(ARG[3]),int(ARG[4])
for n in ARG[5:] or ALL3:
    reset(size,smp); random.seed(3); ALL3[n](); roots=[o for o in C.scene.objects if o.parent is None]; g=group(roots); studio(1); area((0,-7,-.3),170,5)
    if n in('nav_room','nav_room2','nav_game','nav_chats'): g.rotation_euler=(0,0,.35 if n!='nav_game' else .12)
    l,t,f=CAM.get(n,((0,-12,2.2),(0,0,.05),100)); cam(l,t,f); render(f'{out}/{n}.png'); print('done',n,flush=True)
