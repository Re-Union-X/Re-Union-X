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


def ww_texts(t):
    """I-375c: "texts": "ww" dramas take the original worldwide text files; ww pictures and names win over JP / 2016"""
    jp, b16, texts, out, served, plan = fixture(t)
    ww = os.path.join(t, 'ww')
    put(ww, 'text/drama/201000601.txt', 'Seek out the Cheshire Cat\nand ask about the jam.')
    put(ww, 'text/drama/201000602.txt', b'\x00')   # an original empty box
    put(ww, 'text/drama/201000603.txt', 'So, I set up this soiree knowing who you\'d choose as your\x0cpartner.')
    put(ww, 'text/drama/200030011.txt', 'Cloud')
    put(ww, 'img/light/NPC/38995.png', b'\x89BTF ww picture')
    put(ww, 'img/light/SEQ/1000601.l', open(os.path.join(jp, 'img', 'light', 'SEQ', '1000601.l'), 'rb').read())
    os.remove(os.path.join(texts, '1000601.json'))   # the transcript lines are not read for a "ww" drama
    wplan = {'1000601': {'kind': 'dialogue', 'texts': 'ww'}, '1001051': {'kind': 'board'}}
    items = est.jobs(wplan, texts, jp, b16, served, ww)
    got = dict(items)
    w = lambda rel: os.path.join(ww, *rel.split('/'))  # noqa: E731
    # ww_texts_as_they_are: every box file from ww (bytes kept, the NUL box too), the picture and the name from ww
    for rel in ('text/drama/201000601.txt', 'text/drama/201000602.txt', 'text/drama/201000603.txt', 'text/drama/200030011.txt',
                'img/light/NPC/38995.png'):
        assert got[rel] == w(rel), rel
    assert got['img/light/NPC/38101.png'].startswith(jp) and got['text/drama/200030401.txt'] == b'Keyblade Wielder'
    # ww_files_rewritten: a file of the pack is replaced when its source is the worldwide folder
    os.makedirs(os.path.join(out, 'img', 'light', 'NPC'), exist_ok=True)
    open(os.path.join(out, 'img', 'light', 'NPC', '38995.png'), 'wb').write(b'old JP copy')
    open(os.path.join(out, 'img', 'light', 'NPC', '38101.png'), 'wb').write(b'pack')
    assert est.write(items, out, ww) == len(items) - 1
    assert open(os.path.join(out, 'img', 'light', 'NPC', '38995.png'), 'rb').read() == b'\x89BTF ww picture'
    assert open(os.path.join(out, 'text', 'drama', '201000602.txt'), 'rb').read() == b'\x00'
    # stops: a missing box file, Japanese, a blank file, a WW script that differs, an unknown texts value, no ww folder
    os.remove(w('text/drama/201000603.txt'))
    raises(lambda: est.jobs(wplan, texts, jp, b16, served, ww), 'no worldwide text file text/drama/201000603.txt')
    put(ww, 'text/drama/201000603.txt', '「……」')
    raises(lambda: est.jobs(wplan, texts, jp, b16, served, ww), 'empty or not English')
    put(ww, 'text/drama/201000603.txt', '  ')
    raises(lambda: est.jobs(wplan, texts, jp, b16, served, ww), 'empty or not English')
    put(ww, 'text/drama/201000603.txt', b'\xff\xfe')
    raises(lambda: est.jobs(wplan, texts, jp, b16, served, ww), 'not UTF-8')
    put(ww, 'text/drama/201000603.txt', 'Partner.')
    raises(lambda: est.jobs(wplan, texts, jp, b16, served | {'text/drama/201000603.txt'}, ww), 'serve text/drama/201000603.txt')
    raises(lambda: est.jobs({'1000601': {'kind': 'dialogue', 'texts': 'other'}}, texts, jp, b16, served, ww), 'is not "ww"')
    raises(lambda: est.jobs(wplan, texts, jp, b16, served, None), 'no worldwide text file')
    put(ww, 'img/light/SEQ/1000601.l', rec(4001, 5005, 0, 0, 0))
    raises(lambda: est.jobs(wplan, texts, jp, b16, served, ww), 'differs from the JP one')


def footage_boards(t):
    """I-375 Hidden Menace: a board's "footage" pictures come from the private footage boards folder (they win over ww and JP)"""
    jp, b16, texts, out, served, plan = fixture(t)
    ww, fb = os.path.join(t, 'ww'), os.path.join(t, 'footage')
    put(ww, 'img/light/NPC/38101.png', b'ww card')
    put(fb, '38101.png', b'PNG English board')
    fplan = {'1001051': {'kind': 'board', 'footage': [38101]}}
    items = est.jobs(fplan, texts, jp, b16, served, ww, fb)
    got = dict(items)
    assert got['img/light/NPC/38101.png'] == os.path.join(fb, '38101.png')
    assert got['img/light/SEQ/1001051.l'] == open(os.path.join(jp, 'img', 'light', 'SEQ', '1001051.l'), 'rb').read()
    # footage_rewritten: the pack's copy (an earlier JP picture) is replaced
    put(out, 'img/light/NPC/38101.png', b'old JP copy')
    assert est.write(items, out, ww, fb) == len(items)
    assert open(os.path.join(out, 'img', 'light', 'NPC', '38101.png'), 'rb').read() == b'PNG English board'
    # without "footage" the board keeps the ww / JP picture
    assert dict(est.jobs({'1001051': {'kind': 'board'}}, texts, jp, b16, served, ww, fb))['img/light/NPC/38101.png'].startswith(ww)
    # stops: footage on a dialogue, a picture the script lacks, no file, a served picture, no folder, not a list
    raises(lambda: est.jobs({'1000601': {'kind': 'dialogue', 'footage': [38995]}}, texts, jp, b16, served, ww, fb), 'footage on a dialogue')
    raises(lambda: est.jobs({'1001051': {'kind': 'board', 'footage': [38102]}}, texts, jp, b16, served, ww, fb), 'not an NPC picture of the script')
    raises(lambda: est.jobs(fplan, texts, jp, b16, served | {'img/light/NPC/38101.png'}, ww, fb), 'serve img/light/NPC/38101.png')
    raises(lambda: est.jobs(fplan, texts, jp, b16, served, ww, None), 'no footage board')
    raises(lambda: est.jobs({'1001051': {'kind': 'board', 'footage': 38101}}, texts, jp, b16, served, ww, fb), 'list of picture ids')
    os.remove(os.path.join(fb, '38101.png'))
    raises(lambda: est.jobs(fplan, texts, jp, b16, served, ww, fb), 'no footage board')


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
        # pack_files_kept: a picture already in the pack stays; our scripts and text/drama files (lines, names) are rewritten
        open(os.path.join(out, 'img', 'light', 'NPC', '38995.png'), 'wb').write(b'pack')
        assert est.write(items, out) == len(items) - 2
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
    with tempfile.TemporaryDirectory() as t:
        ww_texts(t)
    with tempfile.TemporaryDirectory() as t:
        footage_boards(t)
    print('test_event_scene_texts: OK')
    return 0


if __name__ == '__main__':
    sys.exit(main())
