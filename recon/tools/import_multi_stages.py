"""Original JP 4.3.1 maps of the Union Cross stages (I-056 Part 1, Task 8), as import_event_stages.py does for the event quests.

    python -I recon/tools/import_multi_stages.py [--src D] [--jp D] [--out D] [--stage-dir D] [--poi F] [--master D] [--rooms-out F]

--src: the donated 2021 master (multiStage.json; KHUX_MULTI_SRC, the default of server/make-multi.js). Every multiStage row is a
candidate: its map key is stageBinId || multiStageId (make-multi.js), the client loads multi_stage/mp_stg<key>.bin, the parts
mp_stg<key>_NN.bin and, when the stage has one, mp_stg<key>.mwp (WW 4.3.1 libcocos2dcpp.so strings).
--jp: the JP 4.3.1 multi_stage/ folder (private_tools.local_path('jp_data', 'multi_stage'); `<name>.<entry id>.<ext>`: the
highest revision wins, as mapfile.iter_stage_files). The files are copied byte for byte under the client names, never edited.
For every key: read with mapfile.py (same STG / MAP format as the story maps); a missing STG or part, an old format or an
incoherent stage is reported and left out (never invented). Checks, all in <out>/report.json:
  * rooms: every part's room must be served (import_event_stages.served_rooms), else the client crashes on the room: the
    stage is left out (status skipped); the rooms of every map that could be read go to --rooms-out, which make_jp_rooms.py
    reads (--multi-rooms) to build them;
  * enemies not in the master enemy table and reward ids not in the master reward table are only listed (`enemies_missing`,
    `rewards_missing`): server/make-multi.js decides (a stage with an enemy missing is not served; reward rows come from the
    donor master or the stage is not served).
Part sources (PART_SOURCES): the JP extraction did not write its dedup stub records (a record meaning «the same data as record
N»), so two maps lack their part 01 although the game had it as a byte copy of another map's part (research 04-12-2026,
tmp/uc_missing/report.md: same room, same enemy / chest / uid counts as the STG totals, exit back to the part 00 exit). The source
part is copied byte for byte under the client name of the missing part; a part the copy holds is never replaced. The report entry
lists it under `partSources` {client name: {from, reconstructed, basis}} (summary `partSources`), to be declared in the Notice.
Output: <out>/stage/ (the imported files, cleared at each run), <out>/report.json, --poi (server/game_data/multi_poi.json,
stage_poi.py format keyed by the map key: {key: {chests: [{uid, reward, kind, map}], enemies: [{uid, enemyId, reward, map}]}},
read by make-multi.js and server.js multiPoiFor). --stage-dir: the resource staging (stage_gen/files/multi_stage), its mp_stg
files replaced by this run's (build-resources.ps1 packs stage_gen/files, so the client finds multi_stage/mp_stg...).
"""
import argparse
import json
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapfile  # noqa: E402
import import_event_stages as ies  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
D = os.path.dirname(os.path.dirname(REPO))
DEFAULT_SRC = os.path.join(D, 'Reddit Donators', 'ReLux Team', 'KHUX_pacchetto_18_11_2026', 'pkg', 'server_master')
NAME_RE = re.compile(r'^mp_stg(\d+)(?:_(\d\d))?(?:\.(\d{8}))?\.(bin|mwp)$')
MWP = 'mwp'
# key -> {part: {key, part, reconstructed, basis}}: the dedup-stub parts (docstring)
PART_SOURCES = {
    31013303: {1: {'key': 31013301, 'part': 1, 'reconstructed': False,
                   'basis': 'JP dedup stub: part 00 identical to 31013301_00 but the target; STG team / enemy / chest totals and uids '
                            'match 31013301_01 (DG_0100 room), whose exit returns to the part 00 exit'}},
    31013804: {1: {'key': 31009701, 'part': 1, 'reconstructed': False,
                   'basis': 'JP dedup stub: part 00 identical to 31009701_00 but the target; the only DG_0100 part with the STG totals '
                            'and uids, whose exit returns to the part 00 exit (WW master maps 31013800-03 to 31009701-04)'}},
}


