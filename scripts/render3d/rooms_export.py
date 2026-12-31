# Turns rooms.py's renders (first argument: their folder) into the app's wallpapers and seats.
import os, sys
from PIL import Image
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../web/public'); F=sys.argv[1]
for d in ('walls','seats'): os.makedirs(f'{W}/{d}',exist_ok=True)
for n in 'palace desert stage rose galaxy lake cinema'.split(): Image.open(f'{F}/{n}.png').convert('RGB').save(f'{W}/walls/{n}.webp',quality=82,method=6)
for n in 'throne heart bloom crystal sofa neon cinemaseat'.split():
    m=Image.open(f'{F}/{n}.png').convert('RGBA'); b=m.getbbox(); w,h=b[2]-b[0],b[3]-b[1]; s=int(max(w,h)*1.04); o=Image.new('RGBA',(s,s)); o.paste(m.crop(b),((s-w)//2,s-h-int(s*.02))); o.resize((220,220),Image.LANCZOS).save(f'{W}/seats/{n}.webp',quality=88,method=6)
