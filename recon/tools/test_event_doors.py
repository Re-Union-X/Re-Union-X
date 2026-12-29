"""No group of enemies behind a door in the generated event maps (I-540): the client takes an exit within 96 units, so a group that is
reached only past the door can never be fought (4003800, the corridor behind the portal). Reads the maps as they are after the
reviews, counts the jumps of the rooms (one way) and the narrow walkways (seen on the bench: the beam of CD_0003_00_00 is walked);
a group standing at the door itself is fought before it opens, as in the original maps. About 40 s. Skipped without the local data.

    python recon/tools/test_event_doors.py [--stage-dir folder] [--only 4003800,...]
"""
import argparse
import collections
import json
import math
import os
import struct
import sys
from multiprocessing import Pool

import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
CFG = 'D:/Progetto_Restauro_KH_UX/stage_gen/event_gen_cfg.json'
MAPS = os.path.join(HERE, '..', '..', 'server', 'game_data', 'event_gen_maps.json')
TRIGGER, Q, CLEAR = 96, 4, 4   # exit radius, pixels per cell, half width of the narrowest walkway


def parts_of(a):
    from apply_map_review import load, model
    folder, sid = a
    m = model(*load(folder, sid))
    ent = collections.defaultdict(set)
    ent[m['start_part']].add(tuple(m['start'][:2]))
    for p in m['parts']:
        for e in p['exits']:
            ent[e[7]].add(tuple(e[5:7]))
    return [(p['room'], sid, k, sorted(ent[k]), [tuple(e[:2]) for e in p['exits']],
             [tuple(t['members'][0][:2]) for t in p['teams'] if t['members']]) for k, p in enumerate(m['parts'])]


def room_data(dirs, room):
    for d in dirs:
        p = os.path.join(d, 'map', room, room)
        if os.path.exists(p + '_cls.bin'):
            break
    else:
        raise AssertionError('no collision file: ' + room)
    b = open(p + '_cls.bin', 'rb').read()
    w, h, s = struct.unpack_from('<3i', b, 4)
    free = np.unpackbits(np.frombuffer(b, np.uint8, s * h, 16).reshape(h, s), axis=1)[:, :w] == 0
    jumps = []
    if os.path.exists(p + '_jmp.bin'):
        j = open(p + '_jmp.bin', 'rb').read()
        cols = struct.unpack_from('<i', open(p + '_chp.bin', 'rb').read(8), 4)[0] if os.path.exists(p + '_chp.bin') else w // 60
        cs, o = w // cols, 16
        for _ in range(struct.unpack_from('<i', j, 4)[0]):
            cell, k = struct.unpack_from('<2i', j, o)
            o += 8
            r, c = divmod(cell, cols)
            for _ in range(k):
                jumps.append((struct.unpack_from('<2i', j, o), (c * cs + cs // 2, r * cs + cs // 2)))
                o += 20
    return (ndimage.distance_transform_edt(free) > CLEAR)[::Q, ::Q], jumps


def check_room(a):
    dirs, room, jobs = a
    walk, jumps = room_data(dirs, room)
    yy, xx = np.mgrid[:walk.shape[0], :walk.shape[1]]
    memo, out = {}, []

    def at(lab, x, y, t=16):
        x, y = int(x) // Q, int(y) // Q
        y0, x0 = max(0, y - t), max(0, x - t)
        win = lab[y0:y + t + 1, x0:x + t + 1]
        ys, xs = np.nonzero(win)
        if not len(ys):
            return 0
        i = ((ys + y0 - y) ** 2 + (xs + x0 - x) ** 2).argmin()
        return int(win[ys[i], xs[i]])

    def reach(doors, entry):
        if doors not in memo:
            m = walk.copy()
            for x, y in doors:
                m &= (xx * Q - x) ** 2 + (yy * Q - y) ** 2 > TRIGGER ** 2
            lab = ndimage.label(m, np.ones((3, 3)))[0]
            memo[doors] = lab, [(at(lab, *p), at(lab, *q)) for p, q in jumps]
        lab, links = memo[doors]
        seen, n = {at(lab, *entry)} - {0}, -1
        while n != len(seen):
            n = len(seen)
            seen |= {v for u, v in links if u in seen and v}
        return lab, seen

    for _, sid, k, entries, doors, teams in jobs:
        got = {t: [False, False] for t in teams}
        for e in entries:
            for i, ds in enumerate(((), tuple(sorted(doors)))):
                lab, seen = reach(ds, e)
                for t in teams:
                    got[t][i] |= at(lab, *t) in seen
        for t in teams:
            if got[t][0] and not got[t][1] and all(math.dist(t, d) > TRIGGER for d in doors):
                out.append('%d area %d %s: group at %s only past a door %s' % (sid, k + 1, room, t, doors))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--stage-dir')
    ap.add_argument('--only')
    a = ap.parse_args()
    if not os.path.exists(CFG) or not os.path.exists(MAPS):
        print('test_event_doors: skipped (no local data)')
        return 0
    cfg = json.load(open(CFG, encoding='utf-8-sig'))
    ids = [int(x) for x in a.only.split(',')] if a.only else [m['stageId'] for m in json.load(open(MAPS, encoding='utf-8'))]
    rooms, bad = collections.defaultdict(list), []
    with Pool(6) as pool:
        for ps in pool.imap_unordered(parts_of, [(a.stage_dir or cfg['out'], i) for i in ids], 16):
            for p in ps:
                rooms[p[0]].append(p)
        dirs = (cfg['cls_dir'], cfg['extra_cls_dir'])
        jobs = sorted(((dirs, r, j) for r, j in rooms.items()), key=lambda x: -len(x[2]))
        for o in pool.imap_unordered(check_room, jobs):
            bad += o
    for b in sorted(bad):
        print('FAIL', b)
    print('test_event_doors: %s (%d quests, %d rooms)' % ('FAIL' if bad else 'OK', len(ids), len(rooms)))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
