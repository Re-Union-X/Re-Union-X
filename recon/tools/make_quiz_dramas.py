"""Question boards of the event quiz quests (Events Part 4, Task 6): one drama and one board picture per quiz stage.

    python -I recon/tools/make_quiz_dramas.py [--out <stage_gen>\\files] [--plan recon/tools/quiz_dramas.json]
        [--boards <private boards folder>] [--jp <JP 4.3.1 data>] [--list <stage_gen>\\event_dramas.json] [--assign] [--dry]

A quiz quest asks its question on a picture board shown by the drama before the quest (docs/notes/events.md, «Quiz boards»):
the drama img/light/SEQ/<id>.l is a 320-byte script that loads the board img/light/NPC/<picture>.png, slides it in, holds the
transparent picture img/light/NPC/30300.png in slot 5009 for 600 s (the board stays until the player taps SKIP) with music
501000810, then fades out. Every original quiz run used the same dramas 1900501..1900520 and boards 39101..39120 (the CDN swapped
the files for each run) and no worldwide copy survives, so our static resources give every quiz stage its OWN ids:
  * plan (this repository, ids only): recon/tools/quiz_dramas.json {"<donor stage id>": {"records", "source", "boards":
    [{"drama", "picture", "file"}]}}, append-only; --assign adds the stages of the private boards manifest that the plan lacks,
    with the next free ids of the ranges below (Brainteaser 10/10 shows 4 boards in a row: 4 dramas, in the manifest order);
  * boards (private, never in the repository): the user-approved boards of tmp\\events\\quiz\\boards_final (manifest.json:
    source reconstructed / footage_redraw / original_screenshot), copied as <picture>.png (btf_fix.py turns them into BTF);
  * dramas: the JP 4.3.1 quiz script (any revision of img/light/SEQ/1900501: all are identical but for the picture id) read at
    build time, with the picture id (int 13, byte 52) set to the stage's picture; nothing else changes;
  * 30300.png: written here, a fully transparent 426x480 picture (same size and pixels as the JP file, no copy).
Scenes (I-348 part 1, user ruling 02-12-2026): the plan's «scenes» {"<donor stage id>": {"records", "source", "boards":
[{"drama", "picture", "file"}]}} are original picture scenes of other quests (the Tutorial Quests 1800001..1800009 with the
pictures 38001..38009) on the same 320-byte script: their ids are the original ones, the JP 4.3.1 file of each drama must be
byte-identical to the template with its picture (checked, else exit 1), and the picture comes from --scene-boards (private,
tmp\events\i348\scenesoards: the original English boards from khuxwiki screenshots of the worldwide game). --assign never
touches them.
Event scenes (I-375, 02-12-2026): the dramas of --event-scenes (recon/tools/event_scenes.json, ids only) are written by
event_scene_texts.py (JP 4.3.1 scripts with their original ids, English lines from --scene-texts, private tmp/i375b/scene_texts;
pictures from JP 4.3.1, names from the 2016 package, both only where the resources --served lack them; I-375c: the dramas
marked "texts": "ww" take the original worldwide text files, and every drama the worldwide pictures and names, from --ww,
private tmp/i375c/ww2018; the boards marked "footage" take those pictures from --footage, private tmp/i375c/hm_work/boards:
The Hidden Menace, the board of a still frame of footage of the worldwide game fitted on the JP picture). They are not in --list:
make-events.js wwScenes finds them in the generated pack (KHUX_GEN_PACK).
--list writes the drama ids now in the pack (a JSON list) for the master run: KHUX_EVENT_DRAMAS (make-events.js checks every id
of event_config.json quizDramas against it). Ranges (free in every WW / JP index and in our packs, checked 10 Nov 2026): dramas
1906101..1906199, pictures 39401..39499. Exit 1 when a source is missing or a range is full.
"""
import argparse
import json
import os
import re
import shutil
import struct
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
D = r'D:\Progetto_Restauro_KH_UX'
PLAN = os.path.join(HERE, 'quiz_dramas.json')
BOARDS = os.path.join(D, 'tmp', 'events', 'quiz', 'boards_final')
SCENE_BOARDS = os.path.join(D, 'tmp', 'events', 'i348', 'scenes', 'boards')
EVENT_SCENES = os.path.join(HERE, 'event_scenes.json')
SCENE_TEXTS = os.path.join(D, 'tmp', 'i375b', 'scene_texts')
WW_FILES = os.path.join(D, 'tmp', 'i375c', 'ww2018')
FOOTAGE_BOARDS = os.path.join(D, 'tmp', 'i375c', 'hm_work', 'boards')
SERVED = os.path.join(D, 'resource_data', 'names_v4.tsv')
DRAMA_RANGE = (1906101, 1906199)
PICTURE_RANGE = (39401, 39499)
TEMPLATE_ID, TEMPLATE_PICTURE, PICTURE_INT = 1900501, 39101, 13
HOLD = 30300
HOLD_SIZE = (426, 480)


