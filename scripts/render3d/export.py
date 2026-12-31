# Turns the renders in fin/ into the app's pictures and icons. Run it in the folder that holds fin/.
import os
from PIL import Image, ImageDraw, ImageFilter
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../web'); F='fin/'
os.makedirs(W+'/public/gifts',exist_ok=True); os.makedirs(W+'/public/crew',exist_ok=True)
def trim(im,pad=.03):
    b=im.getbbox(); w,h=b[2]-b[0],b[3]-b[1]; s=int(max(w,h)*(1+2*pad)); o=Image.new('RGBA',(s,s)); o.paste(im.crop(b),((s-w)//2,(s-h)//2)); return o
for g in 'rose chai heart ring cake car castle crown rocket'.split(): trim(Image.open(F+g+'.png').convert('RGBA')).resize((360,360),Image.LANCZOS).save(f'{W}/public/gifts/{g}.webp',quality=86,method=6)
for g in 'mimi sunny zed'.split(): trim(Image.open(F+g+'.png').convert('RGBA')).resize((320,320),Image.LANCZOS).save(f'{W}/public/crew/{g}.webp',quality=86,method=6)
c=Image.open(F+'crew.png').convert('RGBA'); c=c.crop(c.getbbox()); c.thumbnail((720,720),Image.LANCZOS); c.save(W+'/public/crew/crew.webp',quality=86,method=6)
# demo pictures
for n,a,b in(('chai',(255,190,120),(120,52,30)),('cake',(255,214,232),(150,110,220))):
    s=900; bg=Image.new('RGB',(s,s)); d=ImageDraw.Draw(bg)
    for y in range(s): t=y/s; d.line((0,y,s,y),tuple(int(a[i]*(1-t)+b[i]*t) for i in range(3)))
    bo=Image.new('RGBA',(s,s)); q=ImageDraw.Draw(bo)
    import random; random.seed(3)
    for i in range(26): r=random.randint(18,70); x,y=random.randint(0,s),random.randint(0,int(s*.7)); q.ellipse((x-r,y-r,x+r,y+r),fill=(255,240,200,random.randint(20,70)))
    bg.paste(bo.filter(ImageFilter.GaussianBlur(9)),(0,0),bo.filter(ImageFilter.GaussianBlur(9)))
    sh=Image.new('RGBA',(s,s)); ImageDraw.Draw(sh).ellipse((170,690,740,840),fill=(40,10,20,150)); sh=sh.filter(ImageFilter.GaussianBlur(26)); bg.paste(sh,(0,0),sh)
    m=trim(Image.open(F+n+'.png').convert('RGBA'),0).resize((700,700),Image.LANCZOS); bg.paste(m,(100,110),m); bg.save(f'{W}/src/demo/{n}.jpg',quality=84)
# launcher and web icons
i=Image.open(F+'icon.png').convert('RGBA'); i=i.crop(i.getbbox())
def on(size,frac,bg=None,shape=None):
    o=Image.new('RGBA',(size*2,size*2),bg or (0,0,0,0)); m=i.copy(); k=size*2*frac/max(m.size); m=m.resize((int(m.width*k),int(m.height*k)),Image.LANCZOS); o.alpha_composite(m,((size*2-m.width)//2,(size*2-m.height)//2))
    if shape:
        a=Image.new('L',o.size); d=ImageDraw.Draw(a); d.ellipse((0,0,size*2-1,size*2-1),fill=255) if shape=='o' else d.rounded_rectangle((0,0,size*2-1,size*2-1),size*.42,fill=255); o.putalpha(a)
    return o.resize((size,size),Image.LANCZOS)
BG=(234,248,246,255); R=W+'/android/app/src/main/res/mipmap-'
for d,p in(('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)):
    on(p,.86,BG,'r').save(R+d+'/ic_launcher.png'); on(p,.76,BG,'o').save(R+d+'/ic_launcher_round.png'); on(p*108//48,.60).save(R+d+'/ic_launcher_foreground.png')
on(512,.86,BG).convert('RGB').save(W+'/public/icon-512.png',optimize=True); on(192,.86,BG).convert('RGB').save(W+'/public/icon-192.png',optimize=True)
