# Puts the festive and ranking pictures in the app. python3 royal_export.py <pictures from royal.py>
import glob, os, sys
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/art')
for f in sorted(glob.glob(f'{sys.argv[1]}/*.png')):
    n = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA'); W = im.width
    if n[:4] in ('ring', 'card'):
        # Cut around the middle of the opening, so the picture behind always fits. ring: 4.4 wide, card: 3.5 wide.
        seen, low, half = (36 * 14 / 92, .12, 2.2) if n[:4] == 'ring' else (36 * 14 / 100, 0, 1.75)
        k = W / seen; x, y, h = W / 2, W / 2 + low * k, half * k; im = im.crop((round(x - h), round(y - h), round(x + h), round(y + h))).resize((460, 460), Image.LANCZOS)
    else:
        im = im.crop(im.getbbox()); size = 132 if n.startswith('nav_') else 560 if n in ('castle', 'couple', 'guardian', 'duo') else 320; im.thumbnail((size, size), Image.LANCZOS)
        if n.startswith('nav_'): sq = Image.new('RGBA', (size, size)); sq.paste(im, ((size - im.width) // 2, (size - im.height) // 2)); im = sq
    im.save(f'{OUT}/{n}.webp', quality=86, method=6)
