"""I-442: every Tier of the Medals has its Guilt background, and the Guard Break effect is there.

    python recon/tools/test_jp_battle_effects.py      (needs the local reference data: skipped without them)
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import private_tools  # noqa: E402

D = r'D:\Progetto_Restauro_KH_UX'
medal = os.path.join(HERE, '..', '..', 'server', 'master_data', 'medal.json')
names = os.path.join(D, 'resource_data', 'names_v4.tsv')
if not (os.path.exists(medal) and os.path.exists(names)):
    print('SKIP: local data not available')
    sys.exit(0)
served = {line.split('\t')[0] for line in open(names, encoding='utf-8')}

import jp_battle_effects  # noqa: E402
new = jp_battle_effects.collect(private_tools.local_path('jp_data'), served)
IN_APP = range(1, 9)      # Tiers 1-8 are inside the app
tiers = {r.get('guiltValue') or 0 for r in json.load(open(medal, encoding='utf-8'))} - {0}
missing = [t for t in sorted(tiers) if t not in IN_APP and 'shader/guiltParam%d.json' % t not in served | set(new)]
assert not missing, 'Tiers with no Guilt background: %s' % missing
keys = None
for t in jp_battle_effects.GUILT_TIERS:
    p = json.load(open(new['shader/guiltParam%d.json' % t], encoding='utf-8-sig'))
    keys = keys or set(p)
    assert set(p) == keys and all(isinstance(v, int) for v in p.values()), t
lwf = 'lwf/battle/Guard_Blake/Guard_Blake.lwf'
assert lwf in served | set(new), lwf
assert open(new[lwf], 'rb').read(3) == b'LWF', lwf
assert not [n for n in new if jp_battle_effects.REV.match(n)], 'a revision number left in a name'
assert new[lwf].endswith('.00334203.lwf'), 'the newest revision is the one served'
assert not set(new) & served, 'a served original must never be replaced'
# the game reads shader/ and lwf/ from the root: import_jp_coco.py must not put them under cocostudio/publish/ (I-484)
src = open(os.path.join(HERE, 'import_jp_coco.py'), encoding='utf-8').read()
rule = re.search(r"OUT if name\.startswith\((\([^)]*\))\) else pub_out", src)
assert rule, 'out_path of import_jp_coco.py changed: update this check'
roots = eval(rule.group(1), {'__builtins__': {}})
assert not [n for n in new if not n.startswith(roots)], 'effect files written outside the folder the game reads'
print('OK: Tiers %s, %d files added' % (sorted(tiers), len(new)))
