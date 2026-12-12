"""Test of apply_map_review.py (tester map reviews applied to the generated event maps, 12-12-2026).

    python -I recon/tools/test_apply_map_review.py      -> «OK: ...» or «ERRORS (n)», exit 1

Note parsing and the weighted material picks always run. With the local stage files (stage_gen/files/stage) also, on a generated
quest no review touches (4005330, with chests, teams and materials):
round trip (a quest rewritten with no change is byte for byte the same, its POI entry too) and a small review applied in a
temporary folder (a chest moved and turned into an HP chest, a team marked CAUTION, a material deleted, a new chest).
"""
import json
import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import apply_map_review as amr  # noqa: E402
import mapfile  # noqa: E402

ERR = []
ROOT = r'D:\Progetto_Restauro_KH_UX'
BASE = os.path.join(ROOT, 'stage_gen', 'files', 'stage')
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def check(ok, what):
    if not ok:
        ERR.append(what)


def notes():
    check(amr.chest_of_note('SP GAUGE CHEST') == (80, 13), 'SP chest level 1 = a1')
    check(amr.chest_of_note('LEVEL 2 SP GAUGE CHEST') == (81, 15), 'SP chest level 2 = a2')
    check(amr.chest_of_note('Special gauge chest') == (80, 13), 'Special gauge chest = a1')
    check(amr.chest_of_note('HP Chest') == (90, 7), 'HP chest level 1 = h1')
    check(amr.chest_of_note('LEVEL 2 HP CHEST') == (91, 9), 'HP chest level 2 = h2')
    check(amr.chest_of_note('LEVEL 2 (INDIGO) PRIZE BOX') is None, 'prize box keeps its reward')
    check(amr.team_kind_of_note('CAUTION! PRE-EMPTIVE ATTACK') == 2, 'caution = kind 2')
    check(amr.team_kind_of_note('Hidden until approached') == 4, 'hidden = kind 4')
    check(amr.team_kind_of_note('') is None, 'no note: kind kept')
    check(amr.patrols('CAUTION! PRE-EMPTIVE ATTACK - moves east and west on a loop'), 'east and west = patrol')
    check(not amr.patrols('CAUTION! PRE-EMPTIVE ATTACK'), 'caution alone: no patrol')
    picks = amr.weighted([[36, 1, 3], [20, 1, 1]], 8)
    check(picks.count([36, 1]) == 6 and picks.count([20, 1]) == 2, 'weighted picks 3:1 -> %s' % picks)
    check(amr.weighted([[36, 1, 3], [20, 1, 1]], 8) == picks, 'weighted picks are deterministic')


def with_data():
    sid = 4005330
    if not os.path.exists(os.path.join(BASE, 'mappoi_stg%d.bin' % sid)):
        return 'local data missing: round trip skipped'
    raw, stg, parts = amr.load(BASE, sid)
    st, pb = amr.write(amr.model(raw, stg, parts), raw[0])
    check(st == raw[0] and pb == raw[1:], 'round trip: same bytes')
    poi = json.load(open(os.path.join(REPO, 'server', 'game_data', 'stage_poi.json'), encoding='utf-8'))
    check(amr.poi_of(amr.model(raw, stg, parts), poi[str(sid)]) == poi[str(sid)], 'round trip: same POI entry')
    p0 = parts[0]
    c0, t0, m0 = p0['chests'][0], p0['enemies'][p0['teams'][0]['first']], p0['materials'][0]
    nt = len(p0['teams'])
    review = {'items': [{'stageId': sid, 'quest': 'test', 'status': 'problem', 'comment': '', 'changes': {
        'spawn': None, 'exits': {'added': [], 'changed': [], 'deleted': []}, 'arrivals': [],
        'nodes': [{'node': 'C1', 'kind': 'chest', 'id': {'part': 0, 'chest': 0}, 'old': {'part': 0, 'x': c0['x'], 'y': c0['y']},
                   'new': {'part': 0, 'x': c0['x'] + 10, 'y': c0['y']}},
                  {'node': 'T1', 'kind': 'team', 'id': {'part': 0, 'team': 0}, 'old': {'part': 0, 'x': t0['x'], 'y': t0['y']},
                   'new': {'part': 0, 'x': t0['x'] + 5, 'y': t0['y']}},
                  {'node': 'M1', 'kind': 'mat', 'id': {'part': 0, 'material': 0}, 'old': {'part': 0, 'x': m0['x'], 'y': m0['y']},
                   'new': {'part': 0, 'x': 9, 'y': 9}}]},
        'marks': [{'label': 'C1', 'kind': 'chest', 'change': 'moved', 'area': 1, 'mapX': c0['x'] + 10, 'mapY': c0['y'], 'note': 'HP CHEST'},
                  {'label': 'T1', 'kind': 'team', 'change': 'moved', 'area': 1, 'mapX': t0['x'] + 5, 'mapY': t0['y'], 'note': 'CAUTION! PRE-EMPTIVE ATTACK'},
                  {'label': 'M1', 'kind': 'mat', 'change': 'moved', 'area': 1, 'mapX': 9, 'mapY': 9, 'note': 'DELETE MATERIAL, SHOULD NOT EXIST'},
                  {'label': 'C99', 'kind': 'chest', 'change': 'new', 'area': 1, 'mapX': c0['x'], 'mapY': c0['y'] + 40, 'note': 'SP GAUGE CHEST'}]}]}
    with tempfile.TemporaryDirectory() as tmp:
        sd, bd = os.path.join(tmp, 'stage'), os.path.join(tmp, 'base')
        os.makedirs(sd)
        for f in amr.files_of(BASE, sid):
            shutil.copy2(f, sd)
        json.dump({str(sid): poi[str(sid)]}, open(os.path.join(tmp, 'poi.json'), 'w'))
        json.dump(review, open(os.path.join(tmp, 'r.json'), 'w'))
        amr.main([os.path.join(tmp, 'r.json'), '--stage-dir', sd, '--poi', os.path.join(tmp, 'poi.json'), '--base', bd])
        raw2, stg2, parts2 = amr.load(sd, sid)
        q = parts2[0]
        check(len(q['chests']) == len(p0['chests']) + 1, 'one chest added')
        check((q['chests'][0]['x'], q['chests'][0]['reward'], q['chests'][0]['kind']) == (c0['x'] + 10, 90, 7), 'C1 moved, HP chest h1')
        check((q['chests'][-1]['reward'], q['chests'][-1]['kind']) == (80, 13), 'new chest = SP a1')
        check(q['teams'][0]['f6'] == 2 and len(q['teams']) == nt, 'T1 kind 2 (CAUTION)')
        check(len(q['materials']) == len(p0['materials']) - 1, 'M1 deleted')
        check(stg2['chests_total'] == sum(len(p['chests']) for p in parts2), 'STG chest total')
        check(stg2['materials_total'] == sum(len(p['materials']) for p in parts2), 'STG material total')
        bad, _ = mapfile.check_stage(stg2, parts2)
        check(not bad, 'check_stage: %s' % bad)
        p2 = json.load(open(os.path.join(tmp, 'poi.json')))[str(sid)]
        check(len(p2['chests']) == len(p0['chests']) + 1 and p2['chests'][0]['reward'] == 90, 'POI follows the parts')
    return 'round trip and a small review applied'


if __name__ == '__main__':
    notes()
    extra = with_data()
    if ERR:
        print('ERRORS (%d)' % len(ERR))
        for e in ERR:
            print(' -', e)
        sys.exit(1)
    print('OK: notes, weighted picks; %s' % extra)
