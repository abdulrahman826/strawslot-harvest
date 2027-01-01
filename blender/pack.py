"""Turns the Blender renders into small web images. python blender/pack.py <render_dir>  (needs Pillow)"""
import json, shutil, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter
src, out = Path(sys.argv[1]), Path(__file__).parent.parent / 'assets'

def cut(name, target, width=None):
    im = Image.open(src / f'{name}.png').convert('RGBA')
    r, g, b, a = im.split()
    im = Image.merge('RGBA', (r, g, b, a.point(lambda v: 0 if v < 10 else v)))      # drop faint render noise
    if width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(out / f'{target}.webp', quality=86, method=6)

for n in ('rice', 'maize', 'briquettes', 'compost'): cut(n, n)
cut('truck_loaded', 'loaded'); cut('truck_empty', 'empty')
shutil.copy(src / 'scene.js', out / 'scene.js')
Image.open(src / 'full.png').convert('RGB').save(out / 'farm.webp', quality=84, method=6)
# Only the twelve plots of the bare and the sown version are ever drawn, so the rest is left transparent.
scene = json.loads((src / 'scene.js').read_text().split('SCENE=')[1].rstrip(';\n'))
for name in ('clear', 'wheat'):
    im = Image.open(src / f'{name}.png').convert('RGB'); mask = Image.new('L', im.size)
    for pts in scene['plots'].values(): ImageDraw.Draw(mask).polygon([(x * im.width, y * im.height) for x, y in pts], fill=255)
    im.putalpha(mask.filter(ImageFilter.MaxFilter(9))); im.save(out / f'{name}.webp', quality=84, method=6)
cut('truck', 'truck', 960)
for n in ('rice', 'maize'):                      # close-up of the bales for lists
    im = Image.open(out / f'{n}.webp'); x0, y0, x1, y1 = ImageChops.multiply(im.getchannel('A').point(lambda v: 255 * (v > 250)), im.convert('L').point(lambda v: 255 * (v > 70))).filter(ImageFilter.MinFilter(5)).getbbox(); w = x1 - x0; mid = (y0 + y1) / 2
    im.crop((round(x0), round(mid - w * .375), round(x1), round(mid + w * .375))).resize((160, 120), Image.LANCZOS).save(out / f'{n}-small.webp', quality=88, method=6)
for n in ('sun', 'cloudy', 'rain'): cut(n, n, 128)
for n in ('fields', 'yard'): Image.open(src / f'{n}.png').convert('RGB').save(out / f'{n}.webp', quality=82, method=6)
cut('region', 'region'); cut('burning', 'burning')
shutil.copy(src / 'region.js', out / 'region.js')
for f in sorted(out.iterdir()): print(f.name, f.stat().st_size // 1024, 'KB')