def png_transparent(w, h):
    """bytes of a fully transparent RGBA PNG (no Pillow: runs with python -I)"""
    def chunk(t, data):
        return struct.pack('>I', len(data)) + t + data + struct.pack('>I', zlib.crc32(t + data) & 0xffffffff)
    raw = b''.join(b'\x00' + b'\x00' * (4 * w) for _ in range(h))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def template(jp):
    """the JP quiz script (bytes) and its path: a revision of SEQ/1900501, checked to be the 320-byte shape with one picture id"""
    seq = os.path.join(jp, 'img', 'light', 'SEQ')
    names = sorted(n for n in os.listdir(seq) if re.fullmatch(r'%d(\.\d{8}| \(\d+\))?\.l' % TEMPLATE_ID, n))
    if not names:
        raise SystemExit('no img/light/SEQ/%d.l in %s' % (TEMPLATE_ID, seq))
    path = os.path.join(seq, '%d.l' % TEMPLATE_ID if '%d.l' % TEMPLATE_ID in names else names[-1])
    b = open(path, 'rb').read()
    v = struct.unpack('<%di' % (len(b) // 4), b) if len(b) % 4 == 0 else ()
    if len(b) != 320 or v[PICTURE_INT] != TEMPLATE_PICTURE or v.count(TEMPLATE_PICTURE) != 1 or HOLD not in v:
        raise SystemExit('%s is not the 320-byte quiz script with one picture id %d' % (path, TEMPLATE_PICTURE))
    return b, path


def drama_bytes(tpl, picture):
    return tpl[:PICTURE_INT * 4] + struct.pack('<i', picture) + tpl[PICTURE_INT * 4 + 4:]


def scene_jobs(scenes, boards, tpl, jp):
    """[(drama, picture, board file)] of the plan's scenes; SystemExit when an id is in the quiz ranges, a JP script is not the
    template with its picture or a board is missing"""
    jobs = []
    seq = os.path.join(jp, 'img', 'light', 'SEQ')
    for sid in sorted(scenes, key=int):
        for b in scenes[sid]['boards']:
            d, pic = b['drama'], b['picture']
            if DRAMA_RANGE[0] <= d <= DRAMA_RANGE[1] or PICTURE_RANGE[0] <= pic <= PICTURE_RANGE[1]:
                raise SystemExit('scene %d / %d is in the quiz ranges' % (d, pic))
            orig = os.path.join(seq, '%d.l' % d)
            if not os.path.exists(orig) or open(orig, 'rb').read() != drama_bytes(tpl, pic):
                raise SystemExit('scene %d: %s is not the picture script of %d' % (d, orig, pic))
            src = os.path.join(boards, b['file'])
            if not os.path.exists(src):
                raise SystemExit('scene board missing: %s (stage %s)' % (src, sid))
            jobs.append((d, pic, src))
    return jobs


def assign(plan, manifest):
    """add the manifest's stages missing from the plan (ascending stage id), next free ids; returns the stage ids added"""
    used_d = {b['drama'] for e in plan.values() for b in e['boards']}
    used_p = {b['picture'] for e in plan.values() for b in e['boards']}
    nd = max(used_d | {DRAMA_RANGE[0] - 1}) + 1
    npic = max(used_p | {PICTURE_RANGE[0] - 1}) + 1
    added = []
    for sid in sorted(manifest, key=int):
        if sid in plan:
            continue
        m = manifest[sid]
        boards = []
        for f in m.get('files') or [m['file']]:
            if nd > DRAMA_RANGE[1] or npic > PICTURE_RANGE[1]:
                raise SystemExit('quiz drama or picture range full (%s, %s)' % (DRAMA_RANGE, PICTURE_RANGE))
            boards.append({'drama': nd, 'picture': npic, 'file': f})
            nd += 1
            npic += 1
        plan[sid] = {'records': m.get('record') or [], 'source': m['source'], 'boards': boards}
        added.append(sid)
    return added


def main(argv=None):
    import private_tools
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(D, 'stage_gen', 'files'))
    ap.add_argument('--plan', default=PLAN)
    ap.add_argument('--boards', default=BOARDS)
    ap.add_argument('--scene-boards', default=SCENE_BOARDS)
    ap.add_argument('--jp', default=None)
    ap.add_argument('--event-scenes', default=EVENT_SCENES)
    ap.add_argument('--scene-texts', default=SCENE_TEXTS)
    ap.add_argument('--ww', default=WW_FILES, help='private folder of original worldwide scene files (I-375c, tmp/i375c/ww2018)')
    ap.add_argument('--footage', default=FOOTAGE_BOARDS,
                    help='private folder of the boards fitted from footage of the worldwide game (I-375, The Hidden Menace)')
    ap.add_argument('--b16', default=None, help='the 2016 worldwide package (default: ref_work bundle2016)')
    ap.add_argument('--served', default=SERVED, help='the worldwide resource index names_v4.tsv')
    ap.add_argument('--list', default=os.path.join(D, 'stage_gen', 'event_dramas.json'))
    ap.add_argument('--assign', action='store_true', help='add the stages of the boards manifest that the plan lacks')
    ap.add_argument('--lwf-scenes', default=None, help='plan of the JP-only lwf cutscenes (default recon/tools/event_lwf_scenes.json, I-375e)')
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args(argv)
    whole = json.load(open(a.plan, encoding='utf-8')) if os.path.exists(a.plan) else {}
    plan, scenes = whole.get('stages', {}), whole.get('scenes', {})
    mf = os.path.join(a.boards, 'manifest.json')
    if not os.path.exists(mf):
        raise SystemExit('boards manifest missing: ' + mf)
    manifest = json.load(open(mf, encoding='utf-8'))
    if a.assign:
        added = assign(plan, manifest)
        print('plan: %d stages added' % len(added))
        if not a.dry:
            doc = {'_doc': 'Own drama and board picture ids of the event quiz stages (recon/tools/make_quiz_dramas.py; Events Part 4 '
                           'Task 6): donor stage id -> records, board source, boards [{drama, picture, file}]. Append-only. Ids only: '
                           'the boards are private (user-approved, tmp/events/quiz/boards_final).',
                   'stages': {k: plan[k] for k in sorted(plan, key=int)}}
            if scenes:
                doc['scenes'] = scenes
            with open(a.plan, 'w', encoding='utf-8', newline='\n') as fh:
                json.dump(doc, fh, ensure_ascii=False, indent=1)
                fh.write('\n')
    jp = a.jp or private_tools.local_path('jp_data')
    tpl, tpl_path = template(jp)
    jobs = []
    for sid in sorted(plan, key=int):
        for b in plan[sid]['boards']:
            src = os.path.join(a.boards, b['file'])
            if not os.path.exists(src):
                raise SystemExit('board missing: %s (stage %s)' % (src, sid))
            jobs.append((b['drama'], b['picture'], src))
    quiz_n = len(jobs)
    jobs += scene_jobs(scenes, a.scene_boards, tpl, jp)
    ev_scenes = json.load(open(a.event_scenes, encoding='utf-8')).get('dramas', {}) if os.path.exists(a.event_scenes) else {}
    ev_items = []
    if ev_scenes:
        import event_scene_texts as est
        b16 = a.b16 or private_tools.local_path('ref_work', 'bundle2016')
        ev_items = est.jobs(ev_scenes, a.scene_texts, jp, b16, est.served_names(a.served), a.ww, a.footage)
        clash = {d for d, _, _ in jobs} & {int(k) for k in ev_scenes}
        if clash:
            raise SystemExit('event scenes %s are quiz or picture scenes too' % sorted(clash))
    # I-375e: JP-only lwf cutscenes in English (event_lwf_scenes.py, plan event_lwf_scenes.json; private texts / rebuilt / recovered)
    import event_lwf_scenes as els
    lwf_plan = els.load_plan(a.lwf_scenes or els.PLAN)
    lwf_items = els.jobs(lwf_plan, jp, os.path.join(els.WORK, 'texts'), os.path.join(els.WORK, 'rebuilt'),
                         os.path.join(els.WORK, 'recovered'), els.served_names(a.served)) if lwf_plan else []
    seq_dir = os.path.join(a.out, 'img', 'light', 'SEQ')
    npc_dir = os.path.join(a.out, 'img', 'light', 'NPC')
    print('%d stages, %d boards, %d scenes; template %s; %d event scenes (%d files)' % (len(plan), quiz_n, len(jobs) - quiz_n,
                                                                                    os.path.basename(tpl_path), len(ev_scenes), len(ev_items)))
    if a.dry:
        return 0
    os.makedirs(seq_dir, exist_ok=True)
    os.makedirs(npc_dir, exist_ok=True)
    for drama, picture, src in jobs:
        with open(os.path.join(seq_dir, '%d.l' % drama), 'wb') as fh:
            fh.write(drama_bytes(tpl, picture))
        shutil.copyfile(src, os.path.join(npc_dir, '%d.png' % picture))
    with open(os.path.join(npc_dir, '%d.png' % HOLD), 'wb') as fh:
        fh.write(png_transparent(*HOLD_SIZE))
    if ev_items:
        print('event scenes: %d files written into %s' % (est.write(ev_items, a.out, a.ww, a.footage), a.out))
    if lwf_items:
        print('event lwf scenes: %d files written into %s' % (els.write(lwf_items, a.out), a.out))
    if a.list:
        os.makedirs(os.path.dirname(a.list), exist_ok=True)
        with open(a.list, 'w', encoding='utf-8', newline='\n') as fh:
            json.dump(sorted(d for d, _, _ in jobs), fh)
    print('written %d dramas, %d boards and %d.png into %s; list %s' % (len(jobs), len(jobs), HOLD, a.out, a.list or '-'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
