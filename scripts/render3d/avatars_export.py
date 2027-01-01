# Puts the avatar pictures in the app. python3 avatars_export.py <pictures from avatars.py> [<pictures from extras.py>]
import glob, os, sys
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public')
TONE = dict(meera=('#ffe3ee', '#ff9dc0'), arjun=('#dff3ff', '#79c3f2'), sana=('#e6fbf3', '#84d9bd'), kabir=('#efe7ff', '#a892ee'), zoya=('#fff0d2', '#ffbe6b'), imran=('#e2f6e4', '#8acb92'), claire=('#ffe6dd', '#ff9f86'), jay=('#fff6c9', '#ffd04f'), ella=('#f7e3ff', '#d08cf0'), malik=('#dcf7f8', '#6fcdd6'), leo=('#e3ecff', '#86a5f2'),
  nova=('#33408f', '#12173f'), rayan=('#6b2fa0', '#2a1152'), panda=('#e1f9d8', '#8fd27c'), cat=('#fff1d8', '#ffc77d'), bear=('#ffeadb', '#eaa777'), bunny=('#ffe6f3', '#ff9fcb'), tiger=('#dcf5ff', '#78cbee'), penguin=('#e0f0ff', '#8dbcf0'), robot=('#ebe6ff', '#9f8df2'))
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def ground(size, a, b):
    """Light behind the head, deeper at the edges."""
    m = Image.radial_gradient('L').resize((int(size * 1.5),) * 2).crop((int(size * .25), int(size * .33), int(size * 1.25), int(size * 1.33)))
    return Image.composite(Image.new('RGB', (size, size), rgb(b)), Image.new('RGB', (size, size), rgb(a)), m)
for f in sorted(glob.glob(f'{sys.argv[1]}/*-head.png')):
    n = os.path.basename(f)[:-9]; im = Image.open(f).convert('RGBA'); im = im.resize((288, 288), Image.LANCZOS); g = ground(288, *TONE[n]); g.paste(im, (0, 0), im); g.save(f'{OUT}/c/{n}.webp', quality=86, method=6)
    im = Image.open(f'{sys.argv[1]}/{n}-full.png').convert('RGBA'); im.crop(im.getbbox()).save(f'{OUT}/c/{n}-full.webp', quality=84, method=6)
if len(sys.argv) > 2:
    os.makedirs(f'{OUT}/art', exist_ok=True)
    for f in sorted(glob.glob(f'{sys.argv[2]}/*.png')):
        n = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((400, 400), Image.LANCZOS); gift = n in ('candy', 'balloon', 'clover')
        if gift: sq = Image.new('RGBA', (max(im.size) + 24,) * 2); sq.paste(im, ((sq.width - im.width) // 2, (sq.height - im.height) // 2)); im = sq
        im.save(f'{OUT}/{"gifts" if gift else "art"}/{n}.webp', quality=86, method=6)
