"""Test of the event map cache of gen_story_maps.py (cfg event_cache, user 13-12-2026: build time).

    python -I recon/tools/test_gen_story_maps_cache.py      -> «OK: ...» or «ERRORS (n)», exit 1

Needs the local map data and the build's event config (stage_gen/event_gen_cfg.json) and server/game_data/event_gen_maps.json;
skipped when missing. A fixed sample of the real event maps (one every 25 + the EV-0030 graph map 4005214) generated three times:
without cache, with an empty cache (every entry generated and stored), with the filled cache (every entry restored): the output
files, the POI and the report are byte for byte the same; then one entry changed: only that one generated again, the rest restored.
"""
import filecmp
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
REAL_CFG = 'D:/Progetto_Restauro_KH_UX/stage_gen/event_gen_cfg.json'
EVENTS = os.path.join(ROOT, 'server', 'game_data', 'event_gen_maps.json')
TMP = os.environ.get('KHUX_TMP', 'D:/Progetto_Restauro_KH_UX/tmp')
if not (os.path.exists(REAL_CFG) and os.path.exists(EVENTS)):
    print('SKIP: local map data missing')
    sys.exit(0)
try:
    sys.stdout.reconfigure(encoding='utf-8')
except AttributeError:
    pass

errors = []


def check(cond, msg):
    if not cond:
        errors.append(msg)


allev = json.load(open(EVENTS, encoding='utf-8'))
sample = allev[::25] + [e for e in allev if e['stageId'] == 4005214 and e not in allev[::25]]
tmp = tempfile.mkdtemp(prefix='khux_gen_cache_', dir=TMP)


def run(name, events, cache=None, enemies=None):
    d = os.path.join(tmp, name)
    os.makedirs(os.path.join(d, 'out'), exist_ok=True)
    json.dump(events, open(os.path.join(d, 'events.json'), 'w', encoding='utf-8'))
    json.dump({}, open(os.path.join(d, 'poi.json'), 'w'))
    cfg = json.load(open(REAL_CFG, encoding='utf-8-sig'))
    cfg.pop('event_cache', None)   # the build's own cache: never in a test run
    cfg['rooms'] = os.path.join(HERE, 'story_rooms.json')
    cfg['enemies'] = enemies or os.path.join(ROOT, 'server', 'master_data', 'enemy.json')
    cfg['world_links'] = os.path.join(HERE, 'world_links.json')
    cfg.update({'out': os.path.join(d, 'out'), 'report': os.path.join(d, 'report.json'), 'poi': os.path.join(d, 'poi.json'),
                'events': os.path.join(d, 'events.json')})
    if cache:
        cfg['event_cache'] = cache
    json.dump(cfg, open(os.path.join(d, 'cfg.json'), 'w'))
    r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'gen_story_maps.py'), os.path.join(d, 'cfg.json')],
                       capture_output=True, text=True, encoding='utf-8', errors='replace', cwd=ROOT)
    check(r.returncode == 0, '%s: generator exit %d: %s' % (name, r.returncode, r.stderr[-600:]))
    line = next((l for l in r.stdout.splitlines() if l.startswith('event_cache:')), '')
    return d, line


def same(a, b, what):
    fa, fb = sorted(os.listdir(os.path.join(a, 'out'))), sorted(os.listdir(os.path.join(b, 'out')))
    check(fa == fb, '%s: other files (%d vs %d)' % (what, len(fa), len(fb)))
    diff = [f for f in fa if f in fb and not filecmp.cmp(os.path.join(a, 'out', f), os.path.join(b, 'out', f), shallow=False)]
    check(not diff, '%s: %d files differ: %s' % (what, len(diff), diff[:5]))
    for f in ('poi.json', 'report.json'):
        check(filecmp.cmp(os.path.join(a, f), os.path.join(b, f), shallow=False), '%s: %s differs' % (what, f))


try:
    cache = os.path.join(tmp, 'cache')
    # the enemy table from a copy: rewritten below with the same bytes and a newer mtime, as a master regeneration does
    enemies = os.path.join(tmp, 'enemy.json')
    shutil.copyfile(os.path.join(ROOT, 'server', 'master_data', 'enemy.json'), enemies)
    a, _ = run('nocache', sample, enemies=enemies)
    b, lb = run('cold', sample, cache, enemies=enemies)
    c, lc = run('warm', sample, cache, enemies=enemies)
    check(lb.startswith('event_cache: 0 from the cache, %d generated' % len(sample)), 'cold run: %s' % lb)
    check(lc.startswith('event_cache: %d from the cache, 0 generated' % len(sample)), 'warm run: %s' % lc)
    # 14-12-2026: a master regeneration rewrote enemy.json with the same content and the whole cache missed (678 of 923 maps
    # generated again): the input files count by content, not by mtime
    data = open(enemies, 'rb').read()
    open(enemies, 'wb').write(data)
    os.utime(enemies, (os.path.getmtime(enemies) + 120,) * 2)
    _, lr = run('rewritten_inputs', sample, cache, enemies=enemies)
    check(lr.startswith('event_cache: %d from the cache, 0 generated' % len(sample)), 'same-content enemy.json rewritten: %s' % lr)
    same(a, b, 'cold vs no cache')
    same(a, c, 'warm vs no cache')
    # one entry changed (its level): generated again, the others restored; the result = a run without cache of the changed list
    changed = json.loads(json.dumps(sample))
    changed[0]['level'] = changed[0].get('level', 1) + 1
    d, ld = run('one_changed', changed, cache, enemies=enemies)
    check(ld.startswith('event_cache: %d from the cache, 1 generated' % (len(sample) - 1)), 'one changed: %s' % ld)
    e, _ = run('one_changed_nocache', changed, enemies=enemies)
    same(e, d, 'one changed vs no cache')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
if errors:
    print('ERRORS (%d)' % len(errors))
    for x in errors:
        print(' -', x)
    sys.exit(1)
print('OK: event map cache (%d real maps: no cache = cold cache = warm cache byte for byte, files + POI + report; one changed entry '
      'generated again alone; same-content inputs rewritten: all restored)' % len(sample))
