"""Test of jp_voice_motions.py (optional Japanese voices, docs/superpowers/specs/2026-12-09-jp-voices-option-design.md).

    python -I recon/tools/test_jp_voice_motions.py
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jp_voice_motions as m  # noqa: E402

failed = 0


def check(cond, msg):
    global failed
    if not cond:
        failed += 1
        print('FAIL', msg)


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(data)


with tempfile.TemporaryDirectory() as tmp:
    jp = os.path.join(tmp, 'jp')
    src = os.path.join(jp, 'lwf', 'burst', 'motion', 'abl_11226')
    write(os.path.join(src, 'abl_11226.lwf'), b'old lwf')
    write(os.path.join(src, 'abl_11226.00200000.lwf'), b'new lwf')          # latest revision wins
    write(os.path.join(src, 'abl_11226.res'), b'res')
    write(os.path.join(src, 'abl_11226_e3.png'), b'tex')
    out = os.path.join(tmp, 'out')
    n = m.copy_motions([11226], jp, out)
    dst = os.path.join(out, 'lwf', 'burst', 'motion', 'abl_31226')
    check(n == 1, 'one motion copied: %r' % n)
    check(sorted(os.listdir(dst)) == ['abl_11226_e3.png', 'abl_31226.lwf', 'abl_31226.res'], 'names: %r' % sorted(os.listdir(dst)))
    check(open(os.path.join(dst, 'abl_31226.lwf'), 'rb').read() == b'new lwf', 'latest revision of the LWF')
    check(open(os.path.join(dst, 'abl_11226_e3.png'), 'rb').read() == b'tex', 'texture under its own name')
    # rerun: same bytes, files not rewritten (mtime kept)
    t0 = os.path.getmtime(os.path.join(dst, 'abl_31226.lwf'))
    os.utime(os.path.join(dst, 'abl_31226.lwf'), (t0 - 100, t0 - 100))
    m.copy_motions([11226], jp, out)
    check(os.path.getmtime(os.path.join(dst, 'abl_31226.lwf')) == t0 - 100, 'unchanged file not rewritten')
    # a listed motion missing in JP: error, nothing half written for it
    try:
        m.copy_motions([11226, 19999], jp, out)
        check(False, 'missing motion must raise')
    except m.MissingMotion as e:
        check('19999' in str(e), 'message names the motion: %s' % e)
    check(m.copy_id(11226) == 31226, 'copy id')
    # a copy id that is already a JP folder of its own (JP 4.3.1 has abl_31086, a JP-only motion): error, never overwritten
    write(os.path.join(jp, 'lwf', 'burst', 'motion', 'abl_11086', 'abl_11086.lwf'), b'x')
    write(os.path.join(jp, 'lwf', 'burst', 'motion', 'abl_31086', 'abl_31086.lwf'), b'jp only')
    try:
        m.copy_motions([11086], jp, out)
        check(False, 'copy id taken by a JP folder must raise')
    except m.MissingMotion as e:
        check('31086' in str(e), 'message names the taken id: %s' % e)

# the copied list = served voiced motions + the remap's JP animations, once each (10-12-2026)
check(m.list_motions({'motions': [11226, 10656], 'remap': [{'motion': 13956, 'bursts': [1]}, {'motion': 13956, 'bursts': [2]},
                                                           {'motion': 11226, 'bursts': [3]}]}) == [10656, 11226, 13956], 'list_motions')
check(m.list_motions({'motions': [11226]}) == [11226], 'list_motions without remap')
real = m.list_motions(__import__('json').load(open(m.LIST, encoding='utf-8')))
check(31086 in real and 13956 in real and len(real) == len(set(real)), 'real list carries the remap motions')

# I-458 (22-12-2026): the JP dump lost its duplicate pictures; a copy without a cited texture closes the game in battle. The
# missing ones come from the served worldwide animation (own motion, or the remap's donor), same name and declared size.
def lwf(texs):
    """smallest LWF with a texture table: [(name, w, h)]"""
    import struct
    strs = b''.join(n.encode() for n, _, _ in texs)
    base = 32 + 8 * 36
    so = base + len(strs)
    recs, off = b'', 0
    for n, _, _ in texs:
        recs += struct.pack('<2i', off, len(n)); off += len(n)
    to = so + len(recs)
    tab = b''.join(struct.pack('<4if', k, 0, w, h, 1.0) for k, (_, w, h) in enumerate(texs))
    sec = [(0, 0)] * 36
    sec[0], sec[a.STR_SEC], sec[a.TEX_SEC], sec[a.FRAG_SEC] = (base, len(strs)), (so, len(texs)), (to, len(texs)), (to + len(tab), 0)
    return b'LWF\0' + b'\0' * 28 + b''.join(struct.pack('<2i', *x) for x in sec) + strs + recs + tab


import lwf_size_audit as a  # noqa: E402
with tempfile.TemporaryDirectory() as tmp:
    jp, out = os.path.join(tmp, 'jp'), os.path.join(tmp, 'out')
    J = lambda i, f: os.path.join(jp, 'lwf', 'burst', 'motion', 'abl_%d' % i, f)          # noqa: E731
    O = lambda i, f: os.path.join(out, 'lwf', 'burst', 'motion', 'abl_%d' % i, f)         # noqa: E731
    tex = lambda i: lwf([('abl_%d_e1.png' % i, 97, 24), ('abl_%d_e2.png' % i, 8, 9)])     # noqa: E731
    check(a.lwf_textures(tex(12686))[0][:3] == ('abl_12686_e1.png', 97, 24), 'test LWF is readable')
    # own motion: e1 lost in the JP dump, served by the worldwide folder
    write(J(12686, 'abl_12686.lwf'), tex(12686)); write(J(12686, 'abl_12686_e2.png'), b'jp2')
    write(O(12686, 'abl_12686.lwf'), tex(12686)); write(O(12686, 'abl_12686_e1.png'), b'ww1'); write(O(12686, 'abl_12686_e2.png'), b'ww2')
    m.copy_motions([12686], jp, out)
    check(open(O(32686, 'abl_12686_e1.png'), 'rb').read() == b'ww1', 'lost texture taken from the worldwide animation')
    check(open(O(32686, 'abl_12686_e2.png'), 'rb').read() == b'jp2', 'texture of the JP animation kept')
    # JP-only animation: from its donor, under the name its own LWF cites
    write(J(12706, 'abl_12706.lwf'), tex(12706))
    m.copy_motions([12706], jp, out, {12706: 12686})
    check(open(O(32706, 'abl_12706_e1.png'), 'rb').read() == b'ww1', 'donor texture under the name of the copy')
    # never an incomplete copy: no donor, or a donor with another size
    for ids, donors in (([12716], {}), ([12716], {12716: 12726})):
        write(J(12716, 'abl_12716.lwf'), tex(12716))
        write(O(12726, 'abl_12726.lwf'), lwf([('abl_12726_e1.png', 97, 25), ('abl_12726_e2.png', 8, 9)]))
        write(O(12726, 'abl_12726_e1.png'), b'x'); write(O(12726, 'abl_12726_e2.png'), b'x')
        try:
            m.copy_motions(ids, jp, out, donors)
            check(False, 'incomplete copy must raise %r' % donors)
        except m.MissingTexture as e:
            check('abl_12716_e1.png' in str(e), 'message names the texture: %s' % e)
        check(not os.path.exists(O(32716, 'abl_32716.lwf')), 'nothing written for an incomplete copy')

print('FAIL %d' % failed if failed else 'OK: jp_voice_motions')
sys.exit(1 if failed else 0)
