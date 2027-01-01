# Puts the icons in the app. python3 icons_export.py <pictures from icons.py>
import glob, os, sys
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/art')
for f in glob.glob(f'{sys.argv[1]}/*.png'):
    im = Image.open(f).convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((248, 248), Image.LANCZOS)
    sq = Image.new('RGBA', (256, 256)); sq.paste(im, ((256 - im.width) // 2, (256 - im.height) // 2))
    sq.save(f'{OUT}/i_{os.path.basename(f)[:-4]}.webp', quality=86, method=6)
