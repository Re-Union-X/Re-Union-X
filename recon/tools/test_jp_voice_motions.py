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

print('FAIL %d' % failed if failed else 'OK: jp_voice_motions')
sys.exit(1 if failed else 0)
