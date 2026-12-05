"""Original Oakspan woodland headquarters raster artwork, authored with Pillow primitives.

Run: python3 scripts/create_game_art.py
No downloaded, generated-model, stock, or third-party visual assets are used.
Coordinates are intentionally integer-aligned; nearest-neighbor is the only resize.
"""
from pathlib import Path
import random
from PIL import Image, ImageDraw, PngImagePlugin

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'game'
SCALE = 4
INK = '#20291f'
ROOMS = {
    'command': ('#4a5540', '#e8c67e'),
    'research': ('#3d5849', '#aacb85'),
    'pipeline': ('#4b5b45', '#bdce8b'),
    'outreach': ('#5b5148', '#dda77d'),
    'sales': ('#635747', '#edbd81'),
    'workshop': ('#565540', '#e5c477'),
    'finance': ('#46553e', '#b6cb8c'),
    'archive': ('#505646', '#c7b78c'),
}
DESCRIPTION = ('Original hand-authored low-resolution raster pixel art for Oakspan Systems. '
               'Deterministic Python/Pillow integer-coordinate drawing; no external source assets, '
               'no image model, no borrowed characters. Recipe: scripts/create_game_art.py. '
               'Side-view oak woodland headquarters with timber architecture and original people. '
               'Room base 192x112; character base 24x32; forest base 576x92; nearest-neighbor enlargement only.')


def save(image, name, description, scale=SCALE):
    meta = PngImagePlugin.PngInfo()
    meta.add_text('Title', name)
    meta.add_text('Author', 'Oakspan Systems — original procedural raster artwork')
    meta.add_text('Origin', DESCRIPTION)
    meta.add_text('Description', description)
    meta.add_text('GenerationDescription', description + ' ' + DESCRIPTION)
    meta.add_text('Software', 'Pillow; scripts/create_game_art.py')
    meta.add_text('Copyright', 'Original artwork created for this project; no third-party assets.')
    image.resize((image.width * scale, image.height * scale), Image.Resampling.NEAREST).save(
        OUT / f'{name}.png', pnginfo=meta, optimize=True)


def rect(d, box, fill, outline=None):
    d.rectangle(box, fill=fill, outline=outline)


