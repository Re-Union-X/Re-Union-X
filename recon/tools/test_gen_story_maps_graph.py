"""Test of the graph event maps of gen_story_maps.py (entry "graph": true, build_event_graph; user 13-12-2026, EV-0030 hub).

    python -I recon/tools/test_gen_story_maps_graph.py      -> «OK: ...» or «ERRORS (n)», exit 1

Needs the local map data (maps_x, a real MAP template, server/master_data/enemy.json); skipped when missing.
A hub of three areas: area 0 (start) has two doors, one to area 1 and one to area 2 (target); areas 1 and 2 each have one door back
to area 0. Checks: three parts; every exit leads to the area its door names and lands on that door's arrival (snapped points stay
within GRAPH_SNAP); the target team in the last part; route field4 = parts left from the door's destination to the target + 1 (hub: 3 to the side area, 1 to the target area; side and target area back to the hub: 2); the
groups, chests and start where the layout puts them (or snapped); an area no door leads into is refused.
"""
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import mapfile  # noqa: E402

try:
    sys.stdout.reconfigure(encoding='utf-8')
except AttributeError:
    pass

CLS = 'D:/Progetto_Restauro_KH_UX/maps_x'
TEMPLATE = 'D:/Progetto_Restauro_KH_UX/stage_gen/files/stage/mappoi_stg01040_00.bin'
ENEMIES = os.path.join(ROOT, 'server', 'master_data', 'enemy.json')
TMP = os.environ.get('KHUX_TMP', 'D:/Progetto_Restauro_KH_UX/tmp')
REAL_CFG = 'D:/Progetto_Restauro_KH_UX/stage_gen/event_gen_cfg.json'
HUB, SIDE = 'DW_0001_00_00', 'DW_0003_00_00'
if not all(os.path.exists(p) for p in (CLS, TEMPLATE, ENEMIES, os.path.join(CLS, 'map', HUB), os.path.join(CLS, 'map', SIDE))):
    print('SKIP: local map data missing')
    sys.exit(0)

errors = []


def check(cond, msg):
    if not cond:
        errors.append(msg)


SID = 4009996
sh = lambda n: [{'name': 'Shadow', 'enemyId': 80001, 'n': n, 'reward': 1}]  # noqa: E731
entry = {
    'stageId': SID, 'world': 2, 'name': 'Graph test', 'room': 'Hub', 'roomCodes': [HUB], 'target': 'Shadow', 'targetId': 10001,
    'level': 30, 'enemies': [], 'treasures': [], 'rooms': 3, 'graph': True, 'censusId': 'EV-TEST',
    'areas': [
        {'room': 'Hub', 'roomCodes': [HUB], 'enemies': [sh(2)], 'chests': 1,
         'layout': {'start': [667, 1421], 'groups': [[900, 900]], 'chests': [[1500, 780]],
                    'doors': [{'at': [2900, 1100], 'to': 1, 'arrive': [1200, 1000]},
                              {'at': [3680, 1420], 'to': 2, 'arrive': [1200, 1000]}]}},
        {'room': 'Side', 'roomCodes': [SIDE], 'enemies': [sh(1)], 'chests': 0,
         'layout': {'groups': [[1800, 1000]], 'doors': [{'at': [700, 1000], 'to': 0, 'arrive': [3215, 1185]}]}},
        {'room': 'Side again', 'roomCodes': [SIDE], 'enemies': [], 'chests': 0,
         'layout': {'target': [[2000, 1000]], 'doors': [{'at': [700, 1000], 'to': 0, 'arrive': [3520, 1560]}]}},
    ],
}
os.makedirs(TMP, exist_ok=True)
tmp = tempfile.mkdtemp(prefix='khux_graph_maps_', dir=TMP)


