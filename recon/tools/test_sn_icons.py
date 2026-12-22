"""python recon/tools/test_sn_icons.py : the «SB» of the Supernova icons becomes «SN», nothing else changes."""
import os
import private_tools
import sn_icons
from PIL import Image, ImageChops

J = private_tools.local_path('jp_data', 'cocostudio', 'publish')
U = private_tools.local_path('jp_data', 'img', 'ui')
n = 0
for f in [os.path.join(J, 'SBurst_Icon%d.png' % k) for k in (1, 2, 3)] + [os.path.join(U, 'SBurst_Icon%dR.png' % k) for k in (1, 2, 3)]:
    if not os.path.exists(f):
        continue
    a = Image.open(f).convert('RGBA')
    b = sn_icons.to_sn(a.copy())
    box = ImageChops.difference(a.convert('RGB'), b.convert('RGB')).getbbox()
    assert box[0] >= 58 and box[1] >= 80 and box[2] <= 82 and box[3] <= 97, box     # only inside the second letter
    assert ImageChops.difference(a.getchannel('A'), b.getchannel('A')).getbbox() is None
    p = b.load()
    assert all(min(p[x, 90][:3]) < 80 for x in range(64, 71)), 'opening of the N'      # no bar between the legs
    assert min(p[56, 90][:3]) > 200 and min(p[75, 90][:3]) > 200, 'legs of the N'
    try:
        sn_icons.to_sn(b)
        raise AssertionError('a second pass must be refused')
    except ValueError:
        pass
    n += 1
print('OK test_sn_icons (%d icons)' % n if n else 'SKIP test_sn_icons: no local JP data')
