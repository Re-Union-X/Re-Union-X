"""Event quest scenes kept only in the Japanese 4.3.1 data, served in English (I-375, 02-12-2026). Called by make_quiz_dramas.py.

Plan (this repository, ids only): recon/tools/event_scenes.json {"dramas": {"<drama id>": {"kind": "dialogue" | "board",
"records": [...], "source": "..."}}}. Each drama keeps its original id and its JP 4.3.1 script img/light/SEQ/<id>.l as it is
(same SEQ format as the worldwide client: records of 5 int32, see import_story_dramas.py):
  * dialogue: every text box (command 4004, text/drama/<200000000 + c>.txt) gets its English line from the private texts folder
    (<drama>.json {"source", "lines": {"<c>": "English"}}: the transcript of the worldwide game on the khuxwiki quest page,
    aligned on the JP boxes, never a translation of ours). A box without a line, a line for a box the script lacks, or a line
    with Japanese stops the run;
  * board: a picture script with no text box (the Summer Adventure «DAY n» cards and scene pictures: no words drawn);
    a board with "footage": [picture ids] (I-375, The Hidden Menace EV-0429: the JP board has Japanese words drawn) takes
    those NPC pictures from the private folder --footage (<picture>.png: the JP picture with its board replaced by the board
    of a still frame of footage of the worldwide game, fitted to the screen), before --ww and JP; a picture the script
    lacks, the worldwide index serves or the folder lacks stops the run; the pack's copies are rewritten;
  * dialogue with "texts": "ww" (I-375c, 02-12-2026): the ORIGINAL worldwide text files of the boxes, from the private folder
    --ww (tmp/i375c/ww2018: records of the 2018 worldwide download container, kept in a donated resource pack, each at the
    offset the 2018 WW container index gives), bytes as they are. A box file missing, not UTF-8 or Japanese stops the run; a
    1-byte NUL file is an original empty box (the WW game left some JP boxes empty) and is served as it is. A WW copy of the
    script in --ww must be byte-identical to the JP one.
Speaker names (4004 b, text/drama/<200000000 + b>.txt) the resources lack: the --ww file, else the 2016 worldwide package's
file (English original), else the private names.json {"<b>": {"text", "source"}} (a name no source keeps); none of them stops
the run. Pictures (4002, BG / NARRATION / NPC) and music the resources lack: the --ww file (worldwide original), else the JP
4.3.1 file (no text drawn, checked by eye in I-375); missing there too stops the run. A file the worldwide index serves is never
written (nor a text id it serves: exit 1); a file already in the generated pack is left as it is, except the scripts, the
text/drama files and the --ww files (rewritten).
"""
import json
import os
import re
import shutil
import struct

SLOT_DIR = {5001: 'audio/%d.akb', 5003: 'img/light/BG/%d.png', 5004: 'img/light/NARRATION/%d.png'}
SLOT_DIR.update({s: 'img/light/NPC/%d.png' for s in range(5008, 5014)})
KNOWN = {0, 4000, 4001, 4002, 4003, 4004, 4005, 4006, 4007}
WW_EMPTY = b'\x00'   # an original empty text box of the worldwide files (1 byte NUL, I-375c)
JAPANESE = re.compile('[぀-ヿ一-鿿！-～　-〿]')


class SceneError(SystemExit):
    pass


