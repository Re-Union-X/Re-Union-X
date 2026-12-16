"""Spreads the members of a team that stand too close in the GENERATED event maps (owner bench 16-12-2026: the enemies of a group
overlap, on the review sheet their dots cover each other and in game a single one is hard to target). The generator placed them
MEMBER_GAP = 40 apart (median 40); the original story maps keep the members of a team a median 148 apart (first quartile 80).

    python -I recon/tools/spread_members.py --maps server/game_data/event_gen_maps.json --stage-dir <dir> --poi <stage_poi.json>
        --cls-dir <dir> [--cls-dir <dir> ...] [--gap 90] [--gaps spread_members_gaps.json] [--only 4003836,...] [--dry-run]

Runs after apply_map_review.py (build-resources.ps1), so the tester reviews keep their «old» points and their moves; a team whose
members already stand at least --gap apart is left as it is (the pass can run again on its own output). Per team: the first
member (the target in a target team) stays; every other member closer than --gap to one already placed goes to the nearest free
point (collision map clearance as the anchor's, at most 20; a straight free line from the anchor; within REACH * gap of it), at
least --gap from the members placed, no nearer to the start / the arrivals / the exits than the member was (up to START_KEEP),
CHEST_KEEP from chests and material spots. No such point: the member stays. A team box (arena) grows to cover its members; patrol
boxes (+0x08 = 128) stay. Then the parts, the STG and the quest's POI entry are written as apply_map_review.py writes them.
"""
import argparse
import json
import math
import os
import re
import struct
import sys

import numpy as np
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapfile  # noqa: E402
from apply_map_review import files_of, load, model, poi_of, write  # noqa: E402

GAP = 90
STEP = 10            # candidate lattice
REACH = 2.2          # candidates within REACH * gap of the anchor
START_KEEP = 200     # as gen_story_maps.py START_KEEP
CHEST_KEEP = 60
BOX_MARGIN = 40
ANCHOR_SNAP = 60     # a first member on a blocked pixel: search from the nearest free one within this
_cls = {}


def cls_of(folder, dirs):
    """(free mask [y, x], clearance [y, x]) of the room's collision map, None when missing"""
    if folder in _cls:
        return _cls[folder]
    out = None
    for d in dirs:
        p = os.path.join(d, 'map', folder, folder + '_cls.bin')
        if os.path.exists(p):
            b = open(p, 'rb').read()
            W, H, stride = struct.unpack_from('<3i', b, 4)
            blocked = np.unpackbits(np.frombuffer(b, np.uint8, stride * H, 16).reshape(H, stride), axis=1)[:, :W] == 1
            out = (~blocked, ndimage.distance_transform_edt(~blocked))
            break
    _cls[folder] = out
    return out


