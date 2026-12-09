"""Test of orig_target (gen_story_maps.py, I-411, tester 08-12-2026: the target of a generated event map at the farthest walk point
sat at a room corner, EV-0097 Larxene XIII Behemoth at the screen border):

    python -I recon/tools/test_orig_target.py      -> «OK: ...» or «ERRORS (n)», exit 1

The function is read from gen_story_maps.py (the module runs its config at import) and run on a synthetic corridor:
a) the most used original team point (>= TARGET_ORIG_MIN uses) in the far half of the walk wins over a farther, less used one;
b) points used once, in the near half or farther than TARGET_ORIG_SNAP from every pool point are ignored;
c) no usable point / no room / no orig_points -> the farthest point, as before.
"""
import ast
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'gen_story_maps.py'), encoding='utf-8').read()
tree = ast.parse(src)
keep = [n for n in tree.body if (isinstance(n, ast.FunctionDef) and n.name == 'orig_target')
        or (isinstance(n, ast.Assign) and any(getattr(t, 'id', '').startswith('TARGET_ORIG_') for t in n.targets))]
ns = {}
exec(compile(ast.Module(body=keep, type_ignores=[]), 'gen_story_maps.py', 'exec'), ns)
orig_target = ns['orig_target']

errors = []


def check(ok, msg):
    if not ok:
        errors.append(msg)


# corridor x 0..3600 on y 800, walking distance = x
pool = {(x, 800): x for x in range(0, 3601, 40)}
far = (3600, 800)
ns['ORIG'] = {'rooms': {'R': {'teams': [
    [2200, 796, 136],   # most used, far half
    [3400, 800, 3],     # farther, less used
    [3560, 800, 1],     # used once
    [600, 800, 500],    # near half
    [2900, 1200, 900],  # off the walk (400 from every pool point)
]}}}
check(orig_target('R', pool, far) == (2200, 800), 'a) most used far-half point: %s' % (orig_target('R', pool, far),))
ns['ORIG']['rooms']['R']['teams'] = [[3560, 800, 1], [600, 800, 500], [2900, 1200, 900]]
check(orig_target('R', pool, far) == far, 'b) no usable point -> far: %s' % (orig_target('R', pool, far),))
check(orig_target('X', pool, far) == far, 'c) room without points -> far')
ns['ORIG'] = None
check(orig_target('R', pool, far) == far, 'c) no orig_points -> far')

if errors:
    print('ERRORS (%d)' % len(errors))
    for e in errors:
        print(' -', e)
    sys.exit(1)
print('OK: orig_target (most used original team point in the far half, fallback farthest point)')