def iter_multi_files(root):
    """{(key, part|None|'mwp'): path} of a multi_stage folder; with revision suffixes the highest wins (plain = lowest)"""
    best = {}
    for f in os.listdir(root):
        m = NAME_RE.match(f)
        if not m:
            continue
        part = MWP if m.group(4) == 'mwp' else (int(m.group(2)) if m.group(2) else None)
        if m.group(4) == 'mwp' and m.group(2):
            continue
        k = (int(m.group(1)), part)
        rev = int(m.group(3)) if m.group(3) else -1
        if k not in best or best[k][0] < rev:
            best[k] = (rev, os.path.join(root, f))
    return {k: v[1] for k, v in best.items()}


def client_name(key, part):
    """client name: None the STG header, 'mwp' the .mwp file, N the part"""
    if part is None:
        return 'mp_stg%08d.bin' % key
    if part == MWP:
        return 'mp_stg%08d.mwp' % key
    return 'mp_stg%08d_%02d.bin' % (key, part)


def keys_of(stages):
    return sorted({int(s.get('stageBinId') or s['multiStageId']) for s in stages})


def import_key(key, files, rooms, enemy_ids, reward_ids, sources=None):
    """-> (result dict, {client name: bytes} or None)"""
    res = {'key': key}
    fs = dict(files)
    filled = {}
    for p, src in sorted((sources or {}).items()):
        k, sk = (key, p), (int(src['key']), src['part'])
        if k not in fs and sk in fs:
            fs[k] = fs[sk]
            filled[client_name(key, p)] = {'from': client_name(*sk), 'reconstructed': bool(src.get('reconstructed')),
                                           'basis': src.get('basis')}
    rd = lambda x: x if isinstance(x, (bytes, bytearray)) else open(x, 'rb').read()  # noqa: E731
    try:
        stg, parts = mapfile.load_stage(fs, key)
    except mapfile.FormatError as e:
        have = sorted(k[1] for k in fs if k[0] == key and isinstance(k[1], int))
        return dict(res, status='missing', why='%s (STG %s, parts found: %s)' % (
            e, 'present' if (key, None) in fs else 'absent', have)), None
    if filled:
        res['partSources'] = filled
    if not stg['client_layout'] or not all(p['client_layout'] for p in parts):
        return dict(res, status='skipped', why='old format (version < 13)'), None
    bad, warn = mapfile.check_stage(stg, parts)
    res['warnings'] = warn
    if bad:
        return dict(res, status='skipped', why='incoherent: ' + '; '.join(bad)), None
    res['parts'] = len(parts)
    res['rooms'] = [p['room'] for p in parts]
    ids = sorted({e['enemyId'] for p in parts for e in p['enemies']})
    res['enemies_missing'] = [i for i in ids if i not in enemy_ids]
    rw = {e['reward'] for p in parts for e in p['enemies']} | {c['reward'] for p in parts for c in p['chests']}
    res['rewards_missing'] = sorted(r for r in rw if r not in reward_ids)
    miss = [r for r in res['rooms'] if r not in rooms]
    if miss:
        return dict(res, status='skipped', why='rooms not served: ' + ', '.join(miss)), None
    out = {client_name(key, None): rd(fs[(key, None)])}
    for k in range(len(parts)):
        out[client_name(key, k)] = rd(fs[(key, k)])
    if (key, MWP) in fs:
        out[client_name(key, MWP)] = rd(fs[(key, MWP)])
    res['status'] = 'imported'
    res['poi'] = ies.poi_of(parts)
    return res, out


