"""Applies a tester map review (the map review sheet's «Export my notes» JSON) to the GENERATED event maps it names, and only
to them (user 12-12-2026: targeted fixes, the other quests untouched).

    python -I recon/tools/apply_map_review.py <review.json> --stage-dir <dir> --poi <stage_poi.json> --base <dir>
    python -I recon/tools/apply_map_review.py --list <reviews.json> --stage-dir <dir> --poi <stage_poi.json> --base <dir>
        (every review of the list, each entry {"review": file, "skip": [ids], "snap": "sid:label=x,y;...", "matPool": file};
         relative paths from the list's folder; build-resources.ps1 runs it right after the event maps are generated)
        [--only 4005303,...] [--skip 4005309,...] [--snap sid:label=x,y;...] [--mat-pool pools.json] [--dry-run]

For each quest: reads the pristine generated files from --base (copied there from --stage-dir the first time), applies
  - spawn (part, x, y), moved nodes (teams with every member, target teams with their arena box, chests, materials, also
    into another area), moved / retargeted exits (also into another area) and moved arrivals;
  - new chests / materials (new uids after the quest's highest; a new material takes the quest's own materials in turn, or,
    for a quest with none, --mat-pool {stageId: {part: [[materialId, quantity, weight], ...]}}: the materials the original maps
    of the same room use, picked by weight with a smooth weighted round robin);
  - the notes: «SP ... CHEST» / «HP ... CHEST» (LEVEL 2 / 3) -> chest reward + look as gen_story_maps.py CHEST_OF_CODE
    (a1-a3 = 80-82 Special gauge, h1-h3 = 90-92 HP), «CAUTION» -> team kind 2, «Hidden» -> kind 4, «east and west» /
    «walks» -> a patrol box like the originals' (+0x08 = 128, +0x1c = 1, 4-point polygon around the team),
    «DELETE MATERIAL» / «DELETE CHEST» / «DELETE TEAM» -> the material / chest / team is removed (a team also by
    «deleted_nodes» kind team; a target team is refused, 18-12-2026); an O / P mark (map object / NPC) noted «DELETE»
    with its sheet id {part, npc, npcId} -> that npc record is removed (16-12-2026); a moved O / P node (same id) moves that
    record in its area, and a new O mark noted «portal» / «portale» adds the dark portal vortex 5528 there (20-12-2026); a moved chest mark with «chestReward» and
    «chestLook» gets exactly that reward row and look (17-12-2026: prize chests, e.g. the quest's own 2316223 / 5 = gold);
  - per spot material overrides (15-12-2026): a material mark (new or moved) with «quantity» and / or «materialId» keys
    gets exactly that (e.g. Icy Crystal x1 per spot as in the original video);
  - «merge_teams» [{"from", "into": {"part", "team"}, "at": {"x", "y"}}] (22-12-2026): two teams of one area become one battle;
  - new chests of the sheet's «chesthp» / «chestgauge» kinds (HP / Special gauge chest, level from the note, else level 1);
  - new teams (15-12-2026): a «team» mark with change «new» and «copy»: {"part", "team"} (base indices) copies that team's
    members (same enemies, rewards, kind, box; «count»: N = only its first N members, 18-12-2026) around the mark's point (the sheet's team point = the members' centroid),
    with new uids; the STG team / enemy totals follow;
in --list mode a quest named by more than one entry builds on the previous entries' result (e.g. an owner review after a
tester's: the later entry's ids and «old» points are those of the earlier result);
then writes the parts (stage_writer.map_part), the STG (start, chest / material totals) and the quest's POI entry (enemies,
chests, materials rebuilt from the parts; other keys kept). Refuses a quest whose base no longer has the review's «old»
coordinates (the generator was run again: review it again).
"""
import argparse
import collections
import copy
import json
import os
import re
import shutil
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapfile  # noqa: E402
from stage_writer import map_part  # noqa: E402

CHEST = {('sp', 1): (80, 13), ('sp', 2): (81, 15), ('sp', 3): (82, 17), ('hp', 1): (90, 7), ('hp', 2): (91, 9), ('hp', 3): (92, 11)}
PATROL_HALF = (200, 50)        # east-west patrol box half size (originals: 100x350 .. 400x400 boxes, +0x08 = 128, +0x1c = 1)


