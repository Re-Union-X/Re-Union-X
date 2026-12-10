"""JP copies of the voiced special-attack motions (optional Japanese voices, user 09-12-2026,
docs/superpowers/specs/2026-12-09-jp-voices-option-design.md).

The worldwide special attacks have no voice lines; the motions listed in server/jp_voice_motions.json have them in JP 4.3.1.
For each id this writes <out>/lwf/burst/motion/abl_<id + 20000>/ from the latest JP 4.3.1 revision of abl_<id>: the files
named abl_<id>.<ext> (the LWF, a .res) take the new id, the textures keep their own names (the LWF cites them by name).
With KHUX_JP_VOICES=1 the server serves those burst rows with the copy's motionId (server/jp-voices.js).
build-resources.ps1 runs it before jp_sound_effects.py (adds the voice AKBs the copies cite) and btf_fix.py (textures).
A listed motion missing in JP stops the run. Unchanged files are not rewritten.

    python -I recon/tools/jp_voice_motions.py --out <stage_gen\\files>
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import jp_sound_effects  # noqa: E402  (latest(): the highest JP revision of each file)
import private_tools  # noqa: E402

JP_VOICE_OFFSET = 20000
LIST = os.path.join(HERE, '..', '..', 'server', 'jp_voice_motions.json')


class MissingMotion(Exception):
    pass


def copy_id(motion):
    return motion + JP_VOICE_OFFSET


def list_motions(data):
    """the served voiced motions plus the JP animations of the remap (10-12-2026), sorted, once each"""
    return sorted(set(data['motions']) | {e['motion'] for e in data.get('remap', [])})


def copy_motions(motions, jp_root, out):
    """copies every listed motion; returns how many. MissingMotion before writing anything when one is absent."""
    plans = []
    for m in motions:
        src = jp_sound_effects.latest(os.path.join(jp_root, 'lwf', 'burst', 'motion', 'abl_%05d' % m))
        if 'abl_%05d.lwf' % m not in src:
            raise MissingMotion('motion %05d: no abl_%05d.lwf in JP 4.3.1' % (m, m))
        # the copy must not take the number of a motion of its own (JP 4.3.1 has abl_31086, a JP-only special)
        if os.path.isdir(os.path.join(jp_root, 'lwf', 'burst', 'motion', 'abl_%05d' % copy_id(m))):
            raise MissingMotion('motion %05d: its copy id %05d is a JP 4.3.1 motion of its own' % (m, copy_id(m)))
        plans.append((m, src))
    for m, src in plans:
        own, new = 'abl_%05d.' % m, 'abl_%05d.' % copy_id(m)
        dst = os.path.join(out, 'lwf', 'burst', 'motion', 'abl_%05d' % copy_id(m))
        os.makedirs(dst, exist_ok=True)
        for name, path in sorted(src.items()):
            target = os.path.join(dst, new + name[len(own):] if name.startswith(own) else name)
            data = open(path, 'rb').read()
            if os.path.exists(target) and open(target, 'rb').read() == data:
                continue
            with open(target, 'wb') as f:
                f.write(data)
    return len(plans)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    motions = list_motions(json.load(open(LIST, encoding='utf-8')))
    try:
        n = copy_motions(motions, private_tools.local_path('jp_data'), a.out)
    except MissingMotion as e:
        sys.exit('jp_voice_motions: %s' % e)
    print('jp_voice_motions: %d JP copies (abl_<id + %d>) in %s' % (n, JP_VOICE_OFFSET, a.out))


if __name__ == '__main__':
    main()
