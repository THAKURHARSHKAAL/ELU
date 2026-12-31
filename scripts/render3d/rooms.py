# Room wallpapers (portrait) and seat pictures. python rooms.py out samples name...
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
def sky(stops,tex=None):
    w=C.scene.world; nt=w.node_tree; nt.nodes.clear(); tc=nt.nodes.new('ShaderNodeTexCoord'); sep=nt.nodes.new('ShaderNodeSeparateXYZ'); r=nt.nodes.new('ShaderNodeValToRGB'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-.25; mr.inputs[2].default_value=.75; bg=nt.nodes.new('ShaderNodeBackground'); out=nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(tc.outputs['Generated'],sep.inputs[0]); nt.links.new(sep.outputs[2],mr.inputs[0]); nt.links.new(mr.outputs[0],r.inputs[0]); e=r.color_ramp.elements; e[0].position,e[0].color=stops[0][0],(*hexc(stops[0][1]),1); e[1].position,e[1].color=stops[-1][0],(*hexc(stops[-1][1]),1)
    for p,c in stops[1:-1]: x=e.new(p); x.color=(*hexc(c),1)
    last=r.outputs[0]
    if tex:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=tex[0]; n.inputs['Detail'].default_value=9; n.inputs['Distortion'].default_value=1.3; q=nt.nodes.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position=.48; q.color_ramp.elements[0].color=(0,0,0,1); q.color_ramp.elements[1].position=.80; q.color_ramp.elements[1].color=(*hexc(tex[1]),1); a=nt.nodes.new('ShaderNodeMixRGB'); a.blend_type='ADD'; a.inputs[0].default_value=1
        nt.links.new(tc.outputs['Generated'],n.inputs[0]); nt.links.new(n.outputs[0],q.inputs[0]); nt.links.new(last,a.inputs[1]); nt.links.new(q.outputs[0],a.inputs[2]); last=a.outputs[0]
    nt.links.new(last,bg.inputs[0]); nt.links.new(bg.outputs[0],out.inputs[0])
glow=lambda n,c,s=4: mat(n,(0,0,0),1,emit=hexc(c),es=s)
def stars(n,y,x,z0,z1,m,r=(.02,.07)):
    for i in range(n): ball((random.uniform(-x,x),y+random.uniform(0,2),random.uniform(z0,z1)),random.uniform(*r),m,seg=8)
def ground(m,size=60,n=0,amp=0,f=.5,loc=(0,0,0),fn=None):
    if not n: bpy.ops.mesh.primitive_plane_add(size=size,location=loc); return put(C.object,m,False)
    from mathutils import noise
    v=[];fc=[]
    for i in range(n+1):
        for j in range(n+1): x,y=(i/n-.5)*size,(j/n-.5)*size; v.append((x,y,fn(x,y) if fn else amp*noise.noise(Vector((x*f,y*f,3)))))
    for i in range(n):
        for j in range(n): a=i*(n+1)+j; fc.append((a,a+n+1,a+n+2,a+1))
    return mesh(v,fc,m,loc=loc)
def water(c,rough=.06): return bump(mat('water',hexc(c),rough,.2,coat=1),3,.12)
def palace():
    random.seed(4); sky([(0,'#3a1f6b'),(.32,'#5b2f8f'),(.5,'#2a1c5e'),(1,'#0c0c2e')]); ground(water('#14103a')); st=mat('st',hexc('#7f6bd0'),.5); st2=mat('st2',hexc('#5a48a8'),.5); gd=mat('gd',hexc('#ffc55a'),.2,1); win=glow('w','#ffc46b',7); ball((2.6,34,17.5),3.1,glow('moon','#fff0c8',2.2)); stars(110,40,22,7,40,glow('s','#ffffff',5))
    def dome(x,y,h,r,m):
        cyl((x,y,h/2),r,h,m,bevel=.05); lathe([(r*1.12,h),(r*1.12,h+.12*r),(r*.98,h+.15*r),(r*1.18,h+.6*r),(r*1.05,h+1.1*r),(r*.6,h+1.55*r),(r*.2,h+1.85*r),(.02,h+2.2*r)],gd if r>1 else m,loc=(x,y,0)); cyl((x,y,h+2.35*r),.03*r+.02,.6*r,gd); ball((x,y,h+2.6*r),.08*r+.03,gd)
        for a in range(-2,3):
            t=-math.pi/2+a*.42; o=ball((x+r*1.0*math.cos(t),y+r*1.0*math.sin(t),h*.55),.16*r+.05,win,(.7,.5,2.0),seg=20)
    cube((0,17,1.5),(7,2,1.5),st2); dome(0,16,4.6,2.1,st); dome(-3.9,16,3.4,1.15,st); dome(3.9,16,3.4,1.15,st); dome(-6.2,15,6.6,.55,st2); dome(6.2,15,6.6,.55,st2)
    for i in range(-6,7): ball((i*1.02,14.97,1.35),.3,win,(.8,.25,1.7),seg=20)
    for i in range(9): x=random.uniform(-5,5); y=random.uniform(3,11); lathe([(0.02,0),(.17,.02),(.2,.16),(.13,.3)],glow('l%d'%i,'#ffae4a',5),24,(x,y,.02))
    area((3,-4,14),900,8,(.7,.75,1),(0,16,3)); area((0,8,2),260,6,(1,.6,.35),(0,16,4)); cam((0,-7,2.9),(0,16,7.2),40)
def desert():
    random.seed(2); from mathutils import noise
    sky([(0,'#ff9a52'),(.27,'#ffb266'),(.36,'#ff7d6b'),(.55,'#a44a8c'),(1,'#33205f')]); sand=bump(mat('sand',hexc('#e39a55'),.9),60,.25); ground(sand,90,170,fn=lambda x,y: 1.5*noise.noise(Vector((x*.09,y*.12,1)))+.5*abs(noise.noise(Vector((x*.3+y*.15,y*.1,5))))-(1.1 if abs(x)<8 and y<4 else 0),loc=(0,30,0))
    pm=bump(mat('py',hexc('#d98a4a'),.85),14,.6,'ShaderNodeTexBrick' if False else 'ShaderNodeTexNoise')
    for x,y,s in((-4.2,34,7.5),(5.8,42,9),(1.4,27,3.4)): mesh([(-s,-s,0),(s,-s,0),(s,s,0),(-s,s,0),(0,0,s*1.25)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],pm,False,loc=(x,y,-.6)).rotation_euler=(0,0,.5)
    ball((-1.2,80,19),4.6,glow('sun','#ffe2a0',3.2)); stars(60,85,40,40,75,glow('s','#ffe9ff',4),(.05,.14))
    tr=mat('tr',hexc('#6b4226'),.8); lf=mat('lf',hexc('#2f7a4a'),.6)
    for x,y,h in((-3.6,11,3.4),(-4.5,13,2.6),(4.2,12,3.0)):
        tube([(x,y,-.6),(x+.15,y,h*.5),(x+.5,y,h)],.11,tr)
        for k in range(9): a=k*.7; tube([(x+.5,y,h),(x+.5+.7*math.cos(a),y+.7*math.sin(a),h+.42),(x+.5+1.35*math.cos(a),y+1.35*math.sin(a),h-.3)],.10,lf,[1,1.3,.1])
    area((-12,40,16),9000,8,(1,.62,.35),(0,20,0)); area((6,-6,12),700,8,(.6,.5,1),(0,14,0)); cam((0,-5,3.2),(0,30,9.8),40)
def stage():
    random.seed(5); sky([(0,'#090616'),(1,'#120a2e')]); ground(mat('fl',hexc('#120b28'),.12,.4,coat=1)); wall=mat('wl',hexc('#1b1040'),.6); cube((0,15,8),(12,.3,9),wall)
    cols=['#ff4fa8','#6a7bff','#37e0d8','#ffb84a']
    for i,R in enumerate((5.4,4.4,3.4,2.4)): torus((0,14.4-i*.25,6.4),R,.085,glow('n%d'%i,cols[i],7),(math.pi/2,0,0))
    cyl((0,11,.25),5.2,.5,mat('pl',hexc('#2a1a66'),.25,.3,coat=1),bevel=.08); torus((0,11,.5),5.1,.07,glow('r','#ff4fa8',7)); cyl((0,11,.62),3.5,.3,mat('pl2',hexc('#3a2490'),.25,.3,coat=1),bevel=.06); torus((0,11,.77),3.4,.05,glow('r2','#37e0d8',7))
    b=ball((0,8.5,10.4),1.05,mat('db',(.9,.92,1),.08,1),seg=28); 
    for p in b.data.polygons: p.use_smooth=False
    cyl((0,8.5,12.4),.03,3,mat('wr',(.2,.2,.3),.4,1))
    for i in range(26): s=random.choice((-1,1)); h=random.uniform(.8,4.5); x=s*(4.0+(i%7)*.42); cyl((x,13.6,h/2+.2),.12,h,glow('e%d'%i,cols[i%4],2.4),bevel=.03)
    for s in(-1,1):
        for k in range(3): cube((s*5.0,9.5,1.1+k*1.75),(.85,.6,.82),mat('sp',hexc('#17122e'),.4)); cyl((s*5.0,8.88,1.1+k*1.75),.58,.1,mat('co',hexc('#3b3370'),.35,.6),(math.pi/2,0,0)); torus((s*5.0,8.82,1.1+k*1.75),.58,.04,glow('ec%d%d'%(s,k),cols[k],5),(math.pi/2,0,0),48)
    area((0,2,12),260,4,(.8,.6,1),(0,12,1)); area((-6,4,9),260,2,(1,.3,.7),(0,11,0)); area((6,4,9),260,2,(.2,.8,1),(0,11,0)); cam((0,-6,3.4),(0,12,5.9),38)
def heart(loc,s,m,rot):
    N,K=72,12; v=[];f=[]
    for k in range(2*K+1):
        a=-math.pi/2+math.pi*k/(2*K); r,d=math.cos(a)**.7 if 0<k<2*K else 0,math.sin(a)
        for i in range(N): t=2*math.pi*i/N; v.append((r*16*math.sin(t)**3/15,r*(13*math.cos(t)-5*math.cos(2*t)-2*math.cos(3*t)-math.cos(4*t))/15+(1-r)*.12,d*.42))
    for k in range(2*K):
        for i in range(N): a=k*N+i; b=k*N+(i+1)%N; f.append((a,b,b+N,a+N))
    o=mesh(v,f,m,sub=1); o.location=loc; o.rotation_euler=rot; o.scale=(s,s,s); return o
def rose():
    random.seed(11); sky([(0,'#c8356f'),(.4,'#e8679a'),(.65,'#8f2c72'),(1,'#3c1450')]); ms=[mat('h1',hexc('#ff4d7d'),.18,coat=1),mat('h2',hexc('#ff9ab8'),.2,coat=1),mat('h3',hexc('#ffd0dd'),.25,coat=1),mat('h4',hexc('#c81e55'),.15,coat=1)]
    for i in range(34):
        x,z=random.uniform(-4.6,4.6),random.uniform(-7.6,8.4); y=random.uniform(0,12); s=random.uniform(.35,.95)*(1.25 if z>3 else .8)
        if abs(x)<2.6 and -4.5<z<2 : y+=9; s*=.7
        heart((x*(1+y*.05),y,z*(1+y*.05)),s,ms[i%4],(math.pi/2+random.uniform(-.4,.4),random.uniform(-.7,.7),random.uniform(-.7,.7)))
    pm=mat('pt',hexc('#ff6f98'),.45,sheen=.6)
    for i in range(44): ball((random.uniform(-6,6),random.uniform(-2,9),random.uniform(-8,9)),random.uniform(.10,.25),pm,(1,.75,.22),(random.random()*3,random.random()*3,0),20)
    for i in range(30): ball((random.uniform(-7,7),14,random.uniform(-10,12)),random.uniform(.05,.16),glow('g%d'%i,'#ffe0b8',3),seg=10)
    area((-6,-8,9),1300,5,(1,.9,.85)); area((7,-3,-4),600,5,(1,.5,.8)); area((0,10,8),900,5,(1,.7,.9)); cam((0,-16,.6),(0,0,.4),46)
def galaxy():
    random.seed(8); sky([(0,'#0b0628'),(.5,'#1d0f52'),(1,'#070318')],(1.7,'#8a35c9')); stars(260,40,30,-34,44,glow('s','#ffffff',5),(.03,.12)); p=bump(mat('pl',hexc('#ff8f5a'),.55),2.2,.5); ball((-3.2,14,8.4),3.3,p,seg=96); ring=mat('ri',hexc('#ffd9a0'),.4)
    for R,w in((4.6,.26),(5.3,.20),(5.9,.10)): o=lathe([(R-w,0),(R+w,.01),(R+w,-.02),(R-w,-.02)],ring,128,(-3.2,14,8.4)); o.rotation_euler=(.42,.34,0)
    ball((4.4,18,1.2),1.35,bump(mat('p2',hexc('#4ad6d0'),.5),4,.4),seg=64); ball((3.0,9,11.8),.62,mat('p3',hexc('#d58bff'),.45),seg=48); g=bump(mat('mo',hexc('#6f5ea8'),.9),3,1); ball((0,9,-17.6),12.4,g,seg=128)
    for i in range(10): a=random.uniform(-.5,.5); r=random.uniform(.15,.55); torus((12.4*math.sin(a),9-3.2-random.random()*2,-17.6+12.2*math.cos(a)*.97),r,r*.28,g,(random.uniform(-.3,.3),0,0),40)
    area((-14,-6,16),4200,6,(1,.85,.7),(-3,14,8)); area((12,4,4),900,6,(.6,.4,1),(0,12,-4)); cam((0,-14,1.6),(0,10,2.6),42)
def lake():
    random.seed(3); from mathutils import noise
    sky([(0,'#ffd2b0'),(.26,'#ffc2b8'),(.42,'#a9b9ee'),(1,'#3b5bb8')]); ground(water('#2a6fa8',.04),120,loc=(0,40,0))
    m=mat('mt',hexc('#54639a'),.9); nt=m.node_tree; b=nt.nodes['Principled BSDF']; tc=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); r=nt.nodes.new('ShaderNodeValToRGB'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[2].default_value=15; ns=nt.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=.7; ad=nt.nodes.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=5; nt.links.new(tc.outputs['Object'],sp.inputs[0]); nt.links.new(tc.outputs['Object'],ns.inputs[0]); nt.links.new(ns.outputs[0],ad.inputs[0]); nt.links.new(sp.outputs[2],ad.inputs[2]); nt.links.new(ad.outputs[0],mr.inputs[0]); nt.links.new(mr.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color']); e=r.color_ramp.elements; e[0].color=(*hexc('#2f5a4c'),1); e[0].position=.12; e[1].color=(1,1,1,1); e[1].position=.62; x=e.new(.32); x.color=(*hexc('#5a6796'),1); x=e.new(.5); x.color=(*hexc('#7f8cbb'),1)
    def hills(x,y):
        d=max(0,min(1,(y+6)/16))*max(0,1-abs(y-6)/34); r=sum(abs(noise.noise(Vector((x*f*.075,y*f*.075,7))))*a for f,a in((1,1),(2.1,.5),(4.3,.26),(9,.12))); return d*(20*(1-r*1.35)*(.55+.45*min(1,abs(x+2)/16))) -1.4
    ground(m,86,230,fn=hills,loc=(0,62,0))
    pm=[mat('p%d'%i,hexc(c),.8) for i,c in enumerate(('#1f5a4a','#2b6e58','#174639'))]; sh=mat('sh',hexc('#2e5a48'),.95)
    for s in(-1,1):
        ball((s*8.6,12,-1.0),4.2,sh,(1.1,1.8,.42))
        for i in range(17): x=s*random.uniform(3.7,8.6); y=random.uniform(6.5,17); h=random.uniform(1.4,3.4); z=max(-.05,.75*(abs(x)-4.4)*.35); [cyl((x,y,z+h*(.32+.24*k)),h*(.27-.065*k),h*.46,pm[i%3],r2=.01,v=14) for k in range(3)]
    ball((3.0,110,27),3.4,glow('sun','#fff1d0',3)); area((20,70,40),16000,14,(1,.82,.66),(0,50,4)); area((-14,-6,16),1700,10,(.75,.82,1),(0,30,0)); cam((0,-6,2.9),(0,40,10.2),36)
def cinema():
    sky([(0,'#0a0305'),(1,'#1a0709')]); cur=mat('cu',hexc('#a3122a'),.75,sheen=.8); flr=mat('fl',hexc('#2a0a10'),.5); ground(flr); cube((0,16,7),(12,.2,9),mat('bk',hexc('#1c0a10'),.7))
    def curtain(x0,x1,y,z0,z1,n=150):
        v=[];f=[]
        for i in range(n+1):
            t=i/n; x=x0+(x1-x0)*t; 
            for k in range(9): u=k/8; a=.28*math.sin(t*(x1-x0)*5.2)*(1-.25*u); v.append((x+(.35 if x0<0 else -.35)*(-math.sin(u*math.pi)*.8)*(t if x0<0 else 1-t),y+a,z0+(z1-z0)*u))
        for i in range(n):
            for k in range(8): a=i*9+k; f.append((a,a+9,a+10,a+1))
        mesh(v,f,cur)
    curtain(-8,-3.7,13,0,16); curtain(3.7,8,13,0,16); curtain(-8,8,12.4,11.6,16,220); gd=mat('gd',hexc('#ffc55a'),.25,1); cyl((0,12.0,11.55),.07,16,gd,(0,math.pi/2,0))
    for i in range(-7,8): ball((i*1.0,11.95,11.35),.12,glow('b%d'%i,'#ffd48a',5),seg=16)
    for s in(-1,1):
        for z in(3.2,7.2): ball((s*4.4,8,z),.2,glow('la%d%d'%(s,z),'#ffb65a',7),(1,1,1.6),seg=20); area((s*4.4,7.6,z+.3),60,.8,(1,.65,.35),(s*4.6,13,z+2))
    area((0,2,12),520,6,(1,.85,.8),(0,13,6)); area((0,6,1),130,5,(1,.4,.35),(0,13,3)); cam((0,-8,4.4),(0,13,6.6),40)
# ---- seats ----
def base_seat(c,trim,back=1.0,arms=True):
    m=mat('v',hexc(c),.42,sheen=.5,coat=.3); t=mat('t',hexc(trim),.22,1); cube((0,0,-.45),(.72,.62,.16),m,bevel=.14); o=cube((0,.52,.25*back),(.74,.15,.80*back),m,(-.10,0,0),.15)
    if arms:
        for s in(-1,1): cube((s*.80,-.02,-.22),(.13,.60,.30),m,bevel=.12); ball((s*.80,-.62,-.02),.12,t,seg=24)
    for x in(-.6,.6):
        for y in(-.45,.5): cyl((x,y,-.78),.065,.36,t,r2=.09)
    return m,t
def throne():
    m,t=base_seat('#7a1fb0','#ffc84a',1.35)
    pts=[(-.86,-.2),(-.86,1.15),(-.62,.95),(-.36,1.45),(0,1.75),(.36,1.45),(.62,.95),(.86,1.15),(.86,-.2)]; extrude(pts,.05,t,.05,(0,.74,.2),(math.pi/2-.10,0,0))
    for x,z,r in((-.80,1.55,.12),(.80,1.55,.12),(0,2.12,.17)): ball((x,.86,z),r,mat('gm%d'%(x*10),hexc('#ff4f86' if x else '#4fe0ff'),.05,.1,coat=1),seg=28)
def heartseat(): 
    m=mat('h',hexc('#ff4f86'),.32,sheen=.5,coat=.6); w=mat('w',hexc('#ffd9e6'),.3,coat=.6); heart((0,.45,.38),1.02,m,(math.pi/2-.08,0,0)); ball((0,-.05,-.48),.86,w,(1,.8,.36)); cyl((0,0,-.86),.42,.2,mat('t',hexc('#ffc84a'),.2,1))
def bloom():
    a=mat('p',hexc('#ff9ecb'),.45,sheen=.6,coat=.3); b=mat('p2',hexc('#ffd0e4'),.45,sheen=.6); 
    for k in range(7): t=math.pi*(k/6)-.0; ball((.78*math.cos(t),.40,.10+.78*math.sin(t)),.46,a if k%2 else b,(1.1,.36,.62),(0,-t,0))
    ball((0,.2,.05),.55,mat('y',hexc('#ffd24a'),.4,coat=.5),(1,.5,1)); ball((0,-.1,-.5),.80,b,(1,.85,.33)); cyl((0,0,-.84),.13,.4,mat('g',hexc('#3f9e5c'),.5)); 
    for s in(-1,1): ball((s*.42,-.1,-.88),.36,mat('l%d'%s,hexc('#4fb86e'),.45),(1.2,.6,.2),(0,s*.4,0))
def crystal():
    c=mat('c',hexc('#8fe6ff'),.04,0,.85,1.45,coat=1); d=mat('d',hexc('#c9a6ff'),.05,0,.8,coat=1); random.seed(6)
    for i,(x,h,r) in enumerate(((-.72,1.0,.22),(-.40,1.5,.26),(0,1.95,.30),(.40,1.5,.26),(.72,1.0,.22))): cyl((x,.42,-.5+h/2),r,h,(c,d)[i%2],v=6,bevel=.02); cyl((x,.42,-.5+h+.17),r,.34,(c,d)[i%2],v=6,r2=.02,bevel=.01)
    cyl((0,-.05,-.52),.84,.26,c,v=8,bevel=.05); cyl((0,-.05,-.80),.52,.3,d,v=8,bevel=.04); ball((0,-.05,-.3),.2,glow('g','#bff4ff',2),seg=16)
def sofa():
    m,t=base_seat('#18a58c','#ffc84a',.92); 
    for x in(-.36,0,.36):
        for z in(.10,.52): ball((x,.36-.09*(z),z),.055,t,seg=16)
    cube((0,-.02,-.24),(.62,.52,.12),mat('cu',hexc('#3fd1b4'),.5,sheen=.6),bevel=.11)
def neon():
    m,t=base_seat('#1b1440','#7f8cff',1.2); a=glow('a','#ff4fa8',6); b=glow('b','#37e0d8',6)
    tube([(-.62,.30,-.25),(-.64,.44,1.05),(0,.50,1.32),(.64,.44,1.05),(.62,.30,-.25)],.045,a); tube([(-.30,.28,-.2),(-.30,.40,.9),(.30,.40,.9),(.30,.28,-.2)],.03,b); tube([(-.7,-.63,-.42),(.7,-.63,-.42)],.035,b)
def cinemaseat():
    m,t=base_seat('#c8152f','#d8a040',1.05); cube((0,.34,.62),(.40,.09,.20),mat('hd',hexc('#e23a50'),.5,sheen=.5),(-.10,0,0),.09)
WALL=dict(palace=palace,desert=desert,stage=stage,rose=rose,galaxy=galaxy,lake=lake,cinema=cinema); SEAT=dict(throne=throne,heart=heartseat,bloom=bloom,crystal=crystal,sofa=sofa,neon=neon,cinemaseat=cinemaseat)
if __name__=='__main__':
    out,smp=sys.argv[1],int(sys.argv[2]); k=float(os.environ.get('K','1'))
    for n in sys.argv[3:]:
        s=reset(320,smp)
        if n in WALL: s.render.film_transparent=False; s.render.resolution_x,s.render.resolution_y=int(810*k),int(1440*k); s.cycles.max_bounces=5; WALL[n]()
        else: SEAT[n](); studio(1.0); area((0,-7,2),70,4); cam((0,-9,2.6),(0,.1,.28),86 if n!='throne' else 74)
        render(f'{out}/{n}.png'); print('done',n,flush=True)
