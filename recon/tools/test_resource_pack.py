"""Test of resource_pack.py --reuse (13-12-2026, build time): the records of files unchanged since the last pack are taken from it.

    python -I recon/tools/test_resource_pack.py      -> «OK: ...», exit 1 on a failure

A folder of a few files packed three times with a test key: no map (every record built), --reuse with nothing changed (every
record reused), one file changed (only that one built). Every record of every pack decodes to its file's bytes, in name order
(the record map gives each offset); a pack without --reuse leaves no record map.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bgad  # noqa: E402

KEY = bytes(range(32)).hex()
tmp = tempfile.mkdtemp(prefix='khux_rpack_')
errors = []


def check(c, m):
    if not c:
        errors.append(m)


def pack(*opts):
    r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'resource_pack.py'), *opts, src, KEY, data, index],
                       capture_output=True, text=True)
    check(r.returncode == 0, 'resource_pack exit %d: %s' % (r.returncode, r.stderr[-400:]))
    return next((l for l in r.stdout.splitlines() if l.startswith('records:')), '')


def decoded():
    m = json.load(open(index + '.recmap', encoding='utf-8'))['files']
    blob = open(data, 'rb').read()
    out = {}
    for name, (_s, _m, off, ln, _d) in m.items():
        rec = blob[off:off + ln]
        out[name] = bgad.decode(rec, bgad.parse(rec), bytes.fromhex(KEY))
    return out


try:
    src = os.path.join(tmp, 'files')
    files = {'a/one.bin': b'1' * 100, 'a/two.json': b'{"x": 2}', 'b/three.png': os.urandom(3000), 'c.txt': b'hello'}
    for n, b in files.items():
        os.makedirs(os.path.dirname(os.path.join(src, n)), exist_ok=True)
        open(os.path.join(src, n), 'wb').write(b)
    data, index = os.path.join(tmp, 'gen.mp4'), os.path.join(tmp, 'gen.png')
    check(pack('--reuse') == 'records: 0 reused from the previous pack, 4 built', 'first pack builds every record')
    check(decoded() == files, 'first pack decodes to the files')
    check(pack('--reuse') == 'records: 4 reused from the previous pack, 0 built', 'nothing changed: every record reused')
    check(decoded() == files, 'reused pack decodes to the files')
    time.sleep(0.05)
    files['a/two.json'] = b'{"x": 22}'
    open(os.path.join(src, 'a/two.json'), 'wb').write(files['a/two.json'])
    check(pack('--reuse') == 'records: 3 reused from the previous pack, 1 built', 'one file changed: one record built')
    check(decoded() == files, 'pack after one change decodes to the files')
    pack()
    check(not os.path.exists(index + '.recmap'), 'a pack without --reuse leaves no record map')
    check(pack('--reuse') == 'records: 0 reused from the previous pack, 4 built', 'no map: every record built again')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
if errors:
    print('ERRORS (%d)' % len(errors))
    for e in errors:
        print(' -', e)
    sys.exit(1)
print('OK: resource_pack --reuse (built / reused / one changed, every record decodes to its file)')
