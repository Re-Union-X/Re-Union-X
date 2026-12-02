"""Tests of event_scene_texts.py (I-375 event scenes). python -I recon/tools/test_event_scene_texts.py"""
import json
import os
import struct
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import event_scene_texts as est  # noqa: E402


def rec(*v):
    return struct.pack('<5i', *v)


def put(root, rel, data):
    p = os.path.join(root, *rel.split('/'))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'wb').write(data if isinstance(data, bytes) else data.encode('utf-8'))


def fixture(t):
    jp, b16, texts, out = (os.path.join(t, x) for x in ('jp', 'b16', 'texts', 'out'))
    # dialogue 1000601: BG 20024 (served), NPC 38995 (JP only), two boxes said by 30041 (served) and 30011 (2016) / 30401 (ours)
    put(jp, 'img/light/SEQ/1000601.l', rec(4000, 5005, 0, 10, 1) + rec(4002, 5003, 0, 20024, 0) + rec(4002, 5009, 0, 38995, 1)
        + rec(4007, 5009, -1, 1060, 500) + rec(0, 0, 0, 0, 500) + rec(4004, 5005, -1, 30011, 1000601)
        + rec(4004, 5005, -1, 30401, 1000602) + rec(4004, 5005, -1, 0, 1000603) + rec(4001, 5005, 0, 0, 0))
    put(jp, 'img/light/NPC/38995.png', b'jp picture')
    put(jp, 'text/drama/201000601.txt', '「……」')
    # board 1001051: picture 38101, no text box
    put(jp, 'img/light/SEQ/1001051.l', rec(4000, 5005, 0, 10, 1) + rec(4002, 5008, 0, 38101, 2) + rec(4001, 5005, 0, 0, 0))
    put(jp, 'img/light/NPC/38101.png', b'day card')
    put(b16, 'files/text/drama/200030011.txt', 'Cloud')
    os.makedirs(texts)
    json.dump({'source': 'khuxwiki', 'lines': {'1000601': '...', '1000602': 'Hi, ${PLAYER}.', '1000603': 'Narration.'}},
              open(os.path.join(texts, '1000601.json'), 'w'))
    json.dump({'30401': {'text': 'Keyblade Wielder', 'source': 'ours'}}, open(os.path.join(texts, 'names.json'), 'w'))
    served = {'img/light/BG/20024.png', 'text/drama/200030041.txt'}
    plan = {'1000601': {'kind': 'dialogue'}, '1001051': {'kind': 'board'}}
    return jp, b16, texts, out, served, plan


def raises(fn, pattern):
    try:
        fn()
    except est.SceneError as e:
        assert pattern in str(e), (pattern, str(e))
        return
    raise AssertionError('no error: ' + pattern)


def main():
    with tempfile.TemporaryDirectory() as t:
        jp, b16, texts, out, served, plan = fixture(t)
        items = est.jobs(plan, texts, jp, b16, served)
        got = dict(items)
        # scripts_as_they_are: the JP script bytes, original ids; english_lines: one file per box; names: 2016 file, then ours
        assert got['img/light/SEQ/1000601.l'] == open(os.path.join(jp, 'img', 'light', 'SEQ', '1000601.l'), 'rb').read()
        assert got['text/drama/201000601.txt'] == b'...' and got['text/drama/201000602.txt'] == b'Hi, ${PLAYER}.'
        assert got['text/drama/200030011.txt'].endswith('200030011.txt') and got['text/drama/200030401.txt'] == b'Keyblade Wielder'
        # served_files_not_written: BG 20024 is served, the board's and the dialogue's JP pictures are copied
        assert 'img/light/BG/20024.png' not in got and got['img/light/NPC/38995.png'].endswith('38995.png')
        assert 'img/light/NPC/38101.png' in got and 'img/light/SEQ/1001051.l' in got
        assert est.write(items, out) == len(items)
        assert open(os.path.join(out, 'text', 'drama', '201000602.txt'), encoding='utf-8').read() == 'Hi, ${PLAYER}.'
        # pack_files_kept: a picture already in the pack stays; our scripts and lines are rewritten
        open(os.path.join(out, 'img', 'light', 'NPC', '38995.png'), 'wb').write(b'pack')
        assert est.write(items, out) == len(items) - 4
        assert open(os.path.join(out, 'img', 'light', 'NPC', '38995.png'), 'rb').read() == b'pack'
        # stops: a box without a line, an extra line, Japanese, a board with text, a served script or line, missing sources
        lines = json.load(open(os.path.join(texts, '1000601.json')))
        def with_lines(L):
            json.dump({'lines': L}, open(os.path.join(texts, '1000601.json'), 'w'))
        with_lines({k: v for k, v in lines['lines'].items() if k != '1000603'})
        raises(lambda: est.jobs(plan, texts, jp, b16, served), 'text boxes')
        with_lines(dict(lines['lines'], **{'1000699': 'x'}))
        raises(lambda: est.jobs(plan, texts, jp, b16, served), 'English lines for')
        with_lines(dict(lines['lines'], **{'1000601': '「……」'}))
        raises(lambda: est.jobs(plan, texts, jp, b16, served), 'not English')
        with_lines(lines['lines'])
        raises(lambda: est.jobs({'1000601': {'kind': 'board'}}, texts, jp, b16, served), 'a board with 3 text boxes')
        raises(lambda: est.jobs(plan, texts, jp, b16, served | {'img/light/SEQ/1001051.l'}), 'serve img/light/SEQ/1001051.l')
        raises(lambda: est.jobs(plan, texts, jp, b16, served | {'text/drama/201000603.txt'}), 'serve text/drama/201000603.txt')
        raises(lambda: est.jobs({'1000602': {'kind': 'board'}}, texts, jp, b16, served), 'no JP script')
        raises(lambda: est.jobs({'1000601': {'kind': 'other'}}, texts, jp, b16, served), 'kind')
        os.remove(os.path.join(texts, 'names.json'))
        raises(lambda: est.jobs(plan, texts, jp, b16, served), 'speaker name 30401')
        os.remove(os.path.join(jp, 'img', 'light', 'NPC', '38101.png'))
        raises(lambda: est.jobs({'1001051': {'kind': 'board'}}, texts, jp, b16, served), 'neither the resources nor JP')
        put(jp, 'img/light/SEQ/1001052.l', rec(4099, 0, 0, 0, 0))
        raises(lambda: est.jobs({'1001052': {'kind': 'board'}}, texts, jp, b16, served), 'unknown command 4099')
        raises(lambda: est.served_names(os.path.join(t, 'none.tsv')), 'no worldwide resource index')
    print('test_event_scene_texts: OK')
    return 0


if __name__ == '__main__':
    sys.exit(main())
