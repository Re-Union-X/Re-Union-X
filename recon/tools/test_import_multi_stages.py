"""Test of import_multi_stages.py on the local JP 4.3.1 multi_stage files: python -I recon/tools/test_import_multi_stages.py

Needs the local reference data (private_tools jp_data); without it the test says SKIP. Checks: map key = stageBinId || multiStageId;
files copied byte for byte from the highest JP revision under the client names (mp_stg<key>.bin, _NN.bin, .mwp when present); a
missing part reported and left out; the dedup-stub part filled from its source part (31013303 part 01 = 31013301_01) and listed
under partSources; a room not served leaves the stage out but its rooms go to the rooms list; enemies / rewards not in the master
only listed; POI in the stage_poi.py format keyed by the map key; --stage-dir replaces only the mp_stg files.
"""
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import import_multi_stages as ims  # noqa: E402
import mapfile  # noqa: E402

try:
    import private_tools  # noqa: E402
    JP = private_tools.local_path('jp_data', 'multi_stage')
except Exception:  # noqa: BLE001
    JP = None
if not JP or not os.path.isdir(JP):
    print('SKIP: no local JP 4.3.1 multi_stage folder')
    sys.exit(0)

assert ims.keys_of([{'multiStageId': 5, 'stageBinId': 0}, {'multiStageId': 6, 'stageBinId': 9}, {'multiStageId': 9, 'stageBinId': 0}]) == [5, 9]
files = ims.iter_multi_files(JP)
# revisions: 31009701_01 exists plain and .00000122: the revision wins
assert files[(31009701, 1)].endswith('mp_stg31009701_01.00000122.bin'), files[(31009701, 1)]
OK, FILL, NOPART = 31013301, 31013303, 31013807
stg, parts = mapfile.load_stage(files, OK)
rooms = {p['room'] for p in parts}
stg_f, parts_f = mapfile.load_stage({**files, (FILL, 1): files[(OK, 1)]}, FILL)
rooms |= {p['room'] for p in parts_f}
ids = sorted({e['enemyId'] for p in parts for e in p['enemies']})
t = tempfile.mkdtemp()
try:
    out, poi_file, rooms_out = os.path.join(t, 'out'), os.path.join(t, 'gd', 'multi_poi.json'), os.path.join(t, 'rooms.json')
    files_np = {k: v for k, v in files.items() if k != (NOPART, 1)}
    some_room = sorted(rooms)[0]
    # NOPART: part 01 dropped from the copy -> missing; 31013300: its rooms not in the served set (we pass only OK's and FILL's)
    other = 31013804
    _, p_other = mapfile.load_stage({**files, (other, 1): files[(31009701, 1)]}, other)
    rep = ims.run([OK, FILL, NOPART, other], files_np, rooms, set(ids[:-1]), set(), out, poi_file, ims.PART_SOURCES, rooms_out)
    st = {s['key']: s for s in rep['stages']}
    assert st[OK]['status'] == 'imported', st[OK]
    assert st[OK]['enemies_missing'] == ids[-1:], st[OK]['enemies_missing']
    assert st[OK]['rewards_missing'], 'every reward id listed when the master has none'
    assert st[FILL]['status'] == 'imported', st[FILL]
    assert st[FILL]['partSources'] == {'mp_stg31013303_01.bin': {'from': 'mp_stg31013301_01.bin', 'reconstructed': False,
                                                                 'basis': ims.PART_SOURCES[FILL][1]['basis']}}, st[FILL]
    assert st[NOPART]['status'] == 'missing' and 'parte 1 assente' in st[NOPART]['why'], st[NOPART]
    other_rooms = {p['room'] for p in p_other}
    if other_rooms - rooms:
        assert st[other]['status'] == 'skipped' and st[other]['why'].startswith('rooms not served'), st[other]
        assert st[other]['cause'] == 'rooms not served'
    names = sorted(os.listdir(os.path.join(out, 'stage')))
    want_ok = ['mp_stg31013301.bin'] + ['mp_stg31013301_%02d.bin' % k for k in range(len(parts))]
    assert set(want_ok) <= set(names), names
    for k, n in zip([None] + list(range(len(parts))), want_ok):
        assert open(os.path.join(out, 'stage', n), 'rb').read() == open(files[(OK, k)], 'rb').read(), 'byte copy ' + n
    # the filled part is the source's bytes; the .mwp of 31013303 copied as it is
    assert open(os.path.join(out, 'stage', 'mp_stg31013303_01.bin'), 'rb').read() == open(files[(OK, 1)], 'rb').read()
    assert 'mp_stg31013303.mwp' in names and (FILL, 'mwp') in files
    assert open(os.path.join(out, 'stage', 'mp_stg31013303.mwp'), 'rb').read() == open(files[(FILL, 'mwp')], 'rb').read()
    assert not any(n.startswith('mp_stg31013807') for n in names)
    poi = json.load(open(poi_file, encoding='utf-8'))
    assert sorted(poi) == sorted(str(k) for k, s in st.items() if s['status'] == 'imported'), list(poi)
    assert sum(len(p['enemies']) for p in parts) == len(poi[str(OK)]['enemies'])
    assert set(poi[str(OK)]['enemies'][0]) == {'uid', 'enemyId', 'reward', 'map'}, poi[str(OK)]['enemies'][0]
    rl = json.load(open(rooms_out, encoding='utf-8'))
    assert some_room in rl['rooms'] and other_rooms <= set(rl['rooms']), rl['rooms']
    assert rep['summary']['partSources'] == sorted(k for k in (FILL, other) if st[k].get('partSources'))
    # --stage-dir: only the mp_stg files of the folder are replaced
    sd = os.path.join(t, 'files', 'multi_stage')
    os.makedirs(sd)
    open(os.path.join(sd, 'mp_stg00000001.bin'), 'wb').write(b'old')
    open(os.path.join(sd, 'keep.txt'), 'wb').write(b'x')
    src = os.path.join(t, 'src')
    m = os.path.join(t, 'm')
    os.makedirs(src)
    os.makedirs(m)
    json.dump([{'multiStageId': OK, 'stageBinId': 0}], open(os.path.join(src, 'multiStage.json'), 'w'))
    json.dump([{'enemyId': i} for i in ids], open(os.path.join(m, 'enemy.json'), 'w'))
    json.dump([], open(os.path.join(m, 'reward.json'), 'w'))
    ims.main(['--jp', JP, '--ww', os.path.join(t, 'no_ww'), '--src', src, '--out', out, '--poi', poi_file, '--master', m, '--stage-dir', sd, '--rooms-out', rooms_out])
    left = sorted(os.listdir(sd))
    assert 'keep.txt' in left and 'mp_stg00000001.bin' not in left, left
finally:
    shutil.rmtree(t, ignore_errors=True)
print('test_import_multi_stages: OK')