def parse(data, did):
    """(pictures [paths], text ids [c], name ids [b]) of a SEQ script; SceneError on a bad length, command or slot"""
    if not data or len(data) % 20:
        raise SceneError('scene %s: script length %d is not a multiple of 20' % (did, len(data)))
    pics, texts, names = [], [], []
    for k in range(0, len(data), 20):
        c, s, _a, b, t = struct.unpack('<5i', data[k:k + 20])
        if c not in KNOWN:
            raise SceneError('scene %s: record %d: unknown command %d' % (did, k // 20, c))
        if c == 4002:
            if s not in SLOT_DIR:
                raise SceneError('scene %s: record %d: unknown picture slot %d' % (did, k // 20, s))
            if SLOT_DIR[s] % b not in pics:
                pics.append(SLOT_DIR[s] % b)
        elif c == 4004:
            texts.append(t)
            if b and b not in names:
                names.append(b)
    return pics, texts, names


def ww_text(ww, path, did):
    """bytes of an original worldwide text box file in ww; SceneError when missing, not UTF-8 or Japanese"""
    src = os.path.join(ww, *path.split('/')) if ww else None
    if not src or not os.path.exists(src):
        raise SceneError('scene %s: no worldwide text file %s in %s' % (did, path, ww))
    data = open(src, 'rb').read()
    if data == WW_EMPTY:
        return src
    try:
        txt = data.decode('utf-8')
    except UnicodeDecodeError:
        raise SceneError('scene %s: worldwide text %s is not UTF-8' % (did, path))
    if not txt.strip() or JAPANESE.search(txt):
        raise SceneError('scene %s: worldwide text %s is empty or not English: %r' % (did, path, txt))
    return src


def jobs(plan, texts_dir, jp, b16, served, ww=None, footage=None):
    """[(relative output path, bytes | source path)] for the plan's dramas; SceneError on any missing or wrong source.
    ww: the private folder of original worldwide files (dramas with "texts": "ww", pictures and names preferred from it);
    footage: the private folder of the boards fitted from footage of the worldwide game (<picture>.png, a board's "footage")"""
    out = []
    names_file = os.path.join(texts_dir, 'names.json')
    own_names = json.load(open(names_file, encoding='utf-8')) if os.path.exists(names_file) else {}
    want_names = set()
    for did in sorted(plan, key=int):
        kind = plan[did].get('kind')
        script = 'img/light/SEQ/%s.l' % did
        if script in served:
            raise SceneError('scene %s: the worldwide resources serve %s already' % (did, script))
        src = os.path.join(jp, *script.split('/'))
        if not os.path.exists(src):
            raise SceneError('scene %s: no JP script %s' % (did, src))
        data = open(src, 'rb').read()
        wws = os.path.join(ww, *script.split('/')) if ww else None
        if wws and os.path.exists(wws) and open(wws, 'rb').read() != data:
            raise SceneError('scene %s: the worldwide script %s differs from the JP one' % (did, script))
        pics, tids, names = parse(data, did)
        out.append((script, data))
        fpics = plan[did].get('footage')
        if fpics is not None:
            if kind != 'board':
                raise SceneError('scene %s: footage on a dialogue (boards only)' % did)
            if not isinstance(fpics, list) or not fpics or not all(isinstance(x, int) for x in fpics):
                raise SceneError('scene %s: footage is not a list of picture ids' % did)
            for pic in fpics:
                p = 'img/light/NPC/%d.png' % pic
                if p not in pics:
                    raise SceneError('scene %s: footage %d is not an NPC picture of the script' % (did, pic))
                if p in served:
                    raise SceneError('scene %s: the worldwide resources serve %s already' % (did, p))
                f = os.path.join(footage, '%d.png' % pic) if footage else None
                if not f or not os.path.exists(f):
                    raise SceneError('scene %s: no footage board %d.png in %s' % (did, pic, footage))
                out.append((p, f))
            pics = [p for p in pics if p not in {'img/light/NPC/%d.png' % x for x in fpics}]
        if kind == 'board':
            if tids:
                raise SceneError('scene %s: a board with %d text boxes' % (did, len(tids)))
        elif kind == 'dialogue' and plan[did].get('texts') == 'ww':
            for t in tids:
                path = 'text/drama/%d.txt' % (200000000 + t)
                if path in served:
                    raise SceneError('scene %s: the worldwide resources serve %s already' % (did, path))
                out.append((path, ww_text(ww, path, did)))
            want_names.update(names)
        elif kind == 'dialogue':
            if plan[did].get('texts') is not None:
                raise SceneError('scene %s: texts %r is not "ww"' % (did, plan[did]['texts']))
            tf = os.path.join(texts_dir, '%s.json' % did)
            if not os.path.exists(tf):
                raise SceneError('scene %s: no English lines (%s)' % (did, tf))
            lines = json.load(open(tf, encoding='utf-8')).get('lines') or {}
            got, need = set(lines), {str(t) for t in tids}
            if got != need:
                raise SceneError('scene %s: English lines for %s, text boxes %s' % (did, sorted(got - need) or '-', sorted(need - got) or '-'))
            for t in tids:
                en = lines[str(t)]
                if not isinstance(en, str) or not en.strip() or JAPANESE.search(en):
                    raise SceneError('scene %s: line %d is empty or not English: %r' % (did, t, en))
                path = 'text/drama/%d.txt' % (200000000 + t)
                if path in served:
                    raise SceneError('scene %s: the worldwide resources serve %s already' % (did, path))
                out.append((path, en.encode('utf-8')))
            want_names.update(names)
        else:
            raise SceneError('scene %s: kind %r is not dialogue or board' % (did, kind))
        for p in pics:
            if p in served:
                continue
            w = os.path.join(ww, *p.split('/')) if ww else None
            if w and os.path.exists(w):
                out.append((p, w))
                continue
            s = os.path.join(jp, *p.split('/'))
            if not os.path.exists(s):
                raise SceneError('scene %s: %s is in neither the resources nor JP 4.3.1' % (did, p))
            out.append((p, s))
    for b in sorted(want_names):
        path = 'text/drama/%d.txt' % (200000000 + b)
        if path in served:
            continue
        w = os.path.join(ww, *path.split('/')) if ww else None
        s16 = os.path.join(b16, 'files', *path.split('/'))
        if w and os.path.exists(w):
            txt = open(w, encoding='utf-8').read()
            if not txt.strip() or JAPANESE.search(txt):
                raise SceneError('speaker name %d: the worldwide file is empty or not English' % b)
            out.append((path, w))
        elif os.path.exists(s16):
            txt = open(s16, encoding='utf-8').read()
            if JAPANESE.search(txt):
                raise SceneError('speaker name %d: the 2016 file is not English' % b)
            out.append((path, s16))
        elif str(b) in own_names:
            out.append((path, own_names[str(b)]['text'].encode('utf-8')))
        else:
            raise SceneError('speaker name %d: in neither the resources, the 2016 package nor %s' % (b, names_file))
    seen = {}
    for p, v in out:
        if p in seen and seen[p] != v:
            raise SceneError('%s is written twice with different contents' % p)
        seen[p] = v
    return list(seen.items())


def write(items, out_dir, ww=None, footage=None):
    """writes the jobs into the generated pack; a file already there is kept, but for the scripts, the text/drama files and
    the files taken from the worldwide folder ww or the footage boards folder (rewritten). -> number written"""
    n = 0
    roots = tuple(os.path.normcase(os.path.abspath(r)) + os.sep for r in (ww, footage) if r)
    for rel, v in items:
        dst = os.path.join(out_dir, *rel.split('/'))
        from_ww = bool(roots) and isinstance(v, str) and os.path.normcase(os.path.abspath(v)).startswith(roots)
        if os.path.exists(dst) and not from_ww and not rel.startswith(('img/light/SEQ/', 'text/drama/')):
            continue
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if isinstance(v, bytes):
            with open(dst, 'wb') as fh:
                fh.write(v)
        else:
            shutil.copyfile(v, dst)
        n += 1
    return n


def served_names(tsv):
    """the paths of the worldwide resource index (names_v4.tsv); SceneError when it is missing"""
    if not os.path.exists(tsv):
        raise SceneError('no worldwide resource index %s' % tsv)
    with open(tsv, encoding='utf-8', errors='replace') as fh:
        return {line.split('\t', 1)[0] for line in fh}
