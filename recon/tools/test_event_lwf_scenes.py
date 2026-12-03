"""Tests of event_lwf_scenes.py (I-375e JP-only lwf cutscenes). python -I recon/tools/test_event_lwf_scenes.py"""
import json
import os
import struct
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import event_lwf_scenes as els  # noqa: E402


def lwf(textures, events):
    """minimal LWF: string table, texture records (name id, format, w, h, scale), eventName ids"""
    strings = textures + events
    sb = b''.join(s.encode('utf-8') for s in strings)
    sd, off = b'', 0
    for s in strings:
        n = len(s.encode('utf-8'))
        sd += struct.pack('<2i', off, n)
        off += n
    tex = b''.join(struct.pack('<4if', i, 1, 8, 8, 1.0) for i in range(len(textures)))
    ev = b''.join(struct.pack('<i', len(textures) + i) for i in range(len(events)))
    body = {0: (sb, len(sb)), 8: (tex, len(textures)), 25: (ev, len(events)), 35: (sd, len(strings))}
    head = bytearray(b'LWF\0' + b'\x10\x10\x12\0' + b'\0' * 24 + b'\0' * (36 * 8))
    data = b''
    base = len(head)
    for k in sorted(body):
        blob, count = body[k]
        struct.pack_into('<2i', head, 0x20 + 8 * k, base + len(data), count)
        data += blob
    return bytes(head) + data


def put(root, rel, data):
    p = os.path.join(root, *rel.split('/'))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'wb').write(data if isinstance(data, bytes) else data.encode('utf-8'))


T_JP, T_GLYPH, T_REC = '2999901_aa.png', '2999901_bb.png', '2999901_cc.png'


def fixture(t):
    jp, texts, reb, rec = (os.path.join(t, x) for x in ('jp', 'texts', 'rebuilt', 'recovered'))
    put(jp, 'lwf/drama/2999901/2999901.lwf', lwf([T_JP, T_GLYPH, T_REC], ['dispString_202999901', 'playSE_x', 'dispString_202999903']))
    put(jp, 'lwf/drama/2999901/' + T_JP, b'jp')
    put(jp, 'lwf/drama/2999901/' + T_GLYPH, b'jp words')
    put(reb, '2999901/' + T_GLYPH, b'english words')
    put(rec, '2999901/' + T_REC, b'identical copy')
    put(texts, '2999901.json', json.dumps({'source': 'khuxwiki', 'lines': {'202999901': 'Help!', '202999903': 'Run, ${PLAYER}!'}}))
    plan = {'2999901': {'records': ['EV-X'], 'rebuilt': [T_GLYPH]}}
    return jp, texts, reb, rec, plan


def run(t, plan=None, served=()):
    jp, texts, reb, rec, p = fixture(t)
    return els.jobs(plan or p, jp, texts, reb, rec, set(served))


def test_lwf_info():
    tex, ids = els.lwf_info(lwf(['a.png', 'b.png'], ['dispString_202000002', 'face_x', 'dispString_202000001']))
    assert tex == ['a.png', 'b.png'] and ids == [202000001, 202000002], (tex, ids)


def test_jobs_sources():
    with tempfile.TemporaryDirectory() as t:
        items = dict(run(t))
        assert items['lwf/drama/2999901/' + T_JP].endswith(os.path.join('jp', 'lwf', 'drama', '2999901', T_JP))
        assert items['lwf/drama/2999901/' + T_GLYPH].endswith(os.path.join('rebuilt', '2999901', T_GLYPH)), 'rebuilt wins over JP'
        assert items['lwf/drama/2999901/' + T_REC].endswith(os.path.join('recovered', '2999901', T_REC))
        assert items['text/drama/202999901.txt'] == b'Help!'
        assert items['text/drama/202999903.txt'] == b'Run, ${PLAYER}!'
        out = os.path.join(t, 'out')
        assert els.write(list(items.items()), out) == 6
        assert open(os.path.join(out, 'lwf', 'drama', '2999901', T_GLYPH), 'rb').read() == b'english words'


def raises(fn, text):
    try:
        fn()
    except SystemExit as e:
        assert text in str(e), (text, str(e))
        return
    raise AssertionError('no error: ' + text)


def test_stops():
    with tempfile.TemporaryDirectory() as t:
        raises(lambda: run(t, served={'lwf/drama/2999901/2999901.lwf'}), 'worldwide index serves')
    with tempfile.TemporaryDirectory() as t:
        raises(lambda: run(t, served={'text/drama/202999903.txt'}), 'serves text/drama/202999903.txt')
    with tempfile.TemporaryDirectory() as t:
        raises(lambda: run(t, plan={'2999901': {'rebuilt': ['2999901_zz.png']}}), 'not declared')
    with tempfile.TemporaryDirectory() as t:
        jp, texts, reb, rec, plan = fixture(t)
        os.remove(os.path.join(rec, '2999901', T_REC))
        raises(lambda: els.jobs(plan, jp, texts, reb, rec, set()), 'in none of')
    with tempfile.TemporaryDirectory() as t:
        jp, texts, reb, rec, plan = fixture(t)
        put(texts, '2999901.json', json.dumps({'lines': {'202999901': 'Help!'}}))
        raises(lambda: els.jobs(plan, jp, texts, reb, rec, set()), 'no English line for text 202999903')
    with tempfile.TemporaryDirectory() as t:
        jp, texts, reb, rec, plan = fixture(t)
        put(texts, '2999901.json', json.dumps({'lines': {'202999901': 'Help!', '202999903': 'x', '202999902': 'y'}}))
        raises(lambda: els.jobs(plan, jp, texts, reb, rec, set()), 'does not cite: 202999902')
    with tempfile.TemporaryDirectory() as t:
        jp, texts, reb, rec, plan = fixture(t)
        put(texts, '2999901.json', json.dumps({'lines': {'202999901': 'Help!', '202999903': 'たすけて'}}, ensure_ascii=False))
        raises(lambda: els.jobs(plan, jp, texts, reb, rec, set()), 'has Japanese')


def test_repo_plan():
    plan = els.load_plan()
    assert set(plan) == {'2321201', '2321301'}, plan
    assert len(plan['2321201']['rebuilt']) == 4 and not plan['2321301']['rebuilt']


if __name__ == '__main__':
    n = 0
    for k, f in sorted(globals().items()):
        if k.startswith('test_') and callable(f):
            f()
            print('ok', k)
            n += 1
    print('all %d passed' % n)
