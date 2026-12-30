import sys,glob
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
d,out=sys.argv[1:3]
def cut(m,n):
    w=m.width; k=.84 if n in('jay','nova') else .74; x=(1-k)/2; y=0 if k>.8 else .05
    return m.crop((round(x*w),round(y*w),round((x+k)*w),round((y+k)*w)))
def one(n):
    f=[cut(Image.open(p).convert('RGBA'),n).resize((224,224),Image.LANCZOS) for p in sorted(glob.glob(f'{d}/frames/{n}-*.png'))]
    f[0].save(f'{out}/{n}-a.webp',save_all=True,append_images=f[1:],duration=100,loop=0,quality=68,method=3,minimize_size=False)
    m=cut(Image.open(f'{d}/out/{n}.webp').convert('RGBA'),n).resize((240,240),Image.LANCZOS); m.save(f'{out}/{n}.webp',quality=86,method=6)
with ThreadPoolExecutor(3) as e: list(e.map(one,sys.argv[3].split(',')))
