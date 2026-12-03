"""Event cutscenes (lwf/drama) kept only in the Japanese 4.3.1 data, served in English (I-375e, user ruling 03-12-2026).

    python -I recon/tools/event_lwf_scenes.py [--out <stage_gen\\files>] [--dry]
    (make_quiz_dramas.py calls write() after the event scenes, so build-resources.ps1 runs it too)

Plan (this repository, ids only): recon/tools/event_lwf_scenes.json {"dramas": {"<drama id>": {"records", "source",
"rebuilt": [texture names]}}}. Each drama keeps its original id, its JP 4.3.1 lwf/drama/<id>/<id>.lwf as it is, and:
  * textures: every texture the lwf declares (<id>_<hex of the Flash name>.png), first from the private --rebuilt/<id>
    folder for the names listed in "rebuilt" (our English redraw of a picture with Japanese words drawn: the HELP lettering
    of 2321201), else the JP folder, else the private --recovered/<id> folder (textures the JP dump keeps under another
    record only: the container stores identical files once; matched on other worldwide / JP cutscenes by the placement of
    the bitmap in the animation and by identical pixels, private tool tmp/i375e/recover2.py). A texture in none of them, a
    "rebuilt" name the lwf does not declare or the folder lacks, stop the run;
  * texts: the lwf shows text/drama/<id>.txt for every event dispString_<id> it holds; each id takes its English line from
    the private --texts/<drama>.json {"source", "lines": {"<text id>": "English"}} (the transcript of the worldwide game on
    the khuxwiki quest page, split at sentence boundaries over the JP boxes, never a translation of ours). An id without a
    line, a line for an id the lwf does not cite, or Japanese in a line stop the run.
A drama the worldwide index serves (lwf/drama/<id>/) or a text id it serves stops the run (nothing of ours over an original).
Sounds the lwf cites (playSE_ / playBGM_) and the resources lack are added later by jp_sound_effects.py (build-resources.ps1),
which reads every lwf of the generated pack. btf_fix.py turns the PNGs into BTF like every generated texture.
"""
import argparse
import json
import os
import re
import shutil
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
D = r'D:\Progetto_Restauro_KH_UX'
PLAN = os.path.join(HERE, 'event_lwf_scenes.json')
WORK = os.path.join(D, 'tmp', 'i375e')
SERVED = os.path.join(D, 'resource_data', 'names_v4.tsv')
JAPANESE = re.compile('[\u3040-\u30ff\u4e00-\u9fff\uff01-\uff5e\u3000-\u303f]')
# LWF header: 36 sections of (offset, count) from 0x20 (lwf_rig.SECTIONS order)
SEC_STRING_BYTES, SEC_TEXTURE, SEC_EVENT_NAME, SEC_STRING_DATA = 0, 8, 25, 35
DISP = re.compile(r'^dispString_(\d+)$')


class SceneError(SystemExit):
    pass


def lwf_info(data):
    """(texture names, cited text ids) of an LWF"""
    if data[:4] != b'LWF\0':
        raise SceneError('not an LWF')
    sec = [struct.unpack_from('<2i', data, 0x20 + 8 * i) for i in range(36)]
    so = sec[SEC_STRING_BYTES][0]
    o, n = sec[SEC_STRING_DATA]
    strings = []
    for i in range(n):
        off, ln = struct.unpack_from('<2i', data, o + 8 * i)
        strings.append(data[so + off: so + off + ln].decode('utf-8', 'replace'))
    o, n = sec[SEC_TEXTURE]
    textures = [strings[struct.unpack_from('<4if', data, o + 20 * i)[0]] for i in range(n)]
    o, n = sec[SEC_EVENT_NAME]
    texts = set()
    for i in range(n):
        m = DISP.match(strings[struct.unpack_from('<i', data, o + 4 * i)[0]])
        if m:
            texts.add(int(m.group(1)))
    return textures, sorted(texts)


