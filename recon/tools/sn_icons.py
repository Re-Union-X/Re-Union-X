"""Supernova icons with the worldwide lettering (bug report 22-12, Leytrx): the JP icons (SBurst_Icon1..3 and ...R, 112x112)
are the same drawing with «SB» (Super Burst); the worldwide game wrote «SN». The N is the B of the same lettering without its
inner bars: the left stem, the top and the right side stay as drawn, what is between the two legs takes the plate colour.
"""
ROWS = range(80, 97)            # rows of the B from its first opening down to the end of the letter
LEG = 6.0                       # width of the right leg (px), as in the original screenshot


def _white(p):
    return min(p[:3])


def to_sn(im):
    """RGBA 112x112 icon with «SB» -> the same icon with «SN»"""
    im = im.convert('RGBA')
    if im.size != (112, 112):
        raise ValueError('Supernova icon of %dx%d, expected 112x112' % im.size)
    px = im.load()
    plate = px[72, 80]                                  # inside the first opening of the B: plain plate colour
    if _white(plate) > 80 or _white(px[56, 90]) < 200 or _white(px[70, 85]) < 200:   # stem and middle bar
        raise ValueError('not the «SB» lettering')
    for y in ROWS:
        right = 82.6 - (y - 80) * 0.36                  # right edge of the letter (measured on rows 80-96 of the drawing)
        stem = 66.5 - (y - 79) * 0.36                   # right edge of the left stem
        for q in range(int(stem) + 1, int(right) + 1):
            cover = min(1.0, max(0.0, q + 1 - (right - LEG)))   # 1 = right leg, 0 = plate
            if q < int(right) - 1:                      # the outer edge keeps its own antialiasing
                px[q, y] = tuple(round(plate[c] + (255 - plate[c]) * cover) for c in range(3)) + (px[q, y][3],)
    return im
