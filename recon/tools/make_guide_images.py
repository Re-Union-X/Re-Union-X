"""Pictures of the Beginner's Guide (I-192, server/beginner-guide.js): the original tutorial pictures of the game
(img/tutorial/tutorial_<N>.png of the 2016 worldwide data, BTF) as JPEG in server/game_data/guide_img (gitignored: game data,
shipped with the package). Only the numbers the guide uses.

    python -I recon/tools/make_guide_images.py [<2016 files folder>]   (default: private_tools.py path ref_work + bundle2016/files)
"""
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import btf  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'server', 'game_data', 'guide_img')
# tutorial numbers used by server/beginner-guide.js (TUTORIALS)
MOOGLE_TILE = 'D:/Progetto_Restauro_KH_UX/reference/guide/moogle_shop_tile.png'  # 640x140, from the bench screenshot moogle_shop_bench.png
NUMBERS = [1, 2, 5, 6, 8, 10, 11, 14, 15, 16, 18, 20, 21, 23, 24, 29, 31, 40, 42, 43, 46]


def main(argv):
    src = argv[1] if len(argv) > 1 else os.path.join(subprocess.check_output(
        [sys.executable, '-I', os.path.join(ROOT, 'recon', 'tools', 'private_tools.py'), 'path', 'ref_work'], text=True).strip(),
        'bundle2016', 'files')
    os.makedirs(OUT, exist_ok=True)
    n = 0
    for k in NUMBERS:
        p = os.path.join(src, 'img', 'tutorial', 'tutorial_%d.png' % k)
        data = open(p, 'rb').read()
        im = btf.decode(data) if data[:4] == b'\x89BTF' else None
        if im is None:
            from PIL import Image
            im = Image.open(p)
        im.convert('RGB').save(os.path.join(OUT, 'tutorial_%d.jpg' % k), quality=88, optimize=True)
        n += 1
    # the Moogle Shop tile: composed 09-12 from our bench screenshot of the shop (a Medal for sale, its Jewel price, the Moogle)
    from PIL import Image
    Image.open(MOOGLE_TILE).convert('RGB').save(os.path.join(OUT, 'moogle_shop.jpg'), quality=90, optimize=True)
    print('guide images: %d tutorial pictures + the Moogle Shop tile in %s' % (n, OUT))


if __name__ == '__main__':
    main(sys.argv)