def served_names(tsv):
    out = set()
    if tsv and os.path.exists(tsv):
        with open(tsv, encoding='utf-8') as fh:
            for line in fh:
                out.add(line.split('\t', 1)[0])
    return out


def jobs(plan, jp, texts_dir, rebuilt_dir, recovered_dir, served):
    """[(relative output path, source path | bytes)] of every drama of the plan; SceneError on any gap"""
    out = []
    for did in sorted(plan, key=int):
        v = plan[did]
        rel = 'lwf/drama/%s/' % did
        if any(n.startswith(rel) for n in served):
            raise SceneError('drama %s: the worldwide index serves %s' % (did, rel))
        src_dir = os.path.join(jp, 'lwf', 'drama', did)
        lwf = os.path.join(src_dir, did + '.lwf')
        if not os.path.exists(lwf):
            raise SceneError('drama %s: no JP lwf %s' % (did, lwf))
        data = open(lwf, 'rb').read()
        textures, text_ids = lwf_info(data)
        out.append((rel + did + '.lwf', lwf))
        rebuilt = v.get('rebuilt') or []
        for name in rebuilt:
            if name not in textures:
                raise SceneError('drama %s: rebuilt texture %s is not declared by the lwf' % (did, name))
        for name in textures:
            cands = ([os.path.join(rebuilt_dir, did, name)] if name in rebuilt else
                     [os.path.join(src_dir, name), os.path.join(recovered_dir, did, name)])
            src = next((p for p in cands if os.path.exists(p)), None)
            if src is None:
                raise SceneError('drama %s: texture %s in none of %s' % (did, name, ', '.join(cands)))
            out.append((rel + name, src))
        tf = os.path.join(texts_dir, did + '.json')
        if not os.path.exists(tf):
            raise SceneError('drama %s: no English lines %s' % (did, tf))
        lines = json.load(open(tf, encoding='utf-8')).get('lines') or {}
        extra = sorted(set(lines) - {str(t) for t in text_ids})
        if extra:
            raise SceneError('drama %s: lines for text ids the lwf does not cite: %s' % (did, ', '.join(extra)))
        for t in text_ids:
            name = 'text/drama/%d.txt' % t
            line = lines.get(str(t))
            if not line:
                raise SceneError('drama %s: no English line for text %d' % (did, t))
            if JAPANESE.search(line):
                raise SceneError('drama %s: text %d has Japanese' % (did, t))
            if name in served:
                raise SceneError('drama %s: the worldwide index serves %s' % (did, name))
            out.append((name, line.encode('utf-8')))
    return out


def write(items, out):
    for rel, src in items:
        p = os.path.join(out, *rel.split('/'))
        os.makedirs(os.path.dirname(p), exist_ok=True)
        if isinstance(src, bytes):
            with open(p, 'wb') as fh:
                fh.write(src)
        else:
            shutil.copyfile(src, p)
    return len(items)


def load_plan(path=PLAN):
    return json.load(open(path, encoding='utf-8')).get('dramas', {}) if os.path.exists(path) else {}


def main(argv=None):
    sys.path.insert(0, HERE)
    import private_tools
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(D, 'stage_gen', 'files'))
    ap.add_argument('--plan', default=PLAN)
    ap.add_argument('--jp', default=None)
    ap.add_argument('--texts', default=os.path.join(WORK, 'texts'))
    ap.add_argument('--rebuilt', default=os.path.join(WORK, 'rebuilt'))
    ap.add_argument('--recovered', default=os.path.join(WORK, 'recovered'))
    ap.add_argument('--served', default=SERVED)
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args(argv)
    jp = a.jp or private_tools.local_path('jp_data')
    items = jobs(load_plan(a.plan), jp, a.texts, a.rebuilt, a.recovered, served_names(a.served))
    print('event lwf scenes: %d files' % len(items))
    if not a.dry:
        print('written %d files into %s' % (write(items, a.out), a.out))
    return 0


if __name__ == '__main__':
    sys.exit(main())
