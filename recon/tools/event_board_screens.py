"""Event Board card pictures cut from screenshots of the original game, and the size check of the private cards (I-566).

    python -I recon/tools/event_board_screens.py <event_config.json> <screenshot folder> <Board_0004.png> <loc folder>
    python -I recon/tools/event_board_screens.py --check <card list.tsv> <loc folder>

First form: every row of event_config.json boardArt with `screenshot` (the khuxwiki picture of the board screen, kept outside
the repository) is cut as the Raid Board cards are (raid_board_screens.cut) and written to <loc folder>/<its loc path>.
--check: every private card (source loc) of a list like server/game_data/event_board_art.tsv must be 306 x 306. The game draws
the card in a square whatever its size, so a picture of another shape comes out stretched.
"""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raid_board_screens as rbs  # noqa: E402


def bad_cards(tsv, loc):
    """[(card, size or None when missing)] of the private cards that are not 306 x 306"""
    out = []
    for line in open(tsv, encoding='utf-8'):
        f = line.rstrip('\r\n').split('\t')
        if line.startswith('#') or len(f) < 3 or f[1] != 'loc' or not f[2].startswith('='):
            continue
        p = os.path.join(loc, f[2][1:])
        size = Image.open(p).size if os.path.exists(p) else None
        if size != (rbs.SIZE, rbs.SIZE):
            out.append((f[2][1:], size))
    return out


def main(argv):
    if len(argv) == 3 and argv[0] == '--check':
        bad = bad_cards(argv[1], argv[2])
        for p, s in bad:
            print('event_board_screens: %s is %s, expected 306 x 306' % (p, '%d x %d' % s if s else 'missing'))
        if bad:
            raise SystemExit(1)
        print('event_board_screens: private cards all 306 x 306')
        return
    if len(argv) != 4:
        raise SystemExit(__doc__)
    config, shots, board, loc = argv
    mask = Image.open(board).convert('RGBA').resize((rbs.SIZE, rbs.SIZE)).getchannel('A')
    n = 0
    for _, a in sorted(json.load(open(config, encoding='utf-8'))['boardArt'].items()):
        if 'screenshot' not in a:
            continue
        rbs.cut(os.path.join(shots, a['screenshot']), mask).save(os.path.join(loc, a['loc']))
        n += 1
    print('event_board_screens: %d cards cut -> %s' % (n, loc))


if __name__ == '__main__':
    main(sys.argv[1:])
