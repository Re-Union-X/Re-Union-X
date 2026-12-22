"""Battle effects the resources we start from do not hold (I-442).

- shader/guiltParam9.json, guiltParam10.json: the background drawn behind the cut-in of a special with Guilt has one parameter
  file per Tier. The app itself carries Tiers 1-8; the later Tiers were a download, so a Tier 9 or 10 Medal had no background.
- lwf/battle/Guard_Blake: the Guard Break effect (the client skips it when missing: only the picture was lost).
"""
import os
import re

REV = re.compile(r'^(.*)\.(\d{8})(\.[^.]+)$')   # name.<entry id>.ext: a later revision of name.ext

GUILT_TIERS = (9, 10)
FOLDERS = ('lwf/battle/Guard_Blake',)


def latest(folder):
    """{logical name: path} of a folder, the highest revision of each file."""
    best = {}
    for f in os.listdir(folder) if os.path.isdir(folder) else ():
        m = REV.match(f)
        name, rev = (m.group(1) + m.group(3), int(m.group(2))) if m else (f, -1)
        if rev > best.get(name, (-2, None))[0]:
            best[name] = (rev, os.path.join(folder, f))
    return {n: p for n, (_, p) in best.items()}


def collect(jp_root, served):
    """{resource name: JP file} of the effects above not in `served`."""
    out = {}
    shader = latest(os.path.join(jp_root, 'shader'))
    for t in GUILT_TIERS:
        out['shader/guiltParam%d.json' % t] = shader.get('guiltParam%d.json' % t)
    for folder in FOLDERS:
        for f, p in latest(os.path.join(jp_root, *folder.split('/'))).items():
            out['%s/%s' % (folder, f)] = p
    return {n: p for n, p in sorted(out.items()) if p and n not in served}