def chest_of_mark(mk):
    """(reward, look) of a new chest mark: the note's level / kind, else the sheet kind (chesthp / chestgauge level 1, prize = a2)"""
    c = chest_of_note(mk.get('note'))
    if c:
        return c
    return {'chesthp': CHEST[('hp', 1)], 'chestgauge': CHEST[('sp', 1)]}.get(mk['kind'], (81, 15))


def chest_of_note(note):
    n = (note or '').upper()
    kind = 'sp' if ('SP' in n or 'SPECIAL' in n) else 'hp' if 'HP' in n else None
    if not kind or 'CHEST' not in n:
        return None
    m = re.search(r'LEVEL\s*(\d)', n)
    return CHEST[(kind, int(m.group(1)) if m else 1)]


def team_kind_of_note(note):
    n = (note or '').upper()
    if 'HIDDEN' in n:
        return 4
    if 'CAUTION' in n or 'PRE-EMPTIVE' in n:
        return 2
    return None


def patrols(note):
    n = (note or '').lower()
    return 'east and west' in n or 'walks' in n or ' moves' in n


def files_of(d, sid):
    out, k = [os.path.join(d, 'mappoi_stg%d.bin' % sid)], 0
    while os.path.exists(os.path.join(d, 'mappoi_stg%d_%02d.bin' % (sid, k))):
        out.append(os.path.join(d, 'mappoi_stg%d_%02d.bin' % (sid, k)))
        k += 1
    return out


def load(d, sid):
    fs = files_of(d, sid)
    raw = [open(f, 'rb').read() for f in fs]
    stg = mapfile.parse_stg(raw[0])
    parts = [mapfile.parse_map(b, k) for k, b in enumerate(raw[1:])]
    return raw, stg, parts


def model(raw, stg, parts):
    """editable model: per part exits (9-int lists), teams [{rec: 17 ints, members: [8-int lists]}], chests, materials"""
    m = {'start_part': stg['start_part'], 'start': list(stg['start']), 'parts': []}
    for k, p in enumerate(parts):
        b = raw[k + 1]
        o = p['offsets']['enemies']
        nt, ne = struct.unpack_from('<2i', b, o)
        teams = []
        for t in range(nt):
            rec = list(struct.unpack_from('<17i', b, o + 8 + 0x44 * t))
            mem = [list(struct.unpack_from('<8i', b, o + 8 + 0x44 * nt + 0x20 * j)) for j in range(rec[0], rec[0] + rec[1])]
            teams.append({'rec': rec, 'members': mem})
        m['parts'].append({'head': b[:0x34], 'room': p['room'],
                           'exits': [[e[f] for f in mapfile.EXIT_FIELDS] for e in p['exits']],
                           'teams': teams,
                           'chests': [[c['x'], c['y'], c['reward'], c['kind'], c['uid']] for c in p['chests']],
                           'mats': [[x['x'], x['y'], x['materialId'], x['quantity']] for x in p['materials']],
                           'npc_block': b[p['offsets']['npcs']:]})
    return m


def write(m, stg_raw):
    parts_b = []
    for p in m['parts']:
        areas, ens = [], []
        for t in p['teams']:
            rec = list(t['rec'])
            rec[0], rec[1] = len(ens), len(t['members'])
            areas.append(struct.pack('<17i', *rec))
            ens += [tuple(e) for e in t['members']]
        b = bytearray(map_part(p['head'], p['room'], [tuple(e) for e in p['exits']], areas, ens, [tuple(c) for c in p['chests']],
                               (), [tuple(x) for x in p['mats']]))
        c_off = struct.unpack_from('<i', b, 0x30)[0] + 0x34
        b = b[:c_off] + p['npc_block']                    # the npc block as it was (portals, empty block...)
        parts_b.append(bytes(b))
    st = bytearray(stg_raw)
    v2 = struct.unpack_from('<hh', st, 8)
    struct.pack_into('<hh', st, 8, v2[0], m['start_part'])
    struct.pack_into('<2i', st, 12, *m['start'])
    struct.pack_into('<2i', st, 0x20, sum(len(p['teams']) for p in m['parts']),
                     sum(len(t['members']) for p in m['parts'] for t in p['teams']))
    struct.pack_into('<i', st, 0x38, sum(len(p['chests']) for p in m['parts']))
    struct.pack_into('<i', st, 0x3c, sum(len(p['mats']) for p in m['parts']))
    return bytes(st), parts_b


