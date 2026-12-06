"""Test of the WW 2018 source of import_multi_stages.py (user decisions A and B, 06-12-2026): python -I recon/tools/test_import_multi_stages_ww.py

Needs the local JP 4.3.1 multi_stage folder and the private WW 2018 folder (KHUX_MULTI_WW, default <D>/private/multi_stage_ww2018);
without them the test says SKIP. Checks: a key the WW folder holds is imported as the whole WW set (STG, every part the STG names,
.mwp), byte for byte, `source` ww2018; a key never mixes sources (20000003: JP has 3 parts, WW 1: only the WW part is written);
a WW set that cannot be read whole falls back to the whole JP set (`wwRejected`); a key the WW folder lacks stays JP; the five
stand-in stageBinIds (STANDIN_BIN) are ignored, so those stages keep their own key, which has no map (missing); .mwp format check.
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
WW = os.environ.get('KHUX_MULTI_WW') or ims.DEFAULT_WW
if not JP or not os.path.isdir(JP) or not os.path.isdir(WW):
    print('SKIP: no local JP 4.3.1 multi_stage folder or WW 2018 folder')
    sys.exit(0)

# stand-ins (decision A): ignored, the key is the stage's own id
assert ims.keys_of([{'multiStageId': 31008100, 'stageBinId': 31008600}, {'multiStageId': 31013800, 'stageBinId': 31009701},
                    {'multiStageId': 31009900, 'stageBinId': 31004052}, {'multiStageId': 31008901, 'stageBinId': 31008900}]) == \
    [31008100, 31008901, 31009701, 31009900]
assert ims.key_of({'multiStageId': 31009900, 'stageBinId': 31004052}) == 31009900
assert ims.key_of({'multiStageId': 31009900, 'stageBinId': 31004053}) == 31004053  # only the listed stand-in is ignored
assert ims.mwp_ok(b'MWP\x00' + bytes(4) + (4).to_bytes(4, 'little') + (1).to_bytes(4, 'little') + bytes(2), 1)
assert not ims.mwp_ok(b'MWP\x00' + bytes(4) + (4).to_bytes(4, 'little') + (2).to_bytes(4, 'little') + bytes(2), 1)

jp, ww = ims.iter_multi_files(JP), ims.iter_multi_files(WW)
WIN, NARROW, JPONLY, STANDIN = 20000001, 20000003, 31013301, 31008100
for k in (WIN, NARROW):
    assert (k, None) in ww and (k, None) in jp, k
assert not any(k[0] == JPONLY for k in ww) and not any(k[0] == STANDIN for k in jp) and not any(k[0] == STANDIN for k in ww)
rd = lambda p: open(p, 'rb').read()  # noqa: E731
assert rd(ww[(WIN, None)]) != rd(jp[(WIN, None)]), 'the WW STG of 20000001 is another revision'

rooms, enemies = set(), set()
for src, k in ((ww, WIN), (ww, NARROW), (jp, NARROW), (jp, JPONLY)):
    _, parts = mapfile.load_stage(src, k)
    rooms |= {p['room'] for p in parts}
    enemies |= {e['enemyId'] for p in parts for e in p['enemies']}
_, ww_narrow = mapfile.load_stage(ww, NARROW)
_, jp_narrow = mapfile.load_stage(jp, NARROW)
assert len(ww_narrow) == 1 and len(jp_narrow) == 3, (len(ww_narrow), len(jp_narrow))

t = tempfile.mkdtemp()
try:
    out, poi_file = os.path.join(t, 'out'), os.path.join(t, 'poi.json')
    # BROKEN: its WW set without the STG -> the whole JP set
    BROKEN = 17040606
    ww_b = {k: v for k, v in ww.items() if k != (BROKEN, None)}
    _, jp_b = mapfile.load_stage(jp, BROKEN)
    rooms |= {p['room'] for p in jp_b}
    enemies |= {e['enemyId'] for p in jp_b for e in p['enemies']}
    rep = ims.run([WIN, NARROW, JPONLY, STANDIN, BROKEN], jp, rooms, enemies, set(), out, poi_file, ims.PART_SOURCES, None, ww_b)
    st = {s['key']: s for s in rep['stages']}
    names = sorted(os.listdir(os.path.join(out, 'stage')))
    # WW wins as a whole set: every file of the key is the WW file, the .mwp too
    assert st[WIN]['status'] == 'imported' and st[WIN]['source'] == ims.SRC_WW, st[WIN]
    win = [n for n in names if n.startswith('mp_stg%08d' % WIN)]
    _, wparts = mapfile.load_stage(ww, WIN)
    assert sorted(win) == sorted([ims.client_name(WIN, None), ims.client_name(WIN, ims.MWP)] +
                                 [ims.client_name(WIN, k) for k in range(len(wparts))]), win
    for k in [None, ims.MWP] + list(range(len(wparts))):
        assert rd(os.path.join(out, 'stage', ims.client_name(WIN, k))) == rd(ww[(WIN, k)]), 'WW byte copy %s' % k
    # never mixed: 20000003 has 3 JP parts but 1 WW part; only the WW part 00 is written, no JP part 01 / 02
    assert st[NARROW]['source'] == ims.SRC_WW and st[NARROW]['parts'] == 1, st[NARROW]
    narrow = sorted(n for n in names if n.startswith('mp_stg%08d' % NARROW))
    assert narrow == ['mp_stg20000003.bin', 'mp_stg20000003.mwp', 'mp_stg20000003_00.bin'], narrow
    for n in narrow:
        k = None if n.endswith('3.bin') else ims.MWP if n.endswith('.mwp') else 0
        assert rd(os.path.join(out, 'stage', n)) == rd(ww[(NARROW, k)]), n
    # a WW set that cannot be read whole: the whole JP set, the WW refusal reported
    assert st[BROKEN]['status'] == 'imported' and st[BROKEN]['source'] == ims.SRC_JP and 'STG' in st[BROKEN]['wwRejected'], st[BROKEN]
    for n in (n for n in names if n.startswith('mp_stg%08d' % BROKEN)):
        k = None if n == ims.client_name(BROKEN, None) else ims.MWP if n.endswith('.mwp') else int(n[-6:-4])
        assert rd(os.path.join(out, 'stage', n)) == rd(jp[(BROKEN, k)]), 'JP byte copy ' + n
    # a key the WW folder lacks stays JP
    assert st[JPONLY]['status'] == 'imported' and st[JPONLY]['source'] == ims.SRC_JP, st[JPONLY]
    # the stand-in stage: its own key, no map anywhere
    assert st[STANDIN]['status'] == 'missing' and st[STANDIN]['source'] == ims.SRC_JP, st[STANDIN]
    assert not any(n.startswith('mp_stg31008600') for n in names)
    s = rep['summary']
    assert s['ww_keys'] == [WIN, NARROW] and s['ww_rejected'] == [BROKEN], s
    assert s['by_source'] == {ims.SRC_WW: 2, ims.SRC_JP: 2}, s['by_source']
    assert sorted(json.load(open(poi_file, encoding='utf-8'))) == sorted(str(k) for k in (WIN, NARROW, JPONLY, BROKEN))
    # every WW key of the folder: the import never mixes (each written file of a WW key is the WW file)
    keys = sorted({k[0] for k in ww})
    allrooms = set()
    for k in keys:
        try:
            allrooms |= {p['room'] for p in mapfile.load_stage(ww, k)[1]}
        except mapfile.FormatError:
            pass
    rep2 = ims.run(keys, jp, allrooms, set(), set(), os.path.join(t, 'out2'), os.path.join(t, 'poi2.json'), ims.PART_SOURCES, None, ww)
    sd = os.path.join(t, 'out2', 'stage')
    for f in os.listdir(sd):
        k, p = ims.NAME_RE.match(f).group(1, 2)
        key = int(k)
        part = ims.MWP if f.endswith('.mwp') else (int(p) if p else None)
        assert rd(os.path.join(sd, f)) == rd(ww[(key, part)]), 'mixed ' + f
    assert all(s['source'] == ims.SRC_WW for s in rep2['stages']), [s['key'] for s in rep2['stages'] if s['source'] != ims.SRC_WW]
    assert not any('mwp:' in w for s in rep2['stages'] for w in s.get('warnings') or []), 'every WW .mwp matches its STG part count'
finally:
    shutil.rmtree(t, ignore_errors=True)
print('test_import_multi_stages_ww: OK')
