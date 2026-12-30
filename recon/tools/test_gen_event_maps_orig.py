"""Test of the generated event maps fixes of 04-12-2026 (tester reports on build 2026-12-04.1716, audit tmp\\genmaps_audit):

    python -I recon/tools/test_gen_event_maps_orig.py      -> «OK: ...» or «ERRORS (n)», exit 1

Needs the local map data (maps_x, a real MAP template, server/master_data/enemy.json); skipped when missing.
a) a one-area entry (make-events.js genAreasOf, one area) places the chests of its area (count, khuxwiki codes) like a multi-area one
   (Going the Distance R1: «Open all treasure chests» with no chest on the map);
b) no enemy within max(hitRadius, 200) of the start or of any arrival (generated starts / arrivals 40 units from an enemy);
c) doors and arrivals from the original maps (config key `orig_points`, orig_room_points.py): for areas R -> D the original door of
   R toward D and its arrival in D (R -> R for a repeated room); without one, the world_links.json doors; the farthest-point rule only
   when neither exists;
d) the start of area 0 at an original start of the room: the start of an original map with the same room chain first, else the most
   common start of the room; the leftmost walk point only for a room with no original map;
e) team kinds of the area (`kinds`, khuxwiki {{caution}} = 2) on one-area and multi-area entries;
f) narrow rooms (06-12-2026, user report on 4003976 «WoFF Avatar Quest: Beginner», DW_0004_03_00: its 11 enemies at x 280-360 next to
   the start): where the walk grid covers little of the room (room_cover), the enemies and chests spread over the room on the wider
   pool (place_pool: fine points + the original team / chest points of the room), the keep-out of the start kept; a room the grid
   covers keeps the grid pool (no widePool in the report);
h) the original door toward the next room is trusted over our collision reading (user 08-12): DW_0001_00_00 -> DW_0002_00_00 has its
   door (3222, 591) on an island of our reading, DW_0002_00_00 -> DW_0001_00_00 its arrival (3292, 753) on that island: the two
   original points on the island prove it reachable (proven_links joins it to the walk), so both are plain 'original' doors on
   their original points (one point alone: 'original_island' / 'original_arrival', the door kept where it is).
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
R27, FS, D1 = 'DG_0200_27_00', 'DB_0000_00_00', 'DB_0004_00_00'
if not all(os.path.exists(p) for p in (CLS, TEMPLATE, ENEMIES)) or not all(
        os.path.exists(os.path.join(CLS, 'map', r, r + '_cls.bin')) for r in (R27, FS, D1)):
    print('SKIP: local map data missing')
    sys.exit(0)

errors = []


def check(cond, msg):
    if not cond:
        errors.append(msg)


dd = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])  # noqa: E731
S = lambda n: {'name': 'Shadow', 'enemyId': 80001, 'n': n, 'reward': 1}  # noqa: E731
base = {'world': 1, 'name': 'Test', 'target': 'Shadow', 'targetId': 10001, 'level': 50, 'treasures': [], 'censusId': 'EV-TEST',
        'backExits': False, 'layoutSource': None, 'targetWith': []}
# a) + e): one area, two chests (a1, h1), team kinds [0, 2] (the second group pre-emptive), target team caution too
ONE = dict(base, stageId=4009901, room='Corridor', roomCodes=[R27], rooms=1, targetArea=0, enemies=[[S(1)], [S(3)]], areas=[
    {'room': 'Corridor', 'roomCodes': [R27], 'enemies': [[S(1)], [S(3)]], 'chests': 2, 'chestCodes': ['a1', 'h1'], 'kinds': [0, 2], 'targetKind': 2}])
# b) a flat entry (no areas) with many enemies in a corridor: none within 200 of the start
FLAT = dict(base, stageId=4009902, room='Corridor', roomCodes=[R27], rooms=1, enemies=[[S(4)], [S(4)], [S(4)]])
# c) + d): R27 x2 (index door R27 -> R27, chain start), FS -> D1 (no index pair: world_links doors)
TWO = dict(base, stageId=4009903, room='C1', roomCodes=[R27], rooms=2, targetArea=1, enemies=[[S(2)], [S(2)]], areas=[
    {'room': 'C1', 'roomCodes': [R27], 'enemies': [[S(2)]], 'chests': 0},
    {'room': 'C2', 'roomCodes': [R27], 'enemies': [[S(2)]], 'chests': 0}])
WL = dict(base, stageId=4009904, room='Fountain Square', roomCodes=[FS], rooms=2, targetArea=1, enemies=[[S(2)], [S(2)]], areas=[
    {'room': 'Fountain Square', 'roomCodes': [FS], 'enemies': [[S(2)]], 'chests': 0},
    {'room': '1st District', 'roomCodes': [D1], 'enemies': [[S(2)]], 'chests': 0}])
# g) user bench 07-12 (EV-0083 4003796: an exit in the middle of the plaza): no original door R27 -> OC_0001_00_00 and no world_links pair, but
# R27 has original doors toward other rooms ((1308, 952), (900, 980)): the forward door goes on the one farthest from the start, not on a rule point (R27 -> OC_0001_00_00,
# another world: no world_links pair)
ANY = dict(base, stageId=4009913, room='C1', roomCodes=[R27], rooms=2, targetArea=1, enemies=[[S(2)], [S(2)]], areas=[
    {'room': 'C1', 'roomCodes': [R27], 'enemies': [[S(2)]], 'chests': 0},
    {'room': 'Coliseum', 'roomCodes': ['OC_0001_00_00'], 'enemies': [[S(2)]], 'chests': 0}])
# h) a real room pair of the JP 4.3.1 maps (orig_room_points.py rows), each way
DW1, DW2 = 'DW_0001_00_00', 'DW_0002_00_00'
ISL = dict(base, stageId=4009914, world=2, room='A', roomCodes=[DW1], rooms=2, targetArea=1, enemies=[[S(2)], [S(2)]], areas=[
    {'room': 'A', 'roomCodes': [DW1], 'enemies': [[S(2)]], 'chests': 0},
    {'room': 'B', 'roomCodes': [DW2], 'enemies': [[S(2)]], 'chests': 0}])
ARR = dict(base, stageId=4009915, world=2, room='B', roomCodes=[DW2], rooms=2, targetArea=1, enemies=[[S(2)], [S(2)]], areas=[
    {'room': 'B', 'roomCodes': [DW2], 'enemies': [[S(2)]], 'chests': 0},
    {'room': 'A', 'roomCodes': [DW1], 'enemies': [[S(2)], [S(2)]], 'chests': 0}])
TRUST = [ISL, ARR] if all(any(os.path.exists(os.path.join(d, 'map', r, r + '_cls.bin')) for d in (CLS, 'D:/Progetto_Restauro_KH_UX/rooms_gen/files'))
                         for r in (DW1, DW2)) else []
# d) a room with no original map in the index: the old rule (leftmost walk point)
NOIDX = dict(base, stageId=4009905, room='Fountain Square', roomCodes=[FS], rooms=1, enemies=[[S(1)]])
# review 04-12: one area whose codes name no usable room -> the flat rule's room; its report keeps exact_room / drops as the flat
# path (named room: exact; a drop row other than 1 counted); an area layout read on another room skips that quest only (a line)
D = lambda n: dict(S(n), reward=5)  # noqa: E731
FALLB = dict(base, stageId=4009910, room='Fountain Square', roomCodes=['XX_9999_99_99'], rooms=1, targetArea=0, enemies=[[D(2)]], areas=[
    {'room': 'Fountain Square', 'roomCodes': ['XX_9999_99_99'], 'enemies': [[D(2)]], 'chests': 0}])
SKIP = dict(FALLB, stageId=4009911, areas=[dict(FALLB['areas'][0], layout={'room': 'DB_0005_00_00', 'start': [100, 100]})])
# b) the crowded rooms of the audit (tmp\genmaps_audit b_start_enemy.tsv: 4003976 / 4001773 / 4005359 had an enemy 40-80 units from
# the start or the arrival), same rooms and group sizes, Shadows only
DW43, AG18, DW56 = 'DW_0004_03_00', 'AG_0001_08_00', 'DW_0005_06_00'
CROWD1 = dict(base, stageId=4009906, world=2, room='Crowd', roomCodes=[DW43], rooms=1, targetArea=0, targetWith=[S(2)],
              enemies=[[S(1)], [S(3)], [S(1)], [S(1)], [S(1)], [S(1)]], areas=[
                  {'room': 'Crowd', 'roomCodes': [DW43], 'enemies': [[S(1)], [S(3)], [S(1)], [S(1)], [S(1)], [S(1)]], 'chests': 3}])
CROWD2 = dict(base, stageId=4009907, world=4, room='Crowd', roomCodes=[AG18], rooms=1, enemies=[[S(5)], [S(5)], [S(5)], [S(5)], [S(5)], [S(2)]])
CROWD3 = dict(base, stageId=4009908, world=2, room='A', roomCodes=[DW56], rooms=2, targetArea=1, targetWith=[S(3)],
              enemies=[[S(1)], [S(1)], [S(1)], [S(2)], [S(3)], [S(1)]], areas=[
                  {'room': 'A', 'roomCodes': [DW56], 'enemies': [[S(1)]], 'chests': 1},
                  {'room': 'B', 'roomCodes': [DW43], 'enemies': [[S(1)], [S(1)], [S(2)], [S(3)], [S(1)]], 'chests': 1}])
EXTRA = 'D:/Progetto_Restauro_KH_UX/rooms_gen/files'
CROWDS = [CROWD1, CROWD2, CROWD3] if all(any(os.path.exists(os.path.join(d, 'map', r, r + '_cls.bin')) for d in (CLS, EXTRA))
                                         for r in (DW43, AG18, DW56)) else []
INDEX = {'maps': 3, 'rooms': {
    R27: {'starts': [[445, 988, 1, 9], [432, 988, 2, 3]], 'exits': [[R27, 1308, 952, 90, 475, 978, 1, 4], ['XX_0000_00_00', 900, 980, 0, 0, 0, 1, 9]]}},
    'chains': {R27 + '|' + R27: [[432, 988, 2, 1]]}}
# the crowded rooms with their points in the JP 4.3.1 maps (orig_room_points.py): DW_0004_03_00 (24 walk points) is entered at its
# left end (406, 1238) from DW_0005_06_00, not in its middle as the old arrival rule did (no 200 free there)
INDEX['rooms'].update({DW43: {'starts': [[526, 1198, 0, 3]], 'exits': []},
                       DW56: {'starts': [[714, 726, 0, 1]], 'exits': [[DW43, 1534, 688, 80, 406, 1238, 0, 2]]},
                       AG18: {'starts': [[350, 850, 0, 2]], 'exits': []},
                       DW1: {'starts': [[1604, 882, 2, 5]], 'exits': [[DW2, 3222, 591, 335, 1627, 1374, 0, 3]]},
                       DW2: {'starts': [[1186, 1110, 2, 4]], 'exits': [[DW1, 1754, 1487, 155, 3292, 753, 0, 4]]}})

# f) the 4003976 entry (6 groups 1 / 3 / 1 / 1 / 1 / 1, target + 2 escorts, 3 chests) in DW_0004_03_00, with the room's original
# team / chest points (a subset of the JP 4.3.1 points of orig_room_points.py: x 174-4422 along the walkway)
NARROW = dict(base, stageId=4009912, world=2, room='Mine Car Tracks', roomCodes=[DW43], rooms=1, targetArea=0, targetWith=[S(2)],
              enemies=[[S(1)], [S(3)], [S(1)], [S(1)], [S(1)], [S(1)]], areas=[
                  {'room': 'Mine Car Tracks', 'roomCodes': [DW43], 'enemies': [[S(1)], [S(3)], [S(1)], [S(1)], [S(1)], [S(1)]], 'chests': 3,
                   'chestCodes': ['i2', 'a1', 'i1']}])
# h) I-512 (tester 25-12, 4003795 area 8): the way back of DW_0005_06_00 stays on an original door, never on the player's way
BACK = dict(base, stageId=4009916, world=2, room='A', roomCodes=[DW43], rooms=2, backExits=True, targetArea=1, enemies=[[S(1)], [S(1)]], areas=[
    {'room': 'A', 'roomCodes': [DW43], 'enemies': [[S(1)]], 'chests': 0},
    {'room': 'B', 'roomCodes': [DW56], 'enemies': [[S(1)]], 'chests': 0}])
if CROWDS:
    INDEX['rooms'][DW43]['exits'].append([DW56, 140, 1188, 270, 1437, 743, 1, 2])
    INDEX['rooms'][DW56]['exits'].append([DW43, 1546, 684, 80, 332, 1245, 0, 2])
    TRUST.append(BACK)
# i) I-552 (tester 30-12, 970540 «4★ Evolve Medals: Magic»): Merchant's Dwelling, 2nd floor: the stairs down (609, 564) are less than
# HUB_GAP from the door to the roofs (318, 729); they stay the way back, not a door toward a third room (1469, 794)
AG110, AG2 = 'AG_0001_10_00', 'AG_0002_00_00'
STAIRS = dict(base, stageId=4009917, world=4, room='A', roomCodes=[AG18], rooms=3, backExits=True, targetArea=2, enemies=[[S(1)], [S(1)], [S(1)]], areas=[
    {'room': n, 'roomCodes': [r], 'enemies': [[S(1)]], 'chests': 0} for n, r in (('A', AG18), ('B', AG110), ('C', AG2))])
if CROWDS and all(any(os.path.exists(os.path.join(d, 'map', r, r + '_cls.bin')) for d in (CLS, EXTRA)) for r in (AG110, AG2)):
    INDEX['rooms'][AG18]['exits'].append([AG110, 708, 541, 25, 774, 695, 0, 4])
    INDEX['rooms'][AG110] = {'starts': [[344, 840, 2, 1]], 'exits': [[AG18, 609, 564, 325, 653, 728, 0, 4], [AG2, 318, 729, 305, 956, 1580, 0, 3],
                                                                 [R27, 1469, 794, 125, 868, 1147, 0, 1]]}
    INDEX['rooms'][AG2] = {'starts': [[3930, 1644, 0, 1]], 'exits': []}
    TRUST.append(STAIRS)
NARROW_TEAMS = [(174, 1208), (408, 1234), (1056, 1204), (1232, 1134), (1376, 1052), (1506, 978), (1610, 924), (1992, 776), (2444, 756),
                (2504, 744), (2572, 772), (2642, 750), (2722, 770), (2790, 780), (3348, 762), (3384, 752), (3508, 776), (3870, 754),
                (4028, 766), (4422, 714)]
NARROW_CHESTS = [(372, 1312), (648, 1248), (1012, 1204), (1242, 1134), (2046, 774), (2874, 778), (3240, 790), (3464, 768), (3944, 772),
                 (4232, 732), (4524, 720)]
if CROWDS:
    CROWDS.append(NARROW)
    INDEX['rooms'][DW43].update({'enemies': [[x, y, 1] for x, y in NARROW_TEAMS], 'teams': [[x, y, 1] for x, y in NARROW_TEAMS],
                                 'chests': [[x, y, 1] for x, y in NARROW_CHESTS]})

tmp = tempfile.mkdtemp(prefix='khux_event_fix_', dir=TMP)
try:
    out = os.path.join(tmp, 'stage')
    poi = os.path.join(tmp, 'poi.json')
    json.dump({}, open(poi, 'w'))
    json.dump([ONE, FLAT, TWO, WL, NOIDX, FALLB, SKIP, ANY] + CROWDS + TRUST, open(os.path.join(tmp, 'events.json'), 'w'))
    json.dump(INDEX, open(os.path.join(tmp, 'orig.json'), 'w'))
    cfg = {'rooms': os.path.join(HERE, 'story_rooms.json'), 'template': TEMPLATE, 'cls_dir': CLS, 'enemies': ENEMIES, 'out': out,
           'report': os.path.join(tmp, 'report.json'), 'poi': poi, 'events': os.path.join(tmp, 'events.json'),
           'orig_points': os.path.join(tmp, 'orig.json'), 'world_links': os.path.join(HERE, 'world_links.json')}
    # the room data of the live build (build-resources.ps1 event_gen_cfg): rooms_gen's collision files and the incomplete rooms
    for k, v in (('extra_cls_dir', 'D:/Progetto_Restauro_KH_UX/rooms_gen/files'), ('rooms_check', 'D:/Progetto_Restauro_KH_UX/stage_gen/rooms_check.json')):
        if os.path.exists(v):
            cfg[k] = v
    json.dump(cfg, open(os.path.join(tmp, 'cfg.json'), 'w'))
    r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'gen_story_maps.py'), os.path.join(tmp, 'cfg.json')],
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    check(r.returncode == 0, 'generator exit %d: %s' % (r.returncode, r.stderr[-800:]))
    # review 04-12: the original points are named on every run (maps / rooms)
    check('orig_points: 3 maps' in r.stdout, 'orig_points counts logged (%s)' % r.stdout[:300])
    check('skipped 4009911' in r.stdout and not os.path.exists(os.path.join(out, 'mappoi_stg4009911.bin')), 'layout of another room: that quest skipped (%s)' % r.stdout[-400:])
    rep0 = {x['stageId']: x for x in json.load(open(os.path.join(tmp, 'report.json'), encoding='utf-8'))} if os.path.exists(os.path.join(tmp, 'report.json')) else {}
    check(4009911 not in rep0, 'skipped quest not in the report (never served without its map)')
    check(rep0.get(FALLB['stageId'], {}).get('exact_room') is True and rep0.get(FALLB['stageId'], {}).get('drops') == 2
          and rep0.get(ONE['stageId'], {}).get('drops') == 0, 'one-area report exact_room / drops (%s)' % rep0.get(FALLB['stageId']))
    # review 04-12: an empty index (maps 0) is never silent: a WARNING on stderr, the run goes on with the old rules
    json.dump({'maps': 0, 'rooms': {}, 'chains': {}}, open(os.path.join(tmp, 'orig0.json'), 'w'))
    json.dump([NOIDX], open(os.path.join(tmp, 'events0.json'), 'w'))
    json.dump(dict(cfg, orig_points=os.path.join(tmp, 'orig0.json'), events=os.path.join(tmp, 'events0.json'), out=os.path.join(tmp, 'stage0'),
                   report=os.path.join(tmp, 'report0.json')), open(os.path.join(tmp, 'cfg0.json'), 'w'))
    r0 = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'gen_story_maps.py'), os.path.join(tmp, 'cfg0.json')],
                        capture_output=True, text=True, encoding='utf-8', errors='replace')
    check(r0.returncode == 0 and 'orig_points: 0 maps' in r0.stdout and 'WARNING' in r0.stderr and 'orig_points' in r0.stderr,
          'empty index: loud warning (%d, %s / %s)' % (r0.returncode, r0.stdout[:200], r0.stderr[-300:]))
    f = lambda sid, part='': os.path.join(out, 'mappoi_stg%d%s.bin' % (sid, part))  # noqa: E731

    def load(sid):
        if not os.path.exists(f(sid)):
            check(False, 'map %d written' % sid)
            return None, []
        s = mapfile.parse_stg(open(f(sid), 'rb').read())
        return s, [mapfile.parse_map(open(f(sid, '_%02d' % k), 'rb').read(), k) for k in range(s['parts'])]

    def keep_out(sid, least=200):
        s, ps = load(sid)
        if not s:
            return
        pts = [(0, s['start'])] + [(e['dest_part'], (e['arrive_x'], e['arrive_y'])) for p in ps for e in p['exits']]
        for k, pt in pts:
            for e in ps[k]['enemies']:
                check(dd(pt, (e['x'], e['y'])) >= least, '%d: enemy %s at %d from the start/arrival %s of part %d' % (sid, (e['x'], e['y']), dd(pt, (e['x'], e['y'])), pt, k))
    # a) chests of the one area, with their khuxwiki codes; e) kinds
    s, ps = load(ONE['stageId'])
    if s:
        check(s['chests_total'] == 2 and [(c['reward'], c['kind']) for c in ps[0]['chests']] == [(80, 13), (90, 7)],
              'one-area entry: 2 chests a1 / h1 (%s)' % ps[0]['chests'])
        check([t['f6'] for t in ps[0]['teams']] == [1, 2, 2], 'team kinds 1 / 2 (caution) / target 2 (%s)' % [t['f6'] for t in ps[0]['teams']])
        # d) no chain «R27» alone: the most common room start (445, 988), its facing 1
        check(tuple(s['start']) == (445, 988) and s['start_facing'] == 1, 'one-area start = the most common original start (%s %s)' % (s['start'], s['start_facing']))
    # b) keep-out on every map
    for sid in [ONE['stageId'], FLAT['stageId'], TWO['stageId'], WL['stageId'], NOIDX['stageId']] + [c['stageId'] for c in CROWDS[1:]]:
        keep_out(sid)
    # 14 enemies and 3 chests in DW_0004_03_00 (24 walk points) started at the original (526, 1198): 200 leaves fewer than 3 points,
    # the KEEP_OUT fallback keeps 160 (over the 150 hitRadius of the audit)
    if CROWDS:
        keep_out(CROWD1['stageId'], 160)
    s, ps = load(FLAT['stageId'])
    if s:
        check(tuple(s['start']) == (445, 988), 'flat entry: original start (%s)' % (s['start'],))
    # c) + d) index door R27 -> R27 and the start of the same room chain
    s, ps = load(TWO['stageId'])
    if s:
        check(tuple(s['start']) == (432, 988) and s['start_facing'] == 2, 'chain start (%s %s)' % (s['start'], s['start_facing']))
        ex = ps[0]['exits']
        check(len(ex) == 1 and (ex[0]['x'], ex[0]['y'], ex[0]['arrive_x'], ex[0]['arrive_y'], ex[0]['arrive_facing'], ex[0]['arrow_deg']) == (1308, 952, 475, 978, 1, 90),
              'original door R27 -> R27 and its arrival (%s)' % ex)
    # c) world_links fallback: FS door toward 1st District (500, 2388), arrival next to the 1st District door (2500, 564)
    s, ps = load(WL['stageId'])
    if s:
        ex = ps[0]['exits'][0]
        check(dd((ex['x'], ex['y']), (500, 2388)) <= 150, 'world_links door of FS toward 1st District (%s)' % ex)
        check(dd((ex['arrive_x'], ex['arrive_y']), (2500, 564)) <= 400, 'arrival near the 1st District door toward FS (%s)' % ex)
    # d) a room with no original map: leftmost walk point as before
    s, ps = load(NOIDX['stageId'])
    if s:
        rep = {x['stageId']: x for x in json.load(open(os.path.join(tmp, 'report.json'), encoding='utf-8'))}
        check(tuple(s['start']) == (560, 2360), 'no original start: the walk start of the room as before (%s)' % (s['start'],))
        check(rep.get(ONE['stageId'], {}).get('start') == 'original' and rep.get(NOIDX['stageId'], {}).get('start') == 'rule',
              'report: start source (%s, %s)' % (rep.get(ONE['stageId'], {}).get('start'), rep.get(NOIDX['stageId'], {}).get('start')))
        check(rep.get(TWO['stageId'], {}).get('doors') == ['original'] and rep.get(WL['stageId'], {}).get('doors') == ['world_links'],
              'report: door sources (%s, %s)' % (rep.get(TWO['stageId'], {}).get('doors'), rep.get(WL['stageId'], {}).get('doors')))
    # g) any original door of the room before a rule point
    s, ps = load(ANY['stageId'])
    if s:
        ex = ps[0]['exits'][0]
        check(dd((ex['x'], ex['y']), (1308, 952)) <= 150 and rep.get(ANY['stageId'], {}).get('doors') == ['original_any'],  # farthest of R27's doors from the start
              'no door toward the next room: an original door of the room toward another one (%s, %s)' % (ex, rep.get(ANY['stageId'], {}).get('doors')))
    # h) original doors / arrivals trusted over our collision reading
    if TRUST:
        rep = {x['stageId']: x for x in json.load(open(os.path.join(tmp, 'report.json'), encoding='utf-8'))}
        s, ps = load(ISL['stageId'])
        if s:
            ex = ps[0]['exits'][0]
            check(dd((ex['x'], ex['y']), (3222, 591)) <= 20 and (ex['arrive_x'], ex['arrive_y']) == (1627, 1374) and rep.get(ISL['stageId'], {}).get('doors') == ['original'],
                  'door on an island of our reading kept on the original door (%s, %s)' % (ex, rep.get(ISL['stageId'], {}).get('doors')))
        s, ps = load(ARR['stageId'])
        if s:
            ex = ps[0]['exits'][0]
            check(dd((ex['x'], ex['y']), (1754, 1487)) <= 150 and (ex['arrive_x'], ex['arrive_y']) == (3292, 753)
                  and rep.get(ARR['stageId'], {}).get('doors') == ['original'],
                  'arrival off the main walk kept on the original arrival (%s, %s)' % (ex, rep.get(ARR['stageId'], {}).get('doors')))
            check(len(ps[1]['enemies']) >= 4 and all(dd((e['x'], e['y']), (3292, 753)) >= 200 for e in ps[1]['enemies']),
                  'enemies of the area entered off the main walk placed (%s)' % [(e['x'], e['y']) for e in ps[1]['enemies']])
    # f) the narrow room: spread over the walkway, start kept free, chests on the original chest points (free space around them)
    rep = {x['stageId']: x for x in json.load(open(os.path.join(tmp, 'report.json'), encoding='utf-8'))}
    check(not rep.get(ONE['stageId'], {}).get('widePool') and not rep.get(FLAT['stageId'], {}).get('widePool'),
          'a room the grid covers keeps the grid pool (%s)' % rep.get(ONE['stageId'], {}).get('widePool'))
    s, ps = load(NARROW['stageId']) if CROWDS else (None, [])
    if s:
        check(bool(rep.get(NARROW['stageId'], {}).get('widePool')), 'narrow room: widePool in the report (%s)' % rep.get(NARROW['stageId']))
        es = ps[0]['enemies']
        xs = [e['x'] for e in es]
        check(len(es) == 11 and max(xs) - min(xs) >= 2500, 'narrow room: 11 enemies spread along the walkway (x %d-%d)' % (min(xs), max(xs)))
        cen = [(sum(e['x'] for e in es[t['first']:t['first'] + t['count']]) / t['count'], sum(e['y'] for e in es[t['first']:t['first'] + t['count']]) / t['count'])
               for t in ps[0]['teams'] if t['count']]
        near = [c for c in cen if dd(c, s['start']) < 600]
        check(len(cen) == 7 and len(near) <= 2, 'narrow room: at most 2 of the 7 teams within 600 of the start (%s)' % near)
        keep_out(NARROW['stageId'])
        ch = [(c['x'], c['y']) for c in ps[0]['chests']]
        check(len(ch) == 3 and all(min(dd(c, q) for q in NARROW_CHESTS) <= 60 for c in ch),  # snapped at most ORIG_SNAP
              'narrow room: 3 chests on the original chest points (%s)' % ch)
        check(all(dd(a, b) >= 80 for i, a in enumerate(ch) for b in ch[i + 1:]), 'narrow room: chests apart (%s)' % ch)
        check([(c['reward'], c['kind']) for c in ps[0]['chests']][1:2] == [(80, 13)], 'narrow room: chest codes kept (%s)' % ps[0]['chests'])
    if STAIRS in TRUST:
        s, ps = load(STAIRS['stageId'])
        if s:
            at = [(e['x'], e['y']) for e in ps[1]['exits'] if e['dest_part'] == 0]
            check(len(at) == 1 and dd(at[0], (609, 564)) <= 80, 'I-552: way back of the 2nd floor on its original stairs (609, 564) (%s)' % at)
    if CROWDS:
        s, ps = load(BACK['stageId'])
        bk = [(e['x'], e['y']) for e in ps[1]['exits']]
        check(bk == [(1546, 684)], 'way back on the original door: %s' % bk)
    # f) team centres (first member of every team) at least TEAM_GAP (150) apart on the crowded-room maps (WL_0004_00_00 «A Race
    # Against Time»: 7 teams on 4 points)
    for c in CROWDS:
        s, ps = load(c['stageId'])
        for k, p in enumerate(ps):
            lead = [(p['enemies'][t['first']]['x'], p['enemies'][t['first']]['y']) for t in p['teams'] if t['count']]
            close = [(a, b) for i, a in enumerate(lead) for b in lead[i + 1:] if dd(a, b) < 150]
            check(not close, '%d part %d: team centres closer than 150 (%s)' % (c['stageId'], k, close))
    v = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'validate_maps.py'), out, CLS, '--json', os.path.join(tmp, 'v.json')],
                       capture_output=True, text=True, encoding='utf-8', errors='replace')
    vr = json.load(open(os.path.join(tmp, 'v.json'), encoding='utf-8')) if os.path.exists(os.path.join(tmp, 'v.json')) else {}
    for sid in [ONE['stageId'], FLAT['stageId'], TWO['stageId'], WL['stageId'], NOIDX['stageId']] + [c['stageId'] for c in CROWDS]:
        check(vr.get(str(sid), {}).get('errors') == [], 'validate_maps %d: no errors (%s)' % (sid, vr.get(str(sid)) or v.stderr[-400:]))
finally:
    shutil.rmtree(tmp, ignore_errors=True)

if errors:
    print('ERRORS (%d)' % len(errors))
    for e in errors:
        print(' -', e)
    sys.exit(1)
print('OK: generated event map fixes (one-area chests, keep-out of starts/arrivals, original doors/arrivals/starts, world_links doors, team kinds, '
      'narrow rooms)')