def poi_of(m, old):
    d = dict(old or {})
    d['enemies'] = [{'uid': e[7], 'enemyId': e[2], 'reward': e[6], 'map': k} for k, p in enumerate(m['parts']) for t in p['teams'] for e in t['members']]
    d['chests'] = [{'uid': c[4], 'reward': c[2], 'kind': c[3], 'map': k} for k, p in enumerate(m['parts']) for c in p['chests']]
    if any(p['mats'] for p in m['parts']) or 'materials' in d:
        d['materials'] = [{'materialId': x[2], 'number': x[3], 'map': k} for k, p in enumerate(m['parts']) for x in p['mats']]
    return d


PORTAL = 5528                  # purple dark portal vortex (gen_story_maps PORTAL_EXIT)


def npc_records(p):
    """a part's npc table: (list of 32-byte records, bytes after them)"""
    b = p['npc_block']
    n = struct.unpack_from('<i', b, 0)[0]
    if len(b) < 4 + 32 * n:
        raise ValueError('npc table of %d records does not fit (old record size?)' % n)
    return [b[4 + 32 * k:36 + 32 * k] for k in range(n)], b[4 + 32 * n:]


def near(a, b, tol=2):
    return abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol


def weighted(pool, n):
    """n picks of [[materialId, quantity, weight], ...], smooth weighted round robin (deterministic)"""
    cur, tot, out = [0] * len(pool), sum(w for _, _, w in pool), []
    for _ in range(n):
        for j, (_, _, w) in enumerate(pool):
            cur[j] += w
        j = max(range(len(pool)), key=lambda t: cur[t])
        cur[j] -= tot
        out.append(list(pool[j][:2]))
    return out


