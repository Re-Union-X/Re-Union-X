"""I-439: every gesture a Union Cross chat phrase plays must have its animation (a missing LWF crashes the client).

    python recon/tools/test_jp_gestures.py      (needs the local reference data: skipped without them)
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import private_tools  # noqa: E402

D = r'D:\Progetto_Restauro_KH_UX'
talk = os.path.join(HERE, '..', '..', 'server', 'master_data', 'multiTalk.json')
names = os.path.join(D, 'resource_data', 'names_v4.tsv')
if not (os.path.exists(talk) and os.path.exists(names)):
    print('SKIP: local data not available')
    sys.exit(0)
served = {line.split('\t')[0] for line in open(names, encoding='utf-8')}
used = {r['motionId'] for r in json.load(open(talk, encoding='utf-8'))} - {0}  # 0 = no gesture

import jp_gestures  # noqa: E402
new = jp_gestures.collect(private_tools.local_path('jp_data'), served)
have = served | set(new)
missing = [n for n in sorted(used) if jp_gestures.lwf_name(n) not in have or jp_gestures.shadow_name(n) not in have]
assert not missing, 'gestures with no animation: %s' % missing
assert not set(new) & served, 'a served original must never be replaced'
for name, src in new.items():
    assert (src is None) == name.endswith('.png'), name       # None = the served shadow, the LWF come from the JP data
    assert src is None or os.path.getsize(src) > 1000, name
print('OK: %d gestures used by the phrases, %d files added' % (len(used), len(new)))
