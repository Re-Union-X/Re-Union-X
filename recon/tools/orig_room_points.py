"""Starts, doors, arrivals, enemies, teams and chests of every room in the original maps (generated event maps, 04-12-2026).

    python -I recon/tools/orig_room_points.py [--jp <stage folder>] --out <index.json>

--jp: the JP 4.3.1 stage/ folder (default private_tools.local_path('jp_data', 'stage'); `<name>.<revision>.bin`, the highest
revision wins, mapfile.iter_stage_files). Every map whose STG and parts all read (mapfile.load_stage) is counted once.
Output (local, never in the repo: it is read from the original maps; gen_story_maps.py config key `orig_points`):
  {"maps": n, "rooms": {room: {"starts": [[x, y, facing, n], ...],               the STG start of the maps starting in the room
                               "exits": [[to, x, y, angle, ax, ay, afacing, n], ...]}},   doors of the room: destination room,
                                                                                 door, arrow angle, arrival in `to` and its facing
                               "enemies": [[x, y, n], ...], "teams": [[x, y, n], ...],   every enemy / the first member of every
                               "chests": [[x, y, n], ...]}},                             team / every chest of the room (06-12-2026:
                                                                                 the placement pool of the narrow rooms)
   "chains": {"R0|R1|...": [[x, y, facing, n], ...]}}                            start of the maps with that room chain (part order)
  rooms[room]["walk"] (18-12-2026): [[entries, content], ...] one per original map part in the room: entries = the map's start
  (start part) and the arrivals of the doors into that part, content = first team members, chests and doors of the part; a part of
  our collision reading holding content of a map entered elsewhere was walked to (gen_story_maps.proven_links: DB_0008_00_00's
  upper bridge is only ever entered by its own start / doors, never walked to from the garden)
Each list holds distinct points, most common first (then by coordinates): n = the number of maps with that point. An exit to a part
of the same room (DG_0200_27_00 x3, JP 706830) is a door R -> R.
"""
import argparse
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mapfile  # noqa: E402


def _sorted(counter, width):
    return [list(k) + [n] for k, n in sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))][:width or None]


def build_index(files):
    """files {(stageId, part|None): path or bytes} -> the index (docstring)"""
    starts, exits, chains, enemies, teams, chests = (collections.defaultdict(collections.Counter) for _ in range(6))
    walk = collections.defaultdict(list)
    n = 0
    for sid in sorted({k[0] for k in files}):
        try:
            stg, parts = mapfile.load_stage(files, sid)
        except Exception:  # noqa: BLE001  (an incomplete or old map: not counted)
            continue
        if not parts or not stg.get('client_layout') or not 0 <= stg['start_part'] < len(parts):
            continue
        n += 1
        rooms = [p['room'] for p in parts]
        pt = (stg['start'][0], stg['start'][1], stg['start_facing'])
        starts[rooms[stg['start_part']]][pt] += 1
        chains['|'.join(rooms)][pt] += 1
        ent = collections.defaultdict(list)
        ent[stg['start_part']].append([stg['start'][0], stg['start'][1]])
        for p in parts:
            for e in p['exits']:
                d = e.get('dest_part')
                if d is not None and 0 <= d < len(parts):
                    ent[d].append([e['arrive_x'], e['arrive_y']])
        for k, p in enumerate(parts):
            con = [[p['enemies'][t['first']]['x'], p['enemies'][t['first']]['y']] for t in p['teams']
                   if 0 <= t['first'] < len(p['enemies']) and t['count'] > 0]
            con += [[c['x'], c['y']] for c in p['chests']]
            con += [[e['x'], e['y']] for e in p['exits'] if e.get('dest_part') is not None]
            walk[p['room']].append([ent[k], con])
        for p in parts:
            for e in p['enemies']:
                enemies[p['room']][(e['x'], e['y'])] += 1
            for t in p['teams']:
                if 0 <= t['first'] < len(p['enemies']) and t['count'] > 0:
                    teams[p['room']][(p['enemies'][t['first']]['x'], p['enemies'][t['first']]['y'])] += 1
            for c in p['chests']:
                chests[p['room']][(c['x'], c['y'])] += 1
            for e in p['exits']:
                d = e.get('dest_part')
                if d is None or not 0 <= d < len(parts):
                    continue
                exits[p['room']][(rooms[d], e['x'], e['y'], e['arrow_deg'], e['arrive_x'], e['arrive_y'], e['arrive_facing'])] += 1
    rooms = sorted(set(starts) | set(exits) | set(enemies) | set(chests))
    return {'maps': n,
            'rooms': {r: {'starts': _sorted(starts.get(r, {}), 0), 'exits': _sorted(exits.get(r, {}), 0),
                          'enemies': _sorted(enemies.get(r, {}), 0), 'teams': _sorted(teams.get(r, {}), 0),
                          'chests': _sorted(chests.get(r, {}), 0), 'walk': walk.get(r, [])} for r in rooms},
            'chains': {c: _sorted(v, 0) for c, v in sorted(chains.items())}}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--jp', help='JP 4.3.1 stage/ folder')
    ap.add_argument('--out', required=True)
    a = ap.parse_args(argv)
    jp = a.jp
    if not jp:
        import private_tools
        jp = os.path.join(private_tools.local_path('jp_data'), 'stage')
    if not os.path.isdir(jp):
        # no local JP data: an empty index (the generator keeps its old rules), said aloud
        print('orig_room_points: WARNING no JP stage folder (%s): empty index, generated maps keep the old start / door rules' % jp)
        idx = build_index({})
    else:
        idx = build_index(mapfile.iter_stage_files(jp))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(idx, open(a.out, 'w', encoding='utf-8'), separators=(',', ':'))
    print('orig_room_points: %d maps, %d rooms, %d chains, %d enemy points -> %s' % (idx['maps'], len(idx['rooms']), len(idx['chains']),
          sum(len(r['enemies']) for r in idx['rooms'].values()), a.out))


if __name__ == '__main__':
    main()
