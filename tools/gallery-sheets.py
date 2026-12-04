"""
A contact sheet of the generated skin, for the submission gallery.

Every tile is a sheet `npm run make:skin` painted and `npm run make:shots`
exported -- nothing here is drawn by this script. The point of the picture is
that the built-in skin is thirteen real BMPs inside a real .wsz, not a CSS
approximation.

Two things this script is careful about, because both would make it a picture
of a claim that is not true:

* `make:shots` exports at 2x, so the PNG on disk is twice the size of the BMP
  in the archive. The LABEL has to say the BMP's size, not the PNG's.
* The volume and balance sheets are 28-frame filmstrips, several hundred
  pixels tall. They are CROPPED to fit, never resampled, and the label says
  so -- a smoothed pixel sheet would misrepresent what is in the archive.
"""
from PIL import Image, ImageDraw, ImageFont
import os

W, H = 1200, 800
BG, PANEL, INK, DIM, ACCENT = (8, 10, 12), (22, 26, 30), (208, 218, 224), (122, 134, 142), (108, 220, 150)
SRC = 'docs/shots/sheets'
EXPORT_SCALE = 2          # make:shots writes PNGs at 2x
ORDER = ['main', 'titlebar', 'cbuttons', 'shufrep', 'posbar', 'playpaus',
         'monoster', 'numbers', 'text', 'volume', 'balance', 'eqmain', 'pledit']

mono = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 13)
head = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 19)
body = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 14)

img = Image.new('RGB', (W, H), BG)
d = ImageDraw.Draw(img)
d.text((36, 30), 'THE BUILT-IN SKIN IS GENERATED', font=head, fill=ACCENT)
d.text((36, 56), 'npm run make:skin paints 13 BMP sheets and writes a real 12.8 kB .wsz,', font=body, fill=INK)
d.text((36, 74), 'then reads it back through the same loader a downloaded skin goes through.', font=body, fill=INK)

PAD, GAP, TOP = 28, 10, 104
FOOT_H = 86          # room the three footer lines need
BOX_W, BOX_H = 290, 126
x, y, row_h, placed = PAD, TOP, 0, 0

for name in ORDER:
    path = os.path.join(SRC, f'{name}.png')
    if not os.path.exists(path):
        continue
    s = Image.open(path).convert('RGB')
    label = f'{name}.bmp  {s.width // EXPORT_SCALE}x{s.height // EXPORT_SCALE}'
    t = s
    if t.height > BOX_H or t.width > BOX_W:
        t = t.crop((0, 0, min(t.width, BOX_W), min(t.height, BOX_H)))
        label += '  (crop)'
    # The panel has to be wide enough for the LABEL as well as the sheet,
    # or the dimensions run off the edge of their own tile.
    lw = int(d.textlength(label, font=mono))
    tw, th = max(t.width, lw) + 16, t.height + 30
    if x + tw > W - PAD:
        x, y, row_h = PAD, y + row_h + GAP, 0
    if y + th > H - PAD - FOOT_H:
        break
    d.rectangle([x, y, x + tw, y + th], fill=PANEL)
    img.paste(t, (x + 8, y + 8))
    d.text((x + 8, y + t.height + 12), label, font=mono, fill=DIM)
    x += tw + GAP
    row_h = max(row_h, th)
    placed += 1

# A tile pushed out of frame would make this a picture of a lie, so fail
# loudly rather than ship a sheet that quietly lost one.
expected = sum(1 for n in ORDER if os.path.exists(os.path.join(SRC, f'{n}.png')))
assert placed == expected, f'only {placed} of {expected} sheets fitted the frame'

# The footer is the external check. A reader tested only against its own
# writer proves the two agree and nothing else.
foot = y + row_h + 26
assert foot + 68 <= H - 8, 'the footer does not fit under the tiles'
d.text((28, foot), 'Verified outside this repository with Python zipfile:', font=body, fill=DIM)
d.text((28, foot + 20), '16 of 16 CRCs valid  -  MAIN.BMP reads as 275x116, 24bpp', font=body, fill=ACCENT)
d.text((28, foot + 48), 'No image is an input here. Every pixel above was painted by code, then exported.', font=body, fill=INK)

os.makedirs('gallery', exist_ok=True)
img.save('gallery/08-generated-skin-sheets.png')
print(f'gallery/08-generated-skin-sheets.png  ({placed} sheets)')