def apply_item(m, item, log, room_pool=None, replace_rule=False):
    ch = item.get('changes') or {}
    notes = {mk['label']: mk.get('note') or '' for mk in item.get('marks', [])}
    chest_marks = {mk['label']: mk for mk in item.get('marks', []) if 'chestReward' in mk and 'chestLook' in mk}
    # 1. spawn
    sp = ch.get('spawn')
    if sp:
        if not (m['start_part'] == sp['old']['part'] and near(m['start'], (sp['old']['x'], sp['old']['y']))):
            raise ValueError('spawn: base %s/%s, review old %s' % (m['start_part'], m['start'], sp['old']))
        m['start_part'], m['start'] = sp['new']['part'], [sp['new']['x'], sp['new']['y']]
    # new teams copy a team as it is before this review's moves (ids = base indices, like the nodes')
    templates = {}
    for mk in item.get('marks', []):
        if mk['change'] == 'new' and mk['kind'] in ('team', 'target'):
            if not mk.get('copy'):
                raise ValueError('new team %s without «copy»: {part, team}' % mk['label'])
            t = m['parts'][mk['copy']['part']]['teams'][mk['copy']['team']]
            templates[mk['label']] = json.loads(json.dumps(t))
            if mk['copy'].get('count'):                          # 18-12-2026: only the first N members (e.g. one Dire Plant of a pair)
                templates[mk['label']]['members'] = templates[mk['label']]['members'][:mk['copy']['count']]
    merges = [dict(g, objs=[m['parts'][g[k]['part']]['teams'][g[k]['team']] for k in ('from', 'into')]) for g in ch.get('merge_teams') or []]
    # 2. nodes (remember objects by identity: moves between parts change the indices)
    objs = []
    obj_moves = []
    for n in ch.get('nodes', []):
        i, op = n['id'], n['id']['part']
        if n['kind'] in ('obj', 'npc'):                     # map objects / NPCs: moved in step 3a (20-12-2026)
            obj_moves.append(n)
            continue
        if n['kind'] in ('team', 'target'):
            obj = m['parts'][op]['teams'][i['team']]
            pos = obj['members'][0][:2] if not n.get('members') else None
            if n.get('members'):
                for mem, mm in zip(obj['members'], n['members']):
                    if not near(mem[:2], (mm['old']['x'], mm['old']['y'])):
                        raise ValueError('%s: member at %s, review old %s' % (n['node'], mem[:2], mm['old']))
        elif n['kind'] == 'chest':
            obj = m['parts'][op]['chests'][i['chest']]
            pos = obj[:2]
        else:
            obj = m['parts'][op]['mats'][i['material']]
            pos = obj[:2]
        if pos is not None and not near(pos, (n['old']['x'], n['old']['y'])):
            raise ValueError('%s: base at %s, review old %s' % (n['node'], pos, n['old']))
        objs.append((n, obj))
    # deleted_nodes (17-12-2026): the sheet's machine form of a material / chest the original run does not show, resolved by
    # base index and «old» point like the moves (removed in step 3); a team delete is refused (not supported: the STG totals
    # and the objective counts would follow)
    gone_nodes = []
    for n in ch.get('deleted_nodes') or []:
        i, op = n['id'], n['id']['part']
        if n['kind'] == 'chest':
            obj = m['parts'][op]['chests'][i['chest']]
        elif n['kind'] == 'mat':
            obj = m['parts'][op]['mats'][i['material']]
        elif n['kind'] == 'team':
            # 18-12-2026 (owner): a team the original run does not show is removed; «old» = its first member's point (or
            # «members» old points). A target team is refused (the quest objective needs it).
            obj = m['parts'][op]['teams'][i['team']]
            olds = [(mm['old']['x'], mm['old']['y']) for mm in n['members']] if n.get('members') else [(n['old']['x'], n['old']['y'])]
            for mem, o in zip(obj['members'], olds):
                if not near(mem[:2], o):
                    raise ValueError('%s: member at %s, review old %s (delete)' % (n['node'], mem[:2], o))
            gone_nodes.append((n, obj))
            continue
        else:
            raise ValueError('%s: deleting a %s is not supported' % (n['node'], n['kind']))
        if not near(obj[:2], (n['old']['x'], n['old']['y'])):
            raise ValueError('%s: base at %s, review old %s (delete)' % (n['node'], obj[:2], n['old']))
        gone_nodes.append((n, obj))
    for n, obj in objs:
        op, npart = n['old']['part'], n['new']['part']
        if n['kind'] in ('team', 'target'):
            dx, dy = n['new']['x'] - n['old']['x'], n['new']['y'] - n['old']['y']
            if n.get('members'):
                for mem, mm in zip(obj['members'], n['members']):
                    mem[0], mem[1] = mm['new']['x'], mm['new']['y']
            else:
                for mem in obj['members']:
                    mem[0], mem[1] = mem[0] + dx, mem[1] + dy
            rec = obj['rec']
            if any(rec[9:17]):                                   # arena / patrol box moves with its team
                for j in range(9, 17, 2):
                    rec[j], rec[j + 1] = rec[j] + dx, rec[j + 1] + dy
            k = team_kind_of_note(notes.get(n['node']))
            if k:
                rec[6] = k
            if patrols(notes.get(n['node'])):
                cx = sum(e[0] for e in obj['members']) // len(obj['members'])
                cy = sum(e[1] for e in obj['members']) // len(obj['members'])
                hx, hy = PATROL_HALF
                rec[2], rec[7] = 128, 1
                rec[9:17] = [cx + hx, cy - hy, cx + hx, cy + hy, cx - hx, cy + hy, cx - hx, cy - hy]
            if npart != op:
                m['parts'][op]['teams'].remove(obj)
                m['parts'][npart]['teams'].append(obj)
        else:
            obj[0], obj[1] = n['new']['x'], n['new']['y']
            if n['kind'] == 'chest':
                c = chest_of_note(notes.get(n['node']))
                if c:
                    obj[2], obj[3] = c
                # explicit chest (reward, look) of the mark (17-12-2026: a gauge chest that the original run shows as a
                # prize chest takes the quest's own prize row, e.g. {"chestReward": 2316223, "chestLook": 5} = gold)
                cm = chest_marks.get(n['node'])
                if cm:
                    obj[2], obj[3] = cm['chestReward'], cm['chestLook']
            lst = 'chests' if n['kind'] == 'chest' else 'mats'
            if npart != op:
                m['parts'][op][lst].remove(obj)
                m['parts'][npart][lst].append(obj)
    # 3. deletions (materials the tester parked off the map with «DELETE MATERIAL»; 15-12-2026 also chests, «DELETE CHEST»:
    # a chest the original run shows does not exist)
    dels = 0
    def drop_team(n, obj):
        for p in m['parts']:
            if any(t is obj for t in p['teams']):
                p['teams'] = [t for t in p['teams'] if t is not obj]
                log.append('  %s: team deleted (enemies %s)' % (n['node'], [e[2] for e in obj['members']]))
                return
        raise ValueError('%s: team to delete not found' % n['node'])
    for n, obj in objs:
        note = (notes.get(n['node']) or '').upper()
        if n['kind'] in ('mat', 'chest') and 'DELETE' in note:
            m['parts'][n['new']['part']]['mats' if n['kind'] == 'mat' else 'chests'].remove(obj)
            dels += 1
        elif n['kind'] == 'team' and 'DELETE' in note:          # «DELETE TEAM» on a moved team (18-12-2026)
            drop_team(n, obj)
            dels += 1
        elif n['kind'] == 'target' and 'DELETE' in note:
            raise ValueError('%s: a target team cannot be deleted' % n['node'])
    for n, obj in gone_nodes:
        if n['kind'] == 'team':
            drop_team(n, obj)
        else:
            m['parts'][n['id']['part']]['mats' if n['kind'] == 'mat' else 'chests'].remove(obj)
        dels += 1
    # 2b. merge_teams (22-12-2026, owner): the enemies of «from» join the battle of «into» (base indices); the merged group keeps
    # its members' relative places, its centre goes to «at». The joined team must hold no target; the STG totals follow.
    for g in merges:
        src_t, dst_t = g['objs']
        part = next(p for p in m['parts'] if any(t is dst_t for t in p['teams']))
        if src_t is dst_t or not any(t is src_t for t in part['teams']):
            raise ValueError('merge_teams: the two teams must be different and in the same area')
        dst_t['members'] += src_t['members']
        part['teams'] = [t for t in part['teams'] if t is not src_t]
        dx = round(g['at']['x'] - sum(e[0] for e in dst_t['members']) / len(dst_t['members']))
        dy = round(g['at']['y'] - sum(e[1] for e in dst_t['members']) / len(dst_t['members']))
        for e in dst_t['members']:
            e[0], e[1] = e[0] + dx, e[1] + dy
        rec = dst_t['rec']
        if any(rec[9:17]):
            for j in range(9, 17, 2):
                rec[j], rec[j + 1] = rec[j] + dx, rec[j + 1] + dy
        log.append('  merge: enemies %s in one battle at (%d,%d)' % ([e[2] for e in dst_t['members']], g['at']['x'], g['at']['y']))
    # 3a. map objects / NPCs moved (20-12-2026, owner sheet: the dark portals 5528 follow their moved exits): the sheet's id
    # {part, npc, npcId} (base index in that part's npc table), checked against the record's id and «old» point; same area only
    for n in obj_moves:
        i = n['id']
        if n['new']['part'] != i['part']:
            raise ValueError('%s: map object moved into another area (not supported)' % n['node'])
        p = m['parts'][i['part']]
        recs, tail = npc_records(p)
        if i['npc'] >= len(recs):
            raise ValueError('%s: part %d has no npc %d' % (n['node'], i['part'], i['npc']))
        rx, ry, rid = struct.unpack_from('<3i', recs[i['npc']], 0)
        if rid != i['npcId'] or not near((rx, ry), (n['old']['x'], n['old']['y'])):
            raise ValueError('%s: base npc %d at %s, review %d at %s' % (n['node'], rid, (rx, ry), i['npcId'], n['old']))
        recs[i['npc']] = struct.pack('<2i', n['new']['x'], n['new']['y']) + recs[i['npc']][8:]
        p['npc_block'] = struct.pack('<i', len(recs)) + b''.join(recs) + tail
    # 3b. map objects / NPCs removed (16-12-2026): an O / P mark with «DELETE» in its note and the sheet's id {part, npc, npcId}
    # (index in that part's npc table as this entry sees it); checked against the record's id and point before removing it
    gone = collections.defaultdict(list)
    for mk in item.get('marks', []):
        if mk['kind'] in ('obj', 'npc') and 'DELETE' in (mk.get('note') or '').upper():
            i = mk['id']
            gone[i['part']].append((i['npc'], i['npcId'], mk['mapX'], mk['mapY'], mk['label']))
    for pi, lst in gone.items():
        p = m['parts'][pi]
        recs, tail = npc_records(p)
        for k, nid, x, y, lab in sorted(lst, reverse=True):
            if k >= len(recs):
                raise ValueError('%s: part %d has no npc %d' % (lab, pi, k))
            rx, ry, rid = struct.unpack_from('<3i', recs[k], 0)
            if rid != nid or not near((rx, ry), (x, y)):
                raise ValueError('%s: base npc %d at %s, review %d at %s' % (lab, rid, (rx, ry), nid, (x, y)))
            del recs[k]
            dels += 1
        p['npc_block'] = struct.pack('<i', len(recs)) + b''.join(recs) + tail
    # 4. exits and arrivals (identity by the base (part, exit) index)
    ex_objs = {}
    for k, p in enumerate(m['parts']):
        for j, e in enumerate(p['exits']):
            ex_objs[(k, j)] = (k, e)
    exc = ch.get('exits') or {}
    if exc.get('added') or exc.get('deleted'):
        raise ValueError('added / deleted exits are not supported yet')
    for e in exc.get('changed', []):
        k, ex = ex_objs[(e['id']['part'], e['id']['exit'])]
        if not near(ex[:2], (e['old']['x'], e['old']['y'])):
            raise ValueError('%s: base at %s, review old %s' % (e['exit'], ex[:2], e['old']))
        ex[0], ex[1] = e['new']['x'], e['new']['y']
        ex[7] = e['new']['destPart']
        if e['new']['part'] != k:
            m['parts'][k]['exits'].remove(ex)
            m['parts'][e['new']['part']]['exits'].append(ex)
    for a in ch.get('arrivals', []):
        k, ex = ex_objs[(a['id']['part'], a['id']['exit'])]
        if a['new']['part'] != ex[7]:
            raise ValueError('%s: arrival in area %d, the exit leads to area %d' % (a['arrival'], a['new']['part'] + 1, ex[7] + 1))
        ex[5], ex[6] = a['new']['x'], a['new']['y']
    # 5. new chests / materials
    uid = 1 + max([c[4] for p in m['parts'] for c in p['chests']] + [t['rec'][5] for p in m['parts'] for t in p['teams']] +
                  [e[7] for p in m['parts'] for t in p['teams'] for e in t['members']] + [0])
    newmats = [mk for mk in item.get('marks', []) if mk['change'] == 'new' and mk['kind'] == 'mat']
    preset, mids = None, []
    if replace_rule and newmats and any(p['mats'] for p in m['parts']):
        # replaceRuleMaterials (14-12-2026): the quest's spots came from the rule (infobox totals, points picked by the generator) and the
        # tester placed his own: his new spots replace the rule's, sharing the same totals; spots the review moved stay where he put them
        moved = {(n['new']['part'], n['new']['x'], n['new']['y']) for n in ((item.get('changes') or {}).get('nodes') or []) if n.get('kind') == 'mat'}
        totals = collections.Counter()
        for k, p in enumerate(m['parts']):
            for x in p['mats']:
                if (k, x[0], x[1]) not in moved:
                    totals[x[2]] += x[3]
        n = len(newmats)
        mids = [mid for mid, _ in totals.most_common()]
    if replace_rule and newmats and any(p['mats'] for p in m['parts']) and mids:
        slots = {mid: 0 for mid in mids}
        for j in range(min(n, len(mids))):
            slots[mids[j]] = 1
        for j in range(n - sum(slots.values())):   # the rest in proportion to what is left per slot
            mid = max(mids, key=lambda x: (totals[x] / (slots[x] + 1), -mids.index(x)))
            slots[mid] += 1
        # a material with no new spot (fewer new spots than materials) keeps its rule spots; the others' rule spots go
        for k, p in enumerate(m['parts']):
            p['mats'] = [x for x in p['mats'] if (k, x[0], x[1]) in moved or not slots.get(x[2])]
        preset = []
        for mid in mids:
            k_ = slots[mid]
            q, r = divmod(totals[mid], k_) if k_ else (0, 0)
            preset += [(mid, max(1, q + (1 if j < r else 0))) for j in range(k_)]
        log.append('rule materials replaced by %d tester spots (totals %s)' % (n, dict(totals)))
    pool = [x[2:] for p in m['parts'] for x in p['mats']]
    nnew = {'chest': 0, 'mat': 0, 'team': 0}
    # per spot overrides of moved materials (the new ones take theirs below)
    over = {mk['label']: mk for mk in item.get('marks', []) if mk['kind'] == 'mat' and mk['change'] != 'new'
            and ('quantity' in mk or 'materialId' in mk)}
    for n, obj in objs:
        mk = over.get(n['node'])
        if n['kind'] == 'mat' and mk:
            obj[2], obj[3] = mk.get('materialId', obj[2]), mk.get('quantity', obj[3])
    if not pool and preset is None:
        # a new spot that names its own materialId needs no pool (16-12-2026: spots the tester named, e.g. «gold ore»)
        want = collections.Counter(mk['area'] - 1 for mk in item.get('marks', []) if mk['change'] == 'new' and mk['kind'] == 'mat'
                                   and 'materialId' not in mk)
        if want and not room_pool:
            raise ValueError('new materials but the quest has none and no --mat-pool entry')
        picks = {k: weighted(room_pool[str(k)], n) for k, n in want.items()}
    for mk in item.get('marks', []):
        if mk['change'] != 'new':
            continue
        part = mk['area'] - 1
        if mk['kind'] in ('chest', 'chesthp', 'chestgauge'):
            rw, look = chest_of_mark(mk)
            m['parts'][part]['chests'].append([mk['mapX'], mk['mapY'], rw, look, uid])
            uid += 1
            nnew['chest'] += 1
        elif mk['kind'] == 'mat':
            if 'materialId' in mk and not pool and preset is None:
                mid, q = mk['materialId'], mk.get('quantity', 1)
            else:
                mid, q = preset[nnew['mat']] if preset is not None else pool[nnew['mat'] % len(pool)] if pool else picks[part].pop(0)
                mid, q = mk.get('materialId', mid), mk.get('quantity', q)
            m['parts'][part]['mats'].append([mk['mapX'], mk['mapY'], mid, q])
            nnew['mat'] += 1
        elif mk['kind'] in ('team', 'target'):
            t = templates[mk['label']]
            cx = sum(e[0] for e in t['members']) / len(t['members'])
            cy = sum(e[1] for e in t['members']) / len(t['members'])
            dx, dy = round(mk['mapX'] - cx), round(mk['mapY'] - cy)
            rec = list(t['rec'])
            rec[5] = uid
            uid += 1
            if any(rec[9:17]):
                for j in range(9, 17, 2):
                    rec[j], rec[j + 1] = rec[j] + dx, rec[j + 1] + dy
            k = team_kind_of_note(mk.get('note'))
            if k:
                rec[6] = k
            mem = []
            for e in t['members']:
                mem.append([e[0] + dx, e[1] + dy] + e[2:7] + [uid])
                uid += 1
            m['parts'][part]['teams'].append({'rec': rec, 'members': mem})
            nnew['team'] += 1
        elif mk['kind'] in ('obj', 'npc') and 'PORTAL' in (mk.get('note') or '').upper():
            # a new dark portal (owner 20-12-2026, «portale» next to an exit): the purple vortex 5528 as a map object (type 4),
            # at the mark's point (the generator puts it at exit +5, -10; the owner places it by eye)
            p = m['parts'][part]
            recs, tail = npc_records(p)
            if not recs and tail == b'\0' * 60:
                tail = b''                                   # the empty block (64 zero bytes) becomes a real table
            recs.append(struct.pack('<3i4h3i', mk['mapX'], mk['mapY'], PORTAL, 4, 0, 1, 0, 0, 0, 0))
            p['npc_block'] = struct.pack('<i', len(recs)) + b''.join(recs) + tail
            nnew['portal'] = nnew.get('portal', 0) + 1
        else:
            raise ValueError('new %s %s not supported' % (mk['kind'], mk['label']))
    log.append('nodes %d, exits %d, arrivals %d, spawn %s, deleted materials / chests / objects %d, new chests %d, new materials %d%s' % (
        len(objs), len(exc.get('changed', [])), len(ch.get('arrivals', [])), bool(sp), dels, nnew['chest'], nnew['mat'],
        (', new teams %d' % nnew['team'] if nnew['team'] else '') + (', objects moved %d' % len(obj_moves) if obj_moves else '') +
        (', new portals %d' % nnew['portal'] if nnew.get('portal') else '')))
    return m


