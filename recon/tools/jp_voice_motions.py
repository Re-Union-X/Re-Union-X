"""JP copies of the voiced special-attack motions (optional Japanese voices, user 09-12-2026,
docs/superpowers/specs/2026-12-09-jp-voices-option-design.md).

The worldwide special attacks have no voice lines; the motions listed in server/jp_voice_motions.json have them in JP 4.3.1.
For each id this writes <out>/lwf/burst/motion/abl_<id + 20000>/ from the latest JP 4.3.1 revision of abl_<id>: the files
named abl_<id>.<ext> (the LWF, a .res) take the new id, the textures keep their own names (the LWF cites them by name).
With KHUX_JP_VOICES=1 the server serves those burst rows with the copy's motionId (server/jp-voices.js).
build-resources.ps1 runs it before jp_sound_effects.py (adds the voice AKBs the copies cite) and btf_fix.py (textures).
The JP 4.3.1 dump lost the textures that were duplicates of another file (660 of its 671 motions miss some), and a missing
texture closes the game when the special plays (I-458): each cited texture the JP folder lacks is taken from the served
worldwide animation already in <out> (the same motion, or the remap's «donor»), same Flash name and same declared size, and
is written under the name the copy cites. A copy that stays incomplete stops the run.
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
import lwf_size_audit  # noqa: E402  (lwf_textures(): the texture table of an LWF)
import private_tools  # noqa: E402

JP_VOICE_OFFSET = 20000
LIST = os.path.join(HERE, '..', '..', 'server', 'jp_voice_motions.json')


class MissingMotion(Exception):
    pass


class MissingTexture(Exception):
    pass


def copy_id(motion):
    return motion + JP_VOICE_OFFSET


def list_motions(data):
    """the served voiced motions plus the JP animations of the remap (10-12-2026), sorted, once each"""
    return sorted(set(data['motions']) | {e['motion'] for e in data.get('remap', [])})


def list_donors(data):
    """{motion: worldwide motion that holds the textures lost in the JP dump}"""
    return {e['motion']: e['donor'] for e in data.get('remap', []) if 'donor' in e}


def lost_textures(motion, src, donor, out):
    """{texture name the copy cites: file of the donor} for the textures the JP folder lacks; MissingTexture if one is nowhere"""
    with open(src['abl_%05d.lwf' % motion], 'rb') as f:
        cited = lwf_size_audit.lwf_textures(f.read()) or []
    lost = [t for t in cited if t[0] not in src]
    if not lost:
        return {}
    folder = os.path.join(out, 'lwf', 'burst', 'motion', 'abl_%05d' % donor)
    sizes, lwf = {}, os.path.join(folder, 'abl_%05d.lwf' % donor)
    if os.path.exists(lwf):
        with open(lwf, 'rb') as f:
            sizes = {t[0]: t[1:3] for t in lwf_size_audit.lwf_textures(f.read()) or []}
    own, res = 'abl_%05d_' % motion, {}
    for t in lost:
        name = 'abl_%05d_' % donor + t[0][len(own):] if t[0].startswith(own) else t[0]
        path = os.path.join(folder, name)
        if sizes.get(name) != t[1:3] or not os.path.exists(path):
            raise MissingTexture('motion %05d: texture %s (%dx%d) is not in the JP dump nor in the worldwide abl_%05d'
                                 % (motion, t[0], t[1], t[2], donor))
        res[t[0]] = path
    return res


def copy_motions(motions, jp_root, out, donors=None):
    """copies every listed motion; returns how many. MissingMotion / MissingTexture before writing anything."""
    plans = []
    for m in motions:
        src = jp_sound_effects.latest(os.path.join(jp_root, 'lwf', 'burst', 'motion', 'abl_%05d' % m))
        if 'abl_%05d.lwf' % m not in src:
            raise MissingMotion('motion %05d: no abl_%05d.lwf in JP 4.3.1' % (m, m))
        # the copy must not take the number of a motion of its own (JP 4.3.1 has abl_31086, a JP-only special)
        if os.path.isdir(os.path.join(jp_root, 'lwf', 'burst', 'motion', 'abl_%05d' % copy_id(m))):
            raise MissingMotion('motion %05d: its copy id %05d is a JP 4.3.1 motion of its own' % (m, copy_id(m)))
        plans.append((m, {**src, **lost_textures(m, src, (donors or {}).get(m, m), out)}))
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
    data = json.load(open(LIST, encoding='utf-8'))
    try:
        n = copy_motions(list_motions(data), private_tools.local_path('jp_data'), a.out, list_donors(data))
    except (MissingMotion, MissingTexture) as e:
        sys.exit('jp_voice_motions: %s' % e)
    print('jp_voice_motions: %d JP copies (abl_<id + %d>) in %s' % (n, JP_VOICE_OFFSET, a.out))


if __name__ == '__main__':
    main()