def run(keys, files, rooms, enemy_ids, reward_ids, out, poi_file, sources=None, rooms_out=None):
    sdir = os.path.join(out, 'stage')
    shutil.rmtree(sdir, ignore_errors=True)
    os.makedirs(sdir)
    stages, poi, by_room = [], {}, {}
    for key in keys:
        res, data = import_key(key, files, rooms, enemy_ids, reward_ids, (sources or {}).get(key))
        for r in res.get('rooms') or []:
            by_room.setdefault(r, []).append(key)
        if data:
            for n, b in data.items():
                with open(os.path.join(sdir, n), 'wb') as f:
                    f.write(b)
            poi[str(key)] = res.pop('poi')
        stages.append(res)
    os.makedirs(os.path.dirname(os.path.abspath(poi_file)), exist_ok=True)
    with open(poi_file, 'w', encoding='utf-8') as f:
        json.dump(poi, f)
    by, causes = {}, {}
    for s in stages:
        by[s['status']] = by.get(s['status'], 0) + 1
        if s['status'] != 'imported':
            c = ies.cause_of(s.get('why'))
            s['cause'] = c
            causes[c] = causes.get(c, 0) + 1
    if rooms_out:
        os.makedirs(os.path.dirname(os.path.abspath(rooms_out)), exist_ok=True)
        with open(rooms_out, 'w', encoding='utf-8') as f:
            json.dump({'_doc': 'rooms of every Union Cross map import_multi_stages.py could read (imported or left out for its rooms), '
                               'with the map keys that use them; read by make_jp_rooms.py (--multi-rooms)',
                       'rooms': sorted(by_room), 'by_room': {r: sorted(set(k)) for r, k in sorted(by_room.items())}}, f, indent=1)
    imported = [s for s in stages if s['status'] == 'imported']
    rep = {'summary': {'keys': len(keys), 'by_status': by, 'by_cause': causes, 'files': len(os.listdir(sdir)),
                       'partSources': sorted(s['key'] for s in stages if s.get('partSources')),
                       'enemies_missing': sorted({e for s in imported for e in s['enemies_missing']}),
                       'rewards_missing': sorted({r for s in imported for r in s['rewards_missing']})},
           'stages': stages}
    with open(os.path.join(out, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(rep, f, indent=1, ensure_ascii=False)
    return rep


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.environ.get('KHUX_MULTI_SRC') or DEFAULT_SRC, help='donated master (multiStage.json)')
    ap.add_argument('--jp', help='JP 4.3.1 multi_stage/ folder (default: private_tools jp_data/multi_stage)')
    ap.add_argument('--out', default=os.path.join(D, 'stage_gen', 'multi_stages'))
    ap.add_argument('--stage-dir', help='also copy the imported files here (stage_gen/files/multi_stage)')
    ap.add_argument('--poi', default=os.path.join(REPO, 'server', 'game_data', 'multi_poi.json'))
    ap.add_argument('--master', default=os.path.join(REPO, 'server', 'master_data'))
    ap.add_argument('--rooms-out', default=os.path.join(D, 'tmp', 'uc_maps', 'multi_rooms.json'),
                    help='rooms of the Union Cross maps, read by make_jp_rooms.py')
    a = ap.parse_args(argv)
    if not a.jp:
        import private_tools
        a.jp = private_tools.local_path('jp_data', 'multi_stage')
    rows = lambda d, n: (lambda j: j if isinstance(j, list) else j['rows'])(json.load(open(os.path.join(d, n + '.json'), encoding='utf-8')))  # noqa: E731
    keys = keys_of(rows(a.src, 'multiStage'))
    rep = run(keys, iter_multi_files(a.jp), ies.served_rooms(), {r['enemyId'] for r in rows(a.master, 'enemy')},
              {r['rewardId'] for r in rows(a.master, 'reward')}, a.out, a.poi, PART_SOURCES, a.rooms_out)
    sdir = os.path.join(a.out, 'stage')
    if a.stage_dir:
        os.makedirs(a.stage_dir, exist_ok=True)
        for f in os.listdir(a.stage_dir):
            if f.startswith('mp_stg'):
                os.remove(os.path.join(a.stage_dir, f))
        for f in os.listdir(sdir):
            shutil.copyfile(os.path.join(sdir, f), os.path.join(a.stage_dir, f))
    s = rep['summary']
    print('multi stages: %d map keys, %s, %d files -> %s%s; POI %s' % (
        s['keys'], s['by_status'], s['files'], sdir, ' and %s' % a.stage_dir if a.stage_dir else '', a.poi))
    print('left out by cause: %s; parts filled from their part source (dedup stubs): %s; rooms list: %s' % (
        s['by_cause'], s['partSources'] or 'none', a.rooms_out))
    print('imported maps naming enemies not in the master: %d %s; reward ids not in the master: %d (make-multi.js takes the donor rows)' % (
        len(s['enemies_missing']), s['enemies_missing'][:20], len(s['rewards_missing'])))
    for st in rep['stages']:
        if st['status'] != 'imported':
            print('  %s: %s %s' % (st['key'], st['status'], st.get('why')))
    return 0


if __name__ == '__main__':
    sys.exit(main())