def leaf_cluster(d, x, y, size, colors, rng):
    # Uneven, lobed oak foliage with crisp one-pixel contours, not circular crowns.
    edge, mid, light = colors
    s = size
    points = [(-s, -2), (-s+2, -2), (-s+2, -s//2),
              (-s//2, -s//2), (-s//2, -s), (-1, -s),
              (-1, -s-2), (s//3, -s-2), (s//3, -s+1),
              (s-2, -s+1), (s-2, -s//2), (s+1, -s//2),
              (s+1, 0), (s-1, 0), (s-1, s//3),
              (s//2, s//3), (s//2, s//2), (-s//2, s//2),
              (-s//2, s//3), (-s, s//3)]
    d.polygon([(x+px, y+py) for px, py in points], fill=edge)
    d.polygon([(x+px, y+py-1) for px, py in
               [(-s+2, -2), (-s//2, -2), (-s//2, -s+2),
                (1, -s+2), (1, -s), (s//3, -s),
                (s//3, -s+3), (s-2, -s+3), (s-2, -1),
                (s//3, -1), (s//3, s//3), (-s+2, s//3)]], fill=mid)
    for _ in range(max(3, s)):
        lx = x + rng.randint(-s+3, s-3)
        ly = y + rng.randint(-s+3, 0)
        d.line((lx, ly, lx+rng.randint(1, 3), ly), fill=light)


def oak_tree(d, x, ground, height, seed, colors, bark='#65513a'):
    rng = random.Random(seed)
    top = ground-height
    half = max(1, height//20)
    d.polygon([(x-half-1, ground), (x-half, top+height//3),
               (x+1, top+height//5), (x+half, top+height//2),
               (x+half+2, ground)], fill=bark)
    d.line((x, ground-2, x-1, top+height//3), fill='#99764b')
    for dx, dy in [(-height//4, height//3), (height//4, height//4),
                   (-height//7, height//7), (height//9, 0)]:
        bx, by = x+dx, top+dy
        d.line((x, top+height//2, bx, by+3), fill=bark, width=max(1, half))
        size = max(5, height//5 + rng.randint(-1, 2))
        leaf_cluster(d, bx, by, size, colors, rng)
    # Show the branching junction below the layered crown.
    d.line((x, top+height//2, x-height//8, top+height//3), fill=bark, width=max(1, half))


def woodland_view(w, h, seed):
    view = Image.new('RGB', (w, h), '#c5b98b')
    sky = ImageDraw.Draw(view)
    rect(sky, (0, h//3, w, h), '#a7b18a')
    rect(sky, (0, h//2, w, h), '#8a9c76')
    # Soft distant oak silhouettes, then branching foreground trees.
    for i, tx in enumerate(range(-3, w+9, 10)):
        oak_tree(sky, tx, h+3, h//2+i%3, f'{seed}-far-{i}',
                 ('#70856a', '#7d916e', '#8f9f78'), '#788266')
    for i, tx in enumerate([w//6, w*4//5]):
        oak_tree(sky, tx, h+4, h-5+i*4, f'{seed}-near-{i}',
                 ('#3b563a', '#527045', '#7c9256'))
    rect(sky, (0, h-3, w, h), '#526448')
    for tx in range(2, w, 7):
        sky.line((tx, h-2, tx+2, h-4), fill='#a1ad75')
    return view


def window(im, d, x, y, w=46, h=36):
    rect(d, (x-2, y-2, x+w+2, y+h+2), '#302e24')
    im.paste(woodland_view(w-3, h-3, f'{x}-{y}'), (x+2, y+2))
    rect(d, (x, y, x+w, y+1), '#ad8c58')
    rect(d, (x, y+2, x+1, y+h), '#8b7048')
    rect(d, (x+w-1, y+2, x+w, y+h), '#6e583b')
    rect(d, (x+w//2, y, x+w//2+1, y+h), '#715a3d')
    rect(d, (x, y+h*2//3, x+w, y+h*2//3+1), '#715a3d')
    rect(d, (x-3, y+h+1, x+w+3, y+h+3), '#b4925d')
    d.line((x-2, y+h+4, x+w+2, y+h+4), fill='#303426')


def plant(d, x, y, tall=False):
    # x,y at the pot's bottom. Individual leaves, not a geometric tree mask.
    height = 28 if tall else 18
    rect(d, (x-5, y-8, x+5, y-2), '#9b735b')
    rect(d, (x-6, y-9, x+6, y-7), '#c0936d')
    rect(d, (x-4, y-2, x+4, y), '#654f46')
    d.line((x, y-9, x, y-height), fill='#5b9b7a', width=1)
    for dx, dy, side in [(-1, -15, -1), (1, -22, 1), (-1, -26, -1), (1, -13, 1)]:
        if not tall and dy < -20:
            continue
        rect(d, (x+dx+(side*3 if side<0 else 0), y+dy, x+dx+(0 if side<0 else side*4), y+dy+3), '#477d69')
        rect(d, (x+dx+(side*5 if side<0 else 1), y+dy-2, x+dx+(side*2 if side<0 else side*5), y+dy), '#6ba889')
    rect(d, (x-1, y-height-2, x+1, y-height+3), '#81b58b')


def desk(d, x, y, w=57, color='#a88b5d'):
    # Solid oak surface with dark timber legs and brass drawer handles.
    rect(d, (x+2, y+4, x+6, y+23), '#4b4935')
    rect(d, (x+w-12, y+4, x+w-3, y+23), '#66583d')
    rect(d, (x+w-11, y+8, x+w-4, y+10), '#b99c62')
    rect(d, (x+w-11, y+15, x+w-4, y+17), '#b99c62')
    rect(d, (x-2, y, x+w+2, y+3), color)
    d.line((x-2, y, x+w+2, y), fill='#d0b27a')
    d.line((x, y+4, x+w, y+4), fill=INK)


def monitor(d, x, y, accent, w=26, h=19, kind='code'):
    rect(d, (x+w//2-1, y+h, x+w//2+1, y+h+5), '#596049')
    rect(d, (x+w//2-6, y+h+5, x+w//2+6, y+h+6), '#92977a')
    rect(d, (x-1, y-1, x+w+1, y+h+1), '#1e2b24')
    rect(d, (x, y, x+w, y+h), '#758269')
    rect(d, (x+2, y+2, x+w-2, y+h-2), '#263c30')
    if kind == 'code':
        for i, length in enumerate([9, 15, 7, 12]):
            d.line((x+5, y+5+i*3, x+min(length+4, w-4), y+5+i*3), fill=accent if i%2==0 else '#76906a')
    elif kind == 'chart':
        for i, height in enumerate([5, 8, 6, 12]):
            rect(d, (x+5+i*4, y+h-height-3, x+7+i*4, y+h-3), accent if i%2 else '#709269')
    else:
        rect(d, (x+5, y+5, x+w-5, y+h-4), '#627f56')
        rect(d, (x+7, y+7, x+w-7, y+h-6), accent)
    rect(d, (x+w-3, y+h, x+w-2, y+h), accent)


def chair(d, x, y, color='#64734e'):
    rect(d, (x-5, y-16, x+5, y-5), INK)
    rect(d, (x-4, y-15, x+4, y-6), color)
    rect(d, (x-6, y-4, x+6, y-2), color)
    d.line((x, y-1, x, y+5), fill='#74808a', width=2)
    d.line((x-6, y+6, x+6, y+6), fill='#303e49')
    rect(d, (x-6, y+6, x-4, y+7), INK)
    rect(d, (x+4, y+6, x+6, y+7), INK)


def bookcase(d, x, y, w=31, h=49):
    rect(d, (x, y, x+w, y+h), '#3a3929')
    rect(d, (x+2, y+2, x+w-2, y+h-2), '#67583e')
    for shelf in range(y+4, y+h-5, 14):
        pos = x+4
        for k, c in enumerate(['#8d9e72', '#ac8060', '#c0a478', '#687e5b', '#a3a777', '#ad8a5f']):
            bw = 2 + k%2
            rect(d, (pos, shelf+2+k%3, pos+bw, shelf+10), c)
            rect(d, (pos, shelf+7, pos+bw, shelf+7), '#ded0a0')
            pos += bw+2
            if pos > x+w-4:
                break
        rect(d, (x+1, shelf+12, x+w-1, shelf+13), '#ae8d59')
    rect(d, (x, y, x+w, y+1), '#ba9a66')


def lamp(d, x, y, accent):
    d.line((x, y, x, y-11, x+6, y-18), fill='#b89d67', width=2)
    rect(d, (x+3, y-21, x+11, y-18), '#5f7047')
    rect(d, (x+4, y-18, x+10, y-17), '#f5d993')
    rect(d, (x-4, y, x+4, y+1), '#c3a46c')


def paper(d, x, y, w=10):
    rect(d, (x, y, x+w, y+6), '#c0c6b7')
    d.line((x+2, y+2, x+w-2, y+2), fill='#6b7d7f')
    d.line((x+2, y+4, x+w-4, y+4), fill='#6b7d7f')


def cabinet(d, x, y, w=24, h=37):
    rect(d, (x, y, x+w, y+h), '#343c2b')
    rect(d, (x+1, y+1, x+w-1, y+h-1), '#697252')
    for yy in range(y+3, y+h-3, 11):
        rect(d, (x+3, yy, x+w-3, yy+9), '#535e41')
        rect(d, (x+8, yy+2, x+w-8, yy+3), '#c5ae79')
        rect(d, (x+9, yy+6, x+w-9, yy+7), '#303a28')


def oak_sprig(d, x, y):
    d.line((x, y+13, x+1, y+3), fill='#bb9c63')
    for dx, dy in [(-3, 3), (2, 0), (-3, 8), (2, 6)]:
        d.polygon([(x+1,y+dy+4), (x+dx,y+dy+3), (x+dx-1,y+dy),
                   (x+dx+2,y+dy-1), (x+dx+3,y+dy+2)], fill='#a0b17a')
    rect(d, (x, y+12, x+2, y+14), '#b89054')


def base(room, wall, accent):
    im = Image.new('RGB', (192, 112), INK)
    d = ImageDraw.Draw(im)
    rect(d, (4, 5, 187, 81), wall)
    # Quiet limewashed wall above solid oak wainscot.
    rng = random.Random(room)
    for _ in range(35):
        x, y = rng.randint(8, 184), rng.randint(12, 66)
        d.line((x, y, x+1, y), fill=wall)
    rect(d, (6, 65, 185, 80), '#655d40')
    for x in range(9, 186, 12):
        d.line((x, 66, x, 78), fill='#786947')
        d.line((x+2, 67, x+2, 78), fill='#514e36')
    rect(d, (5, 64, 187, 65), '#a58b57')
    # Oak floorboards: staggered joints, occasional fine grain and warm edge light.
    rect(d, (4, 82, 187, 104), '#95764b')
    for row, y in enumerate([82, 90, 98]):
        rect(d, (5, y, 186, min(y+6,104)), ['#9f8053', '#94744a', '#a08456'][row])
        d.line((5, y, 186, y), fill='#bc9a64')
        d.line((5, y+7, 186, y+7), fill='#66553b')
        for x in range(18+row*19, 187, 47):
            d.line((x, y+1, x, min(y+6,104)), fill='#6e593d')
        for _ in range(10):
            x = rng.randint(8, 174)
            gy = min(y+rng.randint(2, 5), 103)
            d.line((x, gy, x+rng.randint(3, 9), gy), fill='#8a6d46')
    rect(d, (5, 78, 187, 81), '#4b4731')
    rect(d, (5, 78, 187, 78), '#b4945b')
    # Exposed oak posts, ceiling beam and brass pegs.
    rect(d, (0, 0, 191, 4), '#4b402b')
    d.line((1, 1, 190, 1), fill='#a58a55')
    for x in [3, 185]:
        rect(d, (x, 5, x+3, 103), '#8c7148')
        d.line((x, 5, x, 103), fill='#bd9a60')
    rect(d, (0, 105, 191, 111), '#4c402b')
    rect(d, (0, 105, 191, 106), '#bc9b63')
    rect(d, (0, 109, 191, 110), '#645136')
    for x in [3, 185]:
        for y in [7, 53, 99]:
            rect(d, (x, y, x+1, y+1), '#d1b277')
    # A warm pendant on a dark brass suspension; the actual fixture gives light.
    d.line((87, 5, 87, 15), fill='#b09a68')
    rect(d, (69, 15, 106, 18), '#3c4830')
    rect(d, (72, 18, 103, 19), '#f2d997')
    rect(d, (74, 20, 101, 21), '#a39a5e')
    oak_sprig(d, 176, 15)
    return im, d


def room_art(room):
    wall, accent = ROOMS[room]
    im, d = base(room, wall, accent)
    if room == 'command':
        window(im, d, 121, 24, 48, 37)
        rect(d, (16, 25, 66, 56), '#343c2b')
        rect(d, (19, 28, 63, 53), '#64704d')
        # Agency branching wall diagram; no fictional metrics.
        for p, q in [((28,40),(42,34)), ((42,34),(54,41)), ((28,40),(41,48)), ((41,48),(54,41))]:
            d.line((*p,*q), fill='#a7bb9b')
        for x,y in [(28,40),(42,34),(54,41),(41,48)]:
            rect(d, (x-2,y-2,x+2,y+2), accent)
        chair(d, 78, 77, '#7b825b')
        desk(d, 55, 76, 66)
        monitor(d, 64, 50, accent, kind='chart')
        paper(d, 99, 71)
        rect(d, (107, 68, 111, 74), '#a5aeb0')
        d.arc((109, 68, 114, 73), -90, 90, fill='#a5aeb0')
        plant(d, 159, 96, True)
        rect(d, (18, 71, 41, 73), '#b2997b')
        bookcase(d, 18, 43, 23, 28)
    elif room == 'research':
        window(im, d, 17, 25, 42, 34)
        # Dual-display lab and parked rolling ladder.
        rect(d, (112, 26, 169, 50), '#173138')
        for x in range(117, 165, 8):
            rect(d, (x, 31, x+4, 43), '#47706a')
            rect(d, (x+1, 32, x+3, 33), accent)
        chair(d, 93, 81, '#426f70')
        desk(d, 66, 78, 88, '#a19569')
        monitor(d, 72, 52, accent, 29, 18)
        monitor(d, 106, 52, '#c0d29b', 29, 18, 'chart')
        rect(d, (88, 74, 114, 76), '#293f49')
        for x in range(90,112,3):
            rect(d, (x, 74, x+1, 74), '#73908c')
        cabinet(d, 19, 68, 25, 31)
        plant(d, 167, 95)
        rect(d, (158, 56, 172, 64), '#1b313b')
        rect(d, (160, 58, 170, 61), '#80ac9a')
        d.line((165, 65, 165, 76), fill='#627b78')
    elif room == 'pipeline':
        # Cork-backed regional route board: nonliteral decorative map, no prospects.
        rect(d, (24, 25, 131, 64), '#3c432f')
        rect(d, (27, 28, 128, 61), '#7e8860')
        for path in [[(28,46),(48,40),(69,45),(93,33),(127,37)], [(44,29),(49,40),(61,59)], [(88,29),(93,44),(117,60)]]:
            d.line(path, fill='#c4ba8b', width=2)
        for x,y in [(48,40),(69,45),(93,33),(111,51)]:
            rect(d, (x-2,y-2,x+2,y+2), '#d2d5a1')
            rect(d, (x,y,x,y), '#556644')
        bookcase(d, 145, 32, 27, 50)
        desk(d, 25, 80, 74, '#a7986b')
        paper(d, 33, 73, 24)
        paper(d, 61, 76, 19)
        lamp(d, 89, 79, accent)
        chair(d, 112, 87, '#6c8056')
        plant(d, 173, 99)
        rect(d, (15, 64, 20, 88), '#8d8777')
        rect(d, (13, 61, 22, 65), '#bdaf8c')
    elif room == 'outreach':
        window(im, d, 121, 24, 43, 32)
        # Acoustic tiles and a manual recording/writing bench.
        for x in [20, 35, 50]:
            for y in [28, 44]:
                rect(d, (x,y,x+11,y+11), '#3c4030')
                d.line((x+2,y+2,x+9,y+2), fill='#958665')
                d.line((x+2,y+5,x+9,y+5), fill='#726c4f')
        desk(d, 49, 79, 95, '#aa8866')
        monitor(d, 65, 50, accent, 34, 22)
        paper(d, 111, 72, 17)
        # Microphone boom, closed envelope and headphones.
        d.line((132,76,132,56,116,52), fill='#a1a7b0', width=2)
        rect(d, (109,48,115,56), '#293445')
        rect(d, (110,48,114,49), '#a6a4bb')
        rect(d, (25,75,40,84), '#cbbd97')
        d.line((25,75,32,80,40,75), fill='#8b805e')
        chair(d, 104, 84, '#98785b')
        plant(d, 169, 97, True)
    elif room == 'sales':
        window(im, d, 23, 24, 53, 35)
        # Conversation area with two distinct lounge chairs and coffee table.
        for x in [38, 121]:
            rect(d, (x,72,x+24,89), '#62694a')
            rect(d, (x+2,62,x+22,79), '#899467')
            rect(d, (x-3,73,x+3,87), '#a4ad7a')
            rect(d, (x+21,73,x+27,87), '#a4ad7a')
            rect(d, (x+2,89,x+5,94), '#1c2935')
            rect(d, (x+20,89,x+23,94), '#1c2935')
        rect(d, (77,82,112,85), '#b79b80')
        rect(d, (80,86,83,95), '#514a4b')
        rect(d, (106,86,109,95), '#514a4b')
        paper(d, 83,76,14)
        rect(d, (103,76,107,81), '#d4c1a0')
        rect(d, (103,28,153,51), '#3a412f')
        rect(d, (106,31,150,48), '#868662')
        d.line((112,44,120,36,128,41,142,34), fill='#dec191', width=2)
        plant(d, 170,98,True)
        d.line((16,92,16,52), fill='#879394', width=2)
        d.polygon([(9,51),(23,51),(27,61),(5,61)], fill='#c3af8d')
    elif room == 'workshop':
        # Tools on a pegboard, a desktop workbench, spare components and shelves.
        rect(d, (21,26,99,58), '#8a7751')
        for x in range(25,97,6):
            for y in range(30,56,5):
                rect(d, (x,y,x,y), '#2b3c44')
        for x,y in [(32,34),(48,37),(65,32)]:
            d.line((x,y,x,y+13), fill='#c1b494', width=2)
            rect(d, (x-2,y,x+3,y+3), '#8397a0')
        d.line((81,37,88,46), fill='#d1ad69', width=3)
        rect(d, (79,34,84,38), '#92a1a6')
        desk(d, 24,80,117,'#b39b70')
        monitor(d, 102,49,accent,29,23,'layout')
        rect(d, (38,68,59,78), '#243b48')
        rect(d, (40,70,57,75), '#628b83')
        rect(d, (65,74,76,78), '#b4b7a7')
        cabinet(d, 153,58,22,39)
        rect(d, (147,30,177,33), '#9b927c')
        for x,c in [(150,'#a1916e'),(162,'#818e82')]:
            rect(d, (x,22,x+9,29), c)
            rect(d, (x+3,24,x+6,25), '#ddd0a6')
        chair(d, 92,87,'#6b7977')
    elif room == 'finance':
        # Safeguards desk, ledger and closed strongbox; no fake money piles.
        window(im, d, 119,25,48,34)
        cabinet(d, 20,48,28,47)
        rect(d, (20,31,48,46), '#233c39')
        rect(d, (23,34,45,43), '#567467')
        rect(d, (31,37,38,39), '#a7c18e')
        desk(d, 61,79,86,'#7e9478')
        monitor(d, 72,52,accent,28,20,'chart')
        paper(d, 111,71,22)
        d.line((122,71,122,77), fill='#677d73')
        rect(d, (137,66,144,76), '#202f39')
        for x in [138,141]:
            for y in [69,72,75]:
                rect(d, (x,y,x+1,y), '#a4b8a0')
        chair(d, 103,88,'#5e7c6c')
        plant(d, 171,98,True)
    else:
        bookcase(d, 17,26,42,63)
        bookcase(d, 69,26,42,63)
        cabinet(d, 125,45,24,49)
        cabinet(d, 153,45,23,49)
        rect(d, (123,28,176,39), '#38422f')
        for x,c in [(126,'#9b9c74'),(139,'#b5986f'),(152,'#869b71'),(165,'#ae936d')]:
            rect(d, (x,29,x+9,37), c)
            rect(d, (x+2,32,x+6,33), '#d0cbbc')
        # Reading cart on wheels, loose paper and warm task lamp.
        rect(d, (77,84,111,86), '#a39469')
        rect(d, (79,87,81,100), '#686b4c')
        rect(d, (107,87,109,100), '#686b4c')
        rect(d, (79,95,109,97), '#888763')
        paper(d, 83,77,17)
        lamp(d, 104,83,'#c9d8c0')
        for x in [80,107]:
            rect(d, (x,100,x+3,102), '#0e1e2c')
    return im


def agent_art(room, index):
    # Original 24x32 people: eight individual palettes, hairstyles and tools.
    im = Image.new('RGBA',(24,32),(0,0,0,0))
    d = ImageDraw.Draw(im)
    skins = ['#cc9d7c','#966c54','#deb494','#b67c62','#795647','#c8916d','#bb8c72','#d5b69b']
    hairs = ['#3b3440','#263343','#b0a488','#392d3c','#302e39','#704736','#c8b9a1','#65717d']
    jackets = ['#858b56','#6f9872','#8f9b66','#b18669','#ba936c','#bba16b','#7a9565','#969676']
    skin, hair, jacket = skins[index], hairs[index], jackets[index]
    accent = ROOMS[room][1]
    # Grounding shadow is alpha and deliberately stepped, not a floating glow.
    rect(d,(7,30,18,31),'#101b2860')
    rect(d,(5,29,20,30),'#101b2860')
    rect(d,(8,22,11,29),'#26384c')
    rect(d,(14,22,17,29),'#26384c')
    rect(d,(7,29,11,30),'#101a2b')
    rect(d,(14,29,19,30),'#101a2b')
    rect(d,(7,14,18,23),'#111d2c')
    rect(d,(8,14,17,22),jacket)
    rect(d,(8,15,10,20),accent)
    rect(d,(13,14,14,22),'#d2d4bd')
    rect(d,(11,12,15,15),skin)
    rect(d,(6,16,8,22),jacket)
    rect(d,(17,16,19,22),jacket)
    rect(d,(6,22,8,24),skin)
    rect(d,(18,22,20,24),skin)
    rect(d,(8,4,17,12),'#111d2c')
    rect(d,(9,5,17,11),skin)
    rect(d,(8,6,9,9),skin)
    rect(d,(10,3,16,5),hair)
    rect(d,(8,5,11,7),hair)
    rect(d,(15,4,17,6),hair)
    rect(d,(12,8,12,9),'#172633')
    rect(d,(16,8,16,9),'#172633')
    rect(d,(14,11,16,11),'#a36f5f')
    # Side lighting gives all silhouettes definition against the dark rooms.
    rect(d,(16,6,17,7),'#e0c6a3')
    if room == 'command':
        rect(d,(10,3,17,4),'#544655')
        rect(d,(12,15,13,18),accent)
    elif room == 'research':
        rect(d,(7,3,18,5),'#426b65')
        rect(d,(10,2,17,3),'#73ad91')
        rect(d,(16,5,20,6),'#47796d')
        rect(d,(17,16,21,21),'#293b4b')
        rect(d,(18,17,20,19),accent)
        rect(d,(6,8,7,11),'#b8c7b6')
    elif room == 'pipeline':
        rect(d,(9,2,16,4),hair)
        rect(d,(7,19,12,25),'#d6c8a0')
        d.line((9,20,10,23), fill='#71928c')
        rect(d,(10,7,13,9),'#426577')
        rect(d,(15,7,18,9),'#426577')
    elif room == 'outreach':
        rect(d,(7,4,9,14),hair)
        rect(d,(17,5,19,14),hair)
        rect(d,(7,6,8,10),accent)
        rect(d,(18,7,19,10),accent)
        rect(d,(4,20,10,23),'#bfaec7')
    elif room == 'sales':
        rect(d,(9,2,16,4),hair)
        rect(d,(9,15,11,18),'#e8c9a1')
        rect(d,(15,15,17,18),'#e8c9a1')
        rect(d,(18,18,21,23),'#b8c7bf')
    elif room == 'workshop':
        rect(d,(7,4,18,6),'#bda268')
        rect(d,(10,2,16,4),'#dcc48c')
        rect(d,(10,17,16,24),'#786b54')
        rect(d,(11,19,15,21),'#bbaa7a')
        d.line((19,19,21,15), fill='#b6c7bd', width=2)
    elif room == 'finance':
        rect(d,(8,3,17,5),hair)
        rect(d,(9,7,13,9),'#354956')
        rect(d,(15,7,18,9),'#354956')
        rect(d,(13,8,15,8),'#a0b9b0')
        rect(d,(5,19,11,25),'#687765')
        rect(d,(6,20,10,21),'#c9cbaa')
    else:
        rect(d,(8,3,17,5),hair)
        rect(d,(8,4,9,8),hair)
        rect(d,(10,7,13,9),'#415563')
        rect(d,(15,7,18,9),'#415563')
        rect(d,(5,19,11,25),'#9a798c')
        rect(d,(6,20,10,20),'#d8c1b5')
        rect(d,(6,24,10,24),'#d8c1b5')
    return im


def forest_canopy():
    # Transparent roofline: layered trees only, never an opaque scenery panel.
    im = Image.new('RGBA', (576, 92), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, x in enumerate(range(-8, 600, 38)):
        oak_tree(d, x, 100, 44+(i*13)%23, f'roof-distant-{i}',
                 ('#344932', '#41573a', '#536747'), '#4b4e32')
    for i, x in enumerate([-8, 45, 111, 182, 254, 325, 401, 468, 537, 589]):
        oak_tree(d, x, 100, [68, 79, 65, 83, 72, 62, 76, 85, 69, 77][i],
                 f'roof-oak-{i}', ('#344a2c', '#4e6538', '#73844a'), '#645039')
    return im


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save(forest_canopy(), 'forest-canopy',
         'Original layered oak forest skyline on transparent alpha, branching trunks and irregular lobed foliage. Base 576x92.')
    for index, room in enumerate(ROOMS):
        save(room_art(room), f'room-{room}',
             f'Original {room} woodland headquarters: oak floorboards, timber supports, warm lamps and handcrafted work tools.')
        save(agent_art(room,index), f'agent-{room}',
             f'Original fictional {room} woodland workstation character, distinct face, ranger palette and accessory. Transparent 24x32 sprite.', scale=3)


if __name__ == '__main__':
    main()
