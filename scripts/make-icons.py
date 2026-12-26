"""Draws the app icons and the in-app logo from assets/logo.svg.

Run from the project root: python scripts/make-icons.py, then npx expo prebuild --platform android
"""
import re
import xml.etree.ElementTree as ET

from PIL import Image, ImageDraw

SCALE = 4
NAVY, BLUE, WHITE = "#081765", "#0056FF", "#FFFFFF"
ON_NAVY = {NAVY: WHITE}  # The navy planes turn white on a navy ground, where they would vanish.
ONE_COLOUR = {NAVY: WHITE, BLUE: WHITE}


def points(path):
    """The corners of a path made only of absolute M, L, V and Z commands, which is all the logo uses."""
    corners = []
    for command, numbers in re.findall(r"([A-Za-z])([^A-Za-z]*)", path):
        values = [float(n) for n in re.findall(r"-?[\d.]+", numbers)]
        if command in "ML":
            corners += zip(values[::2], values[1::2])
        elif command == "V":
            corners += [(corners[-1][0], y) for y in values]
        elif command != "Z":
            raise ValueError(f"The logo uses a path command this script does not draw: {command}")
    return corners


PLANES = [(p.get("fill"), points(p.get("d"))) for p in ET.parse("assets/logo.svg").iter("{http://www.w3.org/2000/svg}path")]
XS, YS = zip(*(corner for _, plane in PLANES for corner in plane))
LEFT, TOP, WIDTH, HEIGHT = min(XS), min(YS), max(XS) - min(XS), max(YS) - min(YS)


def draw(canvas, height, colours=None, ground=None):
    """The logo `height` pixels tall, centred on a canvas of the given (width, height)."""
    big = Image.new("RGBA", (canvas[0] * SCALE, canvas[1] * SCALE), ground or (255, 255, 255, 0))
    pen = ImageDraw.Draw(big)
    unit = height * SCALE / HEIGHT
    x0, y0 = (big.width - WIDTH * unit) / 2, (big.height - HEIGHT * unit) / 2
    for fill, plane in PLANES:
        pen.polygon([(x0 + (x - LEFT) * unit, y0 + (y - TOP) * unit) for x, y in plane], fill=(colours or {}).get(fill, fill))
    return big.resize(canvas, Image.LANCZOS)


square = (1024, 1024)
draw(square, 660, ground=WHITE).convert("RGB").save("assets/icon.png")
draw(square, 440).save("assets/android-icon-foreground.png")
draw(square, 440, ONE_COLOUR).save("assets/android-icon-monochrome.png")
draw(square, 600, ON_NAVY).save("assets/splash-icon.png")
draw((96, 96), 88, ONE_COLOUR).save("assets/notification-icon.png")
draw((round(336 * WIDTH / HEIGHT), 336), 336, ON_NAVY).save("assets/logo-on-navy.png")