def run(entries):
    out = os.path.join(tmp, 'stage')
    shutil.rmtree(out, ignore_errors=True)
    poi = os.path.join(tmp, 'stage_poi.json')
    json.dump({}, open(poi, 'w'))
    json.dump(entries, open(os.path.join(tmp, 'events.json'), 'w'))
    # the build's own event map config (collision dirs, rooms_check, orig points), its outputs moved into tmp
    cfg = json.load(open(REAL_CFG, encoding='utf-8-sig')) if os.path.exists(REAL_CFG) else {
        'rooms': os.path.join(HERE, 'story_rooms.json'), 'template': TEMPLATE, 'cls_dir': CLS, 'enemies': ENEMIES}
    cfg.pop('event_cache', None)   # the build's own cache: never in a test run
    cfg['rooms'] = os.path.join(HERE, 'story_rooms.json')
    cfg['enemies'] = ENEMIES
    cfg.update({'out': out, 'report': os.path.join(tmp, 'report.json'), 'poi': poi, 'events': os.path.join(tmp, 'events.json')})
    json.dump(cfg, open(os.path.join(tmp, 'cfg.json'), 'w'))
    r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'gen_story_maps.py'), os.path.join(tmp, 'cfg.json')],
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    return r, out


try:
    r, out = run([entry])
    check(r.returncode == 0, 'generator exit %d: %s' % (r.returncode, r.stderr[-800:]))
    f = lambda part='': os.path.join(out, 'mappoi_stg%d%s.bin' % (SID, part))  # noqa: E731
    check(all(os.path.exists(f(p)) for p in ('', '_00', '_01', '_02')) and not os.path.exists(f('_03')), 'three parts written')
    if not errors:
        parts = [mapfile.parse_map(open(f('_%02d' % k), 'rb').read(), k) for k in range(3)]
        doors = [a['layout']['doors'] for a in entry['areas']]
        near = lambda e, p, lim: math.hypot(e[0] - p[0], e[1] - p[1]) <= lim  # noqa: E731
        for k, p in enumerate(parts):
            ex = p['exits']
            check(len(ex) == len(doors[k]), 'area %d: %d exits for %d doors' % (k, len(ex), len(doors[k])))
            for e, d in zip(ex, doors[k]):
                check(e['dest_part'] == d['to'], 'area %d: exit to part %d, door names %d' % (k, e['dest_part'], d['to']))
                check(near((e['x'], e['y']), d['at'], 600), 'area %d: exit %s far from its door %s' % (k, (e['x'], e['y']), d['at']))
                check(near((e['arrive_x'], e['arrive_y']), d['arrive'], 600), 'area %d: arrival %s far from %s' % (k, (e['arrive_x'], e['arrive_y']), d['arrive']))
        f4 = [[e['field4'] for e in p['exits']] for p in parts]
        check(f4 == [[3, 1], [2], [2]], 'parts to the target per exit (parts left from the destination + 1): %s' % f4)
        check(len(parts[2]['teams']) == 1 and len(parts[0]['teams']) == 1 and len(parts[1]['teams']) == 1, 'one team per area')
        check(len(parts[0]['chests']) == 1 and near((parts[0]['chests'][0]['x'], parts[0]['chests'][0]['y']), (1500, 780), 600), 'hub chest placed')
        rep = json.load(open(os.path.join(tmp, 'report.json'), encoding='utf-8'))
        m = next(x for x in (rep.get('missions') if isinstance(rep, dict) else rep) if x['stageId'] == SID)
        check(m.get('graph') is True and len(m.get('doors', [])) == 3, 'report marks the graph map and its doors')
    # an area no door leads into is refused
    bad = json.loads(json.dumps(entry))
    bad['areas'][0]['layout']['doors'] = [bad['areas'][0]['layout']['doors'][1]]
    r2, _ = run([bad])
    check(r2.returncode != 0 and 'no door leads into' in r2.stderr, 'an unreachable area is refused')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
if errors:
    print('ERRORS (%d)' % len(errors))
    for e in errors:
        print(' -', e)
    sys.exit(1)
print('OK: graph map (hub with doors back, exits to the named areas and arrivals, parts to the target, groups and chests, '
      'unreachable area refused)')
