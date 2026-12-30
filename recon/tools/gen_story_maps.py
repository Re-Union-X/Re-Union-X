"""Mappe di tutte le missioni di storia (stage/mappoi_stg<stageId>.bin + _00.bin), in automatico.

    python -I recon/tools/gen_story_maps.py <config.json>

config: {"stages": stage_dec.json di thethiny, "quests": wiki\\quests.json,
         "enemies": server\\master_data\\enemy.json, "cls_dir": cartella con map/<stanza>/<stanza>_cls.bin,
         "template": una parte MAP vera (es. mappoi_stg01040_00.bin), "rooms": story_rooms.json,
         "out": cartella di uscita (stage/), "skip": [stageId...], "report": report.json,
         "world_links": recon/tools/world_links.json (facoltativo: uscite sulle porte vere),
         "worldtour": true (facoltativo: missioni «Tour» 991000 + worldId, "worldtour_report"),
         "rooms_check": rooms_check.json di check_rooms.py / "exclude_rooms": [...] (stanze incomplete,
         trattate come assenti),
         "special": server/game_data/special_maps.json (optional: Special quests, see below),
         "events": server/game_data/event_gen_maps.json (optional: event quests with no original map, see below),
         "special_rooms": recon/tools/special_rooms.json (optional: room name -> folder for the Special quests only),
         "extra_cls_dir": folder map/<stanza>/<stanza>_cls.bin of those rooms when they are not in cls_dir (optional:
         not listed in the stable room choice, so the other quests keep their room)}
"stages" and "quests" may be left out for a run with only "special" / "events" (or zoo/tour) maps.

Special quests (cfg['special'], written by server/make-special.js): a JSON list
[{stageId, world (worldId), name, room, target, targetId, level, enemies: [[{name, enemyId, n, reward}] per group],
treasures: [], rooms: 1}]. One MAP part per stage with the same placement rules as the one-room story quests
(groups along the distance from the start, target alone in the arena at the farthest point), output
mappoi_stg<stageId>.bin + _00.bin and the POI. enemyId (when given) is used as is (the objectives count that id),
reward goes into the enemy record (drop rows of make-special.js, 1 when the quest has none), targetReward into the target's record,
level into every enemy record of the stage and into STG [11] (the quest level of the card, as in the story stages).
An entry with "areas" (I-505, server/special_layouts.json) is built as the event quests with several rooms (build_event_areas).
Event quests with no original map (cfg['events'], written by server/make-events.js as server/game_data/event_gen_maps.json,
Events Part 5 Task 3, label wikiRoom): the same list shape and the same rules as "special" (one part, groups along the distance,
target at the farthest point, level in STG [11] and every enemy record). Extra keys: "roomCodes" (the khuxwiki room codes of the
room: the first one with a collision file is the room, else the room name as a Special entry) and "censusId" (not used here);
optional "layout" (start, normal-group centres, target-team points, arena: read on an original map of the same room or on the
original footage; apply_layout checks room and reachability) and "targetWith" (members fighting in the target's own team);
"areas" (two or more: a quest whose khuxwiki map has several areas, one MAP part per area, build_event_areas).
Their report entries carry "event": true (make-events.js serves a generated-map quest only once its stageId is in that report).
Training map (an entry with "training": true, the stage of the Special Catalog banner, spec 7 of
docs/superpowers/specs/2026-10-30-special-tab-design.md): extra keys "dummy" (group [{name, enemyId, n, reward}]) and
"chests" (reward row of each chest). Two paths from the start (build_training): the start is the middle of the longest
walk of the room (geodesic diameter), so the two halves go in opposite directions; path A (the longer half) ends at
the target arena with the normal groups along it, path B holds the dummy group TRAIN_DUMMY_STEPS grid steps of walk
from the start (visible from it, where the half is long enough) with the chests before it in one row (same y,
TRAIN_CHEST_GAP apart; fallback: spaced on the walk).

Per ogni missione (stageBinId 1..N di thethiny = numero della missione):
- stanza: rooms[nome] se noto, altrimenti una stanza dello stesso mondo (prefisso del
  mondo, preferendo le _00_00) scelta in modo stabile dal nome: le stanze vere della
  storia arrivavano dal CDN, nelle risorse ce ne sono 86;
- nemici e tesori dalla wiki (quests.json: «enemies», «treasures», «target»), nomi ->
  enemyId della tabella enemy (bersaglio: famiglia 1xxxx come nelle mappe vere, altri
  8xxxx);
- posizioni: punti percorribili della bitmap delle collisioni (CLS: 1 bit per pixel, 0 =
  libero) collegati alla partenza (visita sulla griglia di 40 px); partenza = punto libero
  piu' a sinistra, aree distribuite lungo la distanza dalla partenza, l'arena del
  bersaglio (area 0 della parte modello, con il poligono) nel punto piu' lontano;
- intestazione STG (formato delle 1010-1040 vere): [1] 16, [2] parti, [3,4] partenza,
  [5] 2, [6] bersaglio, [7] 1, [8] aree, [9] nemici, [11] 1, [14] forzieri, [15] oggetti.
Una sola parte per missione, salvo "multiroom": true nella config: allora le missioni con
piu' stanze nella wiki (quests.json «rooms») hanno una parte MAP per stanza (_00, _01, ...),
collegate da uscite (blocco a 0x34 di ogni parte, vedi stage_gen/exits/NOTE.md):
- stanza k: uscita «avanti» nel punto piu' lontano dalla partenza -> arrivo nella stanza k+1
  ~240 unita' dentro dalla sua uscita «indietro» (messa nel punto di partenza della stanza);
- gruppi di nemici nella stanza indicata dalla wiki, bersaglio sempre nell'ultima stanza;
  niente nemici/forzieri entro 240 unita' da un'uscita;
- uid globali in ordine di file (area u, nemici u+1..u+n, poi i forzieri della parte);
- STG [2] = parti (partenza parte 0), [12] = parte del bersaglio, totali sommati.
Le missioni a una stanza escono identiche byte per byte alla versione senza multiroom.
Raggiungibilita': i punti della griglia sono collegati solo se stanno nella stessa componente di
pixel percorribili (spazio libero > "reach_radius", default 16; aggancio entro "reach_tol", default
48), cosi' tutto cio' che si piazza e' raggiungibile dalla partenza / dagli arrivi; controllo con
stage_gen/reach/validate_maps.py. Richiede numpy e scipy.
Sacca d'ingresso: se il pezzo di griglia piu' grande arriva a piedi a meno di "pocket_ratio" (default
0.4) della portata della componente di pixel piu' grande (corridoi larghi 33-80 unita' spezzano la
griglia), si usano tutti i punti della componente con distanze geodetiche (vedi walk_grid).
"""
import collections
import hashlib
import json
import math
import os
import re
import struct
import sys

cfg = json.load(open(sys.argv[1], encoding='utf-8-sig'))
stages = json.load(open(cfg['stages'], encoding='utf-8')) if cfg.get('stages') else []
quests = json.load(open(cfg['quests'], encoding='utf-8')) if cfg.get('quests') else []
quests = quests if isinstance(quests, list) else list(quests.values())
enemies = json.load(open(cfg['enemies'], encoding='utf-8'))
# event quest rows (server/make-event-enemies.js, Task 2b) never answer a name lookup («Werewolf» target stays 1612011505)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import event_enemy_ids  # noqa: E402
from special_room import named_room  # noqa: E402
from stage_writer import map_part, materials_block  # noqa: E402
enemies = event_enemy_ids.without_event_rows(enemies)
rooms = json.load(open(cfg['rooms'], encoding='utf-8-sig'))
tmpl = open(cfg['template'], 'rb').read()
out = cfg['out']
skip = set(cfg.get('skip', []))
os.makedirs(out, exist_ok=True)

WORLD = {1: 'DB', 2: 'DW', 3: 'WL', 4: 'AG', 5: 'OC', 6: 'BC', 7: 'CD', 8: 'ED'}
folders = sorted(d for d in os.listdir(os.path.join(cfg['cls_dir'], 'map')))
# Stanze incomplete (check_rooms.py: tessere di un livello assenti dalle risorse -> crash del client
# entrando nella stanza): trattate come assenti (I-036), cioe' sostituite da una stanza dello stesso
# mondo. Restano in `folders` per non cambiare la scelta stabile delle altre missioni: si salta
# solo la stanza esclusa (candidata successiva).
EXCL = set(cfg.get('exclude_rooms', []))
if cfg.get('rooms_check'):
    EXCL |= set(json.load(open(cfg['rooms_check'], encoding='utf-8'))['incomplete'])
rooms = {k: v for k, v in rooms.items() if v not in EXCL}
quest_by_num = {}
for q in quests:
    if q.get('number') and str(q['number']).isdigit():
        quest_by_num.setdefault(int(q['number']), q)

# nomi dei nemici -> id (bersaglio 1xxxx, gli altri 8xxxx, altrimenti il primo)
by_name = collections.defaultdict(list)
for e in enemies:
    by_name[e['name'].lower()].append(e['enemyId'])


def enemy_id(name, target=False):
    ids = by_name.get(name.lower().strip())
    if not ids:
        # boss senza riga nella tabella enemy: un nemico grande al suo posto (Armored Knight)
        return (10017 if target else 80017) if cfg.get('substitute_unknown', True) else None
    pref = [i for i in ids if (10000 <= i < 20000 if target else 80000 <= i < 90000)]
    return (pref or sorted(ids))[0]


def parse_enemies(q):
    """quests.json: {"room": primo nome, "note": "N}} {{e|Nome|n}} ...|Stanza|note"}."""
    groups = []
    for ent in q.get('enemies', []):
        parts = ent.get('note', '').split('|')
        first = re.match(r'\s*(\d+)', parts[0] or '1')
        members = [(ent['room'], int(first.group(1)) if first else 1)]
        for m in re.finditer(r'\{\{e\|([^|}]+)\|(\d+)', ent.get('note', '')):
            members.append((m.group(1), int(m.group(2))))
        is_target = any('target' in p.lower() for p in parts[1:])
        room = ''
        for p in parts:
            if p and not p.strip().endswith('}}') and not re.match(r'^\s*\d', p) and '{{' not in p:
                room = p.strip()
                break
        groups.append({'members': members, 'target': is_target, 'room': room})
    return groups


def cls_path(folder):
    p = os.path.join(cfg['cls_dir'], 'map', folder, folder + '_cls.bin')
    return p if os.path.exists(p) or not cfg.get('extra_cls_dir') else os.path.join(cfg['extra_cls_dir'], 'map', folder, folder + '_cls.bin')


def room_folder(name, world):
    if name in rooms:
        return rooms[name]
    return hash_folder(name, world)


def hash_folder(name, world):
    """a room of the world chosen by the name's hash (stable): the rooms of no known name"""
    pre = WORLD.get(world, 'DB')
    cand = [f for f in folders if f.startswith(pre + '_')] or [f for f in folders if f.startswith('DB_')]
    base = [f for f in cand if f.endswith('_00_00')] or cand
    h = int(hashlib.md5(name.encode()).hexdigest(), 16)
    return next((base[(h + i) % len(base)] for i in range(len(base)) if base[(h + i) % len(base)] not in EXCL),
                base[h % len(base)])


GRID, MARGIN = 40, 40
HUB_GAP = 400  # least distance between the doors of a branch area (build_event_areas)
# Raggiungibilita' a livello di pixel (come validate_maps.py di stage_gen/reach): la bitmap CLS ha
# 1 bit per unita'; componenti 4-connesse dei pixel con spazio libero > REACH_R (gli originali
# 1010-1040 passano fino a 20), ogni punto della griglia agganciato al pixel piu' vicino entro
# REACH_TOL. Due punti della griglia sono vicini solo se stanno nella stessa componente: la visita
# sulla griglia di 40 px non puo' piu' «saltare» un muro sottile (tronco, staccionata) fra due
# campioni, e tutto quello che si piazza (partenza, uscite, arrivi, nemici, forzieri, bersaglio)
# sta nella componente della partenza. Dove la griglia non scavalcava muri il risultato e' identico.
REACH_R = float(cfg.get('reach_radius', 16))
REACH_TOL = int(cfg.get('reach_tol', 48))
_cls_cache = {}
# Internal jumps of a room (I-371, 02-12-2026): map/<room>/<room>_jmp.bin = «JMP», n, 0, 0, then n records {cell, k, k x (x1, y1,
# x2, y2, h)} of int32. `cell` is the CHP cell (row * cols + col, cells of W / cols units, _chp.bin header «CHP», cols, rows) the
# player LANDS in, (x1, y1) the take-off point, (x2, y2) / h the arc (apex, height): the landing is not (x2, y2) (WL_0002_00_00:
# 22 of 52 arcs end > 100 units from any walkable pixel, while every landing cell holds one). Rooms made of islands (WL_0002_00_00
# «Morning Dew Grove: Upper Level»: 12 pixel components, the original maps 66580 / 715030 / 740144 spread over all of them) are
# one walkable area only through these jumps. With JUMPS on, the pixel components joined by a jump share one label (reachable),
# the geodesic distances cross the jumps, and walk_grid uses every island reached from the walk start instead of the biggest
# island alone (all placements of a generated map were bunched on the top-right island of WL_0002_00_00). Default: on for a
# run with "events" (the generated event maps), off otherwise (story / Special / raid maps byte for byte as before); cfg "jumps".
JUMPS = bool(cfg.get('jumps', bool(cfg.get('events'))))


