"""Test of apply_map_review.py (tester map reviews applied to the generated event maps, 12-12-2026).

    python -I recon/tools/test_apply_map_review.py      -> «OK: ...» or «ERRORS (n)», exit 1

Note parsing and the weighted material picks always run. With the local stage files (stage_gen/files/stage) also, on a generated
quest no review touches (4005330, with chests, teams and materials):
round trip (a quest rewritten with no change is byte for byte the same, its POI entry too) and a small review applied in a
temporary folder (a chest moved and turned into an HP chest, a team marked CAUTION, a material deleted, a new chest), then
(15-12-2026) a --list of two entries on the same quest: the first adds a gauge chest («chestgauge»), a material x1
(«quantity»), sets a moved material's quantity, copies a team and adds a second gauge chest; the second builds on that result
and deletes that chest again («DELETE CHEST», 15-12-2026); a third adds an HP chest only (no «changes» block); a fourth deletes
the base's second team (deleted_nodes kind team, 18-12-2026). 20-12-2026: a new «portale» object, then moved by a second entry.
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
    return 'round trip, a small review and a two-entry list applied'


def with_list():
    sid = 4005330
    if not os.path.exists(os.path.join(BASE, 'mappoi_stg%d.bin' % sid)):
        return
    raw, stg, parts = amr.load(BASE, sid)
    p0 = parts[0]
    m0, m1 = p0['materials'][0], p0['materials'][1]
    t0 = p0['enemies'][p0['teams'][0]['first']:p0['teams'][0]['first'] + p0['teams'][0]['count']]
    nt, ne = stg['teams_total'], stg['enemies_total']
    dx, dy = round(1000 - sum(f['x'] for f in t0) / len(t0)), round(1000 - sum(f['y'] for f in t0) / len(t0))   # copy offset
    poi = json.load(open(os.path.join(REPO, 'server', 'game_data', 'stage_poi.json'), encoding='utf-8'))
    first = {'items': [{'stageId': sid, 'quest': 'test', 'changes': {
        'spawn': None, 'exits': {'added': [], 'changed': [], 'deleted': []}, 'arrivals': [],
        'nodes': [{'node': 'M1', 'kind': 'mat', 'id': {'part': 0, 'material': 0}, 'old': {'part': 0, 'x': m0['x'], 'y': m0['y']},
                   'new': {'part': 0, 'x': m0['x'] + 4, 'y': m0['y']}}]},
        'marks': [{'label': 'M1', 'kind': 'mat', 'change': 'moved', 'area': 1, 'mapX': m0['x'] + 4, 'mapY': m0['y'], 'quantity': 1},
                  {'label': 'M90', 'kind': 'mat', 'change': 'new', 'area': 1, 'mapX': m0['x'], 'mapY': m0['y'] + 40,
                   'quantity': 1, 'materialId': 26},
                  {'label': 'C90', 'kind': 'chestgauge', 'change': 'new', 'area': 1, 'mapX': m0['x'], 'mapY': m0['y'] + 80},
                  {'label': 'C92', 'kind': 'chestgauge', 'change': 'new', 'area': 1, 'mapX': m0['x'], 'mapY': m0['y'] + 120},
                  {'label': 'T90', 'kind': 'team', 'change': 'new', 'area': 1, 'mapX': 1000, 'mapY': 1000,
                   'copy': {'part': 0, 'team': 0}, 'note': 'CAUTION! PRE-EMPTIVE ATTACK'}]}]}
    second = {'items': [{'stageId': sid, 'quest': 'test', 'changes': {
        'spawn': None, 'exits': {'added': [], 'changed': [], 'deleted': []}, 'arrivals': [],
        'nodes': [{'node': 'M2', 'kind': 'mat', 'id': {'part': 0, 'material': 1}, 'old': {'part': 0, 'x': m1['x'], 'y': m1['y']},
                   'new': {'part': 0, 'x': m1['x'] + 4, 'y': m1['y']}},
                  {'node': 'T90', 'kind': 'team', 'id': {'part': 0, 'team': len(p0['teams'])}, 'old': {'part': 0, 'x': 0, 'y': 0},
                   'new': {'part': 0, 'x': 0, 'y': 0},
                   'members': [{'old': {'x': e['x'] + dx, 'y': e['y'] + dy}, 'new': {'x': e['x'] + dx + 10, 'y': e['y'] + dy}} for e in t0]},
                  {'node': 'C92', 'kind': 'chest', 'id': {'part': 0, 'chest': len(p0['chests']) + 1},
                   'old': {'part': 0, 'x': m0['x'], 'y': m0['y'] + 120}, 'new': {'part': 0, 'x': m0['x'], 'y': m0['y'] + 120}}]},
        'marks': [{'label': 'M2', 'kind': 'mat', 'change': 'moved', 'area': 1, 'mapX': m1['x'] + 4, 'mapY': m1['y']},
                  {'label': 'C92', 'kind': 'chest', 'change': 'moved', 'area': 1, 'mapX': m0['x'], 'mapY': m0['y'] + 120,
                   'note': 'DELETE CHEST'}]}]}
    with tempfile.TemporaryDirectory() as tmp:
        sd, bd = os.path.join(tmp, 'stage'), os.path.join(tmp, 'base')
        os.makedirs(sd)
        for f in amr.files_of(BASE, sid):
            shutil.copy2(f, sd)
        json.dump({str(sid): poi[str(sid)]}, open(os.path.join(tmp, 'poi.json'), 'w'))
        json.dump(first, open(os.path.join(tmp, 'a.json'), 'w'))
        json.dump(second, open(os.path.join(tmp, 'b.json'), 'w'))
        third = {'items': [{'stageId': sid, 'quest': 'test', 'changes': None,
                            'marks': [{'label': 'C91', 'kind': 'chesthp', 'change': 'new', 'area': 1, 'mapX': m1['x'], 'mapY': m1['y'] + 80}]}]}
        json.dump(third, open(os.path.join(tmp, 'c.json'), 'w'))
        # fourth (18-12-2026): the base's second team deleted by «deleted_nodes» kind team
        t1 = p0['enemies'][p0['teams'][1]['first']:p0['teams'][1]['first'] + p0['teams'][1]['count']]
        fourth = {'items': [{'stageId': sid, 'quest': 'test', 'marks': [], 'changes': {
            'spawn': None, 'nodes': [], 'exits': {'added': [], 'changed': [], 'deleted': []}, 'arrivals': [],
            'deleted_nodes': [{'node': 'T2', 'kind': 'team', 'id': {'part': 0, 'team': 1}, 'old': {'part': 0, 'x': t1[0]['x'], 'y': t1[0]['y']}}]}}]}
        fourth['items'][0]['marks'].append({'label': 'T91', 'kind': 'team', 'change': 'new', 'area': 1, 'mapX': 1200, 'mapY': 1000,
                                            'copy': {'part': 0, 'team': 0, 'count': 1}})
        json.dump(fourth, open(os.path.join(tmp, 'd.json'), 'w'))
        json.dump([{'review': 'a.json'}, {'review': 'b.json'}, {'review': 'c.json'}, {'review': 'd.json'}], open(os.path.join(tmp, 'list.json'), 'w'))
        amr.main(['--list', os.path.join(tmp, 'list.json'), '--stage-dir', sd, '--poi', os.path.join(tmp, 'poi.json'), '--base', bd])
        raw2, stg2, parts2 = amr.load(sd, sid)
        q = parts2[0]
        check((q['materials'][0]['x'], q['materials'][0]['quantity']) == (m0['x'] + 4, 1), 'moved M1 now x1')
        check((q['materials'][-1]['materialId'], q['materials'][-1]['quantity']) == (26, 1), 'new material = id 26 x1')
        check(q['materials'][1]['x'] == m1['x'] + 4, 'second entry built on the first (M2 moved too)')
        check((q['chests'][-2]['reward'], q['chests'][-2]['kind']) == (80, 13), 'chestgauge = SP a1')
        check((q['chests'][-1]['reward'], q['chests'][-1]['kind']) == (90, 7), 'a review of a new chest only (no «changes») applies: HP h1')
        check(len(q['chests']) == len(p0['chests']) + 2, 'three chests added, one deleted by the second entry')
        check(not any((c['x'], c['y']) == (m0['x'], m0['y'] + 120) for c in q['chests']), 'C92 deleted (DELETE CHEST)')
        check(stg2['teams_total'] == nt + 1 and stg2['enemies_total'] == ne + len(t0) - len(t1) + 1, 'STG team / enemy totals follow the new teams and the deleted one')
        check(q['teams'][-1]['count'] == 1 and q['enemies'][q['teams'][-1]['first']]['enemyId'] == t0[0]['enemyId'], 'copy count 1: one member')
        check(not any((e['x'], e['y']) == (t1[0]['x'], t1[0]['y']) and e['enemyId'] == t1[0]['enemyId'] for e in q['enemies']), 'T2 deleted (deleted_nodes team)')
        nt_ = q['teams'][-2]   # T90 (T91 of the fourth entry is last)
        new = q['enemies'][nt_['first']:nt_['first'] + nt_['count']]
        check([e['enemyId'] for e in new] == [e['enemyId'] for e in t0] and nt_['f6'] == 2, 'new team = copy of T1, CAUTION')
        uids = [e['uid'] for p in parts2 for e in p['enemies']] + [t['uid'] for p in parts2 for t in p['teams']] + \
            [c['uid'] for p in parts2 for c in p['chests']]
        check(len(uids) == len(set(uids)), 'uids unique')
        check(abs(sum(e['x'] for e in new) / len(new) - 1000 - 10) <= 1 and abs(sum(e['y'] for e in new) / len(new) - 1000) <= 1,
              'new team around its point, then moved by the second entry')
        bad, _ = mapfile.check_stage(stg2, parts2)
        check(not bad, 'check_stage (list): %s' % bad)


def with_objects():
    """20-12-2026: a new «portale» O mark adds the vortex 5528 (type 4), a later entry moves it (O node, same area)"""
    sid = 4005330
    if not os.path.exists(os.path.join(BASE, 'mappoi_stg%d.bin' % sid)):
        return
    raw, stg, parts = amr.load(BASE, sid)
    n0 = len(parts[0]['npcs'])
    poi = json.load(open(os.path.join(REPO, 'server', 'game_data', 'stage_poi.json'), encoding='utf-8'))
    r1 = {'items': [{'stageId': sid, 'quest': 'test', 'status': 'problem', 'comment': '', 'changes': None,
                     'marks': [{'label': 'O9', 'kind': 'obj', 'change': 'new', 'area': 1, 'mapX': 700, 'mapY': 800, 'note': 'portale'}]}]}
    r2 = {'items': [{'stageId': sid, 'quest': 'test', 'status': 'problem', 'comment': '', 'marks': [], 'changes': {
        'spawn': None, 'exits': {'added': [], 'changed': [], 'deleted': []}, 'arrivals': [],
        'nodes': [{'node': 'O9', 'kind': 'obj', 'id': {'part': 0, 'npc': n0, 'npcId': 5528},
                   'old': {'part': 0, 'x': 700, 'y': 800}, 'new': {'part': 0, 'x': 720, 'y': 790}}]}}]}
    with tempfile.TemporaryDirectory() as tmp:
        sd, bd = os.path.join(tmp, 'stage'), os.path.join(tmp, 'base')
        os.makedirs(sd)
        for f in amr.files_of(BASE, sid):
            shutil.copy2(f, sd)
        json.dump({str(sid): poi[str(sid)]}, open(os.path.join(tmp, 'poi.json'), 'w'))
        json.dump(r1, open(os.path.join(tmp, 'r1.json'), 'w'))
        json.dump(r2, open(os.path.join(tmp, 'r2.json'), 'w'))
        json.dump([{'review': 'r1.json'}], open(os.path.join(tmp, 'l1.json'), 'w'))
        json.dump([{'review': 'r1.json'}, {'review': 'r2.json'}], open(os.path.join(tmp, 'l2.json'), 'w'))
        args = ['--stage-dir', sd, '--poi', os.path.join(tmp, 'poi.json'), '--base', bd]
        amr.main(['--list', os.path.join(tmp, 'l1.json')] + args)
        _, stg1, parts1 = amr.load(sd, sid)
        q = parts1[0]['npcs']
        check(len(q) == n0 + 1 and (q[-1]['x'], q[-1]['y'], q[-1]['id'], q[-1]['type'], q[-1]['facing']) == (700, 800, 5528, 4, 1),
              'new portal 5528 type 4 at the mark: %s' % q[-1:])
        check(parts1[0]['enemies'] == parts[0]['enemies'] and parts1[0]['exits'] == parts[0]['exits'], 'portal: the rest unchanged')
        bad, _ = mapfile.check_stage(stg1, parts1)
        check(not bad, 'check_stage (portal): %s' % bad)
        amr.main(['--list', os.path.join(tmp, 'l2.json')] + args)
        _, stg2, parts2 = amr.load(sd, sid)
        q = parts2[0]['npcs']
        check(len(q) == n0 + 1 and (q[-1]['x'], q[-1]['y'], q[-1]['id']) == (720, 790, 5528), 'portal moved by the second entry: %s' % q[-1:])
        bad, _ = mapfile.check_stage(stg2, parts2)
        check(not bad, 'check_stage (portal moved): %s' % bad)


def merge():
    """merge_teams (22-12-2026): two teams of one area become one battle around «at»"""
    team = lambda box, *e: {'rec': [0, len(e), 0, 0, 0, 0, 1, 0, 0] + box, 'members': [[x, y, i, 1, 1, 9, 1, u] for x, y, i, u in e]}
    m = {'start_part': 0, 'start': [0, 0], 'parts': [{'exits': [], 'chests': [], 'mats': [], 'npc_block': b'',
         'teams': [team([0] * 8, (100, 100, 7, 3), (100, 200, 7, 4)), team([10] * 8, (400, 150, 10107, 6))]}]}
    item = {'stageId': 1, 'marks': [], 'changes': {'nodes': [], 'merge_teams': [
        {'from': {'part': 0, 'team': 0}, 'into': {'part': 0, 'team': 1}, 'at': {'x': 300, 'y': 150}}]}}
    amr.apply_item(m, item, [])
    t = m['parts'][0]['teams']
    check(len(t) == 1 and [e[:3] for e in t[0]['members']] == [[500, 150, 10107], [200, 100, 7], [200, 200, 7]], 'merge: %s' % t)
    check(t[0]['rec'][9:17] == [110, 10] * 4, 'merge: the box follows')


if __name__ == '__main__':
    notes()
    merge()
    extra = with_data()
    with_list()
    with_objects()
    if ERR:
        print('ERRORS (%d)' % len(ERR))
        for e in ERR:
            print(' -', e)
        sys.exit(1)
    print('OK: notes, weighted picks; %s' % extra)
