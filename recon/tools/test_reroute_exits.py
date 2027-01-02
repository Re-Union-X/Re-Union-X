"""python -I recon/tools/test_reroute_exits.py: the TARGET arrow step on a map of three rooms (the case of the player report of I-598)."""
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapfile  # noqa: E402
import reroute_exits as r  # noqa: E402
from stage_writer import map_part  # noqa: E402


def team(flag, uid):
    rec = bytearray(68)
    struct.pack_into('<6i', rec, 0, 0, 1, 128, 0, flag, uid)
    return bytes(rec)


def build(doors):
    """rooms 0 (start), 1 (dead end), 2 (target); doors[room] = [(x, y, left, parts left, arrive x, arrive y, room)]"""
    raws = []
    for k in range(3):
        ex = [(x, y, 0, left, n, ax, ay, to, 1) for x, y, left, n, ax, ay, to in doors[k]]
        raws.append(bytes(map_part(b'MAP\0' + struct.pack('<2i', 1, 40) + bytes(40), 'WL_0003_00_00', ex, [team(k == 2, 10 * k + 1)],
                                   [(2500, 500, 1, 0, 1, 1, 1, 10 * k + 2)], [])))
    return raws, [mapfile.parse_map(b, k) for k, b in enumerate(raws)]


STG = {'start_part': 0, 'start': (3400, 860)}
BAD = {0: [(3844, 676, 2218, 2, 839, 1848, 1), (546, 596, 979, 1, 673, 1039, 2)], 1: [(666, 1915, 2360, 3, 3775, 800, 0)],
       2: [(696, 1179, 1100, 2, 815, 678, 0)]}

raws, parts = build(BAD)
assert r.target_of(parts) == (2, (2500, 500)) and r.lost(STG, parts, 2), 'the reported map must fail'
new = r.fix(STG, parts, raws)
assert set(new) == {0, 1, 2}
after = [mapfile.parse_map(new.get(k, b), k) for k, b in enumerate(raws)]
assert not r.lost(STG, after, 2), 'the arrow arrives'
assert [(e['dist'], e['field4']) for e in after[0]['exits']][1] == (1905, 1), after[0]['exits']
assert after[0]['exits'][0]['dist'] > after[0]['exits'][1]['dist'] and after[0]['exits'][0]['field4'] == 3
assert all(len(new[k]) == len(raws[k]) for k in new), 'only the two fields change'
for k, b in enumerate(raws):
    same = [i for i in range(len(b)) if b[i] != new[k][i]]
    at = parts[k]['offsets']['exits'] + 4
    assert all(12 <= (i - at) % 36 < 20 for i in same), 'only the route fields change'
# a map whose arrow arrives stays byte for byte the same
raws2 = [new.get(k, b) for k, b in enumerate(raws)]
assert r.fix(STG, after, raws2) == {}
# a room that no exit leaves, and a map without one target: nothing to do
assert r.fix(STG, [after[0]], raws2[:1]) == {}
assert r.stage_ids({'maps': [{'stageId': 5, 'areas': [{'stageId': 6}]}]}) == {5, 6}
print('OK: the arrow goes round, is corrected, then stays as it is')