def line_free(free, a, b):
    n = max(1, int(math.dist(a, b) // 5))
    for k in range(n + 1):
        x = round(a[0] + (b[0] - a[0]) * k / n)
        y = round(a[1] + (b[1] - a[1]) * k / n)
        if not free[y, x]:
            return False
    return True


def spread_team(t, free, edt, gap, keeps, things):
    """moves the members of team t (in place); keeps: start / arrival / exit points, things: chests and materials of the part"""
    mem = t['members']
    pts = [tuple(e[:2]) for e in mem]
    if len(pts) < 2 or min(math.dist(p, q) for i, p in enumerate(pts) for q in pts[i + 1:]) >= gap:
        return 0
    H, W = free.shape
    a = pts[0]
    if not (0 <= a[0] < W and 0 <= a[1] < H):
        return 0
    if not free[a[1], a[0]]:
        # the first member on a pixel the collision map calls blocked (owner 16-12, A Certain Kind 4/5 T1 at the wall's edge): it
        # stays there, the search starts from the nearest free pixel within ANCHOR_SNAP
        y0, x0 = max(0, a[1] - ANCHOR_SNAP), max(0, a[0] - ANCHOR_SNAP)
        ys, xs = np.nonzero(edt[y0:a[1] + ANCHOR_SNAP + 1, x0:a[0] + ANCHOR_SNAP + 1] >= 4)
        if not len(xs):
            return 0
        j = int(np.argmin((xs + x0 - a[0]) ** 2 + (ys + y0 - a[1]) ** 2))
        a = (int(xs[j] + x0), int(ys[j] + y0))
    clear = min(20.0, float(edt[a[1], a[0]]))
    R = int(REACH * gap)
    xs = np.arange(max(0, a[0] - R), min(W, a[0] + R + 1), STEP)
    ys = np.arange(max(0, a[1] - R), min(H, a[1] + R + 1), STEP)
    gx, gy = np.meshgrid(xs, ys)
    sel = (edt[gy, gx] >= clear) & ((gx - a[0]) ** 2 + (gy - a[1]) ** 2 <= R * R)
    cands = list(zip(gx[sel].tolist(), gy[sel].tolist()))
    placed, moved = [pts[0]], 0         # gaps from the real first member, lines and lattice from a
    for k in range(1, len(pts)):
        cur = pts[k]
        if all(math.dist(cur, q) >= gap for q in placed):
            placed.append(cur)
            continue
        lim = [(s, min(START_KEEP, math.dist(cur, s))) for s in keeps]
        best = None
        for c in sorted(cands, key=lambda c: (math.dist(c, cur), c)):
            if any(math.dist(c, q) < gap for q in placed):
                continue
            if any(math.dist(c, s) < d for s, d in lim) or any(math.dist(c, q) < CHEST_KEEP for q in things):
                continue
            if not line_free(free, a, c):
                continue
            best = c
            break
        if best:
            mem[k][0], mem[k][1] = best
            placed.append(best)
            moved += 1
        else:
            placed.append(cur)
    rec = t['rec']
    if moved and any(rec[9:17]) and rec[2] != 128:
        bx = rec[9:17:2] + [e[0] - BOX_MARGIN for e in mem] + [e[0] + BOX_MARGIN for e in mem]
        by = rec[10:17:2] + [e[1] - BOX_MARGIN for e in mem] + [e[1] + BOX_MARGIN for e in mem]
        x0, x1, y0, y1 = min(bx), max(bx), min(by), max(by)
        rec[9:17] = [x1, y0, x1, y1, x0, y1, x0, y0]
    return moved


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--maps', required=True)
    ap.add_argument('--stage-dir', required=True)
    ap.add_argument('--poi', required=True)
    ap.add_argument('--cls-dir', action='append', required=True)
    ap.add_argument('--gap', type=int, default=GAP)
    ap.add_argument('--gaps', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spread_members_gaps.json'),
                    help='per quest gaps {stageId: {gap, why}, names: [{match, gap, why}]} (default: spread_members_gaps.json next to this script)')
    ap.add_argument('--only', default='')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    only = {int(x) for x in a.only.split(',') if x}
    ids = [r['stageId'] for r in json.load(open(a.maps, encoding='utf-8'))]
    poi = json.load(open(a.poi, encoding='utf-8'))
    gcfg = json.load(open(a.gaps, encoding='utf-8')) if os.path.exists(a.gaps) else {}
    gaps = {int(k): v['gap'] for k, v in gcfg.items() if k.isdigit()}
    for r in json.load(open(a.maps, encoding='utf-8')):          # name rules: every quest whose name matches (a stageId entry wins)
        for rule in gcfg.get('names', []):
            if r['stageId'] not in gaps and re.search(rule['match'], r.get('name') or ''):
                gaps[r['stageId']] = rule['gap']
    n_q = n_m = 0
    for sid in ids:
        if (only and sid not in only) or not os.path.exists(files_of(a.stage_dir, sid)[0]):
            continue
        raw, stg, parts = load(a.stage_dir, sid)
        m = model(raw, stg, parts)
        moved = 0
        for k, p in enumerate(m['parts']):
            c = cls_of(p['room'], a.cls_dir)
            if c is None:
                continue
            keeps = [(e[0], e[1]) for e in p['exits']]
            keeps += [(e[5], e[6]) for q in m['parts'] for e in q['exits'] if e[7] == k]
            if k == m['start_part']:
                keeps.append(tuple(m['start']))
            things = [(x[0], x[1]) for x in p['chests']] + [(x[0], x[1]) for x in p['mats']]
            for t in p['teams']:
                moved += spread_team(t, c[0], c[1], gaps.get(sid, a.gap), keeps, things)
        if not moved:
            continue
        st, pb = write(m, raw[0])
        bad, _ = mapfile.check_stage(mapfile.parse_stg(st), [mapfile.parse_map(b, k) for k, b in enumerate(pb)])
        bad0, _ = mapfile.check_stage(stg, parts)          # problems the quest already had (e.g. 4003950: STG 1 part, 2 files)
        if set(bad) - set(bad0):
            raise ValueError('%d: %s' % (sid, sorted(set(bad) - set(bad0))))
        n_q += 1
        n_m += moved
        if not a.dry_run:
            open(os.path.join(a.stage_dir, 'mappoi_stg%d.bin' % sid), 'wb').write(st)
            for k, b in enumerate(pb):
                open(os.path.join(a.stage_dir, 'mappoi_stg%d_%02d.bin' % (sid, k)), 'wb').write(b)
            poi[str(sid)] = poi_of(m, poi.get(str(sid)))
    if not a.dry_run and n_q:
        json.dump(dict(sorted(poi.items(), key=lambda kv: int(kv[0]))), open(a.poi, 'w', encoding='utf-8'), ensure_ascii=False,
                  separators=(',', ':'))
    print('spread_members: %d members moved in %d quests (gap %d)%s' % (n_m, n_q, a.gap, ' (dry run)' if a.dry_run else ''))


if __name__ == '__main__':
    main()
