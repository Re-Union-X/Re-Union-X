"""Test of orig_room_points.py (starts, doors and arrivals of the rooms in the original maps, generated event maps 04-12-2026).

    python -I recon/tools/test_orig_room_points.py      -> «OK: ...» or «ERRORS (n)», exit 1

Needs the local JP 4.3.1 stage folder (private_tools jp_data); skipped when missing. JP 706830 (Lexaeus XIII, DG_0200_27_00 x3):
start (432, 988) facing 2 in part 0, doors R -> R from (1308, 952) arriving at (475, 978); the chain key is the three rooms.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mapfile  # noqa: E402
import orig_room_points as orp  # noqa: E402
import private_tools  # noqa: E402

try:
    sys.stdout.reconfigure(encoding='utf-8')
except AttributeError:
    pass

JP = private_tools.local_path('jp_data', 'stage')
if not os.path.isdir(JP):
    print('SKIP: JP stage folder missing')
    sys.exit(0)
errors = []


def check(cond, msg):
    if not cond:
        errors.append(msg)


allf = mapfile.iter_stage_files(JP)
keys = (706830, 66580)
files = {k: v for k, v in allf.items() if k[0] in keys}
idx = orp.build_index(files)
R27 = 'DG_0200_27_00'
check(idx['maps'] == 2, 'two maps counted (%s)' % idx['maps'])
r = idx['rooms'].get(R27, {})
check([432, 988] == r.get('starts', [[0, 0]])[0][:2], 'start of 706830 in its room (%s)' % r.get('starts'))
ex = [e for e in r.get('exits', []) if e[0] == R27]
check(any(e[1:3] == [1308, 952] and e[4:6] == [475, 978] for e in ex), 'door R27 -> R27 at (1308, 952) arriving at (475, 978) (%s)' % ex)
check(all(e[-1] >= 1 for e in r.get('exits', [])) and all(isinstance(s[2], int) for s in r.get('starts', [])), 'counts and facings')
check('|'.join([R27] * 3) in idx['chains'], 'chain key of the three parts (%s)' % list(idx['chains'])[:4])
# 06-12-2026: the enemy / team / chest points of the room (the placement pool of the narrow rooms): every enemy of the three parts
# counted, a team point is the first member of a team, a point of the room
stg, parts = mapfile.load_stage(files, 706830)
ne = sum(len(p['enemies']) for p in parts)
check(sum(e[2] for e in r.get('enemies', [])) == ne and ne > 0, 'enemy points of 706830 counted (%d of %d)' % (sum(e[2] for e in r.get('enemies', [])), ne))
first = {(p['enemies'][t['first']]['x'], p['enemies'][t['first']]['y']) for p in parts for t in p['teams'] if t['count']}
check({(t[0], t[1]) for t in r.get('teams', [])} == first, 'team points = first members (%s)' % r.get('teams'))
check(sum(c[2] for c in r.get('chests', [])) == sum(len(p['chests']) for p in parts), 'chest points counted (%s)' % r.get('chests'))
# most common first: a room start counted twice comes before one counted once
two = orp.build_index({**files, **{(999999, None): open(files[(706830, None)], 'rb').read(), (999999, 0): open(files[(706830, 0)], 'rb').read(),
                                   (999999, 1): open(files[(706830, 1)], 'rb').read(), (999999, 2): open(files[(706830, 2)], 'rb').read()}})
check(two['rooms'][R27]['starts'][0][3] == 2, 'a start of two maps counts 2 (%s)' % two['rooms'][R27]['starts'])
# an incomplete map (a part missing) is not counted
part = {k: v for k, v in files.items() if k != (706830, 2)}
check(orp.build_index(part)['maps'] == 1, 'incomplete map left out')

if errors:
    print('ERRORS (%d)' % len(errors))
    for e in errors:
        print(' -', e)
    sys.exit(1)
print('OK: orig_room_points (starts, R -> R doors and arrivals, chains, enemy / team / chest points, counts, incomplete maps left out)')
