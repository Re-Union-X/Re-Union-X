"""TARGET arrow of the GENERATED event maps with several rooms (I-598): the last step on them, after the tester reviews and
spread_members.py.

    python -I recon/tools/reroute_exits.py --maps server/game_data/event_gen_maps.json --stage-dir <dir> [--check]

The client points the player to the exit with the smallest (way to the exit + [3] of its record, the route left to the target after
it). A review that moves a door, or leads it to another room, leaves the old [3]: the arrow could send the player to a room without the
target and back, for ever (High Score Event 8/5 - 8/11, player report 02-01-2027). Here the arrow is followed from the start and
from every arrival of the map; when it goes round in a circle, [3] and [4] (parts left) of every exit are worked out again on the
links as they are: straight lines arrival -> door -> arrival ... -> target, as in the original maps (733410). A map whose arrow
arrives is left as it is, byte for byte (also the hidden portals, which the arrow skips on purpose).
--check: writes nothing, exit code 1 when an arrow goes round in a circle."""
import argparse
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapfile  # noqa: E402

INF = 10 ** 6


def dd(a, b):
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


def stage_ids(maps):
    out = set()
    todo = [maps]
    while todo:
        o = todo.pop()
        if isinstance(o, dict):
            for k, v in o.items():
                if k == 'stageId' and isinstance(v, int):
                    out.add(v)
                todo.append(v)
        elif isinstance(o, list):
            todo += o
    return out


def target_of(parts):
    """(part, (x, y)) of the only target team, or None"""
    hit = [(k, t) for k, p in enumerate(parts) for t in p['teams'] if t['flags'] & 1 and t['count']]
    if len(hit) != 1:
        return None
    k, t = hit[0]
    e = parts[k]['enemies'][t['first']]
    return k, (e['x'], e['y'])


def lost_from(parts, tk, part, at):
    """the arrow followed from a point: True when it comes back to a room by the same exit before the target's room"""
    seen = set()
    while part != tk:
        ex = parts[part]['exits']
        if not ex:
            return True
        j = min(range(len(ex)), key=lambda i: dd(at, (ex[i]['x'], ex[i]['y'])) + ex[i]['dist'])
        if (part, j) in seen:
            return True
        seen.add((part, j))
        part, at = ex[j]['dest_part'], (ex[j]['arrive_x'], ex[j]['arrive_y'])
    return False


def lost(stg, parts, tk):
    """the arrow fails from the start or from the arrival of any exit that has a way to the target"""
    left = routes(parts, tk, (0, 0))
    spots = [(stg['start_part'], tuple(stg['start'][:2]))]
    spots += [(e['dest_part'], (e['arrive_x'], e['arrive_y'])) for (_, e), (d, _) in zip(links(parts), left) if d < INF]
    return any(lost_from(parts, tk, k, at) for k, at in spots)


def links(parts):
    return [(k, e) for k, p in enumerate(parts) for e in p['exits']]


def routes(parts, tk, tpos):
    """[(route left, parts left)] of every exit, in the order of links()"""
    ex = links(parts)
    left = [dd((e['arrive_x'], e['arrive_y']), tpos) if e['dest_part'] == tk else INF for _, e in ex]
    steps = [1 if e['dest_part'] == tk else len(parts) + 1 for _, e in ex]
    for _ in ex:
        moved = False
        for i, (_, e) in enumerate(ex):
            if e['dest_part'] == tk:
                continue
            for j, (k, f) in enumerate(ex):
                if k == e['dest_part'] and left[j] < INF:
                    d = dd((e['arrive_x'], e['arrive_y']), (f['x'], f['y'])) + left[j]
                    if d < left[i] - 1e-6:
                        left[i], moved = d, True
                    if steps[j] + 1 < steps[i]:
                        steps[i], moved = steps[j] + 1, True
        if not moved:
            break
    return [(int(round(a)), b) for a, b in zip(left, steps)]


def fix(stg, parts, raws):
    """new bytes of the parts whose exits change ({part: bytes}), {} when the arrow already arrives"""
    goal = target_of(parts)
    if not goal or len(parts) < 2 or not lost(stg, parts, goal[0]):
        return {}
    out, seen = {}, {}
    for (k, e), new in zip(links(parts), routes(parts, *goal)):
        j = seen[k] = seen.get(k, -1) + 1
        b = out.setdefault(k, bytearray(raws[k]))
        struct.pack_into('<2i', b, parts[k]['offsets']['exits'] + 4 + 36 * j + 12, *new)
        e['dist'], e['field4'] = new
    if lost(stg, parts, goal[0]):
        raise ValueError('the arrow still goes round in a circle')
    return {k: bytes(b) for k, b in out.items() if bytes(b) != raws[k]}


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--maps', required=True)
    ap.add_argument('--stage-dir', required=True)
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args(argv)
    done, seen = [], 0
    for sid in sorted(stage_ids(json.load(open(a.maps, encoding='utf-8')))):
        name = os.path.join(a.stage_dir, 'mappoi_stg%d' % sid)
        if not os.path.exists(name + '.bin') or not os.path.exists(name + '_01.bin'):
            continue
        stg = mapfile.parse_stg(open(name + '.bin', 'rb').read())
        raws = [open('%s_%02d.bin' % (name, k), 'rb').read() for k in range(stg['parts'])]
        seen += 1
        new = fix(stg, [mapfile.parse_map(b, k) for k, b in enumerate(raws)], raws)
        if new:
            done.append(sid)
            if not a.check:
                for k, b in new.items():
                    open('%s_%02d.bin' % (name, k), 'wb').write(b)
    print('reroute_exits: %d maps with several rooms, arrow %s in %d: %s' % (
        seen, 'wrong' if a.check else 'corrected', len(done), ', '.join(map(str, done))))
    return 1 if a.check and done else 0


if __name__ == '__main__':
    sys.exit(main())