def main(argv=None, run=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('review', nargs='?')
    ap.add_argument('--list', default='')
    ap.add_argument('--stage-dir', required=True)
    ap.add_argument('--poi', required=True)
    ap.add_argument('--base', required=True)
    ap.add_argument('--only', default='')
    ap.add_argument('--skip', default='')
    ap.add_argument('--snap', default='', help='label=x,y;... final positions for marks just off the walkable area (stageId:label=x,y)')
    ap.add_argument('--mat-pool', default='', help='json {stageId: {part: [[materialId, quantity, weight], ...]}} for quests without materials')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--replace-rule-materials', action='store_true',
                    help='new material spots of the review replace the quest\'s rule-placed spots, sharing their totals')
    a = ap.parse_args(argv)
    if a.list:
        lst = json.load(open(a.list, encoding='utf-8'))
        here = os.path.dirname(os.path.abspath(a.list))
        rel = lambda f: f if os.path.isabs(f) else os.path.join(here, f)  # noqa: E731
        run = {}                                      # stageId -> model after the entries so far (a later entry builds on it)
        for e in lst:
            args = [rel(e['review']), '--stage-dir', a.stage_dir, '--poi', a.poi, '--base', a.base]
            if e.get('skip'):
                args += ['--skip', ','.join(str(x) for x in e['skip'])]
            if e.get('snap'):
                args += ['--snap', e['snap']]
            if e.get('matPool'):
                args += ['--mat-pool', rel(e['matPool'])]
            if e.get('replaceRuleMaterials'):
                args.append('--replace-rule-materials')
            if a.dry_run:
                args.append('--dry-run')
            main(args, run)
        return
    rv = json.load(open(a.review, encoding='utf-8'))
    only = {int(x) for x in a.only.split(',') if x}
    skip = {int(x) for x in a.skip.split(',') if x}
    snap = {}
    for s in [x for x in a.snap.split(';') if x]:
        k, v = s.split('=')
        sid, lab = k.split(':')
        snap[(int(sid), lab)] = tuple(int(t) for t in v.split(','))
    poi = json.load(open(a.poi, encoding='utf-8'))
    pools = json.load(open(a.mat_pool, encoding='utf-8')) if a.mat_pool else {}
    os.makedirs(a.base, exist_ok=True)
    done = []
    for item in rv['items']:
        sid = item['stageId']
        # a review of new chests or of deleted objects only has no «changes»
        news = any(mk.get('change') == 'new' or (mk.get('kind') in ('obj', 'npc') and 'DELETE' in (mk.get('note') or '').upper())
                   for mk in item.get('marks', []))
        if (only and sid not in only) or sid in skip or not (item.get('changes') or news):
            continue
        for f in files_of(a.stage_dir, sid):
            if not os.path.exists(os.path.join(a.base, os.path.basename(f))):
                shutil.copy2(f, os.path.join(a.base, os.path.basename(f)))
        raw, stg, parts = load(a.base, sid)
        it = json.loads(json.dumps(item))
        base_m = copy.deepcopy(run[sid]) if run is not None and sid in run else None
        # --snap: final point of a mark (new item) or a moved node, e.g. a chest the tester put just off the walkable area: the
        # client opens a chest only when the player's centre reaches it (bench 12-12, Pt. 1 C4 on the ledge edge)
        for mk in it.get('marks', []):
            if (sid, mk['label']) in snap:
                mk['mapX'], mk['mapY'] = snap[(sid, mk['label'])]
        for n in (it.get('changes') or {}).get('nodes', []):
            if (sid, n['node']) in snap and not n.get('members'):
                n['new']['x'], n['new']['y'] = snap[(sid, n['node'])]
        log = []
        if base_m is not None:
            log.append('on top of an earlier entry')
        m = apply_item(base_m if base_m is not None else model(raw, stg, parts), it, log, pools.get(str(sid)), a.replace_rule_materials)
        if run is not None:
            run[sid] = m
        st, pb = write(m, raw[0])
        if len(pb) != len(parts):
            raise ValueError('part count changed')
        stg2 = mapfile.parse_stg(st)
        parts2 = [mapfile.parse_map(b, k) for k, b in enumerate(pb)]
        bad, _ = mapfile.check_stage(stg2, parts2)
        if bad:
            raise ValueError('%d: %s' % (sid, bad))
        print(sid, item['quest'], '|', '; '.join(log))
        if not a.dry_run:
            open(os.path.join(a.stage_dir, 'mappoi_stg%d.bin' % sid), 'wb').write(st)
            for k, b in enumerate(pb):
                open(os.path.join(a.stage_dir, 'mappoi_stg%d_%02d.bin' % (sid, k)), 'wb').write(b)
            poi[str(sid)] = poi_of(m, poi.get(str(sid)))
        done.append(sid)
    if not a.dry_run and done:
        json.dump(dict(sorted(poi.items(), key=lambda kv: int(kv[0]))), open(a.poi, 'w', encoding='utf-8'), ensure_ascii=False,
                  separators=(',', ':'))
    print('quests', len(done), '(dry run)' if a.dry_run else '')


if __name__ == '__main__':
    main()
