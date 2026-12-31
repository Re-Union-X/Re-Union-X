"""Tests of event_board_screens.py (synthetic pictures): python recon/tools/test_event_board_screens.py"""
import json
import os
import subprocess
import sys
import tempfile

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, 'event_board_screens.py')


def run(*a):
    r = subprocess.run([sys.executable, '-I', TOOL, *a], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


with tempfile.TemporaryDirectory() as t:
    p = lambda *a: os.path.join(t, *a)  # noqa: E731
    os.makedirs(p('loc', 'img', 'ev')), os.makedirs(p('shots'))
    shot = Image.new('RGB', (1919, 819), (4, 10, 40))
    shot.paste((190, 185, 225), (139, 77, 427, 365))
    shot.paste((250, 20, 20), (260, 100, 300, 340))  # a figure 40 x 240: it must stay 1 : 6
    shot.save(p('shots', 'a.png'))
    mask = Image.new('RGBA', (306, 306), (0, 0, 0, 255))
    mask.putpixel((0, 0), (0, 0, 0, 0))
    mask.save(p('board.png'))
    Image.new('RGBA', (187, 335)).save(p('loc', 'img', 'ev', '1.png'))
    Image.new('RGBA', (306, 306)).save(p('loc', 'img', 'ev', '2.png'))
    json.dump({'boardArt': {'1': {'loc': 'img/ev/1.png', 'screenshot': 'a.png'}, '2': {'loc': 'img/ev/2.png'}, '3': {'jp': 'x.png'}}}, open(p('c.json'), 'w'))
    with open(p('l.tsv'), 'w') as f:
        f.write('# list\nimg/s/1.png\tloc\t=img/ev/1.png\nimg/s/2.png\tloc\t=img/ev/2.png\nimg/s/3.png\tjp\tx.png\n')
    code, out = run('--check', p('l.tsv'), p('loc'))
    assert code == 1 and 'img/ev/1.png is 187 x 335' in out and '2.png' not in out, out
    code, out = run(p('c.json'), p('shots'), p('board.png'), p('loc'))
    assert code == 0 and '1 cards cut' in out, out
    im = Image.open(p('loc', 'img', 'ev', '1.png'))
    assert im.size == (306, 306) and im.getpixel((0, 0))[3] == 0 and im.getpixel((150, 5))[3] == 255
    red = Image.new('L', im.size)
    red.putdata([255 if q[0] > 200 and q[1] < 90 else 0 for q in im.getdata()])
    x0, y0, x1, y1 = red.getbbox()
    assert abs((y1 - y0) / (x1 - x0) - 6) < 0.3, (x0, y0, x1, y1)
    code, out = run('--check', p('l.tsv'), p('loc'))
    assert code == 0, out
    os.remove(p('loc', 'img', 'ev', '2.png'))
    code, out = run('--check', p('l.tsv'), p('loc'))
    assert code == 1 and 'missing' in out, out
print('test_event_board_screens: OK')
