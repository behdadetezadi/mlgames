#!/usr/bin/env python3
"""Writes the Practical AI logo files into assets/brand/svg (needs fontTools and Windows' Arial Bold, or pass a TTF path).

    py -3 tools/make_brand.py [path/to/Bold.ttf]

The wordmark is converted to outlines, so the SVGs do not need the font installed.
Colours are the TU Delft AI Case Studies palette: navy 0C2340, cyan 00A6D6, orange EC6842, white.
"""
import os
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

NAVY, CYAN, ORANGE, WHITE, YELLOW, GREEN = "#0C2340", "#00A6D6", "#EC6842", "#FFFFFF", "#FFB81C", "#6CC24A"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "assets", "brand", "svg")
FONT = sys.argv[1] if len(sys.argv) > 1 else r"C:\Windows\Fonts\arialbd.ttf"

font = TTFont(FONT)
gs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm
hmtx = font["hmtx"]


def outline(text, size, x, y, fill, track=0.0):
    """SVG <path> for `text` with its baseline at (x, y); returns (svg, advance)."""
    sc = size / upm
    d, cx = [], x
    for ch in text:
        name = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[name].draw(TransformPen(pen, (sc, 0, 0, -sc, cx, y)))
        cmd = pen.getCommands()
        if cmd:
            d.append(cmd)
        cx += hmtx[name][0] * sc + track * size
    return '<path fill="%s" d="%s"/>' % (fill, " ".join(d)), cx - x


def mark(x, y, s, curve, dot, base):
    """the learning curve: loss falling into a minimum. Drawn in a 36 x 36 box scaled by s."""
    def p(a, b):
        return "%.2f %.2f" % (x + a * s, y + b * s)
    return (
        '<path d="M%s H%s M%s V%s" fill="none" stroke="%s" stroke-opacity=".35" stroke-width="%.2f" stroke-linecap="round"/>'
        % (p(2, 33), "%.2f" % (x + 34 * s), p(2, 2), "%.2f" % (y + 33 * s), base, 1.6 * s)
        + '<path d="M%s C%s %s %s" fill="none" stroke="%s" stroke-width="%.2f" stroke-linecap="round"/>'
        % (p(2, 4), p(13, 4), p(13, 30), p(34, 31), curve, 3.4 * s)
        + '<circle cx="%.2f" cy="%.2f" r="%.2f" fill="%s"/>' % (x + 34 * s, y + 31 * s, 4.4 * s, dot)
    )


def svg(w, h, body, label):
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %g %g" width="%d" height="%d" role="img" aria-label="%s">%s</svg>\n' % (w, h, round(w * 4), round(h * 4), label, body)


def lockup(on_dark):
    ink, accent, curve, dot = (WHITE, CYAN, CYAN, ORANGE) if on_dark else (NAVY, "#0076A8", CYAN, ORANGE)
    base = WHITE if on_dark else NAVY
    m = mark(0, 0, 1.15, curve, dot, base)
    a, adv = outline("Practical", 25, 48, 29, ink, -0.005)
    b, adv2 = outline("AI", 25, 48 + adv + 6.5, 29, accent, -0.005)
    w = 48 + adv + 6.5 + adv2 + 2
    return svg(round(w, 2), 41.4, m + a + b, "Practical AI")


def write(name, content):
    with open(os.path.join(OUT, name), "w", encoding="utf8") as f:
        f.write(content)


for fn in os.listdir(OUT):
    if fn.startswith("pai-") or fn.startswith("game-"):
        os.remove(os.path.join(OUT, fn))

write("pai-lockup-on-dark.svg", lockup(True))
write("pai-lockup-on-light.svg", lockup(False))
write("pai-mark-on-dark.svg", svg(41.4, 41.4, mark(0, 0, 1.15, CYAN, ORANGE, WHITE), "Practical AI"))
write("pai-mark-on-light.svg", svg(41.4, 41.4, mark(0, 0, 1.15, CYAN, ORANGE, NAVY), "Practical AI"))
write("pai-app-icon.svg", svg(64, 64, '<rect width="64" height="64" rx="14" fill="%s"/>' % NAVY + mark(11, 11, 1.18, CYAN, ORANGE, WHITE), "Practical AI"))

# one icon per game, on a navy tile
tile = '<rect width="64" height="64" rx="14" fill="%s"/>' % NAVY
icons = {
    "trace-the-net": '<g fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"><path d="M18 20L32 14M18 20L32 32M18 44L32 32M18 44L32 50M32 14L46 32M32 32L46 32M32 50L46 32" stroke-opacity=".55"/></g>'
        + ''.join('<circle cx="%d" cy="%d" r="5.5" fill="%s"/>' % (cx, cy, c) for cx, cy, c in [(18, 20, CYAN), (18, 44, CYAN), (32, 14, WHITE), (32, 32, WHITE), (32, 50, WHITE), (46, 32, ORANGE)]),
    "call-it": '<g fill="none" stroke-width="3" stroke-linecap="round"><rect x="13" y="13" width="17" height="17" rx="3" stroke="%s"/><rect x="34" y="13" width="17" height="17" rx="3" stroke="#FFFFFF" stroke-opacity=".55"/><rect x="13" y="34" width="17" height="17" rx="3" stroke="#FFFFFF" stroke-opacity=".55"/><rect x="34" y="34" width="17" height="17" rx="3" stroke="%s"/></g><path d="M17.5 21.5l3.2 3.2 5.6-6.4" fill="none" stroke="%s" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' % (GREEN, ORANGE, GREEN),
    "ask-around": '<circle cx="32" cy="32" r="17" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="2.6" stroke-dasharray="4 4"/><circle cx="32" cy="32" r="4.6" fill="%s"/><circle cx="23" cy="25" r="3.8" fill="%s"/><circle cx="40" cy="24" r="3.8" fill="%s"/><rect x="35" y="38" width="7.6" height="7.6" rx="1.8" fill="%s"/><rect x="21" y="38" width="7.6" height="7.6" rx="1.8" fill="%s"/>' % (YELLOW, CYAN, CYAN, ORANGE, ORANGE),
    "branch-out": '<path d="M32 52V36M32 36L18 20M32 36L46 20" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round"/><circle cx="32" cy="36" r="4.4" fill="#FFFFFF"/><circle cx="18" cy="17" r="6" fill="%s"/><circle cx="46" cy="17" r="6" fill="%s"/>' % (CYAN, ORANGE),
}
for k, v in icons.items():
    write("game-%s.svg" % k, svg(64, 64, tile + v, k.replace("-", " ")))
print("wrote", len(os.listdir(OUT)), "files to", os.path.normpath(OUT))
