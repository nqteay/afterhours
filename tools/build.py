#!/usr/bin/env python3
"""Builds the theme folder Spicetify reads, from src/.

    python3 tools/build.py      writes theme/color.ini, theme/user.css and theme/theme.js

user.css starts with the two fonts as data URLs (the LED font from src/fonts, and the Mac's own SF Mono), then every
src/css file in name order. theme.js is one function holding the LED glyphs, src/js/places.js, src/js/sky.js, src/js/scene.js and src/js/runtime.js.
theme/ is git-ignored: it holds a copy of Apple's SF Mono, which must never be committed. When Spicetify's copy
of the theme (~/.config/spicetify/Themes/Afterhours) exists, the build refreshes it too.
"""
import base64
import glob
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MONO = "/System/Library/Fonts/SFNSMono.ttf"


def font_face(family, path, weight=None):
    with open(path, "rb") as f:
        data = base64.b64encode(f.read()).decode("ascii")
    extra = ";font-weight:%s" % weight if weight else ""
    return '@font-face{font-family:"%s";src:url(data:font/ttf;base64,%s) format("truetype")%s;font-display:block}\n' % (
        family, data, extra)


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def build(project, out="theme"):
    """Writes color.ini, user.css and theme.js into project/out."""
    src = os.path.join(project, "src")
    target = os.path.join(project, out)
    os.makedirs(target, exist_ok=True)

    css = [font_face("Nateay LED", os.path.join(src, "fonts", "nateay-led.ttf"))]
    if os.path.exists(MONO):
        css.append(font_face("Nateay Mono", MONO, "100 900"))
    else:
        sys.stderr.write("SF Mono not found at %s: Spotify will use Menlo instead\n" % MONO)
    with open(os.path.join(src, "static-night.png"), "rb") as f:  # Home's still night, for when theme.js can't run
        css.append(':root{--nateay-night:url("data:image/png;base64,%s")}\n' % base64.b64encode(f.read()).decode("ascii"))
    for path in sorted(glob.glob(os.path.join(src, "css", "*.css"))):
        css.append("/* == %s == */\n%s" % (os.path.basename(path), read(path)))

    js = ["(function(){\n", "const NATEAY_GLYPHS = %s;\n" % read(os.path.join(src, "led-glyphs.json")).strip()]
    for name in ("places.js", "sky.js", "scene.js", "runtime.js"):
        js.append("%s\n" % read(os.path.join(src, "js", name)))
    js.append("})();\n")

    outputs = {"color.ini": read(os.path.join(src, "color.ini")), "user.css": "\n".join(css), "theme.js": "".join(js)}
    for name, text in outputs.items():
        with open(os.path.join(target, name), "w", encoding="utf-8") as f:
            f.write(text)


SPICETIFY_THEME = os.path.expanduser("~/.config/spicetify/Themes/Afterhours")

if __name__ == "__main__":
    build(ROOT)
    sys.stdout.write("built theme/ (color.ini, user.css, theme.js)\n")
    if os.path.isdir(SPICETIFY_THEME) and not os.path.islink(SPICETIFY_THEME):
        for name in ("color.ini", "user.css", "theme.js"):
            shutil.copyfile(os.path.join(ROOT, "theme", name), os.path.join(SPICETIFY_THEME, name))
        sys.stdout.write("copied it to %s (run spicetify apply or refresh to see it)\n" % SPICETIFY_THEME)
