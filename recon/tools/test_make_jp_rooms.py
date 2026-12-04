"""Test of make_jp_rooms.py (Events Part 4, Task 2): the event rooms come from the list written by import_event_stages.py
(event_rooms.json); the rooms of the list are built with --story-only, a room not in the list is not.
    python recon/tools/test_make_jp_rooms.py"""
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.argv = sys.argv[:1]
import make_jp_rooms as mjr  # noqa: E402

errors = []


def check(ok, msg):
    if not ok:
        errors.append(msg)


def room_result(room):
    return {'room': room, 'status': 'completa', 'files_new': 1, 'warnings': []}, {'map/%s/%s_info.bin' % (room, room): 'src'}


with tempfile.TemporaryDirectory() as t:
    p = os.path.join(t, 'event_rooms.json')
    json.dump({'_doc': 'test', 'rooms': ['DB_0025_00_00', 'BC_0004_00_00'], 'by_room': {}}, open(p, 'w'))
    ev = mjr.event_rooms_from_list(p)
    check(set(ev) == {'DB_0025_00_00', 'BC_0004_00_00'}, 'event rooms of the list: %s' % (ev,))
    story = {'TT_0001_00_00'} | set(ev)
    # a room of the list: built with --story-only
    r, todo = mjr.story_only_filter(*room_result('DB_0025_00_00'), story=story, story_only=True, info_served=False)
    check(r['status'] == 'completa' and todo, 'listed room built with --story-only: %s' % r)
    check(r['story'] is True, 'listed room counts as a room to cover')
    # a room not in the list (and no story door): excluded
    r, todo = mjr.story_only_filter(*room_result('OC_0001_02_00'), story=story, story_only=True, info_served=False)
    check(r['status'] == 'esclusa' and not todo, 'unlisted room left out with --story-only: %s' % r)
    # without --story-only every complete room is built
    r, todo = mjr.story_only_filter(*room_result('OC_0001_02_00'), story=story, story_only=False, info_served=False)
    check(r['status'] == 'completa' and todo, 'no --story-only: built')
    # a plain list is accepted too; a bad room name stops the run; a missing list stops the run (never a silent empty list:
    # rooms_gen removes the files of the rooms it does not plan)
    json.dump(['DB_0026_09_00'], open(p, 'w'))
    check(mjr.event_rooms_from_list(p) == ('DB_0026_09_00',), 'plain list')
    json.dump(['../x'], open(p, 'w'))
    try:
        mjr.event_rooms_from_list(p)
        check(False, 'bad room name accepted')
    except SystemExit:
        pass
    try:
        mjr.event_rooms_from_list(os.path.join(t, 'none.json'))
        check(False, 'missing list accepted')
    except SystemExit:
        pass

# Union Cross maps (I-056 Task 8): the list of import_multi_stages.py (--multi-rooms) adds its rooms; an absent list adds none
# (the Union Cross data is optional: the import then serves no map whose room is missing, it checks the served rooms itself)
with tempfile.TemporaryDirectory() as t:
    p = os.path.join(t, 'multi_rooms.json')
    json.dump({'_doc': 'test', 'rooms': ['DB_0021_02_00'], 'by_room': {}}, open(p, 'w'))
    check(mjr.multi_rooms_from_list(p) == ('DB_0021_02_00',), 'multi rooms of the list')
    check(mjr.multi_rooms_from_list(os.path.join(t, 'none.json')) == (), 'absent multi list: no room')
    json.dump(['../x'], open(p, 'w'))
    try:
        mjr.multi_rooms_from_list(p)
        check(False, 'bad multi room name accepted')
    except SystemExit:
        pass

# dedup-rule rebuild (Events Part 5, user decision 6): DB_0000_01_00 base1 013/026/039/052 come from one transparent 256x256 PNG,
# which the conversion turns into the 45-byte placeholder of every transparent tile; no other tile is listed
names = mjr.dedup_tile_names()
check(sorted(names) == ['map/DB_0000_01_00/DB_0000_01_00_base1/DB_0000_01_00_base1_%03d.png' % i for i in (13, 26, 39, 52)],
      'dedup tiles: %s' % sorted(names))
with tempfile.TemporaryDirectory() as t:
    src0 = mjr.TRANSPARENT_SRC
    mjr.TRANSPARENT_SRC = os.path.join(t, 'tr.png')
    try:
        src = mjr.transparent_source()
        from PIL import Image
        im = Image.open(src)
        check(im.size == (256, 256) and im.convert('RGBA').getextrema()[3] == (0, 0), 'transparent 256x256 source')
        dst = os.path.join(t, 'out', 'x_013.png')
        nm, how, size = mjr.convert(('map/DB_0000_01_00/DB_0000_01_00_base1/DB_0000_01_00_base1_013.png', src, dst))
        check(how == 'scritto' and open(dst, 'rb').read() == mjr.PLACEHOLDER, 'rebuilt tile = placeholder: %s %s' % (how, size))
    finally:
        mjr.TRANSPARENT_SRC = src0

# 04-12-2026 (user decision 3): the WW 2018 resource container of the ReLux package (donated 18-11) holds the 4 missing tiles: their
# exact original bytes (45-byte empty BTF, field +0x11 = 4, not our placeholder's 0) win over the rebuilt transparent tile when the
# private copy is present; the room report lists them under original_tiles, not rebuilt_tiles
with tempfile.TemporaryDirectory() as t:
    orig0 = mjr.ORIGINAL_TILES
    mjr.ORIGINAL_TILES = t
    try:
        nm = 'map/DB_0000_01_00/DB_0000_01_00_base1/DB_0000_01_00_base1_026.png'
        ww = bytearray(mjr.PLACEHOLDER)
        ww[0x11] = 4                       # the WW 2018 empty tile: our placeholder with +0x11 = 4
        ww = bytes(ww)
        open(os.path.join(t, 'DB_0000_01_00_base1_026.png'), 'wb').write(ww)
        src, original = mjr.dedup_tile_source(nm)
        check(original and src == os.path.join(t, 'DB_0000_01_00_base1_026.png'), 'original tile source: %s %s' % (src, original))
        dst = os.path.join(t, 'out', 'x_026.png')
        n2, how, size = mjr.convert((nm, src, dst))
        check(how == 'scritto' and open(dst, 'rb').read() == ww, 'original tile copied byte for byte: %s %s' % (how, size))
        src2, original2 = mjr.dedup_tile_source(nm.replace('_026', '_013'))
        check(not original2 and src2 == mjr.transparent_source(), 'no original copy: the rebuilt transparent tile (%s)' % src2)
    finally:
        mjr.ORIGINAL_TILES = orig0

if errors:
    print('FAIL')
    for e in errors:
        print(' -', e)
    sys.exit(1)
print('OK test_make_jp_rooms')
