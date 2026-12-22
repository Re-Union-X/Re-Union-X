"""Avatar gestures of the Union Cross chat phrases (lwf/gesture/motion/m_act<N>, multiTalk.motionId; I-439).

The worldwide resources we start from hold 7 of the 15 gestures: a phrase with another one («Hi!», «Sure!», «Let's play!»)
closed the game, because the client uses the animation without checking that it loaded. The missing ones come from the JP
4.3.1 data, whose files are identical to the worldwide ones (checked on the 14 found in both). Their only texture is the
avatar's 97x24 shadow, the same picture in every gesture: the served one is reused.
"""
import os

_SHADOW = 'm_act%d_e38393e38383e38388e3839ee38383e3839720312e706e67.png'
SERVED_SHADOW = 'lwf/gesture/motion/m_act5/' + _SHADOW % 5  # in the original resources


def lwf_name(n):
    return 'lwf/gesture/motion/m_act%d/m_act%d.lwf' % (n, n)


def shadow_name(n):
    return 'lwf/gesture/motion/m_act%d/' % n + _SHADOW % n


def collect(jp_root, served):
    """{resource name: JP file, or None for the served shadow} of every gesture not in `served`."""
    out = {}
    for n in range(1, 16):
        src = os.path.join(jp_root, *lwf_name(n).split('/'))
        if lwf_name(n) in served or not os.path.exists(src):
            continue
        out[lwf_name(n)] = src
        if shadow_name(n) not in served:
            out[shadow_name(n)] = None
    return out
