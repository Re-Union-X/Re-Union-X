"""Label «PAY WITH [picture] Holiday Draw Tickets» on the Shop banners paid with a seasonal ticket (I-542, owner 29-12-2026).

The client draws one ticket picture beside the price for every ticket of this kind (img/incentive/draw_Ticket_41, the ordinary Draw
Ticket): on the Holiday, Spooky Cookies and Moogle Points Deals players took it for their ordinary Draw Tickets. The banners of the
ordinary Draw Ticket need no label: the picture beside the price is the right one there.
The label stands at the top left, the free corner of these six banners (the KEPT IN SHOP tab is at the top right).
Used by make_banner_images.py; the pictures are the original ones (shop_icons.py), local data never in the repo.
"""
import os

from PIL import Image, ImageDraw

import kept_banner_badge as badge

S = badge.S
NAMES = {'holiday': 'Holiday Draw Tickets', 'spooky': 'Spooky Cookies', 'moogle': 'Moogle Points'}
X0, Y0, Y1 = 7, 6, 42            # left, top and bottom of the label (banner pixels)
ICON = 38                        # side of the picture
SLANT = 0.5                      # right side parallel to the arrow of the banner, as the KEPT tab


def label(banner, currency, icon_dir):
    """The banner (RGBA) with its label; unchanged when the currency has none or its picture is missing."""
    path = os.path.join(icon_dir, f'{currency}.png')
    if currency not in NAMES or not os.path.isfile(path):
        return banner
    w, h = banner.size
    L = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(L)
    f1, f2 = badge.font(17 * S), badge.font(21 * S)
    a, b = d.textlength('PAY WITH', font=f1) / S, d.textlength(NAMES[currency], font=f2) / S
    xi = X0 + 10 + a + 5
    xn = xi + ICON + 4
    x1 = xn + b + 12
    dy = (Y1 - Y0) * SLANT
    shape = [(X0 * S, Y0 * S), (x1 * S, Y0 * S), ((x1 + dy) * S, Y1 * S), (X0 * S, Y1 * S)]
    badge.gold_bevel(L, shape, 2 * S, badge.vgrad(L.size, (46, 96, 190), (14, 34, 104), Y0 * S, Y1 * S))
    cy = (Y0 + Y1) / 2 * S
    badge.outlined_text(L, ((X0 + 10) * S, cy), 'PAY WITH', f1, (255, 255, 255, 255), badge.NAVY, int(1.6 * S))
    badge.outlined_text(L, (xn * S, cy), NAMES[currency], f2, (255, 226, 92, 255), badge.NAVY, int(1.8 * S))
    with Image.open(path) as im:
        icon = im.convert('RGBA')
    icon = icon.crop(icon.getbbox())
    k = ICON * S / max(icon.size)
    icon = icon.resize((round(icon.width * k), round(icon.height * k)), Image.LANCZOS)
    L.alpha_composite(icon, (round((xi + ICON / 2) * S - icon.width / 2), round(cy - icon.height / 2)))
    return Image.alpha_composite(banner.convert('RGBA'), L.resize((w, h), Image.LANCZOS))