def room_jumps(folder):
    """[((x1, y1) take-off, (cx, cy) landing cell centre, cell size)] of the room's _jmp.bin (none: [])"""
    p = cls_path(folder)[:-len('_cls.bin')]
    if not JUMPS or not os.path.exists(p + '_jmp.bin'):
        return []
    b = open(p + '_jmp.bin', 'rb').read()
    W = struct.unpack_from('<i', open(p + '_cls.bin', 'rb').read(8), 4)[0]
    cols = struct.unpack_from('<i', open(p + '_chp.bin', 'rb').read(8), 4)[0] if os.path.exists(p + '_chp.bin') else W // 60
    cs = W // cols
    out, o = [], 16
    for _ in range(struct.unpack_from('<i', b, 4)[0]):
        cell, k = struct.unpack_from('<2i', b, o)
        o += 8
        r, c = divmod(cell, cols)
        for _ in range(k):
            x1, y1 = struct.unpack_from('<2i', b, o)
            o += 20
            out.append(((x1, y1), (c * cs + cs // 2, r * cs + cs // 2), cs))
    return out


def proven_links(raw, nlab, proven, walk=None):
    """two-way pixel pairs ((y, x), (y, x)) joining the components of raw that the original maps use (user 08-12-2026: the original
    teams, chests, starts, doors and arrivals of the room; PROVEN_MIN or more of them on a component) to the biggest component and to
    each other, each through the closest pixel pair (a Prim tree on the components' border pixels): our collision reading misses the
    stairs / drops between them, the client does not (DB_0002_00_00: 46 of the 69 original teams on our islands).
    walk (18-12-2026, orig_room_points «walk»: [[entries, content], ...] per original map part): with it a component proven by its
    points also needs one original map that WALKED there: content of a map entered on another component, or the entry component of a
    map whose content lies elsewhere (a filter: it never adds a component; only in rooms with WALK_MIN_PARTS original map parts or more:
    16 rooms lose an island with it, 10 of them have 1-3 original maps only and keep the point rule). Points alone do not prove it: DB_0008_00_00's upper bridge holds 89 original teams, but every map that uses it starts
    or arrives on it by its own doors, so our generated maps (which enter by the garden) placed teams the player cannot reach."""
    import numpy as np
    from scipy import ndimage
    from scipy.spatial import cKDTree
    H, W = raw.shape
    w = collections.Counter()

    def comp_of(x, y):
        x0, y0 = max(0, x - PROVEN_SNAP), max(0, y - PROVEN_SNAP)
        win = raw[y0:min(H, y + PROVEN_SNAP + 1), x0:min(W, x + PROVEN_SNAP + 1)]
        ys, xs = np.nonzero(win)
        if len(xs):
            d2 = (xs + x0 - x) ** 2 + (ys + y0 - y) ** 2
            k = int(np.argmin(d2))
            if d2[k] <= PROVEN_SNAP ** 2:
                return int(win[ys[k], xs[k]])
        return 0
    for x, y in proven:
        c = comp_of(x, y)
        if c:
            w[c] += 1
    if walk is not None and len(walk) >= WALK_MIN_PARTS:
        walked = set()
        for ent, con in walk:
            ec = {comp_of(x, y) for x, y in ent} - {0}
            far = {c for c in (comp_of(x, y) for x, y in con) if c and c not in ec}
            if far:
                walked |= far | ec
        w = collections.Counter({c: n for c, n in w.items() if c in walked})
    sizes = np.bincount(raw.ravel(), minlength=nlab + 1)
    sizes[0] = 0
    big = int(np.argmax(sizes))
    comps = sorted({big} | {c for c, n in w.items() if n >= PROVEN_MIN})
    if len(comps) < 2:
        return []
    edge = raw != ndimage.grey_erosion(raw, size=3)
    border = {}
    for c in comps:
        ys, xs = np.nonzero(edge & (raw == c))
        if not len(xs):
            ys, xs = np.nonzero(raw == c)
        st = max(1, len(xs) // 4000)
        border[c] = np.stack([ys[::st], xs[::st]], 1)
    trees = {c: cKDTree(border[c]) for c in comps}
    inside, out = {big}, []
    while len(inside) < len(comps):
        best = None
        for c in comps:
            if c in inside:
                continue
            for t in inside:
                dist, j = trees[t].query(border[c])
                i = int(np.argmin(dist))
                if best is None or dist[i] < best[0]:
                    best = (float(dist[i]), c, tuple(int(v) for v in border[c][i]), tuple(int(v) for v in border[t][int(j[i])]))
        _, c, a, z = best
        inside.add(c)
        out += [(a, z), (z, a)]
    return out


WALK_MIN_PARTS = 5  # original map parts in the room needed before the «walk» filter applies (fewer: too little evidence, points only)
PROVEN_MIN = 2     # original points (teams, chests, starts, doors, arrivals) that prove a component of our reading reachable
PROVEN_SNAP = 60


def room_proven(folder):
    """(x, y) points the original maps use in the room (cfg orig_points: teams, chests, starts, doors, arrivals into it), with
    JUMPS on (the generated event maps) only; [] otherwise"""
    if not JUMPS or not ORIG:
        return []
    r = ORIG.get('rooms', {}).get(folder, {})
    pts = [(p[0], p[1]) for key in ('teams', 'chests', 'starts') for p in r.get(key, [])]
    pts += [(e[1], e[2]) for e in r.get('exits', [])]
    pts += [(e[4], e[5]) for r2 in ORIG.get('rooms', {}).values() for e in r2.get('exits', []) if e[0] == folder]
    return pts


def room_walk(folder):
    """orig_room_points «walk» of the room (proven_links), None for an index without it (the old point rule)"""
    if not JUMPS or not ORIG:
        return None
    r = ORIG.get('rooms', {}).get(folder, {})
    return r.get('walk') if 'walk' in r else None


TARGET_ORIG_MIN = 2      # uses of an original team point that make it a target spot (I-411)
TARGET_ORIG_SHARE = 0.5  # the spot stays in the far half of the walk (walking distance >= share x the farthest point's)
TARGET_ORIG_SNAP = 60    # an original team point counts when a pool point stands within this distance


def orig_target(folder, pool, far):
    """target spot of a generated event map (I-411, tester 08-12-2026: EV-0097 Larxene XIII, Behemoth at the far right corner of
    the Corridor of Darkness, at the screen border): the farthest walk point is usually a room edge or corner, where the original
    maps seldom put a team. The most used original team point of the room (cfg orig_points, >= TARGET_ORIG_MIN uses) in the far
    half of the walk (ties: the farther one), snapped to its nearest pool point; far when the room has none (as before)"""
    if not ORIG or not pool:
        return far
    teams = [p for p in ORIG.get('rooms', {}).get(folder, {}).get('teams', []) if p[2] >= TARGET_ORIG_MIN]
    if not teams:
        return far
    from scipy.spatial import cKDTree
    keys = sorted(pool)
    d, j = cKDTree(keys).query([(p[0], p[1]) for p in teams])
    least = TARGET_ORIG_SHARE * pool[far]
    best = None
    for p, dk, jk in zip(teams, d, j):
        q = keys[int(jk)]
        if dk > TARGET_ORIG_SNAP or pool[q] < least:
            continue
        rank = (p[2], pool[q], -q[1], q)
        if best is None or rank > best[0]:
            best = (rank, q)
    return best[1] if best else far


def pixel_comp(cls, W, H, stride, jumps=(), proven=(), walk=None):
    """Funzione (x, y) -> etichetta della componente percorribile piu' vicina entro REACH_TOL (0 = nessuna).
    jumps (room_jumps): the components joined by a jump get one label (comp.raw keeps the labels of the pixels alone,
    comp.jumps the (take-off, landing) pixel pairs (y, x) for geodesic); none -> as before. proven ((x, y) points of the original
    maps of the room, room_proven): the components they stand on are joined like a jump both ways (proven_links)."""
    import numpy as np
    from scipy import ndimage
    bits = np.unpackbits(np.frombuffer(cls, np.uint8, stride * H, 16).reshape(H, stride), axis=1)[:, :W]
    free = bits == 0
    if REACH_R > 0:
        free = ndimage.distance_transform_edt(free) > REACH_R
    lab, nlab = ndimage.label(free)
    raw, pairs = lab, []
    links = proven_links(raw, nlab, proven, walk) if proven else []
    if jumps or links:
        def nearest(x, y, t):
            x0, y0 = max(0, x - t), max(0, y - t)
            win = raw[y0:min(H, y + t + 1), x0:min(W, x + t + 1)]
            ys, xs = np.nonzero(win)
            if not len(xs):
                return None
            d2 = (xs + x0 - x) ** 2 + (ys + y0 - y) ** 2
            k = int(np.argmin(d2))
            return (int(ys[k] + y0), int(xs[k] + x0)) if d2[k] <= t * t else None
        for (x1, y1), (cx, cy), cs in jumps:
            a, z = nearest(x1, y1, REACH_TOL), nearest(cx, cy, cs)
            if a and z and raw[a] != raw[z]:
                pairs.append((a, z))
        pairs += links
        if pairs:
            # jumps are one-way (a drop from a ledge): one label for the components that reach each other both ways (strongly
            # connected, so nothing is placed where the player cannot come back from), named by their smallest raw label
            from scipy import sparse
            from scipy.sparse import csgraph
            ia = [int(raw[a]) for a, _ in pairs]
            iz = [int(raw[z]) for _, z in pairs]
            scc = csgraph.connected_components(sparse.coo_matrix((np.ones(len(pairs)), (ia, iz)), shape=(nlab + 1, nlab + 1)),
                                               directed=True, connection='strong')[1]
            first = {}
            for i in range(nlab + 1):
                first.setdefault(int(scc[i]), i)
            lab = np.array([first[int(scc[i])] for i in range(nlab + 1)], raw.dtype)[raw]
            pairs = [(a, z) for a, z in pairs if lab[a] == lab[z]]
    T = REACH_TOL

    def comp(x, y):
        x0, x1, y0, y1 = max(0, x - T), min(W, x + T + 1), max(0, y - T), min(H, y + T + 1)
        if x0 >= x1 or y0 >= y1:
            return 0
        win = lab[y0:y1, x0:x1]
        ys, xs = np.nonzero(win)
        if not len(xs):
            return 0
        d2 = (xs + x0 - x) ** 2 + (ys + y0 - y) ** 2
        k = int(np.argmin(d2))
        return int(win[ys[k], xs[k]]) if d2[k] <= T * T else 0

    def snap(x, y):
        """(y, x) del pixel con componente piu' vicino entro REACH_TOL (come comp)."""
        x0, y0 = max(0, x - T), max(0, y - T)
        win = lab[y0:min(H, y + T + 1), x0:min(W, x + T + 1)]
        ys, xs = np.nonzero(win)
        k = int(np.argmin((xs + x0 - x) ** 2 + (ys + y0 - y) ** 2))
        return int(ys[k] + y0), int(xs[k] + x0)
    comp.lab, comp.snap, comp.jumps = lab, snap, pairs
    if pairs:
        def comp_raw(x, y):
            y_, x_ = snap(x, y) if comp(x, y) else (None, None)
            return int(raw[y_, x_]) if y_ is not None else 0
        comp.raw, comp.rawlab = comp_raw, raw
    else:
        comp.raw, comp.rawlab = comp, lab
    return comp


def usable_room(folder):
    """a room code an event entry can be built in: a collision file with a walkable area (23-11: the generated room DB_0023_00_00
    has a collision file with none, the build stopped on EV-0139 +60); otherwise the next code of the list is tried"""
    if folder in EXCL or not os.path.exists(cls_path(folder)):
        return False
    try:
        walk_grid(folder)
        return True
    except ValueError:
        return False


def walk_grid(folder):
    if folder in _cls_cache:
        return _cls_cache[folder]
    cls = open(cls_path(folder), 'rb').read()
    W, H, stride = struct.unpack_from('<3i', cls, 4)

    def free(x, y):
        return 0 <= x < W and 0 <= y < H and not (cls[16 + y * stride + x // 8] >> (7 - x % 8)) & 1

    ok = set()
    for y in range(MARGIN, H - MARGIN, GRID):
        for x in range(MARGIN, W - MARGIN, GRID):
            if all(free(x + dx, y + dy) for dx in (-MARGIN, 0, MARGIN) for dy in (-MARGIN, 0, MARGIN)):
                ok.add((x, y))
    # componente dei pixel di ogni punto; senza componente (troppo stretto) il punto si scarta
    pc = pixel_comp(cls, W, H, stride, room_jumps(folder), room_proven(folder), room_walk(folder))
    _pc_all[folder] = pc
    lab = {p: pc(*p) for p in ok}
    ok = {p for p in ok if lab[p]}
    # grid neighbours: the same island (the jumps join islands only through geodesic); no jumps -> raw is lab, as before
    rlab = {p: pc.raw(*p) for p in ok} if pc.jumps else lab
    # componente piu' grande, distanze dalla partenza (punto libero piu' a sinistra)
    seen, comps = set(), []
    for p in sorted(ok):
        if p in seen:
            continue
        comp, q = [], collections.deque([p])
        seen.add(p)
        while q:
            c = q.popleft()
            comp.append(c)
            for d in ((GRID, 0), (-GRID, 0), (0, GRID), (0, -GRID)):
                n = (c[0] + d[0], c[1] + d[1])
                if n in ok and n not in seen and rlab[n] == rlab[c]:
                    seen.add(n)
                    q.append(n)
        comps.append(comp)
    comp = set(max(comps, key=len))
    start = min(comp, key=lambda p: (p[0], p[1]))
    dist, q = {start: 0}, collections.deque([start])
    while q:
        c = q.popleft()
        for d in ((GRID, 0), (-GRID, 0), (0, GRID), (0, -GRID)):
            n = (c[0] + d[0], c[1] + d[1])
            if n in comp and n not in dist:
                dist[n] = dist[c] + 1
                q.append(n)
    _old_size[folder] = (len(dist), max(dist.values()))
    # Sacca d'ingresso (11 ottobre 2026): la griglia vuole 80x80 liberi intorno a ogni punto, quindi
    # un corridoio largo 33-80 unita' (percorribile per la componente di pixel, e per validate_maps)
    # la spezza in pezzi staccati, e il pezzo piu' grande puo' essere una sacca vicino all'ingresso
    # (AG_0002_00_00: 35 punti su 78 della stessa area, bersaglio a 179 unita' dall'arrivo). Se la
    # componente di pixel con piu' punti della griglia arriva a piedi molto piu' lontano del pezzo
    # scelto (portata geodetica del pezzo < POCKET volte quella della componente), si usano tutti i
    # punti della componente con le distanze geodetiche sui pixel (in passi di griglia, decimali).
    # Altrimenti tutto resta come prima, byte per byte.
    by_lab = collections.Counter(lab[p] for p in ok)
    big = max(sorted(by_lab), key=by_lab.get)
    info = {'old': len(comp), 'label': by_lab[big]}
    if by_lab[big] > len(comp):
        allp = {p for p in ok if lab[p] == big}
        nstart = min(allp, key=lambda p: (p[0], p[1]))
        ndist = geodesic(pc, allp, nstart)
        same = {p for p in ok if lab[p] == lab[start]}
        reach_old = max(v for p, v in geodesic(pc, same, start).items() if p in comp)
        info.update(reach_old=reach_old, reach_new=max(ndist.values()))
        # islands joined by jumps (I-371): every island reached from the start, whatever its reach
        isl = len({rlab[p] for p in allp}) > 1 if pc.jumps else False
        if isl:
            info['jumps'] = True
            # the walk starts on the biggest island (its leftmost point), not on a ledge of a few points
            by_isl = collections.Counter(rlab[p] for p in allp)
            big_isl = max(sorted(by_isl), key=by_isl.get)
            nstart = min((p for p in allp if rlab[p] == big_isl), key=lambda p: (p[0], p[1]))
            ndist = geodesic(pc, allp, nstart)
        if reach_old < POCKET * info['reach_new'] or isl:
            start, dist = nstart, ndist
            info['fixed'] = True
            _geo_pc[folder] = pc
    _walk_info[folder] = info
    _cls_cache[folder] = (start, dist)
    return start, dist


_old_size, _walk_info, _geo_pc, _pc_all = {}, {}, {}, {}
POCKET = float(cfg.get('pocket_ratio', 0.4))


GEO_F = 4    # lato in unita' delle celle per le distanze geodetiche


def geodesic(pc, pts, src):
    """Distanza a piedi (in passi di griglia, decimali) da src a ogni punto di pts, dentro la componente
    di pixel di src (celle di GEO_F unita', 8-connesse)."""
    import numpy as np
    from scipy import sparse
    from scipy.sparse import csgraph
    lab, L = pc.lab, pc(*src)
    H, W = lab.shape
    F = GEO_F
    Hc, Wc = -(-H // F), -(-W // F)
    m = np.zeros((Hc * F, Wc * F), bool)
    m[:H, :W] = lab == L
    cell = m.reshape(Hc, F, Wc, F).any(axis=(1, 3))
    idx = -np.ones(cell.shape, np.int64)
    idx[cell] = np.arange(int(cell.sum()))
    rows, cols, ws = [], [], []
    isl = None
    if pc.jumps:
        # islands joined by jumps (I-371): cells step only within one island (the raw label of the cell), jump edges between
        r = np.zeros((Hc * F, Wc * F), pc.rawlab.dtype)
        r[:H, :W] = np.where(lab == L, pc.rawlab, 0)
        isl = r.reshape(Hc, F, Wc, F).max(axis=(1, 3))
    for dy, dx, w in ((0, 1, 1.0), (1, 0, 1.0), (1, 1, 2 ** 0.5), (1, -1, 2 ** 0.5)):
        a = idx[max(0, -dy):Hc - max(0, dy), max(0, -dx):Wc - max(0, dx)]
        b = idx[dy:dy + a.shape[0], max(0, dx):max(0, dx) + a.shape[1]]
        k = (a >= 0) & (b >= 0)
        if isl is not None:
            ia = isl[max(0, -dy):Hc - max(0, dy), max(0, -dx):Wc - max(0, dx)]
            k &= ia == isl[dy:dy + a.shape[0], max(0, dx):max(0, dx) + a.shape[1]]
        rows.append(a[k])
        cols.append(b[k])
        ws.append(np.full(int(k.sum()), w))
    for (ay, ax), (zy, zx) in pc.jumps:
        i, j = idx[ay // F, ax // F], idx[zy // F, zx // F]
        if i >= 0 and j >= 0:
            rows.append(np.array([i]))
            cols.append(np.array([j]))
            ws.append(np.array([max(1.0, math.hypot(ay - zy, ax - zx) / F)]))
    n = int(cell.sum())
    g = sparse.coo_matrix((np.concatenate(ws), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n)).tocsr()
    sy, sx = pc.snap(*src)
    d = csgraph.dijkstra(g, directed=False, indices=int(idx[sy // F, sx // F]))
    out = {}
    for p in pts:
        y, x = pc.snap(*p)
        v = d[idx[y // F, x // F]]
        if np.isfinite(v):
            out[p] = round(float(v) * F / GRID, 3)
    out[src] = 0
    return out


u32 = lambda b, o: struct.unpack_from('<i', b, o)[0]  # noqa: E731
TX = u32(tmpl, 0x24)
TA, TB, TC = (u32(tmpl, 0x28 + 4 * i) + 0x34 for i in range(3))
tna = u32(tmpl, TX + 0x34)
ta0 = TX + 0x3c
T_AREAS = [bytes(tmpl[ta0 + k * 0x44:ta0 + (k + 1) * 0x44]) for k in range(tna)]
ARENA, NORMAL = T_AREAS[0], T_AREAS[1]


def member_reward(m):
    """reward row of a member (name, n[, reward, enemyId]): 1 for the wiki story members, the Special drop row otherwise;
    row 0 does not exist (the client crashes after /stage/start), so it stops the run"""
    rw = m[2] if len(m) > 2 else 1
    assert rw > 0, 'enemy %s: reward row %r (must be > 0)' % (m[0], rw)
    return rw


# Material spots of the «Collect all materials» event quests (plan 2026-11-23-chance-spawns-materials): the khuxwiki infobox
# numbers are the result totals in units (04/11/2017 footage: BB 4 / Teardrops 2 / WFN 5 = 2 + 1 + 3 pickup banners), so each
# material gets ceil(n / 2) spots with the units split evenly, larger first (5 -> 2, 2, 1). Rebuilt, not the original positions.
def split_units(n):
    n = int(n)
    if n <= 0:
        return []
    k = -(-n // 2)
    return [n // k + 1] * (n % k) + [n // k] * (k - n % k)


def material_spots(mats, cands):
    """mats [{materialId, n}], cands: free walk points ordered by walking distance -> [(x, y, materialId, quantity)], spread
    evenly along the walk (one spot per point)"""
    items = [(int(m['materialId']), q) for m in mats or [] for q in split_units(m.get('n', 0))]
    if not items or not cands:
        return []
    return [cands[min(len(cands) - 1, int(len(cands) * (k + 0.5) / len(items)))] + (mid, q) for k, (mid, q) in enumerate(items)]


def build_part(folder, start, dist, groups, nchests, level=1, layout=None, zero_arena=False, chance=(), materials=(), extra=None, keep=None,
               prefer=None):
    """chance: indexes of the normal groups that are chance squads, materials: [{materialId, n}] (event entries, plan
    2026-11-23-chance-spawns-materials); extra (dict) receives random (their squad uids), target (the target squad uid) and
    mats (the material spots). layout (optional, an event entry's «layout», see apply_layout): fixed centres of the normal groups ("groups", in order;
    a null keeps the rule), fixed member positions of the target team ("target": target first, then its escorts) and the
    arena polygon ("arena"); without it every position follows the rules below, byte for byte as before. prefer (place_pool, generated
    event maps of a narrow room): dist is the wider pool, the group centres come from its original team points, the members stand
    MEMBER_GAP apart, the chests on the original chest points (chest_spots); None: as before"""
    layout = layout or {}
    if keep:
        # keep [(point, radius)] (generated event maps, 04-12-2026): no placement within radius of the start; a pool of fewer than 12
        # points is accepted down to 3 (members share them), then the radius shrinks to 160 / 110 (layout points unchanged)
        pool = {}
        for f_, least in ((None, 12), (None, 3), (160, 3), (110, 1)):
            pool = {p: v for p, v in dist.items() if all(math.hypot(p[0] - q[0], p[1] - q[1]) >= (min(r, f_) if f_ else r) for q, r in keep)}
            if len(pool) >= least:
                break
        dist = pool or dist
    far = max(dist, key=lambda p: (dist[p], -p[1]))
    if keep and any(g['target'] for g in groups) and not layout.get('target'):
        far = orig_target(folder, dist, far)     # generated event maps: the target on an original team point (I-411)
    maxd = dist[far] or 1
    by_d = sorted(dist, key=lambda p: dist[p])
    areas, ens, uid = [], [], 2
    normal = [g for g in groups if not g['target']]
    target = [g for g in groups if g['target']] or [None]
    order = [(g, False) for g in normal] + [(target[0], True)]
    lay_g, lay_t = list(layout.get('groups') or []), [tuple(p) for p in layout.get('target') or []]
    # generated event maps (keep given, 06-12-2026): team centres TEAM_GAP apart (group_centre); other maps as before
    centres = [tuple(lay_t[0]) if lay_t else far] + [tuple(p) for p in lay_g if p]
    for i, (g, is_t) in enumerate(order):
        if is_t and lay_t:
            cx, cy = lay_t[0]
        elif is_t:
            cx, cy = far
        elif i < len(lay_g) and lay_g[i]:
            cx, cy = lay_g[i]
        elif prefer or keep:
            want = maxd * (i + 1) / (len(order) + 0.5)
            left = sum(1 for i2, (_, t2) in enumerate(order) if i2 >= i and not t2 and not (i2 < len(lay_g) and lay_g[i2]))
            cx, cy = group_centre(by_d, dist, want, prefer, centres, left)
            centres.append((cx, cy))
        else:
            want = maxd * (i + 1) / (len(order) + 0.5)
            cx, cy = min(by_d, key=lambda p: abs(dist[p] - want))
        near = sorted(dist, key=lambda p: (p[0] - cx) ** 2 + (p[1] - cy) ** 2)
        members = []
        # members: (name, n) from the wiki; the Special maps add (name, n, reward, enemyId)
        for m in (g['members'] if g else []):
            name, n = m[0], m[1]
            eid = (m[3] if len(m) > 3 and m[3] else None) or enemy_id(name, is_t and not members)
            if eid:
                members += [(eid, member_reward(m))] * n
        if not members:
            continue
        rec = bytearray(ARENA if is_t else NORMAL)
        struct.pack_into('<2i', rec, 0, len(ens), len(members))
        # uid dell'area, unico come nelle mappe vere (il modello aveva 7 per tutte, uguale a un nemico)
        struct.pack_into('<i', rec, 0x14, uid)
        if extra is not None:
            if is_t:
                extra['target'] = uid
            elif i in chance:
                extra.setdefault('random', []).append(uid)
        uid += 1
        if is_t and layout.get('arena'):
            struct.pack_into('<8i', rec, 0x24, *[v for p in layout['arena'] for v in p])
        elif is_t and zero_arena:
            # event maps: no arena polygon (all zeros), as most originals (JP 69720 / 720430 / 706830): the target battle starts
            # on contact; with a small box it started only inside the box, and a target walking towards the player left it
            struct.pack_into('<8i', rec, 0x24, *[0] * 8)
        elif is_t and lay_t:
            # no arena in the layout: a 120 x 80 arena around the target (its escorts may stand apart, as in the footage)
            x0, x1, y0, y1 = lay_t[0][0] - 60, lay_t[0][0] + 60, lay_t[0][1] - 40, lay_t[0][1] + 40
            struct.pack_into('<8i', rec, 0x24, x1, y0, x1, y1, x0, y1, x0, y0)
        elif is_t:
            box = [p for p in near[:40] if abs(p[1] - cy) <= 60 and abs(p[0] - cx) <= 300]
            xs = [p[0] for p in box] or [cx]
            ys = [p[1] for p in box] or [cy]
            x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
            if x1 - x0 < 80:
                x0, x1 = cx - 40, cx + 40
            if y1 - y0 < 40:
                y0, y1 = cy - 20, cy + 20
            struct.pack_into('<8i', rec, 0x24, x1, y0, x1, y1, x0, y1, x0, y0)
        mpts = member_points(near, len(members), prefer)
        # I-423 (user review 11-12-2026): layout «members» {group index: [[x, y]...]} pins the members of a normal group (a member
        # sent onto another island by the original team points); absent: as before
        lm = None if is_t else (layout.get('members') or {}).get(str(i))
        for k, (eid, rw) in enumerate(members):
            x, y = lay_t[k] if is_t and k < len(lay_t) else tuple(lm[k]) if lm and k < len(lm) else mpts[k]
            ens.append((x, y, eid, 1, 1, level, rw, uid))
            uid += 1
        areas.append(bytes(rec))
    used = {(e[0], e[1]) for e in ens}
    spots = [p for p in by_d[len(by_d) // 4:] if p not in used and p != start]
    chests = []
    for k in range(nchests if not prefer else 0):
        if not spots:
            break
        x, y = spots[(k * 7919) % len(spots)]
        chests.append((x, y, 81, 15, uid))
        uid += 1
    for x, y in (chest_spots(spots, nchests, prefer) if prefer else []):
        chests.append((x, y, 81, 15, uid))
        uid += 1
    taken = used | {(c[0], c[1]) for c in chests}
    mats = material_spots(materials, [p for p in spots if p not in taken])
    if extra is not None:
        extra['mats'] = mats
    body = bytearray(tmpl[:ta0])
    nm = folder.encode()
    body[0x0c:0x0c + 16] = nm + b'\0' * (16 - len(nm))
    struct.pack_into('<2i', body, TX + 0x34, len(areas), len(ens))
    for a in areas:
        body += a
    for e in ens:
        body += struct.pack('<8i', *e)
    A = len(body)
    body += struct.pack('<i', len(chests))
    for c in chests:
        body += struct.pack('<5i', *c)
    B = len(body)
    body += materials_block(mats)                # materials (none: count 0, as before)
    C = len(body)
    body += b'\0' * 64
    struct.pack_into('<3i', body, 0x28, A - 0x34, B - 0x34, C - 0x34)
    return bytes(body), areas, ens, chests


# ---------------------------------------------------------------- training map (docstring)
TRAIN_DUMMY_STEPS = 12      # walk start -> dummy in grid steps (480 units): on screen from the start
TRAIN_CHEST_GAP = 80        # chest row: spacing (2 grid steps)
TRAIN_CHEST_KEEP = 120      # chest row: distance from the start and from every enemy


def build_training(folder, groups, target, dummy, chest_rewards, level=1):
    """One MAP part with two paths from the start (docstring). groups: normal groups (path A), target: the target
    group, dummy: the dummy group (path B), chest_rewards: reward row of each chest. -> (part, areas, ens, chests,
    start)."""
    start0, dist0 = walk_grid(folder)
    pc = _pc_all[folder]
    d0 = geodesic(pc, set(dist0), start0)
    pts = set(d0)
    key = lambda d: lambda p: (d[p], -p[1], -p[0])  # noqa: E731
    P = max(pts, key=key(d0))
    dP = geodesic(pc, pts, P)
    Q = max(dP, key=key(dP))
    dQ = geodesic(pc, pts, Q)
    diam = dQ[P]
    both = [p for p in sorted(pts) if p in dP and p in dQ]
    # start: on the longest walk (dP + dQ = diam), as near to its middle as possible
    S = min(both, key=lambda p: (2 * (dP[p] + dQ[p] - diam) + abs(dP[p] - dQ[p]), p))
    dS = geodesic(pc, pts, S)
    # path A = the longer half (target), path B = the other one (dummy)
    tA, tB, dA, dB = (Q, P, dQ, dP) if dS.get(Q, 0) >= dS.get(P, 0) else (P, Q, dP, dQ)
    side_a = {p for p in both if p in dS and dA[p] < dB[p]}
    side_b = {p for p in both if p in dS and dB[p] < dA[p]}

    def on_walk(side, d_end, end, want):
        """point of `side` nearest to the walk start -> end at `want` steps from the start"""
        return min(side, key=lambda p: (2 * (dS[p] + d_end[p] - dS[end]) + abs(dS[p] - want), p))
    areas, ens, uid = [], [], 2

    def members_of(g, is_t):
        out_ = []
        for m in g['members']:
            eid = (m[3] if len(m) > 3 and m[3] else None) or enemy_id(m[0], is_t and not out_)
            if eid:
                out_ += [(eid, member_reward(m))] * m[1]
        return out_

    def place(g, center, pool, is_t):
        nonlocal uid
        members = members_of(g, is_t)
        if not members:
            return
        cx, cy = center
        near = sorted(pool, key=lambda p: ((p[0] - cx) ** 2 + (p[1] - cy) ** 2, p))
        rec = bytearray(ARENA if is_t else NORMAL)
        struct.pack_into('<2i', rec, 0, len(ens), len(members))
        struct.pack_into('<i', rec, 0x14, uid)
        uid += 1
        if is_t:
            box = [p for p in near[:40] if abs(p[1] - cy) <= 60 and abs(p[0] - cx) <= 300]
            xs = [p[0] for p in box] or [cx]
            ys = [p[1] for p in box] or [cy]
            x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
            if x1 - x0 < 80:
                x0, x1 = cx - 40, cx + 40
            if y1 - y0 < 40:
                y0, y1 = cy - 20, cy + 20
            struct.pack_into('<8i', rec, 0x24, x1, y0, x1, y1, x0, y1, x0, y0)
        for k, (eid, rw) in enumerate(members):
            x, y = near[min(k * 3, len(near) - 1)]
            ens.append((x, y, eid, 1, 1, level, rw, uid))
            uid += 1
        areas.append(bytes(rec))
    # path A: normal groups along the walk to the target (as build_part), the target arena at its end
    lenA = dS[tA] or 1
    for i, g in enumerate(groups):
        place(g, on_walk(side_a, dA, tA, lenA * (i + 1) / (len(groups) + 1.5)), side_a, False)
    # path B: the dummy TRAIN_DUMMY_STEPS steps from the start (or at the end of a shorter half)
    dm = on_walk(side_b, dB, tB, min(TRAIN_DUMMY_STEPS, dS[tB]))
    place(dummy, dm, side_b, False)
    place(target, tA, side_a, True)
    # chests: one neat row (user, bench 30-10): grid points of path B on the same y (same screen row), TRAIN_CHEST_GAP
    # apart, all before the dummy (walk), >= TRAIN_CHEST_KEEP from the start, the dummy and every enemy; the row with the
    # shortest walk from the start wins. No such row: evenly spaced on the walk start -> dummy (as before)
    dDm = geodesic(pc, side_b | {S}, dm)
    used = {(e[0], e[1]) for e in ens} | {S}
    chests, n = [], len(chest_rewards)
    ok = {p for p in side_b if p in dDm and dS[p] < dS[dm] and all(dd(p, u) >= TRAIN_CHEST_KEEP for u in used)}
    rows_ = [[(x0 + k * TRAIN_CHEST_GAP, y) for k in range(n)] for x0, y in sorted(ok)]
    rows_ = [r for r in rows_ if n and all(p in ok for p in r)]
    if rows_:
        best = min(rows_, key=lambda r: (sum(dS[p] for p in r), r[0][1], r[0][0]))
        for (x, y), rw in zip(best, chest_rewards):
            chests.append((x, y, rw, 15, uid))
            uid += 1
        chest_rewards = []
    for k, rw in enumerate(chest_rewards):
        want = dS[dm] * (k + 1) / (n + 1)
        cand = [p for p in side_b if p not in used and p in dDm and dS[p] < dS[dm]]
        if not cand:
            break
        x, y = min(cand, key=lambda p: (2 * (dS[p] + dDm[p] - dS[dm]) + abs(dS[p] - want), p))
        used.add((x, y))
        chests.append((x, y, rw, 15, uid))
        uid += 1
    body = bytearray(tmpl[:ta0])
    nm = folder.encode()
    body[0x0c:0x0c + 16] = nm + b'\0' * (16 - len(nm))
    struct.pack_into('<2i', body, TX + 0x34, len(areas), len(ens))
    for a in areas:
        body += a
    for e in ens:
        body += struct.pack('<8i', *e)
    A = len(body)
    body += struct.pack('<i', len(chests))
    for c in chests:
        body += struct.pack('<5i', *c)
    B = len(body)
    body += struct.pack('<i', 0)
    C = len(body)
    body += b'\0' * 64
    struct.pack_into('<3i', body, 0x28, A - 0x34, B - 0x34, C - 0x34)
    return bytes(body), areas, ens, chests, S


# ---------------------------------------------------------------- piu' stanze
STEP_IN = 6          # arrivo: ~6 passi di griglia (240 unita') dentro dall'uscita
KEEP_OUT = (240, 160, 110)   # raggio libero da nemici/forzieri intorno alle uscite (a scalare)
dd = lambda a, b: ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5  # noqa: E731


def bfs(src, pts):
    dist, q = {src: 0}, collections.deque([src])
    while q:
        c = q.popleft()
        for d in ((GRID, 0), (-GRID, 0), (0, GRID), (0, -GRID)):
            n = (c[0] + d[0], c[1] + d[1])
            if n in pts and n not in dist:
                dist[n] = dist[c] + 1
                q.append(n)
    return dist


def arrival_near(exit_pt, pts, folder=None, avoid=()):
    """Punto percorribile ~STEP_IN passi dentro dall'uscita e a piu' di 96 (meglio 200) da essa.
    Nelle stanze corrette per la sacca d'ingresso (_geo_pc) il pezzo di griglia dell'uscita puo' essere
    tutto entro 120 unita': allora si misura a piedi su tutta la componente di pixel. avoid: le altre
    uscite della stanza, da cui l'arrivo deve stare a piu' di 160 (altrimenti si riparte subito)."""
    d = bfs(exit_pt, pts)
    if folder in _geo_pc and not any(dd(p, exit_pt) > 120 for p in d):
        d = geodesic(_geo_pc[folder], pts, exit_pt)
    if avoid:
        d = {p: v for p, v in d.items() if all(dd(p, e) > 160 for e in avoid)} or d
    cand = [p for p in d if dd(p, exit_pt) >= 200] or [p for p in d if dd(p, exit_pt) > 120] or list(d)
    return min(cand, key=lambda p: (abs(d[p] - STEP_IN), -dd(p, exit_pt), p))


def centroid(pts):
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


def build_part_mr(folder, dist, groups, nchests, exits, uid, has_target):
    """Come build_part, ma: posizioni lontane dalle uscite, uid globali da `uid`, blocco uscite.
    exits: [(x, y, angolo, resto, verso1/2, ax, ay, parte, facing)]. Ritorna anche il nuovo uid."""
    ex_pts = [(e[0], e[1]) for e in exits]
    pool = dict(dist)
    for r in KEEP_OUT:
        pool = {p: v for p, v in dist.items() if all(dd(p, e) >= r for e in ex_pts)}
        if len(pool) >= 12:
            break
    if not pool:
        pool = dict(dist)
    far = max(pool, key=lambda p: (pool[p], -p[1]))
    maxd = pool[far] or 1
    mind = min(pool.values())
    by_d = sorted(pool, key=lambda p: pool[p])
    areas, ens = [], []
    normal = [g for g in groups if not g['target']]
    target = [g for g in groups if g['target']]
    order = [(g, False) for g in normal] + ([(target[0], True)] if has_target and target else [])
    for i, (g, is_t) in enumerate(order):
        if is_t:
            cx, cy = far
        else:
            want = mind + (maxd - mind) * (i + 1) / (len(order) + 0.5)
            cx, cy = min(by_d, key=lambda p: abs(pool[p] - want))
        near = sorted(pool, key=lambda p: (p[0] - cx) ** 2 + (p[1] - cy) ** 2)
        members = []
        for name, n in g['members']:
            eid = enemy_id(name, is_t and not members)
            if eid:
                members += [eid] * n
        if not members:
            continue
        rec = bytearray(ARENA if is_t else NORMAL)
        struct.pack_into('<2i', rec, 0, len(ens), len(members))
        struct.pack_into('<i', rec, 0x14, uid)                      # uid area, globale
        uid += 1
        if is_t:
            box = [p for p in near[:40] if abs(p[1] - cy) <= 60 and abs(p[0] - cx) <= 300]
            xs = [p[0] for p in box] or [cx]
            ys = [p[1] for p in box] or [cy]
            x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
            if x1 - x0 < 80:
                x0, x1 = cx - 40, cx + 40
            if y1 - y0 < 40:
                y0, y1 = cy - 20, cy + 20
            struct.pack_into('<8i', rec, 0x24, x1, y0, x1, y1, x0, y1, x0, y0)
        for k, eid in enumerate(members):
            x, y = near[min(k * 3, len(near) - 1)]
            ens.append((x, y, eid, 1, 1, 1, 1, uid))
            uid += 1
        areas.append(bytes(rec))
    used = {(e[0], e[1]) for e in ens}
    spots = [p for p in by_d[len(by_d) // 4:] if p not in used]
    chests = []
    for k in range(nchests):
        if not spots:
            break
        x, y = spots[(k * 7919) % len(spots)]
        chests.append((x, y, 81, 15, uid))
        uid += 1
    return mr_body(folder, exits, areas, ens, chests), areas, ens, chests, uid


def mr_body(folder, exits, areas, ens, chests, npcs=(), mats=()):
    """MAP part with an exits block (several parts): header of the template, exits, areas, enemies, chests, objects (npcs:
    (x, y, id) map objects of type 4, the portals of PORTAL_ROOMS; without them the old empty block, byte for byte).
    The writer is stage_writer.map_part (shared with gen_colosseum_stages.py)."""
    return map_part(tmpl, folder, exits, areas, ens, chests, npcs, mats)


# Corridor of Darkness rooms: the JP 4.3.1 maps put the purple portal 5528 on (almost) every exit (DG_0100_02_00 613 of 624,
# DG_0200_27_00 213 of 214, DG_0100_01_00 99 of 107; median offset +5, -10) and the white portal 5529 about 150 left of the
# arrival point (-163, -10 the most common, 65% of the arrivals). Generated parts of these rooms get them the same way (user 11-11:
# the exits showed only the blue arrow, no vortex)
PORTAL_ROOMS = {'DG_0100_01_00', 'DG_0100_02_00', 'DG_0200_27_00'}
PORTAL_EXIT, PORTAL_ARRIVAL = 5528, 5529


def norm(s):
    # la wiki lascia a volte un «|» finale (es. «Bazaar|» nei forzieri)
    return re.sub(r'\s+', ' ', (s or '').split('|')[0].strip().lower())


# ---------------------------------------------------------------- collegamenti fra le aree
# recon/tools/world_links.json (cfg['world_links']): aree di ogni mondo, porte delle stanze nelle
# risorse ({area vicina: [x, y]} sulla bitmap CLS) e collegamenti dalla wiki/dati originali
# (docs/notes/mappe_storia.md#collegamenti). Con il grafo le uscite delle missioni a piu' stanze
# stanno sulle porte vere (verso la stanza dopo / quella prima) invece che nel punto piu' lontano
# e in quello piu' a sinistra, e si generano le missioni «giro del mondo» (cfg['worldtour']).
WLINKS = json.load(open(cfg['world_links'], encoding='utf-8-sig')) if cfg.get('world_links') else None
AREA, ADJ, BY_CODE = {}, collections.defaultdict(set), {}
if WLINKS:
    for _w, _wd in WLINKS['worlds'].items():
        for _a in _wd['areas']:
            if _a.get('code') in EXCL:
                _a['res'] = False           # stanza incompleta: come un'area assente dalle risorse
            for _nm in [_a['name']] + _a.get('alias', []):
                AREA[(int(_w), norm(_nm))] = _a
            if _a.get('code') and _a.get('res') and not _a.get('variant_of'):
                BY_CODE.setdefault(_a['code'], (int(_w), _a))
        for _l in _wd['links']:
            ADJ[(int(_w), _l['from'])].add(_l['to'])
            ADJ[(int(_w), _l['to'])].add(_l['from'])


def wl_area(world, name):
    return AREA.get((world, norm(name)))


# ---------------------------------------------------------------- original room points (generated event maps, 04-12-2026)
# cfg['orig_points'] (recon/tools/orig_room_points.py, read from the original maps, kept outside the repo): per room the starts and
# the doors (destination room, door, arrow angle, arrival and its facing), most common first, and the starts per room chain. The
# generated event maps take from it the start of area 0 (the start of an original map with the same room chain, else the most
# common start of the room) and, for areas R -> D, the original door of R toward D with its arrival in D (R -> R for a repeated
# room); without one the world_links.json doors (cfg['world_links']); the old rules (leftmost walk point, farthest point, arrival
# next to the walk start) only where neither exists. No key: every map as before.
ORIG = json.load(open(cfg['orig_points'], encoding='utf-8')) if cfg.get('orig_points') else None
if ORIG is not None:
    # named on every run; an empty index (no JP data when it was built) is never silent (review 04-12-2026)
    print('orig_points: %d maps, %d rooms, %d chains (%s)' % (ORIG.get('maps', 0), len(ORIG.get('rooms', {})), len(ORIG.get('chains', {})), cfg['orig_points']))
    if not ORIG.get('maps'):
        print('WARNING orig_points: %s holds 0 maps: the generated event maps fall back to the old start / door rules (rebuild it with '
              'recon/tools/orig_room_points.py and the JP data)' % cfg['orig_points'], file=sys.stderr)
# keep-out around the start and every arrival of a generated event map: no enemy within max(hitRadius, START_KEEP) (tester report
# 04-12: starts / arrivals 40 units from an enemy); the enemies' hitRadius from the master (event rows included)
START_KEEP = 200
_HIT = {e['enemyId']: e.get('hitRadius') or 150 for e in json.load(open(cfg['enemies'], encoding='utf-8'))}
SNAP_MAX = 150              # an original / world_links door outside the walkable component is snapped at most this far


def keep_levels(rh):
    """(exit radius, entry radius, least pool points) tried in order: the exits' KEEP_OUT shrinks first; a small room (DW_0004_03_00:
    24 walk points) keeps the entries' radius with a pool of a few points (members share them) before that radius shrinks"""
    return [(r, rh, 12) for r in KEEP_OUT] + [(KEEP_OUT[-1], rh, 3), (KEEP_OUT[-1], 160, 3), (KEEP_OUT[-1], 110, 1)]


def keep_radius(ids):
    return max([START_KEEP] + [_HIT.get(i, 150) for i in ids if i])


def orig_start(folders_, ok):
    """(x, y, facing) of an original start for a map whose parts are in folders_: an original map with the same room chain first,
    then the most common start of the first room; only points ok(x, y) (walkable, in the walk component). None: no such start."""
    if not ORIG:
        return None
    chain = ORIG.get('chains', {}).get('|'.join(folders_), [])
    room = ORIG.get('rooms', {}).get(folders_[0], {}).get('starts', [])
    return next(((s[0], s[1], s[2]) for s in chain + room if ok(s[0], s[1])), None)


def orig_doors(src, dst):
    """original doors of room src toward room dst, most common first: [(door, angle, arrival, facing)]"""
    if not ORIG:
        return []
    return [((e[1], e[2]), e[3], (e[4], e[5]), e[6]) for e in ORIG.get('rooms', {}).get(src, {}).get('exits', []) if e[0] == dst]


def wl_door_pair(src, dst):
    """world_links.json: (door of room src toward room dst, door of dst toward src), None where absent"""
    if src not in BY_CODE or dst not in BY_CODE:
        return None, None
    a, b = BY_CODE[src][1], BY_CODE[dst][1]
    fw, bw = (a.get('doors') or {}).get(b['name']), (b.get('doors') or {}).get(a['name'])
    return (tuple(fw) if fw else None), (tuple(bw) if bw else None)


_comp_px = {}


def snap_in(folder, label, p, lim=SNAP_MAX):
    """p if it is a pixel of component `label` of the room, else the nearest such pixel within lim (None if farther)"""
    import numpy as np
    pc = _pc_all[folder]
    H, W = pc.lab.shape
    if 0 <= p[1] < H and 0 <= p[0] < W and pc.lab[p[1], p[0]] == label:
        return tuple(p)
    if (folder, label) not in _comp_px:
        ys, xs = np.nonzero(pc.lab == label)
        _comp_px[(folder, label)] = (xs, ys)
    xs, ys = _comp_px[(folder, label)]
    if not len(xs):
        return None
    j = int(np.argmin((xs - p[0]) ** 2 + (ys - p[1]) ** 2))
    q = (int(xs[j]), int(ys[j]))
    return q if dd(q, p) <= lim else None


def island_px(folder, p, lim=SNAP_MAX):
    """p snapped to the nearest walkable pixel of ANY component of the room (within lim), None if none: an original door on a ledge
    our collision reading does not join to the main walk (user bench 07-12: the client reaches it)"""
    import numpy as np
    pc = _pc_all[folder]
    H, W = pc.lab.shape
    if 0 <= p[1] < H and 0 <= p[0] < W and pc.lab[p[1], p[0]] > 0:
        return tuple(p)
    if (folder, 'any') not in _comp_px:
        ys, xs = np.nonzero(pc.lab > 0)
        _comp_px[(folder, 'any')] = (xs, ys)
    xs, ys = _comp_px[(folder, 'any')]
    if not len(xs):
        return None
    j = int(np.argmin((xs - p[0]) ** 2 + (ys - p[1]) ** 2))
    q = (int(xs[j]), int(ys[j]))
    return q if dd(q, p) <= lim else None


# ---------------------------------------------------------------- placement pool of the narrow rooms (06-12-2026)
# The walk grid wants 80 x 80 free units around a point (GRID = MARGIN = 40): a long narrow walkway keeps only a few grid points, all
# at one end (DW_0004_03_00, a 5100 x 1800 walkway with 3.6% free: 24 grid points at x 280-680, while the original JP maps of the room
# put their enemies at x 174-4762; WoFF Avatar Quest: Beginner 4003976 had its 11 enemies at x 280-360 next to the start, user 04-12).
# room_cover measures how much of the room the grid covers: the share of the original enemy points of the room (orig_room_points.py
# «enemies», snapped into the walk component) within COVER_R of a grid point; a room with fewer than COVER_ORIG_MIN original points
# in its walk component: the share of the fine points (below) within COVER_R. Under COVER_MIN, the event maps of that room place their
# enemies, chests and materials on a wider pool (place_pool): the grid points, the fine points (a FINE_STEP lattice of the walk
# component where the free space around the point is at least the clearance the originals use: the median clearance of the room's
# original enemy points, clamped to FINE_CLEAR, FINE_CLEAR[0] + 4 without originals) and the original team / chest points of the room
# (snapped to that clearance at most ORIG_SNAP away), with the walking distances from the area's entry. Group centres then come from
# the original team points (the first member of every original team) when the pool holds enough of them, the chests from the original
# chest points, the members of a team at least MEMBER_GAP apart. Every other room: the grid pool, byte for byte as before. The
# keep-out rules (START_KEEP / hitRadius around the entries, KEEP_OUT around the exits), the layout points, the CAUTION kinds and the
# chest rules stay as they are.
COVER_R = 200
COVER_MIN = 0.6
COVER_ORIG_MIN = 5
FINE_STEP = 20
FINE_CLEAR = (20, 40)
ORIG_SNAP = 60
MEMBER_GAP = 40
_cover = {}


def room_cover(folder):
    """{cover, clear, fine, teams, chests, orig} of the room (cached): see the block comment above"""
    if folder in _cover:
        return _cover[folder]
    import numpy as np
    from scipy import ndimage
    from scipy.spatial import cKDTree
    start, dist = walk_grid(folder)
    pc = _pc_all[folder]
    L = pc(*start)
    cls = open(cls_path(folder), 'rb').read()
    W, H, stride = struct.unpack_from('<3i', cls, 4)
    edt = ndimage.distance_transform_edt(np.unpackbits(np.frombuffer(cls, np.uint8, stride * H, 16).reshape(H, stride), axis=1)[:, :W] == 0)
    room = (ORIG or {}).get('rooms', {}).get(folder, {})
    raw_e = [(p[0], p[1]) for p in room.get('enemies', []) if 0 <= p[0] < W and 0 <= p[1] < H]
    clear = float(np.clip(np.median([edt[y, x] for x, y in raw_e]), *FINE_CLEAR)) if len(raw_e) >= COVER_ORIG_MIN else FINE_CLEAR[0] + 4
    ok = (edt >= clear) & (pc.lab == L)

    def snap(p):
        x, y = p
        x0, y0 = max(0, x - ORIG_SNAP), max(0, y - ORIG_SNAP)
        win = ok[y0:min(H, y + ORIG_SNAP + 1), x0:min(W, x + ORIG_SNAP + 1)]
        ys, xs = np.nonzero(win)
        if not len(xs):
            return None
        d2 = (xs + x0 - x) ** 2 + (ys + y0 - y) ** 2
        k = int(np.argmin(d2))
        return (int(xs[k] + x0), int(ys[k] + y0)) if d2[k] <= ORIG_SNAP ** 2 else None
    ys, xs = np.mgrid[FINE_STEP // 2:H:FINE_STEP, FINE_STEP // 2:W:FINE_STEP]
    sel = ok[ys, xs]
    fine = sorted(zip(xs[sel].tolist(), ys[sel].tolist()))
    snapped = lambda pts: list(dict.fromkeys(q for q in map(snap, pts) if q))  # noqa: E731
    orig = snapped(raw_e)
    teams = snapped((p[0], p[1]) for p in room.get('teams', []))
    chests = snapped((p[0], p[1]) for p in room.get('chests', []))
    probe = orig if len(orig) >= COVER_ORIG_MIN else fine
    cover = 1.0
    if probe and dist:
        cover = float(np.mean(cKDTree(np.array(sorted(dist), float)).query(np.array(probe, float))[0] <= COVER_R))
    _cover[folder] = {'cover': round(cover, 3), 'clear': clear, 'fine': fine, 'teams': teams, 'chests': chests, 'orig': len(orig)}
    return _cover[folder]


def place_pool(folder, entry, dist):
    """(placement distances, prefer) of an event map part in room folder entered at entry: dist (the grid's walking distances from
    the entry) and None where the grid covers the room (room_cover); else the wider pool with the walking distances from the entry
    and prefer {teams, chests}: the original team / chest points in that pool"""
    c = room_cover(folder)
    if c['cover'] >= COVER_MIN:
        return dist, None
    pdist = geodesic(_pc_all[folder], set(dist) | set(c['fine']) | set(c['teams']) | set(c['chests']), tuple(entry))
    pdist.update({p: v for p, v in dist.items() if p not in pdist})
    return pdist, {'teams': [p for p in c['teams'] if p in pdist], 'chests': [p for p in c['chests'] if p in pdist], 'cover': c['cover']}


TEAM_GAP = 150    # least distance between two team centres of a generated event map (06-12-2026)
TEAM_GAP_WIDE = 220  # wanted distance where the room allows (user 07-12: originals median 226, min 199 between team centres)


def group_centre(by_d, pool, want, prefer, taken, n_left):
    """centre of a group placed by the walking-distance rule (generated event maps): the pool point nearest to want; with prefer
    (place_pool) an original team point when at least n_left of them (the groups still to place) stand clear of the centres
    taken. A pick too near a centre taken (several wants falling on the one nearest point of a pool whose distances jump:
    WL_0004_00_00 «A Race Against Time», 7 teams on 4 points) moves to the nearest-want point clear of them, if any.
    Clear = TEAM_GAP_WIDE where the room allows (user 07-12, Mine: Section 2 «overcrowded»: the original maps keep team centres
    a median 226 apart, min 199), else TEAM_GAP"""
    for gap in (TEAM_GAP_WIDE, TEAM_GAP):
        clear = lambda p, g=gap: all(dd(p, t) >= g for t in taken)  # noqa: E731
        cand = by_d
        if prefer:
            orig = [p for p in prefer['teams'] if p in pool and clear(p)]
            if len(orig) >= n_left:
                cand = sorted(orig, key=lambda p: (pool[p], p))
        best = min(cand, key=lambda p: abs(pool[p] - want))
        if clear(best):
            return best
        free = [p for p in cand if clear(p)]
        if free:
            return min(free, key=lambda p: abs(pool[p] - want))
    return best


def member_points(near, n, prefer):
    """n member points from near (pool points by distance from the centre): every third one as before; with prefer (wider pool) the
    nearest points at least MEMBER_GAP apart (the fine lattice is denser than the grid)"""
    if not prefer:
        return [near[min(j * 3, len(near) - 1)] for j in range(n)]
    out = []
    for p in near:
        if len(out) == n:
            break
        if all(dd(p, q) >= MEMBER_GAP for q in out):
            out.append(p)
    while len(out) < n:
        out.append(near[min(len(out) * 3, len(near) - 1)])
    return out


def chest_spots(spots, n, prefer, taken=(), gap=None):
    """n chest points: spread_spots over spots; with prefer the original chest points of the room first (in walking order)"""
    if not prefer or n <= 0:
        return spread_spots(spots, n, taken, gap)
    sset = set(spots)
    orig = [p for p in spots if p in set(prefer['chests'])] if prefer['chests'] else []
    out = spread_spots(orig, min(n, len(orig)), taken, gap) if orig else []
    if len(out) < n:
        out += spread_spots([p for p in spots if p not in out and p in sset], n - len(out), list(taken) + out, gap)
    return out


def event_chest_spots(by_d, n, prefer, taken, ens, entry, doors):
    """chests of a generated event area (user 07-12, EV-0112 01/07 Storehouse: 15 chests and 10 Pretender teams piled in one strip):
    never on an enemy or another chest. Original reference: JP 740435 (BC_0001_01_00, 10 chests among 21 Pretenders): chests a
    median 142 apart (min 113), every other enemy 650+ away; the 4.3.1 story maps with chests and Pretenders: chests 150-800 apart.
    The whole walkable pool of the area (past the first eighth of it: not on the entry), CHEST_WIDE apart from chests and
    CHEST_ENEMY from enemies where the room allows, then the narrower steps; a chest stays EXIT_KEEP from the doors"""
    if n <= 0:
        return []
    base = [p for p in by_d[len(by_d) // 8:] if p != entry and all(dd(p, d) >= EXIT_KEEP for d in doors if d)]
    epts = [(e[0], e[1]) for e in ens]
    for cg, eg in ((CHEST_WIDE, CHEST_ENEMY), (CHEST_WIDE, CHEST_ENEMY_MIN), (CHEST_GAP, CHEST_ENEMY_MIN), (CHEST_GAP, 0)):
        spots = [p for p in base if all(dd(p, e) >= eg for e in epts)]
        out = chest_spots(spots, n, prefer, taken, cg)
        if len(out) == n and all(dd(a, b) >= cg for i, a in enumerate(out) for b in list(out[i + 1:]) + list(taken)):
            return out
    return chest_spots([p for p in by_d[len(by_d) // 4:] if p not in set(epts) and p != entry], n, prefer, taken)


def wl_path(world, a, b):
    """Percorso piu' breve (nomi delle aree) da a a b nel grafo, None se scollegati."""
    prev, q = {a: None}, collections.deque([a])
    while q:
        c = q.popleft()
        if c == b:
            break
        for n in sorted(ADJ[(world, c)]):
            if n not in prev:
                prev[n] = c
                q.append(n)
    if b not in prev:
        return None
    p = [b]
    while prev[p[-1]] is not None:
        p.append(prev[p[-1]])
    return p[::-1]


_room_pc, _arr_geo = {}, {}


def room_comp(folder, pts):
    """(pc, etichetta, xs, ys) della componente di pixel percorribili che contiene i punti della griglia."""
    import numpy as np
    if folder not in _room_pc:
        walk_grid(folder)
        pc = _pc_all[folder]
        L = collections.Counter(pc(*p) for p in sorted(pts)).most_common(1)[0][0]
        ys, xs = np.nonzero(pc.lab == L)
        _room_pc[folder] = (pc, L, xs, ys)
    return _room_pc[folder]


_raw = {}
ISLAND_KEEP = 240     # distanza minima di un'uscita da zone libere staccate (cima della fontana...)


def room_raw(folder, pts):
    """(libero grezzo, distanza dalle «isole»): pixel liberi della CLS non collegati alla zona della
    stanza (es. la cima della fontana della Fountain Square, DB_0000: ellisse libera dentro il buco).
    Il client ci salta sopra (salti `_jmp`) se la freccia dell'uscita ci cade vicino: il giocatore resta
    sull'isola, fuori dal raggio di 96 dell'uscita, e il cambio di stanza non scatta (banco 991001)."""
    import numpy as np
    from scipy import ndimage
    if folder not in _raw:
        pc, L, xs, ys = room_comp(folder, pts)
        cls = open(cls_path(folder), 'rb').read()
        W, H, stride = struct.unpack_from('<3i', cls, 4)
        free = np.unpackbits(np.frombuffer(cls, np.uint8, stride * H, 16).reshape(H, stride), axis=1)[:, :W] == 0
        lab = ndimage.label(free)[0]
        main = int(lab[ys[0], xs[0]])
        # solo isole dove si puo' stare (>= 1000 pixel): i quadratini da 15x15 sparsi nelle CLS no
        sizes = np.bincount(lab.ravel())
        big = np.nonzero(sizes >= 1000)[0]
        F = 4
        Hc, Wc = -(-H // F), -(-W // F)
        m = np.zeros((Hc * F, Wc * F), bool)
        m[:H, :W] = free & (lab != main) & np.isin(lab, big[big != 0])
        isl = m.reshape(Hc, F, Wc, F).any(axis=(1, 3))
        dist = ndimage.distance_transform_edt(~isl) * F if isl.any() else np.full((Hc, Wc), 1e9)
        _raw[folder] = (free, dist, F)
    return _raw[folder]


def door_px(folder, xy, pts):
    """Porta agganciata al pixel percorribile piu' vicino della componente della stanza (non alla griglia
    di 40: i corridoi stretti in fondo ai quali stanno le porte non hanno punti della griglia), lontano
    almeno ISLAND_KEEP dalle isole libere staccate (vedi room_raw)."""
    import numpy as np
    pc, L, xs, ys = room_comp(folder, pts)
    free, dist, F = room_raw(folder, pts)
    d2 = (xs - xy[0]) ** 2 + (ys - xy[1]) ** 2
    ok = dist[ys // F, xs // F] > ISLAND_KEEP
    if ok.any():
        d2 = np.where(ok, d2, d2.max() + 1)
    k = int(np.argmin(d2))
    return int(xs[k]), int(ys[k])


def exit_angle(folder, pts, p, cent):
    """Angolo della freccia verso l'esterno della zona percorribile nel punto dell'uscita (media dei
    pixel bloccati entro 160). Il client (reference/world_schema/
    freccia_uscita.md) disegna la freccia 40-80 unita' PRIMA dell'uscita, verso l'interno, con la punta
    verso l'esterno: (x - d sin a, y + d cos a), d in [40, 80]. Senza pixel bloccati vicini: dal centro."""
    import math
    import numpy as np
    free, dist, F = room_raw(folder, pts)
    H, W = free.shape
    r = 160
    x0, x1, y0, y1 = max(0, p[0] - r), min(W, p[0] + r + 1), max(0, p[1] - r), min(H, p[1] + r + 1)
    yy, xx = np.nonzero(~free[y0:y1, x0:x1])
    xx, yy = xx + x0 - p[0], yy + y0 - p[1]
    k = xx ** 2 + yy ** 2 <= r * r
    if not k.any():
        return door_angle(cent, p)
    vx, vy = float(xx[k].mean()), float(yy[k].mean())
    a0 = int(round(math.degrees(math.atan2(vx, -vy)))) % 360
    # freccia (40-80 prima dell'uscita, verso l'interno) lontana dalle isole: toccandola il giocatore non
    # deve saltare su un'isola libera fuori dal raggio di 96; altrimenti si ruota fino a 90 gradi.
    # (Prima si controllava un punto 100 unita' OLTRE l'uscita: lato sbagliato, freccia_uscita.md.)
    Hc, Wc = dist.shape
    for da in (0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90):
        a = (a0 + da) % 360
        pts_ = [(int(p[0] - d * math.sin(math.radians(a))), int(p[1] + d * math.cos(math.radians(a))))
                for d in (40, 60, 80)]
        if all(not (0 <= ty // F < Hc and 0 <= tx // F < Wc) or dist[ty // F, tx // F] > 200 for tx, ty in pts_):
            return a
    return a0


def arrival_px(folder, door, pts, avoid=()):
    """Arrivo accanto a una porta: punto della componente a ~STEP_IN passi a piedi dalla porta, a piu'
    di 200 in linea d'aria da essa (meglio) e a piu' di 160 dalle altre uscite."""
    pc, L, xs, ys = room_comp(folder, pts)
    if (folder, door) not in _arr_geo:
        lab = pc.lab
        H, W = lab.shape
        cand = [(x, y) for y in range(20, H, GRID) for x in range(20, W, GRID) if lab[y, x] == L]
        _arr_geo[(folder, door)] = geodesic(pc, cand, door)
    d = dict(_arr_geo[(folder, door)])
    d.pop(door, None)
    ok = [p for p in d if all(dd(p, e) > 160 for e in avoid)] or list(d)
    best = [p for p in ok if dd(p, door) >= 200] or [p for p in ok if dd(p, door) > 120] or ok
    return min(best, key=lambda p: (abs(d[p] - STEP_IN), -dd(p, door), p))


# Giro lungo (I-072, banco 991001 parte 2): l'uscita sulla porta puo' essere raggiungibile solo con un
# giro enorme (2nd District: «Underground Waterway Entrance» sul camminamento basso fra i canali, 4500
# unita' a piedi contro 1200 in linea d'aria, passando dietro un edificio). Stessa misura del giro lungo
# di validate_maps.detour (pixel con spazio libero > REACH_R campionati ogni DET_CELL, 8-connessi,
# Dijkstra, aggancio entro REACH_TOL): se dall'ingresso principale della parte (partenza o primo arrivo)
# il percorso e' > DET_RATIO volte la linea d'aria e > DET_MIN, l'uscita va sul punto della componente
# della stanza con percorso <= DET_RATIO volte la linea d'aria piu' vicino alla porta.
DET_CELL, DET_RATIO, DET_MIN = 8, 1.5, 800
_det = {}


def det_graph(folder):
    import numpy as np
    from scipy import sparse
    if folder not in _det:
        walk_grid(folder)
        labc = _pc_all[folder].lab[::DET_CELL, ::DET_CELL]
        m = labc > 0
        h_, w_ = m.shape
        idx = -np.ones(m.shape, np.int64)
        idx[m] = np.arange(int(m.sum()))
        rows, cols, wts = [], [], []
        for dy, dx, wt in ((0, 1, 1.0), (1, 0, 1.0), (1, 1, 2 ** 0.5), (1, -1, 2 ** 0.5)):
            A = idx[0:h_ - dy, max(0, -dx):w_ - max(0, dx)]
            B = idx[dy:h_, max(0, dx):w_ + min(0, dx)]
            ok = (A >= 0) & (B >= 0)
            rows.append(A[ok])
            cols.append(B[ok])
            wts.append(np.full(int(ok.sum()), wt))
        n = int(m.sum())
        g = sparse.coo_matrix((np.concatenate(wts), (np.concatenate(rows), np.concatenate(cols))),
                              shape=(n, n)).tocsr()
        _det[folder] = (m, idx, g, labc, {})
    return _det[folder]


def det_from(folder, src):
    """(distanze Dijkstra in celle da src, cella di src) come validate_maps.detour; None se src non aggancia."""
    import numpy as np
    from scipy.sparse.csgraph import dijkstra
    m, idx, g, labc, dc = det_graph(folder)
    h_, w_ = m.shape
    x, y = min(w_ - 1, max(0, src[0] // DET_CELL)), min(h_ - 1, max(0, src[1] // DET_CELL))
    r = REACH_TOL // DET_CELL
    ys, xs = np.nonzero(m[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1])
    if not len(xs):
        return None
    k = int(np.argmin((xs + max(0, x - r) - x) ** 2 + (ys + max(0, y - r) - y) ** 2))
    ia = int(idx[ys[k] + max(0, y - r), xs[k] + max(0, x - r)])
    if ia not in dc:
        dc[ia] = dijkstra(g, directed=False, indices=ia)
    return dc[ia]


def det_path(folder, src, dst):
    """(linea d'aria, percorso) come validate_maps.detour, None se non collegati."""
    import numpy as np
    d = det_from(folder, src)
    if d is None:
        return None
    m, idx = det_graph(folder)[:2]
    h_, w_ = m.shape
    x, y = min(w_ - 1, max(0, dst[0] // DET_CELL)), min(h_ - 1, max(0, dst[1] // DET_CELL))
    r = REACH_TOL // DET_CELL
    ys, xs = np.nonzero(m[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1])
    if not len(xs):
        return None
    k = int(np.argmin((xs + max(0, x - r) - x) ** 2 + (ys + max(0, y - r) - y) ** 2))
    v = d[idx[ys[k] + max(0, y - r), xs[k] + max(0, x - r)]]
    if not np.isfinite(v):
        return None
    return dd(src, dst), int(v * DET_CELL)


def short_exit(folder, pts, entry, door, avoid_exits=(), avoid_arr=()):
    """Uscita `door` della stanza vista dall'ingresso `entry`: (punto, nota). Se il percorso a piedi e' un
    giro lungo (> DET_RATIO volte la linea d'aria e > DET_MIN) si sceglie il punto della componente della
    stanza piu' vicino alla porta con percorso <= DET_RATIO volte la linea d'aria, a >= 300 dall'ingresso e
    dalle altre uscite, a >= 240 dagli arrivi nella stanza e a > ISLAND_KEEP dalle isole libere; se non
    ce n'e', la porta resta e la nota lo dice. Senza giro lungo: (door, None)."""
    import numpy as np
    r = det_path(folder, entry, door)
    if not r or not (r[1] > DET_RATIO * r[0] and r[1] > DET_MIN):
        return door, None
    m, idx, g, labc, _ = det_graph(folder)
    d = det_from(folder, entry)
    pc, L, xs, ys = room_comp(folder, pts)
    free, idist, F = room_raw(folder, pts)
    cy, cx = np.nonzero(labc == L)
    px, py = cx * DET_CELL, cy * DET_CELL
    path = np.floor(d[idx[cy, cx]] * DET_CELL)
    air = np.hypot(px - entry[0], py - entry[1])
    ok = np.isfinite(path) & (path <= DET_RATIO * air) & (air >= 300) & (idist[py // F, px // F] > ISLAND_KEEP)
    for e in avoid_exits:
        ok &= np.hypot(px - e[0], py - e[1]) >= 300
    for a in avoid_arr:
        ok &= np.hypot(px - a[0], py - a[1]) >= 240
    old = 'giro lungo da %s verso l\'uscita %s: linea d\'aria %.0f, percorso %d' % (tuple(entry), tuple(door), r[0], r[1])
    if not ok.any():
        return door, old + ': nessun punto con percorso breve, uscita lasciata sulla porta'
    k = int(np.argmin(np.where(ok, (px - door[0]) ** 2 + (py - door[1]) ** 2, np.inf)))
    p = (int(px[k]), int(py[k]))
    r2 = det_path(folder, entry, p)
    return p, old + ' -> uscita spostata in %s (%.0f dalla porta): linea d\'aria %.0f, percorso %d' % (
        p, dd(p, door), r2[0], r2[1])


def door_angle(cent, p):
    """Angolo della freccia (gradi, 0 = su, in senso orario: 35 in alto a destra, 220 in basso a
    sinistra come nelle 1010-1016) dal centro della zona percorribile verso la porta."""
    import math
    return int(round(math.degrees(math.atan2(p[0] - cent[0], -(p[1] - cent[1]))))) % 360


def safe_start(pts, avoid, far=300):
    """Punto piu' vicino al centro della zona percorribile a piu' di `far` da tutte le uscite."""
    c = centroid(pts)
    cand = sorted(pts, key=lambda p: (dd(p, c), p))
    for r in (far, 200, 130):
        for p in cand:
            if all(dd(p, e) >= r for e in avoid):
                return p
    return cand[0]


def wl_doors(world, names, folders_, pts, starts, fars):
    """Uscite delle missioni a piu' stanze sulle porte di world_links.json. Per la stanza k: uscita
    avanti sulla porta verso names[k+1] (o verso il primo passo del percorso nel grafo, se le stanze
    non sono vicine), indietro sulla porta verso names[k-1]; se la stanza e' una sostituta (I-036) o
    la porta manca, una porta qualsiasi della stanza (la piu' lontana dall'altra uscita); senza
    porte resta il punto di prima. Ritorna (fars, starts, note)."""
    R = len(names)
    fars, starts, notes = list(fars), list(starts), []
    for k in range(R):
        if folders_[k] not in BY_CODE:
            continue
        wa = BY_CODE[folders_[k]][1]
        doors = sorted(wa.get('doors', {}).items())
        if not doors:
            continue
        exact = wl_area(world, names[k]) is wa

        def toward(other):
            oa = wl_area(world, other) if exact else None
            if not oa:
                return None
            p = wl_path(world, wa['name'], oa['name'])
            return next((d for d in doors if p and len(p) > 1 and d[0] == p[1]), None)
        want_f = toward(names[k + 1]) if k < R - 1 else None
        want_b = toward(names[k - 1]) if k > 0 else None
        if want_f and want_b and want_f[0] == want_b[0]:
            want_b = None                   # stessa porta: indietro su un'altra
        f = b = None
        if k < R - 1:
            ref = want_b[1] if want_b else starts[k]
            f = want_f or max(doors, key=lambda d: (dd(d[1], ref), d[0]))
        if k > 0:
            rest = [d for d in doors if not f or d[0] != f[0]]
            b = want_b or (max(rest, key=lambda d: (dd(d[1], f[1] if f else fars[k]), d[0])) if rest else None)
        if f:
            fp = door_px(folders_[k], f[1], pts[k])
            if not (k > 0 and not b and dd(fp, starts[k]) < 300):
                notes.append('stanza %d: uscita avanti sulla porta «%s»%s (era %s, ora %s)' % (
                    k, f[0], '' if f is want_f else ' (porta qualsiasi)', fars[k], fp))
                fars[k] = fp
        if b:
            bp = door_px(folders_[k], b[1], pts[k])
            if k == R - 1 or dd(bp, fars[k]) >= 300 or not f:
                notes.append('stanza %d: uscita indietro sulla porta «%s»%s (era %s, ora %s)' % (
                    k, b[0], '' if b is want_b else ' (porta qualsiasi)', starts[k], bp))
                starts[k] = bp
    if dd(starts[0], fars[0]) < 300 and R > 1:
        starts[0] = safe_start(pts[0], [fars[0]])
    return fars, starts, notes


def wl_relation(world, a, b):
    """Come sono collegate due aree nel grafo: 'vicine', 'via X, Y', 'scollegate', 'ignote'."""
    aa, ab = wl_area(world, a), wl_area(world, b)
    if not aa or not ab:
        return 'ignote'
    p = wl_path(world, aa['name'], ab['name'])
    if p is None:
        return 'scollegate'
    return 'vicine' if len(p) <= 2 else 'via ' + ', '.join(p[1:-1])


MIN_PTS, MIN_STEPS = 40, 15   # stanza abbastanza grande per due uscite lontane e i nemici in mezzo


def room_folder_mr(name, world, avoid=None):
    """Come room_folder; per le stanze non note salta quelle troppo piccole (es. DB_0027_00_00 ha
    solo 2 punti percorribili sulla griglia) e, se possibile, la stessa cartella della stanza prima."""
    if name in rooms:
        return rooms[name]
    pre = WORLD.get(world, 'DB')
    cand = [f for f in folders if f.startswith(pre + '_')] or [f for f in folders if f.startswith('DB_')]
    base = [f for f in cand if f.endswith('_00_00')] or cand
    h = int(hashlib.md5(name.encode()).hexdigest(), 16)
    first = None
    for i in range(len(base)):
        f = base[(h + i) % len(base)]
        if f in EXCL:
            continue
        walk_grid(f)
        n_old, steps_old = _old_size[f]     # misura di prima: stesse stanze scelte
        if n_old >= MIN_PTS and steps_old >= MIN_STEPS:
            if f != avoid:
                return f
            first = first or f
    return first or base[h % len(base)]


def build_multi(s, q, room_names, groups):
    """Parti per ogni stanza; ritorna (hdr, [parti], info)."""
    R = len(room_names)
    idx = {}
    for k, r in enumerate(room_names):
        idx.setdefault(norm(r), k)
    doubts = []
    # gruppi -> stanza (wiki); il bersaglio nell'ultima; senza stanza riconosciuta: stanza del gruppo prima
    per_room = [[] for _ in range(R)]
    last_k = 0
    # stanza del gruppo: il primo pezzo della nota (separato da «|») che e' una stanza della
    # missione (parse_enemies prende il primo pezzo non numerico, che nei gruppi misti e' il
    # secondo nemico: va bene per il report, non per scegliere la stanza)
    notes = [ent.get('note', '') for ent in q.get('enemies', [])]
    for gi, g in enumerate(groups):
        hits = [idx[norm(p)] for p in notes[gi].split('|') if norm(p) in idx] if gi < len(notes) else []
        k = hits[0] if hits else idx.get(norm(g['room']))
        if g['target']:
            if k is not None and k != R - 1:
                doubts.append('bersaglio in «%s» (stanza %d) spostato nell\'ultima' % (room_names[k], k))
            k = R - 1
        elif k is None:
            doubts.append('gruppo senza stanza nota («%s») -> stanza %d' % (g['room'], last_k))
            k = last_k
        per_room[k].append(g)
        last_k = k
    if not any(g['target'] for g in per_room[R - 1]):
        per_room[R - 1].append({'members': [('Shadow', 1)], 'target': True, 'room': room_names[-1]})
    chests_per = [0] * R
    for t in q.get('treasures', []):
        k = idx.get(norm(t.get('room')))
        if k is None:
            doubts.append('forziere senza stanza nota («%s») -> stanza 0' % t.get('room'))
            k = 0
        chests_per[k] += 1
    folders_ = []
    for r in room_names:
        folders_.append(room_folder_mr(r, s['worldId'], folders_[-1] if folders_ else None))
        if folders_[-1] != room_folder(r, s['worldId']):
            doubts.append('stanza «%s»: %s troppo piccola o uguale alla precedente -> %s' % (
                r, room_folder(r, s['worldId']), folders_[-1]))
    grids = [walk_grid(f) for f in folders_]
    pts = [set(d) for _, d in grids]
    starts = [st for st, _ in grids]
    fars = [max(d, key=lambda p: (d[p], -p[1])) for _, d in grids]
    cents = [centroid(p) for p in pts]
    links = []
    if WLINKS:
        # uscite sulle porte vere (world_links.json); relazione nel grafo di ogni coppia di stanze
        fars, starts, notes = wl_doors(s['worldId'], room_names, folders_, pts, starts, fars)
        doubts += notes
        links = [{'from': a, 'to': b, 'graph': wl_relation(s['worldId'], a, b),
                  'exact': [a in rooms, b in rooms]} for a, b in zip(room_names, room_names[1:])]
    # punti: uscita avanti fwd[k] (k < R-1) = fars[k]; uscita indietro back[k] (k > 0) = starts[k]
    if WLINKS:
        # porte agganciate ai pixel: arrivi misurati a piedi sulla componente di pixel
        arr_in = [None] + [arrival_px(folders_[k], starts[k], pts[k], [fars[k]] if k < R - 1 else ())
                           for k in range(1, R)]
        arr_back = [arrival_px(folders_[k], fars[k], pts[k], [starts[k]] if k > 0 else ())
                    for k in range(R - 1)] + [None]
        # giro lungo (short_exit): ingresso principale della parte k = partenza (k = 0) o arrivo dalla
        # parte k-1 (accanto all'uscita indietro, che quindi non fa mai un giro lungo); si controlla
        # l'uscita avanti e, se si sposta, si ricalcola solo l'arrivo di ritorno accanto a lei
        for k in range(R - 1):
            entry = starts[0] if k == 0 else arr_in[k]
            p, note = short_exit(folders_[k], pts[k], entry, fars[k], [starts[k]] if k > 0 else (),
                                 [arr_in[k]] if k > 0 else ())
            if note:
                doubts.append('stanza %d: %s' % (k, note))
            if p != fars[k]:
                fars[k] = p
                arr_back[k] = arrival_px(folders_[k], p, pts[k], [starts[k]] if k > 0 else ())
    else:
        arr_in = [None] + [arrival_near(starts[k], pts[k], folders_[k]) for k in range(1, R)]   # entrando da avanti
        arr_back = [arrival_near(fars[k], pts[k], folders_[k]) for k in range(R - 1)] + [None]  # tornando indietro
    face = lambda k, p: 1 if cents[k][0] < p[0] else 2                              # noqa: E731
    if WLINKS:
        angle = lambda k, p: exit_angle(folders_[k], pts[k], p, cents[k])            # noqa: E731
    else:
        angle = lambda k, p: 35 if p[0] >= cents[k][0] else 220                     # noqa: E731
    # le posizioni dei nemici dipendono solo dai punti delle uscite, non dai loro campi: una prima
    # costruzione dell'ultima stanza dice dov'e' il bersaglio, poi si calcolano le distanze residue.
    def exits_of(k, rem):
        ex = []
        if k < R - 1:
            a = arr_in[k + 1]
            ex.append((fars[k][0], fars[k][1], angle(k, fars[k]), rem['fwd'][k], 1, a[0], a[1], k + 1,
                       face(k + 1, a)))
        if k > 0:
            a = arr_back[k - 1]
            ex.append((starts[k][0], starts[k][1], angle(k, starts[k]), rem['back'][k], 2, a[0], a[1], k - 1,
                       face(k - 1, a)))
        return ex
    zero = {'fwd': [0] * R, 'back': [0] * R}
    probe = build_part_mr(folders_[R - 1], grids[R - 1][1], per_room[R - 1], chests_per[R - 1],
                          exits_of(R - 1, zero), 1, True)
    tens = [e for e in probe[2]]
    tpos = None
    if probe[1]:
        # area del bersaglio = ultima area (con [4] = 1); primo nemico
        ta = probe[1][-1]
        first = struct.unpack_from('<i', ta, 0)[0]
        tpos = tens[first][:2] if struct.unpack_from('<i', ta, 0x10)[0] & 1 else None
    tpos = tpos or fars[R - 1]
    fwd, back = [0] * R, [0] * R
    # resto da arrivo in stanza j: j ultima -> fino al bersaglio; altrimenti fino a fwd[j] + fwd[j]
    for k in range(R - 2, -1, -1):
        j = k + 1
        a = arr_in[j]
        fwd[k] = int(round(dd(a, tpos))) if j == R - 1 else int(round(dd(a, fars[j]))) + fwd[j]
    for k in range(1, R):
        a = arr_back[k - 1]
        back[k] = int(round(dd(a, fars[k - 1]))) + fwd[k - 1]
    rem = {'fwd': fwd, 'back': back}
    parts, uid, tot_a, tot_e, tot_c, target_id, tpart = [], 1, 0, 0, 0, None, R - 1
    for k in range(R):
        part, areas, ens, chests, uid = build_part_mr(folders_[k], grids[k][1], per_room[k], chests_per[k],
                                                      exits_of(k, rem), uid, k == R - 1)
        for a in areas:
            if struct.unpack_from('<i', a, 0x10)[0] & 1 and target_id is None:
                target_id = ens[struct.unpack_from('<i', a, 0)[0]][2]
        poi_add(s['stageId'], k, ens, chests)
        parts.append(part)
        tot_a += len(areas)
        tot_e += len(ens)
        tot_c += len(chests)
    target_id = target_id or 80001
    hdr = struct.pack('<16i', 4674643, 16, R, starts[0][0], starts[0][1], 2, target_id, 1, tot_a, tot_e,
                      0, 1, tpart, 0, tot_c, 0)
    info = {'parts': R, 'folders': folders_, 'groups_per_room': [len(g) for g in per_room],
            'chests_per_room': chests_per, 'doubts': doubts}
    if links:
        info['links'] = links
    return hdr, parts, info, tot_e, tot_c


# Forzieri e nemici di ogni missione generata per il server (server/game_data/stage_poi.json,
# stesso formato di stage_poi.py: uid, enemyId/reward, kind, parte), in cfg['poi']
POI = {}


def poi_add(sid, part, ens, chests, random=(), target=None, mats=(), rate=None):
    d = POI.setdefault(str(sid), {'chests': [], 'enemies': []})
    if random and rate is not None:
        d['randomRate'] = rate                                      # chance to appear (entry chanceRate; server default 1/2)
    # chance squads (server stageRandomEnemies: removed with p 1/2), the target squad, the material spots (plan 2026-11-23)
    if random:
        d['random'] = d.get('random', []) + list(random)
    if target is not None:
        d['target'] = target
    if mats:
        d['materials'] = d.get('materials', []) + [{'materialId': m[2], 'number': m[3], 'map': part} for m in mats]
    d['enemies'] += [{'uid': e[7], 'enemyId': e[2], 'reward': e[6], 'map': part} for e in ens]
    d['chests'] += [{'uid': c[4], 'reward': c[2], 'kind': c[3], 'map': part} for c in chests]


report = []
for s in sorted(stages, key=lambda r: r['stageBinId']):
    num = s['stageBinId']
    if not (1 <= num <= cfg.get('max_mission', 10 ** 6)) or s['stageId'] >= 100000 or s['stageId'] in skip:
        continue
    q = quest_by_num.get(num, {})
    room_names = q.get('rooms') or [s['mapName']]
    if cfg.get('multiroom') and len(room_names) > 1:
        groups = parse_enemies(q)
        tname = (q.get('target') or '').strip()
        if tname and not any(g['target'] for g in groups):
            groups.append({'members': [(tname, 1)], 'target': True, 'room': room_names[-1]})
        hdr, parts, info, ne, nc = build_multi(s, q, room_names, groups)
        sid = s['stageId']
        open(os.path.join(out, 'mappoi_stg%05d.bin' % sid), 'wb').write(hdr)
        for k, p in enumerate(parts):
            open(os.path.join(out, 'mappoi_stg%05d_%02d.bin' % (sid, k)), 'wb').write(p)
        missing = [n for g in groups for n, _ in g['members'] if n.lower().strip() not in by_name]
        report.append(dict({'mission': num, 'stageId': sid, 'name': s['name'], 'room': room_names[0],
                            'folder': info['folders'][0], 'exact_room': room_names[0] in rooms,
                            'enemies': ne, 'chests': nc, 'unknown_enemies': sorted(set(missing)),
                            'rooms': room_names}, **info))
        continue
    first_room = room_names[0]
    folder = room_folder(first_room, s['worldId'])
    groups = parse_enemies(q)
    tname = (q.get('target') or '').strip()
    if tname and not any(g['target'] for g in groups):
        groups.append({'members': [(tname, 1)], 'target': True, 'room': first_room})
    if not groups:
        groups = [{'members': [('Shadow', 1)], 'target': True, 'room': first_room}]
    start, dist = walk_grid(folder)
    part, areas, ens, chests = build_part(folder, start, dist, groups, len(q.get('treasures', [])))
    target_id = next((e[2] for e in ens if 10000 <= e[2] < 20000), ens[-1][2] if ens else 80001)
    hdr = struct.pack('<16i', 4674643, 16, 1, start[0], start[1], 2, target_id, 1, len(areas), len(ens),
                      0, 1, 0, 0, len(chests), 0)
    sid = s['stageId']
    open(os.path.join(out, 'mappoi_stg%05d.bin' % sid), 'wb').write(hdr)
    open(os.path.join(out, 'mappoi_stg%05d_00.bin' % sid), 'wb').write(part)
    poi_add(sid, 0, ens, chests)
    missing = [n for g in groups for n, _ in g['members'] if n.lower().strip() not in by_name]
    report.append({'mission': num, 'stageId': sid, 'name': s['name'], 'room': first_room, 'folder': folder,
                   'exact_room': first_room in rooms, 'enemies': len(ens), 'chests': len(chests),
                   'unknown_enemies': sorted(set(missing))})
def apply_layout(folder, sp):
    """An event entry's «layout» (make-events.js genMapOf, from the record's genLayout: the start and the placement read on an
    original map of the same room or on the original footage): {room, start: [x, y], groups: [[x, y] | null per normal group],
    target: [[x, y] target, then its targetWith escorts], arena: [4 x [x, y]] (optional), source}. The room must be the room
    the entry resolves to (a layout read on another room is an error), and every point must be reachable from the start (the
    start's pixel component, as validate_maps.py). -> (start, dist, layout): dist = walking distance from that start to the room's
    grid points (the chests and the groups the layout leaves out keep their rules). No layout -> walk_grid as before."""
    start, dist = walk_grid(folder)
    lay = sp.get('layout')
    if not lay:
        return start, dist, None
    assert lay.get('room') == folder, 'stage %s: layout read on room %s, the entry resolves to %s' % (sp['stageId'], lay.get('room'), folder)
    pc = _pc_all[folder]
    s0 = tuple(lay['start'])
    pts = [s0] + [tuple(p) for p in (lay.get('groups') or []) if p] + [tuple(p) for p in (lay.get('target') or [])]
    lab0 = pc(*s0)
    assert lab0, 'stage %s: layout start %s not walkable in %s' % (sp['stageId'], s0, folder)
    for p in pts:
        assert pc(*p) == lab0, 'stage %s: layout point %s not reachable from the start %s in %s' % (sp['stageId'], p, s0, folder)
    return s0, geodesic(pc, set(dist), s0), lay


# ---------------------------------------------------------------- event quests with several areas
# make-events.js genAreasOf (Events Part 5, multi-room generator): entry["areas"] = [{room (khuxwiki area label), roomCodes,
# enemies (normal groups), chests, layout?}] in page order, "targetArea" (the last area), "targetWith" (the target's team),
# "backExits", "layoutSource". One MAP part per area, chained as the original multi-part maps of the same rooms: a forward exit in
# every area but the last, arriving at the next area's entry; the way back only with backExits (the originals have it between two
# different rooms, JP 69670 / 300510 / 720430, and not on a room repeated «x3» / «x5», JP 706830 / 69720). Per-area layout (all
# optional, read on original maps of the same room by the private builder; every point must be reachable from the area's entry):
# start [x, y] (area 0), arrive [x, y] (entry of area k > 0), exit [x, y] (forward door), back [x, y] + backArrive [x, y] (door of
# the way back and the arrival next to the previous area's forward door), exitAngle / backAngle, arriveFacing / backArriveFacing
# (1 or 2; the originals' 0 -> the side rule of build_multi, validate_maps wants 1 or 2) / startFacing, exitKeep true (the exit was
# seen reached in the game on a ledge our collision reading leaves out of the entry's component, user bench 07-12-2026 EV-0112 01/03:
# kept where it is, no snap, no reachability check), portalAt [[x, y]...] (the area's other doors in next order, a grid point of
# its walk; else the farthest-point rule), groups
# [[x, y] | null per normal group], target [[x, y] target, then its escorts], arena, chests [[x, y]...]. Without them: area 0 starts
# at the room's walk start, area k > 0 is entered next to its walk start (the back door), the forward door is the farthest point
# from the entry, groups along the walking distance, the target at the farthest point, chests as build_part. An exit closer than
# EXIT_KEEP to an enemy of its part is moved to the nearest point at least EXIT_KEEP from every enemy and 200 from the entry
# (validate_maps: an enemy within 96 of an exit is an error, within 200 a warning; JP 706830 has its portal on the enemy's spot):
# noted in the report doubts. Exit field4 = parts left from the destination to the target + 1 and dist = the straight-line route
# left to the target, as the original multi-part maps (706830, 713290). uids global over the parts (area, members, then chests).
EXIT_KEEP = 200
DOOR_OUT = 60   # I-512: an original door this far outside our walk mask is still reached in the client
BACK_GAP = 120  # I-397: least distance between an arrival and the doors of its part on a back-exit map (validate_maps TRIG 96)


# chest of a khuxwiki treasure code (TC template): reward row and record kind of the original story maps (844 quests whose page and
# map agree, 25-11-2026): a1 / a2 / a3 the orange chests (rows 80 / 81 / 82), h1 / h2 / h3 the green ones (90 / 91 / 92); another
# code (i1 / i2 item chests: their reward rows are lost) keeps a2, as before
DOOR_CHEST = (240, 0)        # chestAtDoors: a chest this far right of its door (HSE 10/9-10/15 hub, owner 18-12-2026)
CHEST_OF_CODE = {'a1': (80, 13), 'a2': (81, 15), 'a3': (82, 17), 'h1': (90, 7), 'h2': (91, 9), 'h3': (92, 11)}
CHEST_GAP = 80              # chests at least 2 grid steps apart (bench 25-11: the old (j * 7919) % n pick clustered them)
CHEST_WIDE = 140            # generated event areas, where the room allows (user 07-12; JP 740435: chests a median 142 apart)
CHEST_ENEMY = 120           # a chest this far from every enemy where the room allows (no chest on a team, user 07-12)
CHEST_ENEMY_MIN = 70        # ... at least this far (JP 740435: a Pretender stands 67-78 from its chest)
# I-405: the chest mimics (khuxwiki «Item Prize» rows) and their team kind in every original story map (1 + hidden bit 4)
MIMIC_NAMES = frozenset({'Pretender', 'Great Pretender', 'King Pretender'})
MIMIC_KIND = 5


# item chests (i1 / i2 / i3: kinds 1 / 3 / 5 on the original story maps) with a reward row given by the area (chestRewards
# {code: rewardId}: the medal of an event whose notice names its chests, make-events genDrops.chests, 25-11-2026)
ITEM_KIND = {'i1': 1, 'i2': 3, 'i3': 5}
# a prize chest with no reward row of its own (user 14-12-2026, after the scan of the original maps: ~870 prize chests): the
# original event prize rows 1628<g><t> (equal to the story rows 20<g><t>), t = the chest's tier as its look (i1 -> 0, i2 -> 1,
# i3 -> 2: 99% of the originals), g = Huey 0 / Louie 1 / Dewey 2 in turn over the quest's prize chests (the originals mix the
# three in about equal shares in every world, not by the target's attribute). Before: such a chest became a gauge chest (81, 15).
PRIZE_ROW = 162800
_prize_seq = [0]


def chest_of(codes, j, rewards=None):
    code = (codes[j] if j < len(codes) else '') or ''
    if rewards and code in rewards and code in ITEM_KIND:
        return (int(rewards[code]), ITEM_KIND[code])
    if code in ITEM_KIND:
        g = _prize_seq[0] % 3
        _prize_seq[0] += 1
        return (PRIZE_ROW + 10 * g + int(code[1]) - 1, ITEM_KIND[code])
    return CHEST_OF_CODE.get(code, (81, 15))


def spread_spots(spots, n, taken=(), gap=None):
    """n points of spots (sorted by walking distance from the entry) spread evenly along that distance, each at least gap (default
    CHEST_GAP) from the others and from taken; where the gap cannot be kept the nearest free point of the even pick is used."""
    out = []
    if not spots or n <= 0:
        return out
    gap = CHEST_GAP if gap is None else gap
    far = lambda p, pts: all(math.hypot(p[0] - q[0], p[1] - q[1]) >= gap for q in pts)  # noqa: E731
    for j in range(n):
        i0 = min(len(spots) - 1, int((j + 0.5) * len(spots) / n))
        order = sorted(range(len(spots)), key=lambda i: abs(i - i0))
        pick = next((spots[i] for i in order if spots[i] not in out and far(spots[i], out + list(taken))), None)
        if pick is None:
            pick = next((spots[i] for i in order if spots[i] not in out), None)
        if pick is None:
            break
        out.append(pick)
    return out


# a graph map's points come from footage (± ~150 units): snapped up to this far into the walk, every move noted in the doubts
GRAPH_SNAP = 600


def build_event_graph(sp):
    """A generated event map whose areas are joined by explicit doors (entry "graph": true, user 13-12-2026, EV-0030 «Score Big for
    Attack Boosts!»: the original is a hub, the Dark Forest Entrance with doors to every other area and every area back to it, read
    on the 2016 run video): not the chain of build_event_areas. Everything is given by the layout of each area (map units of its room):
      start [x, y] (area 0), groups [[x, y] per normal group], target [[x, y] target, then its escorts] (target area), chests
      [[x, y]...] (at most the area's «chests»), doors [{at: [x, y], to: area, arrive: [x, y] in that area, angle?, facing?}].
    Points are snapped into the walk component of the area's first entry (start / first arrival) at most SNAP_MAX (noted in the
    doubts); a point farther off is an error. The target area is sp['targetArea'] (default the last; 14-12-2026, Drybomber's
    Treasure Hunt Pt. 7: the start area holds the target, as 161 original JP maps whose header target part is not the last, e.g.
    story 216 with 2 parts and the target in part 0). Chance squads (area «chance» = indexes of its groups) are listed as the chain
    maps list them (POI random, server stageRandomEnemies). Exit field4 / route = the door graph's shortest way to the target (parts,
    straight lines), as the chain maps."""
    sid, areas = sp['stageId'], sp['areas']
    R, level = len(areas), sp.get('level', 1)
    tk = sp.get('targetArea', R - 1)
    assert 0 <= tk < R, 'stage %s: targetArea %s of %d' % (sid, tk, R)
    folders_ = []
    for a in areas:
        f = next((c for c in a.get('roomCodes', []) if usable_room(c)), None)
        assert f, 'stage %s: area «%s» has no room with a collision file (%s)' % (sid, a.get('room'), a.get('roomCodes'))
        folders_.append(f)
    lays = [dict(a.get('layout') or {}) for a in areas]
    for k, lay in enumerate(lays):
        assert lay.get('doors'), 'stage %s: graph area %d has no doors' % (sid, k)
        for d in lay['doors']:
            assert 0 <= d['to'] < R and d['to'] != k, 'stage %s: area %d door to %s' % (sid, k, d['to'])
    assert lays[0].get('start'), 'stage %s: graph map without a start' % sid
    doubts = []
    grids = [walk_grid(f) for f in folders_]
    pts = [set(g[1]) for g in grids]
    cents = [centroid(p) for p in pts]
    # the entries of each area: area 0 its start, every area the arrivals of the doors that lead into it
    arrivals = [[] for _ in range(R)]
    for k, lay in enumerate(lays):
        for d in lay['doors']:
            arrivals[d['to']].append(tuple(d['arrive']))
    entry0 = [tuple(lays[0]['start'])] + [arrivals[k][0] if arrivals[k] else None for k in range(1, R)]
    assert all(entry0), 'stage %s: an area no door leads into (%s)' % (sid, [k for k in range(R) if not entry0[k]])
    # the walk component of each area: the one of its first entry when walkable, else the room's main walk (walk_grid start),
    # where the entries themselves are snapped below
    labs = []
    for k in range(R):
        pc = _pc_all[folders_[k]]
        labs.append(pc(*entry0[k]) or pc(*grids[k][0]))
        assert labs[-1], 'stage %s: area %d: no walk component in %s' % (sid, k, folders_[k])

    def fix(k, p, what):
        """p snapped into area k's entry component (at most SNAP_MAX), noted when moved"""
        p = (int(p[0]), int(p[1]))
        if _pc_all[folders_[k]](*p) == labs[k]:
            return p
        q = snap_in(folders_[k], labs[k], p, GRAPH_SNAP)
        assert q, 'stage %s: area %d %s %s not walkable within %d of the entry component in %s' % (sid, k, what, p, GRAPH_SNAP, folders_[k])
        doubts.append('area %d: %s %s snapped to %s (%d units)' % (k, what, p, q, round(dd(p, q))))
        return q
    start = fix(0, lays[0]['start'], 'start')
    doors = []

    def door_at(k, d):
        """a door; «keep»: true leaves it where the layout puts it (a spot the player reaches in the game that our collision reading
        leaves out of the walk, e.g. the cottage stairs DW_0006_01_00 placed by the user 13-12: as exitKeep of the chain maps)"""
        if d.get('keep'):
            doubts.append('area %d: door to %d kept at %s (keep: outside our walk reading)' % (k, d['to'], tuple(d['at'])))
            return (int(d['at'][0]), int(d['at'][1]))
        return fix(k, d['at'], 'door to %d' % d['to'])
    def arrive_at(k, d):
        """the door's arrival in its area; «keepArrive»: true leaves it as placed (the cottage stairs are walkable in the game,
        user 13-12, though our collision reading leaves them out)"""
        if d.get('keepArrive'):
            doubts.append('area %d: arrival from %d kept at %s (keepArrive: outside our walk reading)' % (d['to'], k, tuple(d['arrive'])))
            return (int(d['arrive'][0]), int(d['arrive'][1]))
        return fix(d['to'], d['arrive'], 'arrival from %d' % k)
    for k, lay in enumerate(lays):
        doors.append([(door_at(k, d), d['to'], arrive_at(k, d), d) for d in lay['doors']])
    # the entry of an area (where its walk is measured from): its first arrival in its walk component; a kept arrival off the walk
    # (keepArrive) is passed over, else the first arrival snapped into the walk
    def entry_of(k):
        arr = [a for kk in range(R) for (_, n, a, _) in doors[kk] if n == k]
        return next((a for a in arr if _pc_all[folders_[k]](*a) == labs[k]), None) or fix(k, arr[0], 'entry')
    entry = [start] + [entry_of(k) for k in range(1, R)]
    dists = [geodesic(_pc_all[folders_[k]], pts[k], entry[k]) for k in range(R)]
    uid, placed = 1, []
    target_uid, random_uids = None, []
    for k in range(R):
        f, lay, pool = folders_[k], lays[k], dists[k]
        lay_g = [fix(k, p, 'group %d' % i) if p else None for i, p in enumerate(lay.get('groups') or [])]
        lay_t = [fix(k, p, 'target') for p in (lay.get('target') or [])]
        normal = [{'members': [(x['name'], x.get('n', 1), x.get('reward', 1), x.get('enemyId'), x.get('level')) for x in g]} for g in areas[k].get('enemies', [])]
        if lay.get('autoPlace'):
            # autoPlace (18-12-2026, side rooms / hubs read on the original videos): the doors come from the layout, the teams, the
            # target and the chests the layout leaves out are placed by the chain maps' walking-distance rule from the area's
            # entries, clear of the doors (EXIT_KEEP) and of every arrival into the area (START_KEEP)
            arr_k = [entry[k]] + [a for kk in range(R) for (_, n, a, _) in doors[kk] if n == k]
            dpts_k = [d for d, _, _, _ in doors[k]]
            pc_k = _pc_all[f]
            comp = {p: v for p, v in pool.items() if pc_k(*p) == labs[k]} or dict(pool)    # the area's entry component only
            auto = {p: v for p, v in comp.items() if all(dd(p, d) >= EXIT_KEEP for d in dpts_k) and all(dd(p, a) >= START_KEEP for a in arr_k)} or comp
            by_d_a = sorted(auto, key=lambda p: (auto[p], p))
            far = max(auto, key=lambda p: (auto[p], -p[1]))
            if k == tk and not lay_t:
                lay_t = [orig_target(f, auto, far)]
                doubts.append('area %d: target placed by the rule at %s' % (k, lay_t[0]))
            maxd = auto[far] or 1
            centres = list(lay_t) + [p for p in lay_g if p]
            lay_g += [None] * (len(normal) - len(lay_g))
            for i in range(len(normal)):
                if lay_g[i]:
                    continue
                left = sum(1 for j in range(i, len(normal)) if not lay_g[j])
                lay_g[i] = group_centre(by_d_a, auto, maxd * (i + 1) / (len(normal) + 0.5), None, centres, left)
                centres.append(lay_g[i])
            want_c = areas[k].get('chests', 0) - len(lay.get('chests') or [])
            if want_c > 0:
                taken_c = centres + list(lay.get('chests') or [])
                cands = sorted(auto, key=lambda p: (-auto[p], p))
                extra = []
                for c in cands:
                    if len(extra) >= want_c:
                        break
                    if all(dd(c, t) >= 200 for t in taken_c + extra):
                        extra.append(c)
                lay = dict(lay, chests=list(lay.get('chests') or []) + [list(c) for c in extra])
        assert len(lay_g) >= len(normal) and all(lay_g[:len(normal)]), 'stage %s: graph area %d: %d groups, %d placed' % (sid, k, len(normal), len([p for p in lay_g if p]))
        order = [(g, False, lay_g[i]) for i, g in enumerate(normal)]
        if k == tk:
            assert lay_t, 'stage %s: graph map without the target point' % sid
            order.append(({'members': [(sp['target'], 1, sp.get('targetReward', 1), sp.get('targetId'))]
                           + [(x['name'], x.get('n', 1), x.get('reward', 1), x.get('enemyId'), x.get('level')) for x in sp.get('targetWith', [])]}, True, lay_t[0]))
        recs, ens = [], []
        kinds = lay.get('kinds') or areas[k].get('kinds') or []
        for i, (g, is_t, (cx, cy)) in enumerate(order):
            near = sorted(pool, key=lambda p: ((p[0] - cx) ** 2 + (p[1] - cy) ** 2, p))
            members = []
            for m in g['members']:
                eid = (m[3] if len(m) > 3 and m[3] else None) or enemy_id(m[0], is_t and not members)
                members += [(eid, member_reward(m), (m[4] if len(m) > 4 and m[4] else None) or level)] * m[1]
            if not members:
                continue
            rec = bytearray(ARENA if is_t else NORMAL)
            struct.pack_into('<2i', rec, 0, len(ens), len(members))
            struct.pack_into('<i', rec, 0x14, uid)
            if is_t:
                target_uid = uid
            elif i in set(areas[k].get('chance') or ()):
                random_uids.append(uid)                             # chance squad, as the chain maps
            uid += 1
            kind = (lay.get('targetKind') or areas[k].get('targetKind')) if is_t else (kinds[i] if i < len(kinds) else None)
            if all(m[0] in MIMIC_NAMES for m in g['members']):
                kind = MIMIC_KIND
            if kind:
                struct.pack_into('<i', rec, 0x18, int(kind))
            if is_t:
                struct.pack_into('<8i', rec, 0x24, *([v for p in lay['arena'] for v in p] if lay.get('arena') else [0] * 8))
            mpts = member_points(near, len(members), None)
            for j, (eid, rw, lv) in enumerate(members):
                if is_t and j < len(lay_t):
                    x, y = lay_t[j]
                elif j == 0:
                    x, y = cx, cy
                else:
                    x, y = mpts[j]
                ens.append((x, y, eid, 1, 1, lv, rw, uid))
                uid += 1
            recs.append(bytes(rec))
        for d, n, a, _ in doors[k]:
            g_ = min(ens, key=lambda e: dd(d, e)) if ens else None
            if g_ and dd(d, g_) < EXIT_KEEP:
                doubts.append('area %d: door to %d at %s has an enemy %d units away (kept: explicit layout)' % (k, n, d, round(dd(d, g_))))
        chests = []
        codes = areas[k].get('chestCodes') or []
        crw = areas[k].get('chestRewards') or {}
        for c in (lay.get('chests') or [])[:areas[k].get('chests', 0)]:
            c = fix(k, c, 'chest')
            chests.append((c[0], c[1]) + chest_of(codes, len(chests), crw) + (uid,))
            uid += 1
        if len(chests) < areas[k].get('chests', 0):
            doubts.append('area %d: %d chests placed of %d (the layout names fewer)' % (k, len(chests), areas[k].get('chests', 0)))
        taken = {(e[0], e[1]) for e in ens} | {(c[0], c[1]) for c in chests}
        dpts = [d for d, _, _, _ in doors[k]]
        by_d = sorted(pool, key=lambda p: pool[p])
        mats = material_spots(areas[k].get('materials'), [p for p in by_d[len(by_d) // 4:] if p not in taken and all(dd(p, d) >= EXIT_KEEP for d in dpts)])
        if lay.get('materials'):
            mats = [tuple(lay['materials'][j]) + tuple(m[2:]) if j < len(lay['materials']) and lay['materials'][j] else m for j, m in enumerate(mats)]  # null = the rule's spot
        placed.append((recs, ens, chests, mats))
    # route left to the target over the door graph (Dijkstra on straight lines: entry of the area -> door -> arrival ...)
    t_recs, t_ens = placed[tk][0], placed[tk][1]
    tpos = t_ens[struct.unpack_from('<i', t_recs[-1], 0)[0]][:2]
    INF = 10 ** 12
    rem, steps = [INF] * R, [INF] * R
    rem[tk], steps[tk] = int(round(dd(entry[tk], tpos))), 0
    for _ in range(R):
        for k in range(R):
            for d, n, a, _ in doors[k]:
                if rem[n] < INF:
                    r_ = int(round(dd(entry[k], d) + dd(a, entry[n]))) + rem[n]
                    if r_ < rem[k]:
                        rem[k] = r_
                    steps[k] = min(steps[k], steps[n] + 1)
    assert all(r < INF for r in rem), 'stage %s: an area with no way to the target (%s)' % (sid, [k for k in range(R) if rem[k] >= INF])
    face = lambda k, p: 1 if cents[k][0] < p[0] else 2  # noqa: E731
    parts, tot_a, tot_e, tot_c, target_id = [], 0, 0, 0, None
    for k in range(R):
        f = folders_[k]
        recs, ens, chests, mats = placed[k]
        ex = []
        for d, n, a, raw in doors[k]:
            ang = raw.get('angle', exit_angle(f, pts[k], d, cents[k]))
            fac = raw.get('facing') if raw.get('facing') in (1, 2) else face(n, a)
            ex.append((d[0], d[1], ang, rem[n] + int(round(dd(a, entry[n]))), steps[n] + 1, a[0], a[1], n, fac))
        npcs = [(e[0] + 5, e[1] - 10, PORTAL_EXIT) for e in ex] if f in PORTAL_ROOMS else []
        # the area's NPCs and map objects (layout npcs [{id, at, type?, facing?, talk?, talk2?}], 14-12-2026: the Cheshire Cat and
        # Alice of Hide-and-Seek with Alice: Legendary with their talks, the opened trunk door 5520 of the Fork in the Road, read on
        # the original run video): as the original maps write them (type 3 = talks, 4 = an object)
        npcs += [(n['at'][0], n['at'][1], n['id'], n.get('type', 3), n.get('facing', 1), n.get('talk', 0), n.get('talk2', 0))
                 for n in (lays[k].get('npcs') or [])]
        parts.append(mr_body(f, ex, recs, ens, chests, npcs, mats))
        if k == tk:
            target_id = ens[struct.unpack_from('<i', recs[-1], 0)[0]][2]
        poi_add(sid, k, ens, chests, mats=mats)
        tot_a, tot_e, tot_c = tot_a + len(recs), tot_e + len(ens), tot_c + len(chests)
    poi_add(sid, tk, [], [], random_uids, target_uid if random_uids else None, rate=sp.get('chanceRate'))
    hdr = struct.pack('<16i', 4674643, 16, R, start[0], start[1], lays[0]['startFacing'] if lays[0].get('startFacing') in (0, 1, 2) else 2, target_id, 1, tot_a, tot_e,
                      0, level, tk, 0, tot_c, sum(len(p[3]) for p in placed))
    return hdr, parts, {'parts': R, 'folders': folders_, 'graph': True, 'groups_per_room': [len(p[0]) for p in placed],
                        'chests_per_room': [len(p[2]) for p in placed], 'doubts': doubts, 'start': 'layout',
                        'doors': [[(n, list(d)) for d, n, _, _ in doors[k]] for k in range(R)]}, tot_e, tot_c


EXIT_TRIGGER = 96  # the client takes an exit within this distance (docs/notes/mappe_storia.md, bench 991001)


def door_shuts(folder, label, door, entry, pts):
    """True when a player who enters at entry cannot go past the door without taking it: with the door's trigger disc closed, the
    entry keeps less than half of the walk points it reaches on foot with the door open (I-539, 5★ Evolve Medals: Magic: way back
    to Scarab Sands at (2896, 1906), arrival at (3306, 1922), the whole Desert Dusk beyond the door). Islands joined only by jumps
    are left out: the walk to them is not known here"""
    import numpy as np
    from scipy import ndimage
    if not entry or dd(door, entry) <= EXIT_TRIGGER:
        return False
    q = 4                                                        # a quarter of the resolution: corridors here are 33 units or more
    free = _pc_all[folder].lab[::q, ::q] == label
    yy, xx = np.ogrid[:free.shape[0], :free.shape[1]]
    shut = free & ((xx * q - door[0]) ** 2 + (yy * q - door[1]) ** 2 > EXIT_TRIGGER ** 2)
    far = [p for p in pts if dd(p, door) > EXIT_TRIGGER + REACH_TOL]

    def reached(mask):
        comp, t = ndimage.label(mask, np.ones((3, 3)))[0], REACH_TOL // q

        def at(p):
            x, y = int(p[0]) // q, int(p[1]) // q
            y0, x0 = max(0, y - t), max(0, x - t)
            win = comp[y0:y + t + 1, x0:x + t + 1]
            ys, xs = np.nonzero(win)
            if not len(ys):
                return 0
            j = int(((ys + y0 - y) ** 2 + (xs + x0 - x) ** 2).argmin())
            return int(win[ys[j], xs[j]])
        e = at(entry)
        return sum(at(p) == e for p in far) if e else 0
    return reached(shut) < reached(free) / 2


def build_event_areas(sp):
    sid, areas = sp['stageId'], sp['areas']
    R, level = len(areas), sp.get('level', 1)
    tk = sp.get('targetArea', R - 1)
    assert tk == R - 1, 'stage %s: the target must be in the last area (targetArea %s of %d)' % (sid, tk, R)
    back = bool(sp.get('backExits'))
    # the areas each area's exits lead to: `next` of a branched map (HSC pages with one path per attribute, 16-11-2026, after JP
    # 300370 / 300390 / 300400: a start part with three exits, three chains, one common target part), else the following area
    nxt = [list(a['next']) if a.get('next') else ([k + 1] if k < R - 1 else []) for k, a in enumerate(areas)]
    assert all(n > k and n < R for k, ns in enumerate(nxt) for n in ns), 'stage %s: next must name later areas (%s)' % (sid, nxt)
    assert all(nxt[k] for k in range(R - 1)) and not nxt[R - 1], 'stage %s: every area but the last needs a next (%s)' % (sid, nxt)
    # portals (I-397 follow-up, user 07-12, khuxwiki «a portal behind the Cannon Guns leads straight to the target»): an area whose
    # next is [k + 1, *portals] keeps the chain (the way back follows it); only a branched map (HSC paths) has no way back
    portal_chain = all(ns[:1] == [k + 1] and ns[1:] == list(areas[k].get('portals') or []) for k, ns in enumerate(nxt[:R - 1]))
    branched = any(len(ns) > 1 or ns != [k + 1] for k, ns in enumerate(nxt[:R - 1]))
    assert not (back and branched and not portal_chain), 'stage %s: backExits on a branched map' % sid
    folders_ = []
    for a in areas:
        f = next((c for c in a.get('roomCodes', []) if usable_room(c)), None)
        assert f, 'stage %s: area «%s» has no room with a collision file (%s)' % (sid, a.get('room'), a.get('roomCodes'))
        folders_.append(f)
    lays = [dict(a.get('layout') or {}) for a in areas]
    for k, lay in enumerate(lays):
        assert not lay.get('room') or lay['room'] == folders_[k], 'stage %s: area %d layout read on room %s, the area resolves to %s' % (sid, k, lay['room'], folders_[k])
    grids = [walk_grid(f) for f in folders_]
    pts = [set(d) for _, d in grids]
    cents = [centroid(p) for p in pts]
    doubts = []
    tp = lambda v: tuple(v) if v else None  # noqa: E731
    # original room points (ORIG, 04-12-2026): what the layout leaves out comes from the original maps of the same rooms, then the
    # world_links doors; a point must be walkable in the room's walk component (a door is snapped at most SNAP_MAX), else the next
    # candidate; none -> the old rules below. Sources in the report: start, doors (forward edges in order), backDoors
    main = [_pc_all[f](*grids[k][0]) for k, f in enumerate(folders_)]
    ok_in = lambda k, p: bool(main[k]) and _pc_all[folders_[k]](*p) == main[k]  # noqa: E731
    src_start = 'layout' if lays[0].get('start') else 'rule'
    if not lays[0].get('start'):
        s0 = orig_start(folders_, lambda x, y: ok_in(0, (x, y)))
        if s0:
            lays[0]['start'] = [s0[0], s0[1]]
            if 'startFacing' not in lays[0] and s0[2] in (0, 1, 2):
                lays[0]['startFacing'] = s0[2]
            src_start = 'original'
    arrived = {k for k in range(1, R) if lays[k].get('arrive')}
    src_doors, src_back, branch_pts = [], [], {}
    off_main = set()  # areas entered on an original arrival off their main walk component (original_arrival / original_island)

    def door_cands(k, n, avoid=(), back_=False):
        """[(source, door, angle, arrival, facing)] for a door of area k toward area n: the original doors (arrival walkable in n),
        then the world_links door (arrival next to the door of n toward k); every door snapped into k's walk component.
        User bench 07-12 (EV-0083 4003796: an exit in the middle of the plaza): with no such door, any original door of the room
        toward another room ('original_any': a real door of the art, never a rule point while one exists), the farthest from the
        area's entry for a forward door (at least HUB_GAP from it: a one-door room keeps that door for the way back), the nearest for
        a way back; with none of these, an original door toward n that our collision reading puts on an island of the room (a ledge
        the client reaches by a drop or a jump, EV-0112 01/03 rooftop: the user stood there) is kept where it is ('original_island',
        exitKeep / backKeep) rather than a rule point in the middle of the floor"""
        out_ = []
        for d, ang, arr, fac in orig_doors(folders_[k], folders_[n]):
            q = snap_in(folders_[k], main[k], d)
            if q and ok_in(n, arr) and all(dd(q, a_) >= HUB_GAP for a_ in avoid):
                out_.append(('original', q, ang, arr, fac))
        if not out_:
            # user 08-12 (the original maps are the safe reference): the original door toward n is trusted over our collision
            # reading. A door on an island of our reading, or with no walkable pixel near it, is kept where the original map has
            # it ('original_island', exitKeep / backKeep); a door in the walk whose original arrival in n falls off n's main
            # component keeps that arrival ('original_arrival'; the area's enemies are placed from the nearest main point, anchor)
            for d, ang, arr, fac in orig_doors(folders_[k], folders_[n]):
                qm = snap_in(folders_[k], main[k], d)
                q = qm or island_px(folders_[k], d) or tuple(d)
                if not all(dd(q, a_) >= HUB_GAP for a_ in avoid):
                    continue
                a2 = arr if _pc_all[folders_[n]](*arr) else island_px(folders_[n], arr)
                if not a2:
                    continue
                out_.append(('original_arrival' if qm else 'original_island', q, ang, tuple(a2), fac))
                break
        wf, wb = wl_door_pair(folders_[k], folders_[n]) if folders_[k] != folders_[n] else (None, None)
        q = snap_in(folders_[k], main[k], wf) if wf else None
        if q and all(dd(q, a_) >= HUB_GAP for a_ in avoid):
            qb = snap_in(folders_[n], main[n], wb) if wb else None
            g_ = min(pts[n], key=lambda p_: (dd(p_, qb), p_)) if qb else None    # arrival_near walks the grid from a grid point
            out_.append(('world_links', q, None, arrival_near(g_, pts[n], folders_[n]) if g_ else None, None))
        if not out_ and back_:
            # I-552 (970540, Merchant's Dwelling 2nd floor): the original way back can be closer than HUB_GAP to the forward door
            # (stairs 314-381 units from it in the 25 original maps); it is still the way back, before any door toward another room
            for d, ang, arr, fac in orig_doors(folders_[k], folders_[n]):
                q = snap_in(folders_[k], main[k], d)
                if q and ok_in(n, arr) and all(dd(q, a_) >= EXIT_KEEP for a_ in avoid):
                    out_.append(('original', q, ang, arr, fac))
        if not out_:
            ent = tp(lays[k].get('start') if k == 0 else lays[k].get('arrive')) or grids[k][0]
            anyc = []
            for e in (ORIG or {}).get('rooms', {}).get(folders_[k], {}).get('exits', []):
                if e[0] == folders_[n]:
                    continue
                q = snap_in(folders_[k], main[k], (e[1], e[2]))
                if q and all(dd(q, a_) >= HUB_GAP for a_ in avoid) and (back_ or dd(q, ent) >= HUB_GAP):
                    anyc.append((dd(q, ent), q, e[3]))
            if anyc:
                _, q, ang = (min if back_ else max)(anyc, key=lambda t: (t[0], t[1]))
                out_.append(('original_any', q, ang, None, None))
        return out_
    fwd_src = [None] * R  # source of the forward door of each area (layout / original / world_links / rule)
    for k in range(R):
        taken = []
        for j, n in enumerate(nxt[k]):
            if j == 0 and lays[k].get('exit'):
                fwd_src[k] = 'layout'
                src_doors.append('layout')
                taken.append(tuple(lays[k]['exit']))
                continue
            pa_ = lays[k].get('portalAt') or []
            if j > 0 and j - 1 < len(pa_) and pa_[j - 1]:
                # the layout's own point for this door (portalAt, the doors after the first in next order) wins over the original
                # doors of the room (owner 18-12-2026, HSE 10/9-10/15: the three portals stacked at the right of the Garden Maze)
                src_doors.append('layout')
                taken.append(tuple(pa_[j - 1]))
                continue
            c = next(iter(door_cands(k, n, taken)), None)
            if not c:
                if j == 0:
                    fwd_src[k] = 'rule'
                src_doors.append('rule')
                continue
            if j == 0:
                fwd_src[k] = c[0]
            src_doors.append(c[0])
            taken.append(c[1])
            if j == 0:
                lays[k]['exit'] = list(c[1])
                if c[2] is not None:
                    lays[k]['exitAngle'] = c[2]
                if c[0] == 'original_island':
                    lays[k]['exitKeep'] = True
            else:
                branch_pts[(k, j)] = c[1]
            if n not in arrived and c[3]:
                lays[n]['arrive'] = list(c[3])
                if _pc_all[folders_[n]](*c[3]) != main[n]:
                    off_main.add(n)
                if c[4] in (1, 2) and 'arriveFacing' not in lays[n]:
                    lays[n]['arriveFacing'] = c[4]
                arrived.add(n)
    if back:
        for k in range(1, R):
            if lays[k].get('back'):
                src_back.append('layout')
                continue
            fwd_k = [tuple(lays[k]['exit'])] if lays[k].get('exit') else []
            cs = [c for c in door_cands(k, k - 1, fwd_k, back_=True) if c[3] or c[0] == 'original_any']
            # I-539: the door and the arrival may come from two original maps; a way back that shuts the arrival off is passed over
            # (all of them do: the first, as before)
            c = next((c for c in cs if not door_shuts(folders_[k], main[k], c[1], lays[k].get('arrive'), pts[k])), cs[0] if cs else None)
            if not c:
                src_back.append('rule')
                continue
            src_back.append(c[0])
            lays[k]['back'] = list(c[1])
            if c[2] is not None:
                lays[k]['backAngle'] = c[2]
            if c[0] == 'original_island':
                lays[k]['backKeep'] = True
            # user 07-12 (EV-0112 01/03 Bazaar): the arrival back into k-1 must be next to the door the player left k-1 by. An
            # original arrival belongs to an original door of k-1 toward k; when k-1's forward door is a rule / world_links door
            # elsewhere in the room (no original door that way), that arrival sat on the other side of the room (next to the portal),
            # so the way back lands next to the forward door instead (arrival_near, below)
            if not lays[k].get('backArrive') and fwd_src[k - 1] in ('original', 'original_island', 'original_arrival', 'layout') and c[3]:
                lays[k]['backArrive'] = list(c[3])
                if c[4] in (1, 2):
                    lays[k]['backArriveFacing'] = c[4]
    entry =[tp(lays[0].get('start')) or grids[0][0]] + [tp(lays[k].get('arrive')) or arrival_near(grids[k][0], pts[k], folders_[k]) for k in range(1, R)]
    # anchor: where the area's walk is measured from (enemy order, pools); the entry itself, or for an original arrival off the main
    # component of our reading (off_main) the nearest main pixel: the enemies stay on the room's main walk, not on the island
    anchor = [snap_in(folders_[k], main[k], entry[k], 10 ** 6) if k in off_main else entry[k] for k in range(R)]
    for k in sorted(off_main):
        doubts.append('area %d: arrival %s kept on the original arrival (off the main walk of our collision reading); walk measured from %s'
                      % (k, entry[k], anchor[k]))
    dists = []
    for k in range(R):
        pc = _pc_all[folders_[k]]
        lab0 = pc(*anchor[k])
        assert lab0, 'stage %s: area %d entry %s not walkable in %s' % (sid, k, entry[k], folders_[k])
        lay = dict(lays[k])
        # a door of an original map sits at the room's edge, often outside the walkable component (free space > reach_radius):
        # snapped to the nearest pixel of the entry's component, as door_px does for the story doors (noted when moved)
        for x in ('exit', 'back'):
            if lay.get(x + 'Keep') and lay.get(x):
                doubts.append('area %d: %s door %s kept on the original door (%sKeep: outside the entry component of our collision '
                              'reading)' % (k, x, tuple(lay[x]), x))
                continue
            if lay.get(x) and not (0 <= lay[x][1] < pc.lab.shape[0] and 0 <= lay[x][0] < pc.lab.shape[1] and pc.lab[lay[x][1], lay[x][0]] == lab0):
                import numpy as np
                ys, xs = np.nonzero(pc.lab == lab0)
                j = int(np.argmin((xs - lay[x][0]) ** 2 + (ys - lay[x][1]) ** 2))
                q = (int(xs[j]), int(ys[j]))
                doubts.append('area %d: %s door %s snapped to the walkable %s (%d units)' % (k, x, tuple(lay[x]), q, round(dd(q, lay[x]))))
                lay[x] = list(q)
        lays[k] = lay
        pp = [tp(lay.get(x)) for x in ('exit', 'back') if lay.get(x) and not lay.get(x + 'Keep')]
        pp += [tuple(p) for p in (lay.get('groups') or []) if p]
        pp += [tuple(p) for p in (lay.get('target') or [])] + [tuple(p) for p in (lay.get('chests') or [])]
        for p in pp:
            assert pc(*p) == lab0, 'stage %s: area %d layout point %s not reachable from the entry %s in %s' % (sid, k, p, entry[k], folders_[k])
        dists.append(geodesic(pc, pts[k], anchor[k]))
    # doors: forward door of k < R-1, back door of k > 0 (backExits), arrival back into k-1 next to its forward door
    fwd = [(tp(lays[k].get('exit')) or max(dists[k], key=lambda p: (dists[k][p], -p[1]))) if k < R - 1 else None for k in range(R)]
    # the other doors of a branch area (next[1:]): far from the entry and HUB_GAP apart from its other doors (fewer apart: the
    # farthest points left); doors[k] = [(point, area)] in next order
    doors = []
    pc_ok = lambda k, p: p in dists[k]  # noqa: E731  (a grid point of the area's walk)
    for k in range(R):
        ds = [(fwd[k], nxt[k][0])] if nxt[k] else []
        for j, n in enumerate(nxt[k][1:], 1):
            if (k, j) in branch_pts:
                ds.append((branch_pts[(k, j)], n))
                continue
            # layout portalAt [[x, y]...] (the other doors of the area in next order, user bench 07-12 EV-0112 01/03: with the forward
            # door moved off the farthest point the portal would have taken it, away from its Cannon Gun team)
            pa = (lays[k].get('portalAt') or [])
            if j - 1 < len(pa) and pa[j - 1]:
                # snapped to the area's walk grid (dists): a point off the 80-unit grid used to fall back to the farthest point
                q_ = tuple(pa[j - 1]) if pc_ok(k, tuple(pa[j - 1])) else min(dists[k], key=lambda p_: (dd(p_, pa[j - 1]), p_))
                if dd(q_, pa[j - 1]) <= 2 * GRID:
                    ds.append((q_, n))
                    continue
            taken = [d for d, _ in ds]
            cand = sorted(dists[k], key=lambda p: (-dists[k][p], p))
            q = next((c for c in cand if all(dd(c, t) >= HUB_GAP for t in taken)), None) or next(
                (c for c in cand if all(dd(c, t) >= 200 for t in taken)), cand[0])
            ds.append((q, n))
        doors.append(ds)
    bdoor = [(tp(lays[k].get('back')) or grids[k][0]) if back and k > 0 else None for k in range(R)]
    def back_arrival(k):
        """arrival of the way back into area k, next to its forward door: arrival_near walks the 80-unit grid, which can be empty
        around a door at the end of a narrow walkway (EV-0112 01/03 rooftop AG_0002_00_00: the next grid points 1440 units from the
        door, user 07-12 «rooms not in order»); then a walkable pixel of the main component STEP_IN grid steps in from the door,
        toward the area's entry"""
        p = arrival_near(fwd[k], pts[k], folders_[k])
        if dd(p, fwd[k]) <= 2 * STEP_IN * GRID:
            return p
        e_ = entry[k] if k < len(entry) else grids[k][0]
        L = dd(fwd[k], e_) or 1
        for t in range(STEP_IN * GRID, 3 * GRID - 1, -GRID // 2):
            q = (int(round(fwd[k][0] + (e_[0] - fwd[k][0]) * t / L)), int(round(fwd[k][1] + (e_[1] - fwd[k][1]) * t / L)))
            q = snap_in(folders_[k], main[k], q, 2 * GRID)
            if q and dd(q, fwd[k]) > 120:
                doubts.append('area %d: way-back arrival %s on a walkable pixel %d units from the forward door (no grid point near it)'
                              % (k, q, round(dd(q, fwd[k]))))
                return q
        return p
    barr = [(tp(lays[k + 1].get('backArrive')) or back_arrival(k)) if back and k < R - 1 else None for k in range(R)]
    # I-397 (07-12-2026, back exits on every multi-area map): an arrival must be more than 96 from every exit of its part
    # (validate_maps TRIG, else the player leaves again at once): the back door keeps BACK_GAP from the part's entry and from the
    # arrival of the way back; the arrival of the way back keeps it from the part's forward and back doors. A point too close moves
    # to the nearest reachable point of the part (dists) that keeps the gap from all of them (noted in the report doubts)
    def keep_gap(k, p, avoid, what):
        if p is None or all(dd(p, a) > BACK_GAP for a in avoid if a):
            return p
        cand = [q for q in dists[k] if all(dd(q, a) > BACK_GAP for a in avoid if a)]
        if not cand:
            return p
        q = min(cand, key=lambda q: (dd(q, p), q))
        doubts.append('area %d: %s %s moved to %s (%d units): too close to an arrival or a door' % (k, what, tuple(p), q, round(dd(q, p))))
        return q
    def orig_back(k, ens):
        """I-512: a back door that keep_gap moved goes back on the original door toward the area before. That door can lie a few
        units past the edge of our walk mask (the client reaches it), and on the mask it was too close to the arrival; the point
        farther inside stands on the player's way and sends them back (4003795 area 8). Done after the placement, which stays the
        same (the map reviews keep their «old» points). None: no original door far enough from the arrivals and the enemies"""
        for gap in (BACK_GAP, 100):
            for d_, *_r in orig_doors(folders_[k], folders_[k - 1]):
                if (island_px(folders_[k], d_, DOOR_OUT) and all(dd(d_, a) > gap for a in (entry[k], barr[k]) if a)
                        and all(dd(d_, e) >= EXIT_KEEP for e in ens)):
                    return tuple(d_)
        return None
    snapped = {}
    if back:
        for k in range(R):
            snapped[k] = bdoor[k]
            # a back door kept on the original door (backKeep, an island of our reading) stays there
            bdoor[k] = bdoor[k] if lays[k].get('backKeep') else keep_gap(k, bdoor[k], [entry[k], barr[k]], 'back door')
            barr[k] = keep_gap(k, barr[k], [fwd[k], bdoor[k]] + [d for d, _ in doors[k][1:]], 'back arrival')
    # the team that guards a portal (area `shortcutGuard`: an enemy name of the area, khuxwiki «a portal behind the Cannon Guns»):
    # its centre in front of the portal, EXIT_KEEP..EXIT_KEEP+150 from it and nearer the entry than the portal, so the player meets
    # the team before reaching the portal (the layout's own point for that team wins)
    for k in range(R):
        guard = areas[k].get('shortcutGuard')
        if not guard or len(doors[k]) < 2:
            continue
        gi = next((i for i, g in enumerate(areas[k].get('enemies', [])) if any(x.get('name') == guard for x in g)), None)
        lg = list(lays[k].get('groups') or [])
        if gi is None or (gi < len(lg) and lg[gi]):
            continue
        portal = doors[k][1][0]
        pd_ = dists[k].get(portal, max(dists[k].values()))
        # the keep-out of the area's entry and of the arrival of the way back (as every team: max(hitRadius, START_KEEP))
        rk = keep_radius([x.get('enemyId') for x in areas[k]['enemies'][gi]])
        keep_pts = [entry[k]] + ([barr[k]] if barr[k] else [])
        cand = [p for p in dists[k] if EXIT_KEEP <= dd(p, portal) <= EXIT_KEEP + 150 and dists[k][p] < pd_
                and all(dd(p, e) >= rk for e in keep_pts)]
        if not cand:
            doubts.append('area %d: no spot in front of the portal %s for the %s team (placed by the rules)' % (k, tuple(portal), guard))
            continue
        p = min(cand, key=lambda q: (abs(dd(q, portal) - EXIT_KEEP - 40), q))
        lg += [None] * (gi + 1 - len(lg))
        lg[gi] = [p[0], p[1]]
        lays[k]['groups'] = lg
    uid, parts, placed, covers = 1, [], [], []
    random_uids, target_uid = [], None
    for k in range(R):
        f, dist, lay = folders_[k], dists[k], lays[k]
        ex_pts = [p for p in (fwd[k], bdoor[k]) if p] + [d for d, _ in doors[k][1:]]
        # keep-out (04-12-2026): no enemy within max(hitRadius, START_KEEP) of the area's entry (start / arrival) and of the arrival
        # of the way back into it; the exits keep KEEP_OUT; keep_levels: the exits' radius shrinks first (KEEP_OUT fallback)
        ids_k = [x.get('enemyId') for g in areas[k].get('enemies', []) for x in g]
        if k == tk:
            ids_k += [sp.get('targetId')] + [x.get('enemyId') for x in sp.get('targetWith', [])]
        rh = keep_radius(ids_k)
        keep_pts = [entry[k]] + ([barr[k]] if barr[k] else [])
        # narrow rooms (room_cover, 06-12-2026): the wider placement pool, its original team / chest points preferred
        pdist, prefer = place_pool(f, anchor[k], dist)
        if prefer:
            covers.append((k, prefer['cover'], len(pdist)))
        pool = dict(pdist)
        for r, rk, least in keep_levels(rh):
            pool = {p: v for p, v in pdist.items() if all(dd(p, e) >= r for e in ex_pts) and all(dd(p, e) >= rk for e in keep_pts)}
            if len(pool) >= least:
                break
        pool = pool or dict(pdist)
        far = max(pool, key=lambda p: (pool[p], -p[1]))
        if k == tk and not lay.get('target'):
            far = orig_target(f, pool, far)      # the target on an original team point (I-411)
        maxd = pool[far] or 1
        by_d = sorted(pool, key=lambda p: pool[p])
        normal = [{'members': [(x['name'], x.get('n', 1), x.get('reward', 1), x.get('enemyId'), x.get('level')) for x in g]} for g in areas[k].get('enemies', [])]
        order = [(g, False) for g in normal]
        if k == tk:
            order.append(({'members': [(sp['target'], 1, sp.get('targetReward', 1), sp.get('targetId'))]
                           + [(x['name'], x.get('n', 1), x.get('reward', 1), x.get('enemyId'), x.get('level')) for x in sp.get('targetWith', [])]}, True))
        lay_g, lay_t = list(lay.get('groups') or []), [tuple(p) for p in lay.get('target') or []]
        # team centres taken (06-12-2026): the target's spot and the layout centres first, then every group placed
        recs, ens = [], []
        centres = ([tuple(lay_t[0]) if lay_t else far] if k == tk else []) + [tuple(p) for p in lay_g if p]
        for i, (g, is_t) in enumerate(order):
            if is_t:
                cx, cy = lay_t[0] if lay_t else far
            elif i < len(lay_g) and lay_g[i]:
                cx, cy = lay_g[i]
            else:
                want = maxd * (i + 1) / (len(order) + 0.5)
                left = sum(1 for i2, (_, t2) in enumerate(order) if i2 >= i and not t2 and not (i2 < len(lay_g) and lay_g[i2]))
                cx, cy = group_centre(by_d, pool, want, prefer, centres, left)
                centres.append((cx, cy))
            near = sorted(pool, key=lambda p: ((p[0] - cx) ** 2 + (p[1] - cy) ** 2, p))
            members = []
            for m in g['members']:
                eid = (m[3] if len(m) > 3 and m[3] else None) or enemy_id(m[0], is_t and not members)
                members += [(eid, member_reward(m), (m[4] if len(m) > 4 and m[4] else None) or level)] * m[1]  # a member's own level (HSC page «LV n»)
            if not members:
                continue
            rec = bytearray(ARENA if is_t else NORMAL)
            struct.pack_into('<2i', rec, 0, len(ens), len(members))
            struct.pack_into('<i', rec, 0x14, uid)
            if is_t:
                target_uid = uid
            elif i in set(areas[k].get('chance') or ()):
                random_uids.append(uid)                             # chance squad (plan 2026-11-23-chance-spawns-materials)
            uid += 1
            # team kind (record +0x18, default 1): 1 + bit 1 CAUTION (label over the enemy on the field, red-purple swirl, the team
            # strikes first) + bit 2 hidden; khuxwiki {{caution}} teams are 2 / 4 in the JP story maps (bench 11-11). layout
            # 'kinds' gives one value per normal group, 'targetKind' the target team's
            # (the area's own `kinds` / `targetKind`: make-events.js genAreasOf from the khuxwiki {{caution}} rows, 04-12-2026)
            kinds = lay.get('kinds') or areas[k].get('kinds') or []
            kind = (lay.get('targetKind') or areas[k].get('targetKind')) if is_t else (kinds[i] if i < len(kinds) else None)
            # mimics (I-405, tester 07-12 «pretender enemies that don't require being opened to fight»): a team made only of
            # Pretender-type members is a hidden «Item Prize» chest, kind 5 = 1 + hidden (bit 2), as EVERY Pretender team of the
            # 1,444 original story maps (Pretender 95, Great 69, King 32, the target teams too; never with the CAUTION bit): the
            # battle starts when the chest is opened. Before: 1 (a plain enemy on the field) or 2 (a khuxwiki {{caution}} row:
            # it struck first)
            mem_names = [m[0] for m in g['members']]  # the target team's members include its targetWith escorts
            if mem_names and all(n in MIMIC_NAMES for n in mem_names):
                kind = MIMIC_KIND
            if kind:
                struct.pack_into('<i', rec, 0x18, int(kind))
            # team polygon of a normal group from the original layout ('polys', 4 points per group, as JP 706830: the guard teams
            # carry their zone; zeros otherwise, as before)
            polys = lay.get('polys') or []
            if not is_t and i < len(polys) and polys[i]:
                struct.pack_into('<8i', rec, 0x24, *[v for p in polys[i] for v in p])
            if is_t:
                if lay.get('arena'):
                    struct.pack_into('<8i', rec, 0x24, *[v for p in lay['arena'] for v in p])
                # else no arena polygon (all zeros), as the originals of these rooms (JP 706830 / 69720 / 720430 / 300510): the
                # target battle starts on contact (a 120 x 80 box made it start only inside the box: bench, Larxene IX / XI)
                else:
                    struct.pack_into('<8i', rec, 0x24, *[0] * 8)
            mpts = member_points(near, len(members), prefer)
            lm = None if is_t else (lay.get('members') or {}).get(str(i))  # I-423: pinned members of a normal group (build_part)
            for j, (eid, rw, lv) in enumerate(members):
                if lm and j < len(lm):
                    x, y = lm[j]
                elif is_t and j < len(lay_t):
                    x, y = lay_t[j]
                elif not is_t and j == 0 and i < len(lay_g) and lay_g[i]:
                    x, y = cx, cy
                else:
                    x, y = mpts[j]
                ens.append((x, y, eid, 1, 1, lv, rw, uid))
                uid += 1
            recs.append(bytes(rec))
        # an exit next to an enemy of its part: moved (docstring), unless both come from the original layout: there the enemy
        # guards the exit and must be fought to go on (JP 706830, Lexaeus: the portal sits on the enemy's spot)
        for nm_, arr in (('fwd', fwd), ('back', bdoor)):
            p = arr[k]
            if p and lay.get('exit' if nm_ == 'fwd' else 'back') and tuple(lay['exit' if nm_ == 'fwd' else 'back']) == tuple(p) and any(dd(p, e) < EXIT_KEEP for e in ens):
                g = min(ens, key=lambda e: dd(p, e))
                doubts.append('area %d: %s exit %s kept as the original: the enemy at %s guards the exit (%d units)' % (k, nm_, tuple(p), (g[0], g[1]), round(dd(p, g))))
                continue
            if p and any(dd(p, e) < EXIT_KEEP for e in ens):
                cand = [q for q in dist if all(dd(q, e) >= EXIT_KEEP for e in ens) and dd(q, entry[k]) >= 200
                        and all(dd(q, o) >= 200 for o in ex_pts if o != p)
                        and (not barr[k] or dd(q, barr[k]) > BACK_GAP)]  # I-397: off the arrival of the way back too
                # not back towards the entry where a point as far from it exists
                cand = [c for c in cand if dd(c, entry[k]) >= 0.9 * dd(p, entry[k])] or cand
                if cand:
                    q = min(cand, key=lambda c: (dd(c, p), c))
                    doubts.append('area %d: %s exit moved from %s to %s (an enemy within %d)' % (k, nm_, p, q, EXIT_KEEP))
                    arr[k] = q
                    if nm_ == 'fwd':
                        doors[k][0] = (q, doors[k][0][1])
        used = {(e[0], e[1]) for e in ens}
        chests = []
        codes = areas[k].get('chestCodes') or []
        crw = areas[k].get('chestRewards') or {}
        if areas[k].get('chestAtDoors'):
            # chestAtDoors (owner 18-12-2026, HSE 10/9-10/15 Illustrated Donald B: a chest right of each of the three portals of the
            # hub, in the portals' order): one chest per door of the area, the walkable point nearest DOOR_CHEST to its right
            at = []
            for d, _ in doors[k]:
                want = (d[0] + DOOR_CHEST[0], d[1] + DOOR_CHEST[1])
                others = [o for o, _ in doors[k] if o != d]
                cand = [q for q in dist if q not in used and dd(q, d) >= 150 and all(dd(q, t) >= 120 for t in at)
                        and all(dd(q, d) < dd(q, o) for o in others)]       # nearer its own door than any other
                if cand:
                    at.append(min(cand, key=lambda q: (dd(q, want), q)))
            lay = dict(lay, chests=[list(q) for q in at] + list(lay.get('chests') or []))
        for c in lay.get('chests') or []:
            if len(chests) < areas[k].get('chests', 0):
                chests.append((c[0], c[1]) + chest_of(codes, len(chests), crw) + (uid,))
                uid += 1
        spots = [p for p in by_d[len(by_d) // 4:] if p not in used and p != entry[k]]
        cdoors = [fwd[k], bdoor[k]] + [d for d, _ in doors[k]]
        # I-408 (tester 08-12, EV-0091 «Feat of Strength» 4003901, Curious Room: the 5 chests in one corner): in a corridor the walk grid
        # is a thin strip the enemies fill, so the chests fell on its far end; the room's original chest points (room_cover, in the
        # main walk with free space around them) join the chest pool and come first, as on the narrow rooms (place_pool)
        cby_d, cprefer = by_d, prefer
        if ORIG and not prefer:
            ochest = [p for p in room_cover(f)['chests'] if p not in pool]
            if ochest:
                od = geodesic(_pc_all[f], set(ochest), tuple(anchor[k]))
                cpool = {**pool, **{p: v for p, v in od.items() if p in set(ochest)}}
                cby_d = sorted(cpool, key=lambda p: (cpool[p], p))
                cprefer = {'chests': [p for p in room_cover(f)['chests'] if p in cpool], 'teams': []}
        for (x, y) in event_chest_spots(cby_d, areas[k].get('chests', 0) - len(chests), cprefer, [(c[0], c[1]) for c in chests], ens, entry[k], cdoors):
            chests.append((x, y) + chest_of(codes, len(chests), crw) + (uid,))
            uid += 1
        # material spots: free walk points (no enemy, chest, entry) at least EXIT_KEEP from this area's doors
        taken = used | {(c[0], c[1]) for c in chests}
        doors_k = [p for p in (fwd[k], bdoor[k]) if p] + [d for d, _ in doors[k]]
        mats = material_spots(areas[k].get('materials'), [p for p in spots if p not in taken and all(dd(p, d) >= EXIT_KEEP for d in doors_k)])
        # I-423 (user review 11-12-2026): layout «materials» [[x, y]...] pins the material spots in order (same items, other place)
        if lay.get('materials'):
            mats = [tuple(lay['materials'][j]) + tuple(m[2:]) if j < len(lay['materials']) and lay['materials'][j] else m for j, m in enumerate(mats)]  # null = the rule's spot
        placed.append((recs, ens, chests, mats))
    # target point, route left (straight lines, as build_multi) and parts left to the target
    t_recs, t_ens = placed[tk][0], placed[tk][1]
    tpos = t_ens[struct.unpack_from('<i', t_recs[-1], 0)[0]][:2]
    rem = [0] * R            # rem[j]: route from the entry of area j to the target (the shortest branch)
    steps = [0] * R          # steps[j]: parts from area j to the target part
    rem[tk] = int(round(dd(entry[tk], tpos)))
    # a portal of a chain map (areas[k].portals: the khuxwiki «portal behind the Cannon Guns») is a hidden shortcut, not the route:
    # the route and parts left follow the chain (the doors[j][0]), so the client's target pointer leads through the rooms in page
    # order (user 07-12: with the portal as the shortest route the pointer sent the player into it and the rooms came backwards)
    guide = (lambda j: doors[j][:1]) if portal_chain and branched else (lambda j: doors[j])  # noqa: E731
    for j in range(tk - 1, -1, -1):
        rem[j] = min(int(round(dd(entry[j], d))) + rem[n] for d, n in guide(j))
        steps[j] = 1 + min(steps[n] for _, n in guide(j))
    face = lambda k, p: 1 if cents[k][0] < p[0] else 2  # noqa: E731
    tot_a = tot_e = tot_c = 0
    target_id = None
    for k in range(R):
        f, lay = folders_[k], lays[k]
        recs, ens, chests, mats = placed[k]
        ex = []
        for j_, (d, n) in enumerate(doors[k]):
            a = entry[n]
            ang = lay.get('exitAngle', exit_angle(f, pts[k], d, cents[k])) if j_ == 0 else exit_angle(f, pts[k], d, cents[k])
            # a portal (j_ > 0 on a chain map) never reads shorter than the chain door of its area
            r_, s_ = (rem[k] + 1, steps[k] + 1) if j_ > 0 and portal_chain and branched else (rem[n], steps[n] + 1)
            ex.append((d[0], d[1], ang, r_, s_, a[0], a[1], n,
                       lays[n]['arriveFacing'] if lays[n].get('arriveFacing') in (1, 2) else face(n, a)))
        if back and k > 0:
            a = barr[k - 1]
            if bdoor[k] != snapped[k]:
                q = orig_back(k, ens)
                if q:
                    doubts.append('area %d: back door %s put back on the original door %s' % (k, tuple(bdoor[k]), q))
                    bdoor[k] = q
            ang = lay.get('backAngle', exit_angle(f, pts[k], bdoor[k], cents[k]))
            ex.append((bdoor[k][0], bdoor[k][1], ang, int(round(dd(a, fwd[k - 1]))) + rem[k], tk - (k - 1) + 1, a[0], a[1], k - 1,
                       lay['backArriveFacing'] if lay.get('backArriveFacing') in (1, 2) else face(k - 1, a)))
        npcs = []
        # a wiki portal (a shortcut off the room chain: doors[k][1:] of a portal chain, khuxwiki «a portal behind the Cannon Guns»)
        # gets the purple vortex 5528 as in the originals, the exit arrow inside it (user 07-12: it showed only the blue arrow).
        # The JP warp maps 711050 / 711040 / 711020 / 706830 / 69720 put 5528 on 91 of their exits (median +4, +11 here; +5, -10 over
        # the Corridor of Darkness rooms, the offset kept). No 5529: the portal lands on the area's arrival point, shared with the
        # chain door, where a white vortex would mark the ordinary entrance as a portal too.
        if f not in PORTAL_ROOMS and portal_chain and branched:
            npcs = [(ex[j_][0] + 5, ex[j_][1] - 10, PORTAL_EXIT) for j_ in range(1, len(doors[k]))]
        pd_ = areas[k].get('portalDoors')
        if pd_ and f not in PORTAL_ROOMS:
            # portalDoors (owner 18-12-2026, the portal hubs of the High Score Events: the paths leave the hub, and end, by a dark
            # portal): the purple vortex on the forward exits it names (true = all of them; a list = the areas they lead to)
            npcs += [(ex[j_][0] + 5, ex[j_][1] - 10, PORTAL_EXIT) for j_, (_, n) in enumerate(doors[k]) if pd_ is True or n in pd_]
        if f in PORTAL_ROOMS:
            npcs = [(e[0] + 5, e[1] - 10, PORTAL_EXIT) for e in ex]
            # forward arrivals walk out to the right (portal left of the point), back arrivals to the left (portal right of it)
            if k > 0:
                npcs.append((entry[k][0] - 163, entry[k][1] - 10, PORTAL_ARRIVAL))
            if back and k < R - 1 and barr[k]:
                npcs.append((barr[k][0] + 163, barr[k][1] - 10, PORTAL_ARRIVAL))
        parts.append(mr_body(f, ex, recs, ens, chests, npcs, mats))
        if k == tk:
            target_id = ens[struct.unpack_from('<i', recs[-1], 0)[0]][2]
        poi_add(sid, k, ens, chests, mats=mats)
        tot_a, tot_e, tot_c = tot_a + len(recs), tot_e + len(ens), tot_c + len(chests)
    poi_add(sid, tk, [], [], random_uids, target_uid if random_uids else None, rate=sp.get('chanceRate'))
    hdr = struct.pack('<16i', 4674643, 16, R, entry[0][0], entry[0][1], lays[0]['startFacing'] if lays[0].get('startFacing') in (0, 1, 2) else 2, target_id, 1, tot_a, tot_e,
                      0, level, tk, 0, tot_c, sum(len(p[3]) for p in placed))
    return hdr, parts, {'parts': R, 'folders': folders_, 'groups_per_room': [len(p[0]) for p in placed],
                        'chests_per_room': [len(p[2]) for p in placed], 'doubts': doubts, 'start': src_start, 'doors': src_doors,
                        **({'widePool': [{'part': k, 'cover': c, 'points': n} for k, c, n in covers]} if covers else {}),
                        **({'backDoors': src_back} if back else {})}, tot_e, tot_c


# Special quests (cfg['special'], docstring): one part per stage, as the one-room story quests above. Event quests with no
# original map (cfg['events'], docstring): the same list and the same rules, the room by its khuxwiki codes first.
special_rooms = json.load(open(cfg['special_rooms'], encoding='utf-8')) if cfg.get('special_rooms') else {}
generated = [(sp, False) for sp in (json.load(open(cfg['special'], encoding='utf-8')) if cfg.get('special') else [])]
generated += [(sp, True) for sp in (json.load(open(cfg['events'], encoding='utf-8')) if cfg.get('events') else [])]
skipped = []


def drops_of(sp):
    """enemy records with a drop row (reward != 1) of an areas entry, as the flat path's report counts them"""
    n = sum(int(x.get('n', 1)) for a in sp['areas'] for g in a.get('enemies', []) for x in g if x.get('reward', 1) != 1)
    n += int(sp.get('targetReward', 1) != 1) + sum(int(x.get('n', 1)) for x in sp.get('targetWith', []) if x.get('reward', 1) != 1)
    return n


# Cache of the generated maps (cfg['event_cache'] = a folder; user 13-12-2026: a build regenerated all ~920 event maps, 14 min, for
# one changed map). Key of an entry = sha1 of the entry itself + a global signature: this generator and its modules, the cfg input
# files (template, enemies, orig_points, world_links, rooms_check, rooms, special_rooms: by content) and the collision / info / jump
# files of every room folder (cls_dir and extra_cls_dir: name, size, mtime). A hit copies the entry's PRISTINE files (as generated, before any tester
# review: apply_map_review works on them afterwards) into cfg['out'] and restores its POI entry, report row and «skipped» mark; a miss
# generates as before and stores them. No key: no cache, byte for byte as before.
CACHE_DIR = cfg.get('event_cache')
_cache_pending = None


def _sig_files(paths):
    # by content (14-12-2026): a master regeneration rewrites server/master_data/enemy.json with the same bytes and a new mtime, and
    # an mtime here invalidated the whole cache (678 of 923 maps generated again for one changed map)
    h = hashlib.sha1()
    for p in paths:
        if p and os.path.isfile(p):
            with open(p, 'rb') as f:
                h.update(('%s|%s\n' % (os.path.abspath(p), hashlib.sha1(f.read()).hexdigest())).encode())
        else:
            h.update(('%s|-\n' % p).encode())
    return h.hexdigest()


def _sig_rooms():
    h = hashlib.sha1()
    for base in (cfg.get('cls_dir'), cfg.get('extra_cls_dir')):
        if not base:
            continue
        d = os.path.join(base, 'map')
        if not os.path.isdir(d):
            continue
        for room in sorted(os.listdir(d)):
            rd = os.path.join(d, room)
            if not os.path.isdir(rd):
                continue
            for e in sorted(os.scandir(rd), key=lambda x: x.name):
                if e.is_file() and e.name.endswith(('_cls.bin', '_info.bin', '_jmp.bin', '_chp.bin')):
                    st = e.stat()
                    h.update(('%s/%s|%d|%d\n' % (room, e.name, st.st_size, int(st.st_mtime))).encode())
    return h.hexdigest()


if CACHE_DIR:
    import hashlib
    import shutil
    os.makedirs(CACHE_DIR, exist_ok=True)
    _here = os.path.dirname(os.path.abspath(__file__))
    # the code that makes a map: this script and the modules of recon/tools it has loaded (13-12-2026: every script of the folder
    # invalidated the cache, a change to resource_pack.py regenerated all ~920 maps)
    _code = sorted({os.path.abspath(__file__)} | {os.path.abspath(m.__file__) for m in list(sys.modules.values())
                                                   if getattr(m, '__file__', None) and os.path.dirname(os.path.abspath(m.__file__)) == _here})
    _CACHE_GLOBAL = hashlib.sha1(('\n'.join([
        hashlib.sha1(b''.join(open(p, 'rb').read() for p in _code)).hexdigest(),
        _sig_files([cfg.get(k) for k in ('template', 'enemies', 'orig_points', 'world_links', 'rooms_check', 'rooms', 'special_rooms')]),
        _sig_rooms()])).encode()).hexdigest()
    _cache_hits = _cache_misses = 0


def _cache_key(sp, is_event):
    return hashlib.sha1((_CACHE_GLOBAL + json.dumps(sp, sort_keys=True, ensure_ascii=False) + str(is_event)).encode('utf-8')).hexdigest()


def _drop_stale_parts(sid):
    """removes the parts _NN at or past the STG's part count (16-12-2026: a quest regenerated with fewer areas kept its old
    last parts, which the cache then carried on: 28 quests, e.g. 4003950 STG 1 part with a stale _01); the count of parts kept"""
    pre = 'mappoi_stg%05d' % sid
    hp = os.path.join(out, pre + '.bin')
    if not os.path.exists(hp):
        return 0
    n = struct.unpack_from('<h', open(hp, 'rb').read(12), 8)[0]
    k = n
    while os.path.exists(os.path.join(out, '%s_%02d.bin' % (pre, k))):
        os.remove(os.path.join(out, '%s_%02d.bin' % (pre, k)))
        k += 1
    return n


def _stale_count(sid):
    """stale parts removed for sid now (0 when none): the cache-less run's final pass"""
    pre = 'mappoi_stg%05d' % sid
    hp = os.path.join(out, pre + '.bin')
    if not os.path.exists(hp):
        return 0
    n = struct.unpack_from('<h', open(hp, 'rb').read(12), 8)[0]
    had = os.path.exists(os.path.join(out, '%s_%02d.bin' % (pre, n)))
    _drop_stale_parts(sid)
    return had


def _cache_files(sid):
    """the entry's header and its parts _00 .. as many as the STG names (stale parts past it removed first)"""
    pre = 'mappoi_stg%05d' % sid
    n = _drop_stale_parts(sid)
    files = [pre + '.bin'] if os.path.exists(os.path.join(out, pre + '.bin')) else []
    k = 0
    while k < n and os.path.exists(os.path.join(out, '%s_%02d.bin' % (pre, k))):
        files.append('%s_%02d.bin' % (pre, k))
        k += 1
    return files


def _cache_store(pending):
    """after an entry was generated: its pristine files, POI entry, report row(s) and skipped mark into the cache"""
    sid, key, nrep = pending
    cd = os.path.join(CACHE_DIR, str(sid))
    if os.path.isdir(cd):
        shutil.rmtree(cd)
    os.makedirs(cd)
    files = _cache_files(sid)
    for f in files:
        shutil.copyfile(os.path.join(out, f), os.path.join(cd, f))
    meta = {'key': key, 'files': files, 'poi': POI.get(str(sid)), 'report': report[nrep:], 'skipped': sid in skipped}
    json.dump(meta, open(os.path.join(cd, 'meta.json'), 'w', encoding='utf-8'), ensure_ascii=False)


def _cache_restore(sid, key):
    """a hit: True after the entry's files, POI, report row(s) and skipped mark were restored"""
    cd = os.path.join(CACHE_DIR, str(sid))
    mp = os.path.join(cd, 'meta.json')
    if not os.path.exists(mp):
        return False
    meta = json.load(open(mp, encoding='utf-8'))
    if meta.get('key') != key or not all(os.path.exists(os.path.join(cd, f)) for f in meta['files']):
        return False
    for f in meta['files']:
        shutil.copyfile(os.path.join(cd, f), os.path.join(out, f))
    _drop_stale_parts(sid)                                          # an entry stored before 16-12-2026 may hold a stale part
    if meta.get('poi') is not None:
        POI[str(sid)] = meta['poi']
    report.extend(meta.get('report') or [])
    if meta.get('skipped'):
        skipped.append(sid)
    return True


if generated:
    _real_places = (ORIG, WLINKS, JUMPS)
    for sp, is_event in generated:
        sid = sp['stageId']
        if not is_event:                                           # Special quests: original points, doors and jumps only with a layout (I-505)
            _places = _real_places if sp.get('areas') else (None, None, False)
            if JUMPS != _places[2]:
                for _c in (_cls_cache, _comp_px, _cover, _raw, _det):       # room grids read with / without jumps
                    _c.clear()
            ORIG, WLINKS, JUMPS = _places
        _prize_seq[0] = 0                                           # Huey / Louie / Dewey in turn from the quest's first prize chest
        if CACHE_DIR:
            if _cache_pending:
                _cache_store(_cache_pending)
                _cache_pending = None
            _key = _cache_key(sp, is_event)
            if _cache_restore(sid, _key):
                _cache_hits += 1
                continue
            _cache_misses += 1
            _cache_pending = (sid, _key, len(report))
        exact_one = True
        if is_event and sp.get('areas') and len(sp['areas']) == 1 and not any(usable_room(c) for c in sp['areas'][0].get('roomCodes', [])):
            # one area whose codes name no usable room: the room of the flat rule below (khuxwiki room name, else a stable pick)
            rn = re.sub(r'\s+x\d+$', '', sp.get('room') or sp['name'])
            named1 = named_room(rn, sp['world'], special_rooms, rooms)
            fb = named1 or hash_folder(rn, sp['world'])
            exact_one = named1 is not None
            lroom = (sp['areas'][0].get('layout') or {}).get('room')
            if lroom and lroom != fb:
                # a layout read on another room than the fallback: this quest only is skipped (not in the report: never served
                # without its map), the run goes on (review 04-12-2026)
                skipped.append(sid)
                print('skipped %d: area layout read on room %s, the fallback room is %s' % (sid, lroom, fb))
                continue
            sp = dict(sp, areas=[dict(sp['areas'][0], roomCodes=[fb])])
        if sp.get('areas'):                                        # Special quests with a khuxwiki layout too (I-505)
            # areas (make-events.js genAreasOf): one part per area, build_event_areas; one area too since 04-12-2026 (its chests, chest
            # codes, kinds and layout: the old one-part path dropped them, Going the Distance R1 «Open all treasure chests» had none)
            hdr, parts, info, ne, nc = build_event_graph(sp) if sp.get('graph') else build_event_areas(sp)
            open(os.path.join(out, 'mappoi_stg%05d.bin' % sid), 'wb').write(hdr)
            for k, p in enumerate(parts):
                open(os.path.join(out, 'mappoi_stg%05d_%02d.bin' % (sid, k)), 'wb').write(p)
            names = [x['name'] for a in sp['areas'] for g in a.get('enemies', []) for x in g if not x.get('enemyId')]
            report.append(dict({'mission': 0, 'stageId': sid, 'name': sp['name'], 'room': sp['areas'][0]['room'], 'folder': info['folders'][0],
                                'exact_room': exact_one, 'enemies': ne, 'chests': nc, 'drops': drops_of(sp), **({'event': True, 'censusId': sp.get('censusId')} if is_event else {'special': True}),
                                'unknown_enemies': sorted({n for n in names if n.lower().strip() not in by_name}),
                                'rooms': [a['room'] for a in sp['areas']]}, **info,
                               **({'layout': sp['layoutSource']} if sp.get('layoutSource') else {})))
            print('event' if is_event else 'special', sid, '+'.join(info['folders']), ne, 'nemici', len(parts), 'parti')
            continue
        # «Underground Waterway x4» (rooms played several times in the catalogue) -> the room name
        room_name = re.sub(r'\s+x\d+$', '', sp.get('room') or sp['name'])
        coded = next((c for c in sp.get('roomCodes', []) if usable_room(c)), None) if is_event else None
        # I-318: a room name only names a room of the quest's world (special_room.py: «Warehouse» of Agrabah is not the Daybreak
        # Town Warehouse of story_rooms.json); "<name>@<world>" aliases in special_rooms.json
        named = named_room(room_name, sp['world'], special_rooms, rooms)
        folder = coded or named or hash_folder(room_name, sp['world'])
        groups = [{'members': [(x['name'], x.get('n', 1), x.get('reward', 1), x.get('enemyId'))
                               for x in (g if isinstance(g, list) else [g])], 'target': False, 'room': room_name}
                  for g in sp.get('enemies', [])]
        # the target carries a drop row of the entry too (targetReward, make-special.js); absent -> row 1 as before
        groups.append({'members': [(sp['target'], 1, sp.get('targetReward', 1), sp.get('targetId'))], 'target': True, 'room': room_name})
        # targetWith (event entries, make-events.js genMapOf from the record's genLayout): members that fight in the target's own
        # team (one «Begin Target Battle» with the target), after the target in its group
        groups[-1]['members'] += [(x['name'], x.get('n', 1), x.get('reward', 1), x.get('enemyId')) for x in sp.get('targetWith', [])]
        facing, src_start, prefer = 2, None, None
        if sp.get('training'):
            # two paths: target (path A) and dummy + chests (path B), docstring
            tgt = groups.pop()
            dummy = {'members': [(x['name'], x.get('n', 1), x.get('reward', 1), x.get('enemyId')) for x in sp['dummy']],
                     'target': False, 'room': room_name}
            part, areas, ens, chests, start = build_training(folder, groups, tgt, dummy, sp.get('chests', []), sp.get('level', 1))
            groups.append(dummy)
            groups.append(tgt)
        else:
            start, dist, lay = apply_layout(folder, sp) if is_event else (*walk_grid(folder), None)
            keep, src_start = None, 'layout' if lay else 'rule'
            if is_event and not lay:
                # original start of the room (ORIG, 04-12-2026), the walk distances from it (as apply_layout)
                pc_, lm_ = _pc_all[folder], _pc_all[folder](*start)
                s0 = orig_start([folder], lambda x, y: bool(lm_) and pc_(x, y) == lm_)
                if s0:
                    start, dist, src_start = (s0[0], s0[1]), geodesic(pc_, set(dist), (s0[0], s0[1])), 'original'
                    if s0[2] in (0, 1, 2):
                        facing = s0[2]
            if is_event:
                keep = [(start, keep_radius([m[3] for g in groups for m in g['members']]))]
                dist, prefer = place_pool(folder, start, dist)          # narrow rooms (room_cover, 06-12-2026)
            extra = {}
            part, areas, ens, chests = build_part(folder, start, dist, groups, len(sp.get('treasures', [])), sp.get('level', 1), lay,
                                                  zero_arena=is_event, chance=set(sp.get('chance') or ()) if is_event else (),
                                                  materials=sp.get('materials') or (), extra=extra, keep=keep, prefer=prefer)  # raid maps too (I-346)
        # the target group is placed last (arena), the target first in it (then its targetWith escorts)
        target_id = ens[struct.unpack_from('<i', areas[-1], 0)[0]][2]
        # STG [11] = quest level, as every story stage (import_orig_stages.py: [11] = wiki Lv = enemy record level): the
        # client shows it on the quest card («LV») and the enemies fight at it; [11] 1 showed LV 1 (MOG, bench 30-10)
        if sp.get('training'):
            extra = {}
        hdr = struct.pack('<16i', 4674643, 16, 1, start[0], start[1], facing, target_id, 1, len(areas), len(ens),
                          0, sp.get('level', 1), 0, 0, len(chests), len(extra.get('mats', [])))
        open(os.path.join(out, 'mappoi_stg%05d.bin' % sid), 'wb').write(hdr)
        open(os.path.join(out, 'mappoi_stg%05d_00.bin' % sid), 'wb').write(part)
        poi_add(sid, 0, ens, chests, extra.get('random', ()), extra.get('target') if extra.get('random') else None, extra.get('mats', ()),
                sp.get('chanceRate') if is_event else None)
        names = [m[0] for g in groups for m in g['members'] if not m[3]]
        report.append(dict({'mission': 0, 'stageId': sid, 'name': sp['name'], 'room': room_name, 'folder': folder,
                            'exact_room': bool(coded) or named is not None, 'enemies': len(ens), 'chests': len(chests),
                            'drops': sum(e[6] != 1 for e in ens),
                            'unknown_enemies': sorted({n for n in names if n.lower().strip() not in by_name})},
                           **({'event': True, 'censusId': sp.get('censusId'), 'start': src_start} if is_event else {'special': True}),
                           **({'widePool': [{'part': 0, 'cover': prefer['cover'], 'points': len(dist)}]} if is_event and prefer else {}),
                           **({'layout': sp['layout'].get('source')} if is_event and sp.get('layout') else {})))
        print('event' if is_event else 'special', sid, folder, len(ens), 'nemici')
    if CACHE_DIR:
        if _cache_pending:
            _cache_store(_cache_pending)
            _cache_pending = None
        print('event_cache: %d from the cache, %d generated (%s)' % (_cache_hits, _cache_misses, CACHE_DIR))
    print('stale parts: %d quests cleaned' % sum(1 for sp, _ in generated if _stale_count(sp['stageId'])))
# Missioni «zoo» per provare i nemici: tutti gli enemyId di zoo_enemies, zoo_per_stage per
# missione, in aree da 5 nella stanza zoo_room; stageId 990001.. (righe nel master con
# KHUX_ZOO=1 in make-game-tables.js). All'avvio il campo carica la grafica di tutti.
if cfg.get('zoo_enemies'):
    zoo = json.load(open(cfg['zoo_enemies'], encoding='utf-8'))
    per = cfg.get('zoo_per_stage', 35)
    room = cfg.get('zoo_room', 'DB_0000_00_00')
    start, dist = walk_grid(room)
    for n in range(0, len(zoo), per):
        chunk = zoo[n:n + per]
        groups = [{'members': [], 'target': False, 'room': ''}]
        ids = {}
        for eid in chunk:
            nm = '#%d' % eid
            ids[nm.lower()] = [eid]
        by_name.update(ids)
        for k in range(0, len(chunk), 5):
            groups.append({'members': [('#%d' % e, 1) for e in chunk[k:k + 5]], 'target': k == 0, 'room': ''})
        groups = [g for g in groups if g['members']]
        part, areas, ens, chests = build_part(room, start, dist, groups, 0)
        sid = 990001 + n // per
        hdr = struct.pack('<16i', 4674643, 16, 1, start[0], start[1], 2, ens[0][2], 1, len(areas), len(ens),
                          0, 1, 0, 0, 0, 0)
        open(os.path.join(out, 'mappoi_stg%05d.bin' % sid), 'wb').write(hdr)
        open(os.path.join(out, 'mappoi_stg%05d_00.bin' % sid), 'wb').write(part)
        poi_add(sid, 0, ens, chests)
        print('zoo', sid, len(ens), 'nemici')


# Missioni «giro del mondo» (cfg['worldtour'] = true o lista di worldId, serve cfg['world_links']):
# una missione per mondo con tutte le stanze del mondo che stanno nelle risorse (varianti giorno/notte
# escluse), una parte per stanza, collegate come nel grafo di world_links.json: ogni porta della
# stanza porta alla stanza piu' vicina nel grafo (attraversando le aree assenti dalle risorse) e si
# arriva accanto alla porta di ritorno. Un solo Shadow (bersaglio) nella stanza piu' lontana dalla
# partenza. stageId cfg['worldtour_base'] (991000) + worldId; righe nel master con KHUX_WORLDTOUR=1
# in make-game-tables.js. Rapporto in cfg['worldtour_report'].
def tour_edges(world, wd):
    res = {a['name']: a for a in wd['areas'] if a.get('res') and a.get('code') and not a.get('variant_of')}
    edges, notes = [], []
    for name in sorted(res):
        for nb, xy in sorted(res[name].get('doors', {}).items()):
            if nb in res:
                hit = (nb, [])
            else:
                hit, seen, front = None, {name, nb}, [(nb, [nb])]
                while front and not hit:
                    nxt = []
                    for c, via in front:
                        for n in sorted(ADJ[(world, c)]):
                            if n in seen:
                                continue
                            seen.add(n)
                            if n in res:
                                hit = hit or (n, via)
                            else:
                                nxt.append((n, via + [n]))
                    front = nxt
            if not hit:
                notes.append('%s: porta «%s» senza stanza delle risorse dietro (vicolo cieco)' % (name, nb))
                continue
            dst, via = hit
            back = via[-1] if via else name
            dxy = res[dst].get('doors', {}).get(back)
            if not dxy:
                notes.append('%s -> %s: %s non ha la porta verso «%s»' % (name, dst, dst, back))
            edges.append({'from': name, 'door': nb, 'xy': xy, 'to': dst, 'via': via, 'back': back, 'to_xy': dxy})
    return res, edges, notes


def build_tour(world, wd, sid):
    res, edges, notes = tour_edges(world, wd)
    start = wd['start']
    order, q = [start], collections.deque([start])
    while q:
        c = q.popleft()
        for e in edges:
            if e['from'] == c and e['to'] not in order:
                order.append(e['to'])
                q.append(e['to'])
    for n in sorted(res):
        if n not in order:
            notes.append('%s: non raggiungibile dalla partenza, esclusa' % n)
    idx = {n: k for k, n in enumerate(order)}
    R = len(order)
    folders_ = [res[n]['code'] for n in order]
    grids = [walk_grid(f) for f in folders_]
    pts = [set(d) for _, d in grids]
    cents = [centroid(p) for p in pts]
    ex = [[] for _ in range(R)]                     # per parte: (punto, edge)
    for e in edges:
        if e['from'] in idx and e['to'] in idx:
            k = idx[e['from']]
            ex[k].append((door_px(folders_[k], e['xy'], pts[k]), e))
    # partenza e arrivi lontani dalle uscite della stanza
    st0 = safe_start(pts[0], [p for p, _ in ex[0]])
    arr = {}
    for k in range(R):
        for p, e in ex[k]:
            j = idx[e['to']]
            others = [q for q, _ in ex[j]]
            if e['to_xy']:
                door_j = door_px(folders_[j], e['to_xy'], pts[j])
                arr[id(e)] = arrival_px(folders_[j], door_j, pts[j], [q for q in others if q != door_j])
            else:
                arr[id(e)] = safe_start(pts[j], others)
    # giro lungo (short_exit): ingresso principale di ogni parte come in validate_maps (partenza, poi il
    # primo arrivo seguendo le uscite in ordine di parte); l'uscita spostata si porta dietro solo gli arrivi
    # di ritorno accanto alla sua porta, gli altri arrivi restano (l'uscita nuova sta a >= 240 da loro)
    entry, changed = {0: st0}, True
    while changed:
        changed = False
        for k in range(R):
            if k not in entry:
                continue
            for p, e in ex[k]:
                j = idx[e['to']]
                if j != k and j not in entry:
                    entry[j] = arr[id(e)]
                    changed = True
    moved = []
    for k in range(R):
        if k not in entry:
            continue
        for i, (p, e) in enumerate(ex[k]):
            rev = [e2 for kk in range(R) for _, e2 in ex[kk] if idx[e2['to']] == k and e2['to_xy']
                   and door_px(folders_[k], e2['to_xy'], pts[k]) == p]
            rid = {id(e2) for e2 in rev}
            arr_k = [arr[id(e2)] for kk in range(R) for _, e2 in ex[kk] if idx[e2['to']] == k and id(e2) not in rid]
            np_, note = short_exit(folders_[k], pts[k], entry[k], p, [q for q, _ in ex[k] if q != p], arr_k)
            if note:
                notes.append('parte %d (%s), porta «%s»: %s' % (k, order[k], e['door'], note))
            if np_ != p:
                ex[k][i] = (np_, e)
                for e2 in rev:
                    arr[id(e2)] = arrival_px(folders_[k], np_, pts[k], [q for q, _ in ex[k] if q != np_])
                moved.append({'part': k, 'door': e['door'], 'from': list(p), 'to': list(np_),
                              'arrivals_back': [list(arr[id(e2)]) for e2 in rev]})
    # bersaglio: la stanza piu' lontana (passi nel grafo) dalla partenza
    hops = {0: 0}
    q = collections.deque([0])
    while q:
        c = q.popleft()
        for _, e in ex[c]:
            j = idx[e['to']]
            if j not in hops:
                hops[j] = hops[c] + 1
                q.append(j)
    tpart = max(range(R), key=lambda k: (hops.get(k, -1), k))
    tgroup = [{'members': [('Shadow', 1)], 'target': True, 'room': ''}]

    def exits_of(k, rem):
        out_ = []
        for p, e in ex[k]:
            j, a = idx[e['to']], arr[id(e)]
            out_.append((p[0], p[1], exit_angle(folders_[k], pts[k], p, cents[k]), rem.get(id(e), 0), 1 if hops.get(j, 0) > hops.get(k, 0)
                         else 2, a[0], a[1], j, 1 if cents[j][0] < a[0] else 2))
        return out_
    probe = build_part_mr(folders_[tpart], grids[tpart][1], tgroup, 0, exits_of(tpart, {}), 1, True)
    tpos = (probe[2][0][0], probe[2][0][1]) if probe[2] else cents[tpart]
    # distanza residua al bersaglio ([3]): dall'arrivo nella stanza j, a piedi in linea d'aria fino
    # al bersaglio passando per le uscite verso la stanza del bersaglio (passi nel grafo verso tpart)
    back_hops = {tpart: 0}
    q = collections.deque([tpart])
    while q:
        c = q.popleft()
        for k in range(R):
            if k not in back_hops and any(idx[e['to']] == c for _, e in ex[k]):
                back_hops[k] = back_hops[c] + 1
                q.append(k)
    rem, memo = {}, {}

    def cost(j, pt):
        if j == tpart:
            return dd(pt, tpos)
        best = [(p, e) for p, e in ex[j] if back_hops.get(idx[e['to']], 99) < back_hops.get(j, 99)]
        if not best:
            return 99999
        p, e = min(best, key=lambda pe: dd(pt, pe[0]))
        if id(e) not in memo:
            memo[id(e)] = cost(idx[e['to']], arr[id(e)])
        return dd(pt, p) + memo[id(e)]
    for k in range(R):
        for p, e in ex[k]:
            rem[id(e)] = int(round(cost(idx[e['to']], arr[id(e)])))
    parts, uid, tot_a, tot_e, target_id = [], 1, 0, 0, None
    for k in range(R):
        part, areas, ens, chests, uid = build_part_mr(folders_[k], grids[k][1], tgroup if k == tpart else [], 0,
                                                      exits_of(k, rem), uid, k == tpart)
        if k == tpart and ens:
            target_id = ens[0][2]
        poi_add(sid, k, ens, chests)
        parts.append(part)
        tot_a += len(areas)
        tot_e += len(ens)
    hdr = struct.pack('<16i', 4674643, 16, R, st0[0], st0[1], 2, target_id or 80001, 1, tot_a, tot_e,
                      0, 1, tpart, 0, 0, 0)
    open(os.path.join(out, 'mappoi_stg%05d.bin' % sid), 'wb').write(hdr)
    for k, p in enumerate(parts):
        open(os.path.join(out, 'mappoi_stg%05d_%02d.bin' % (sid, k)), 'wb').write(p)
    return {'world': world, 'name': wd['name'], 'stageId': sid, 'parts': R, 'target_part': tpart,
            'target': order[tpart], 'start': list(st0),
            'rooms': [{'part': k, 'area': n, 'folder': folders_[k], 'hops': hops.get(k),
                       'exits': [{'door': e['door'], 'at': list(p), 'to_part': idx[e['to']], 'to': e['to'],
                                  'via': e['via'], 'arrive': list(arr[id(e)]), 'rem': rem[id(e)]}
                                 for p, e in ex[k]]} for k, n in enumerate(order)],
            'moved_exits': moved, 'notes': notes}


if cfg.get('worldtour') and WLINKS:
    tours = []
    want = cfg['worldtour'] if isinstance(cfg['worldtour'], list) else None
    for w, wd in sorted(WLINKS['worlds'].items(), key=lambda kv: int(kv[0])):
        if want and int(w) not in want:
            continue
        t = build_tour(int(w), wd, cfg.get('worldtour_base', 991000) + int(w))
        tours.append(t)
        print('giro', t['stageId'], t['name'], t['parts'], 'parti, bersaglio in', t['target'])
    json.dump(tours, open(cfg.get('worldtour_report', os.path.join(os.path.dirname(cfg['report']), 'worldtour_report.json')),
                          'w', encoding='utf-8'), ensure_ascii=False, indent=1)
if cfg.get('poi'):
    # si aggiungono a quelli delle mappe vere (stage_poi.py), che restano
    old = json.load(open(cfg['poi'], encoding='utf-8')) if os.path.exists(cfg['poi']) else {}
    old = {k: v for k, v in old.items() if k not in POI}
    json.dump(dict(sorted(dict(old, **POI).items(), key=lambda kv: int(kv[0]))), open(cfg['poi'], 'w', encoding='utf-8'),
              separators=(',', ':'))
json.dump(report, open(cfg['report'], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('missioni generate:', len(report), '| stanza esatta:', sum(r['exact_room'] for r in report),
      '| nemici sconosciuti:', len({n for r in report for n in r['unknown_enemies']}),
      *(['| skipped (layout of another room):', ' '.join(map(str, skipped))] if skipped else []))
