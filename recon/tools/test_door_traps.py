"""A door must not cut the player off from the area (I-539): the client takes an exit within 96 units, so a way back between the arrival
and the rest of a room sends the player back at every step (5★ Evolve Medals: Magic, Desert Dusk). Builds the Special quests with
several rooms in a temporary folder and walks each part with its doors closed. Local data: skipped without it.
The build does not generate the Special maps: the files it packs must be the ones the generator writes now (I-553).

    python recon/tools/test_door_traps.py [--out folder kept]
"""
import json
import os
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, '..', '..')
sys.path.insert(0, HERE)
CFG = 'D:/Progetto_Restauro_KH_UX/stage_gen/special_cfg.json'
TRIGGER = 96


def walkable(cfg, room):
    for d in (cfg['cls_dir'], cfg['extra_cls_dir']):
        p = os.path.join(d, 'map', room, room + '_cls.bin')
        if os.path.exists(p):
            b = open(p, 'rb').read()
            w, h, s = struct.unpack_from('<3i', b, 4)
            free = np.unpackbits(np.frombuffer(b, np.uint8, s * h, 16).reshape(h, s), axis=1)[:, :w] == 0
            return ndimage.distance_transform_edt(free) > 16
    raise AssertionError('no collision file: ' + room)


def label_at(lab, x, y, t=64):
    y0, x0 = max(0, y - t), max(0, x - t)
    win = lab[y0:y + t + 1, x0:x + t + 1]
    ys, xs = np.nonzero(win)
    if not len(ys):
        return 0
    j = int(((ys + y0 - y) ** 2 + (xs + x0 - x) ** 2).argmin())
    return int(win[ys[j], xs[j]])


def stale(cfg, folder, sid):
    """the files of the quest that differ from the ones in the Special folder or in the folder the build packs"""
    out = []
    for n in sorted(f for f in os.listdir(folder) if f.startswith('mappoi_stg%d' % sid)):
        new = open(os.path.join(folder, n), 'rb').read()
        for d in (cfg['out'], os.path.dirname(cfg['template'])):
            p = os.path.join(d, n)
            if not os.path.exists(p) or open(p, 'rb').read() != new:
                out.append('%s: not the map of the generator of today' % p)
    return out


def traps(cfg, folder, sid):
    from apply_map_review import load, model
    m = model(*load(folder, sid))
    entries = {m['start_part']: [tuple(m['start'][:2])]}
    for p in m['parts']:
        for e in p['exits']:
            entries.setdefault(e[7], []).append(tuple(e[5:7]))
    out = []
    for k, p in enumerate(m['parts']):
        free = walkable(cfg, p['room'])
        yy, xx = np.mgrid[:free.shape[0], :free.shape[1]]
        shut = free.copy()
        for e in p['exits']:
            shut &= (xx - e[0]) ** 2 + (yy - e[1]) ** 2 > TRIGGER ** 2
        whole, cut = ndimage.label(free)[0], ndimage.label(shut)[0]
        for at in entries.get(k, []):
            for t in p['teams']:
                q = t['members'][0][:2]
                if label_at(whole, *q) == label_at(whole, *at) and label_at(cut, *q) != label_at(cut, *at):
                    out.append('%s area %d %s: %s cannot reach the team at %s' % (sid, k, p['room'], at, tuple(q)))
    return out


if __name__ == '__main__':
    if not os.path.exists(CFG):
        sys.exit(print('test_door_traps: skipped, no local data'))
    cfg = json.load(open(CFG, encoding='utf-8'))
    quests = [q for q in json.load(open(os.path.join(REPO, cfg['special']), encoding='utf-8')) if len(q.get('areas') or []) > 1]
    keep = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else None
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(4) as ex:
        root = os.path.abspath(keep or tmp)

        def build(i):
            """a quarter of the quests, each quarter in its own folder"""
            qs, d = quests[i::4], os.path.join(root, str(i))
            os.makedirs(os.path.join(d, 'stage'), exist_ok=True)
            json.dump(qs, open(os.path.join(d, 'special_maps.json'), 'w', encoding='utf-8'), ensure_ascii=False)
            c = dict(cfg, out=os.path.join(d, 'stage'), report=os.path.join(d, 'report.json'), poi=os.path.join(d, 'poi.json'), special=os.path.join(d, 'special_maps.json'))
            json.dump(c, open(os.path.join(d, 'cfg.json'), 'w', encoding='utf-8'))
            r = subprocess.run([sys.executable, os.path.join(HERE, 'gen_story_maps.py'), os.path.join(d, 'cfg.json')], cwd=REPO, capture_output=True, text=True, encoding='utf-8', errors='replace')
            assert r.returncode == 0, r.stdout[-1500:] + r.stderr[-3000:]
            return [t for q in qs for t in traps(cfg, c['out'], q['stageId']) + stale(cfg, c['out'], q['stageId'])]
        bad = [t for b in ex.map(build, range(4)) for t in b]
    assert not bad, '\n' + '\n'.join(bad)
    print('test_door_traps: OK (%d quests)' % len(quests))
