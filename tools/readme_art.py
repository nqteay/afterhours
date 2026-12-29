#!/usr/bin/env python3
"""Draws the README's pictures into docs/art/.

    python3 tools/readme_art.py                   all of them (about 20 seconds)
    python3 tools/readme_art.py hero moons        only these (the pictures' names; buttons: the three buttons)

The page is one night: every picture is the same lake a little later, a little further along the shore, from the sunset behind the name to the first sun behind the peaks. It ends on the moon, which is a record.
The skies, the water and every reflection are painted by the theme's own code (src/js, which macOS's JavaScriptCore runs), and the letters are its LED
letters (src/led-glyphs.json). Everything is an SVG with tiny PNGs of the scene in it, one pixel a cell, which the browser enlarges without smoothing: sharp at
every size, and light. What moves is plain CSS inside, and stands still for whoever has asked for less motion. The songs, the words and the covers are made up;
the two photographs of the app (docs/screenshots) are tools/dev/pictures.py's. Standard library only.

Always 2.5 px to a cell. Two sizes of title: a small one at the top of a picture that shows something, a big one standing on the lake where a chapter starts.
"""
import base64
import json
import math
import os
import random
import re
import struct
import subprocess
import sys
import tempfile
import zlib
from multiprocessing.pool import ThreadPool

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART, SHOTS = os.path.join(ROOT, "docs", "art"), os.path.join(ROOT, "docs", "screenshots")
GLYPHS = json.load(open(os.path.join(ROOT, "src", "led-glyphs.json"), encoding="utf-8"))
LINE = "#262626"  # the theme's hairlines
NIGHT = {"sun": None, "moon": {"x": .82, "y": .36, "phase": .17, "lean": .75}, "stars": 1, "lift": 0, "warmth": 0}      # a crescent, and the Milky Way
MOONLESS = {"sun": None, "moon": None, "stars": 1, "lift": 0, "warmth": 0}


# ---- the theme's own code ----

def javascript(script):
    """Runs `script` after the theme's sky, scene and lyrics code, in macOS's own JavaScript; what its last expression says."""
    code = "".join(open(os.path.join(ROOT, "src", "js", n), encoding="utf-8").read() + "\n" for n in ("places.js", "sky.js", "scene.js", "lyrics.js"))
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "a.js"); open(path, "w", encoding="utf-8").write(code + script)
        done = subprocess.run(["osascript", "-l", "JavaScript", path], capture_output=True, text=True)
    if done.returncode: raise RuntimeError(done.stderr[-600:])
    return done.stdout.rstrip("\n")


# ---- files ----

def png(rows, palette):
    """Rows of palette numbers as a PNG: 4 bits a pixel up to 16 colours, else 8. A palette entry may have a fourth number, its opacity (0-255)."""
    small, wide, high = len(palette) <= 16, len(rows[0]), len(rows)
    pack = (lambda r: bytes((r[i] << 4) | (r[i + 1] if i + 1 < wide else 0) for i in range(0, wide, 2))) if small else bytes
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    see = chunk(b"tRNS", bytes(c[3] if len(c) > 3 else 255 for c in palette)) if any(len(c) > 3 for c in palette) else b""
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", wide, high, 4 if small else 8, 3, 0, 0, 0)) + chunk(b"PLTE", b"".join(bytes(c[:3]) for c in palette)) + see + chunk(
        b"IDAT", zlib.compress(b"".join(b"\0" + pack(r) for r in rows), 9)) + chunk(b"IEND", b"")


def uri(data, kind="image/png"): return "data:%s;base64,%s" % (kind, base64.b64encode(data).decode())
def pixels(address, x, y, w, h, more="", style=""): return '<image href="%s" x="%g" y="%g" width="%g" height="%g" preserveAspectRatio="none" style="image-rendering:pixelated%s" %s/>' % (address, x, y, w, h, style, more)


def led_rows(text):
    rows = [""] * 7
    for i, letter in enumerate(text.upper()):
        for r, bits in enumerate(GLYPHS[letter].split("/")): rows[r] += ("0" if i else "") + bits
    return rows
def led_dots(text): return [(c, r) for r, row in enumerate(led_rows(text)) for c, bit in enumerate(row) if bit == "1"]
def led_width(text, pitch): return len(led_rows(text)[0]) * pitch
def led_path(text, x, y, pitch, dot=.8, round_=.18):
    """d="..." of the lit dots: squares of `dot` x pitch with slightly rounded corners, like the theme's font."""
    s = pitch * dot; r = s * round_; e = s - 2 * r
    return "".join("M%.2f %.2fh%.2fa%.2f %.2f 0 0 1 %.2f %.2fv%.2fa%.2f %.2f 0 0 1 -%.2f %.2fh-%.2fa%.2f %.2f 0 0 1 -%.2f -%.2fv-%.2fa%.2f %.2f 0 0 1 %.2f -%.2fz" % (
        x + c * pitch + r, y + w * pitch, e, r, r, r, r, e, r, r, r, r, e, r, r, r, r, e, r, r, r, r) for c, w in led_dots(text))


def save(name, text):
    os.makedirs(ART, exist_ok=True)
    with open(os.path.join(ART, name), "w", encoding="utf-8") as f: f.write(text)
    print("  %s: %d KB" % (os.path.relpath(os.path.join(ART, name), ROOT), len(text) // 1024))

def save_svg(name, w, h, body, css="", defs="", title="", radius=14, rim=True):
    """A picture on black with round corners and the theme's hairline around it (rim=False: without)."""
    from xml.sax.saxutils import escape
    t = escape(title, {'"': "&quot;"})
    out = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %g %g" width="%g" height="%g" role="img" aria-label="%s"><title>%s</title><defs><clipPath id="page"><rect width="%g" height="%g" rx="%g"/></clipPath>%s</defs>'
           '%s<g clip-path="url(#page)"><rect width="%g" height="%g" fill="#000"/>%s</g>%s</svg>\n') % (w, h, w, h, t, t, w, h, radius, defs, "<style>%s</style>" % css if css else "", w, h, body,
           '<rect x=".5" y=".5" width="%g" height="%g" rx="%g" fill="none" stroke="#fff" stroke-opacity=".13"/>' % (w - 1, h - 1, radius - .5) if rim else "")
    save(name, out)


# ---- the lake ----

W, CELL, COLS = 1200, 2.5, 480

WHITE = "#f4f4f4"

TITLE, TITLE_TOP = 6, 56      # the small titles: dot pitch and distance from the top

CALM = "@media (prefers-reduced-motion:reduce){*{animation-play-state:paused!important}}"      # standing still = the first moment

def paint(state, rows, unit, times=(0,), things=(), shift=0, stars=False):
    """The theme's picture, COLS wide, as {sky, water, stars}. `shift` walks that many cells along the shore (the sun and moon stay where they are in the
    picture). `things` stand over the lake and are only drawn in the water: {x, y, wide, high} with "mask" (letters) or "rgb" (a picture). With `stars` they
    are left out of the sky and come as a list, to breathe on their own."""
    wide = COLS + shift
    here = dict(state, **{b: dict(state[b], x=(state[b]["x"] * COLS + shift) / wide) for b in ("sun", "moon") if state.get(b)})
    out = json.loads(javascript("""
var scene = sceneMake(%d, %d, %s, %d), wide = %d, shift = %d, warm = %s, stars = [], sky = [], water = [], paints = [];
if (%s) { stars = scene.twinklers.filter(function (s) { return s.at %% wide >= shift; }).map(function (s) { return [s.at %% wide - shift, Math.floor(s.at / wide), scene.base[s.at] + s.light * 0.9, s.arm]; }); scene.twinklers = []; }
scene.things = %s.map(function (t) {
  var thing = { x: t.x + shift, y: t.y, wide: t.wide, high: t.high, light: null, hue: null, turn: 1 }, i;
  if (t.rgb) { var p = []; for (i = 0; i < t.rgb.length; i += 3) p.push(t.rgb[i], t.rgb[i + 1], t.rgb[i + 2], 255); sceneSee(thing, p); }
  else { thing.light = new Float32Array(t.mask.length); for (i = 0; i < t.mask.length; i++) thing.light[i] = t.mask[i] === "1" ? 0.92 : -1; }
  return thing; });
for (var g = 0; g < 14; g++) paints.push(skyColor(Math.round(g / 13 * 255), warm));
%s.forEach(function (time, n) {
  var grid = sceneFrame(scene, time), x, y, at, line = "";
  if (!n) { for (y = 0; y < scene.lake; y++) for (x = shift; x < wide; x++) line += String.fromCharCode(65 + Math.round(grid[y * wide + x] / 255 * 13)); sky = line; }
  line = [];
  for (y = scene.lake; y < scene.rows; y++) for (x = shift; x < wide; x++) {
    at = y * wide + x; var tint = scene.tint && sceneTint(scene, at, grid[at], 0);
    line.push(tint ? (tint & 0xf8) << 16 | (tint >> 8 & 0xf8) << 8 | tint >> 16 & 0xf8 | 0x1000000 : Math.round(grid[at] / 255 * 13));
  }
  water.push(line);
});
JSON.stringify([sky, water, stars, paints]);""" % (wide, rows, json.dumps(here), unit, wide, shift, state.get("warmth", 0), "true" if stars else "false", json.dumps(list(things)), json.dumps(list(times)))))
    lake = len(out[0]) // COLS; paints = [tuple(p) for p in out[3]]
    sky = [bytes(ord(c) - 65 for c in out[0][r * COLS:(r + 1) * COLS]) for r in range(lake)]
    extra = sorted({v for frame in out[1] for v in frame if v > 13}); known = {v: v for v in range(14)}
    if len(extra) > 240: keep = 0x1f0f0f0      # too many tints for one palette: fewer steps of each
    else: keep = 0x1ffffff
    hues = sorted({v & keep for v in extra})[:242]; place = {v: 14 + i for i, v in enumerate(hues)}
    for v in extra: known[v] = place.get(v & keep, 14 + min(range(len(hues)), key=lambda i: abs(hues[i] - (v & keep))))
    frames = [[bytes(known[v] for v in f[r * COLS:(r + 1) * COLS]) for r in range(rows - lake)] for f in out[1]]
    return {"lake": lake, "rows": rows, "sky": sky, "water": frames, "stars": out[2], "warm": state.get("warmth", 0), "paints": paints,
            "water_paints": paints + [(v >> 16 & 255, v >> 8 & 255, v & 255) for v in hues]}

def sky_svg(p, top=0): return pixels(uri(png(p["sky"][top:], p["paints"])), 0, 0, W, (p["lake"] - top) * CELL)

def water_svg(p, top=0, kind="w"):
    """The lake. With more than one picture of it they play back and forth, slowly."""
    high = p["rows"] - p["lake"]; n = len(p["water"]); y = (p["lake"] - top) * CELL
    strip = uri(png([r for f in p["water"] for r in f], p["water_paints"]))
    return '<svg x="0" y="%g" width="%d" height="%g" viewBox="0 0 %d %d" preserveAspectRatio="none">%s</svg>' % (y, W, high * CELL, COLS, high, pixels(strip, 0, 0, COLS, high * n, 'class="%s"' % kind if n > 1 else ""))

def water_css(p, kind="w", beat=.24):
    n, high = len(p["water"]), p["rows"] - p["lake"]
    return ".%s{animation:%s %.2fs steps(%d,jump-none) infinite alternate}@keyframes %s{to{transform:translateY(-%dpx)}}" % (kind, kind, beat * n, n, kind, high * (n - 1)) if n > 1 else ""

def stars_svg(p, top=0):
    """The stars in six layers, each breathing at its own pace; the arms of the bright ones nearly go."""
    out = ""; grey = lambda v: min(13, max(1, round(max(0, v) ** .92 * 13)))
    for layer in range(6):
        grid = {}
        for i, (x, y, v, arm) in enumerate(p["stars"]):
            if (4 + i // 5 % 2 if arm else i % 4) == layer and y >= top: grid[x, y - top] = grey(v * (.6 if arm else 1))
        if not grid: continue
        high = max(y for _, y in grid) + 1
        rows = [bytes(grid.get((x, y), 0) for x in range(COLS)) for y in range(high)]
        out += pixels(uri(png(rows, [(0, 0, 0, 0)] + p["paints"][1:])), 0, 0, W, high * CELL, 'class="s%d"' % layer)
    return out

STARS = "".join(".s%d{animation:%s %.1fs ease-in-out -%.1fs infinite alternate}" % (i, "a" if i > 3 else "s", 3.1 + i * .83, i * 1.7) for i in range(6)) + "@keyframes s{to{opacity:.38}}@keyframes a{to{opacity:.12}}"

RIPPLES = [i * .16 for i in range(8)]


# ---- letters ----

def mask(text, x, y, pitch, dot=.8):
    """LED letters as something for the lake to mirror (x, y in pixels)."""
    x0, y0 = int(x / CELL), int(y / CELL); wide, high = math.ceil(led_width(text, pitch) / CELL) + 2, math.ceil(7 * pitch / CELL) + 1; cells = [["0"] * wide for _ in range(high)]
    for c, r in led_dots(text):
        for cy in range(int((y + r * pitch) / CELL + .5), max(int((y + r * pitch) / CELL + .5) + 1, int((y + (r + dot) * pitch) / CELL + .5))):
            for cx in range(int((x + c * pitch) / CELL + .5), max(int((x + c * pitch) / CELL + .5) + 1, int((x + (c + dot) * pitch) / CELL + .5))): cells[cy - y0][cx - x0] = "1"
    return {"x": x0, "y": y0, "wide": wide, "high": high, "mask": "".join("".join(r) for r in cells)}

def middle(text, pitch, wide=W): return (wide - led_width(text, pitch) + pitch * .2) / 2      # the last dot's gap doesn't count

def glow(text, x, y, pitch, color="#ffffff", strong=.8, reach=1.5):
    """A soft light around letters, as a tiny blurred picture: costs nothing to animate over."""
    step = pitch * .5; pad = int(reach * pitch * 3 / step) + 2; wide, high = int(led_width(text, pitch) / step) + 2 * pad, int(7 * pitch / step) + 2 * pad
    a = [[0.] * wide for _ in range(high)]
    for c, r in led_dots(text): a[int((r + .4) * 2) + pad][int((c + .4) * 2) + pad] = 1.
    k = max(1, round(reach * pitch / step / 1.6))
    def blur(rows):
        out = []
        for row in rows:
            total, line = sum(row[:k]), []
            for i in range(len(row)):
                total += (row[i + k] if i + k < len(row) else 0) - (row[i - k - 1] if i > k else 0); line.append(total / (2 * k + 1))
            out.append(line)
        return out
    for _ in range(3): a = [list(c) for c in zip(*blur([list(c) for c in zip(*blur(a))]))]
    top = max(map(max, a)); rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))
    data = png([bytes(round(v / top * 63) for v in row) for row in a], [rgb + (round(255 * strong * i / 63),) for i in range(64)])
    return '<image href="%s" x="%g" y="%g" width="%g" height="%g" preserveAspectRatio="none"/>' % (uri(data), x - pad * step, y - pad * step, wide * step, high * step)

def letters(text, x, y, pitch, color=WHITE, light=None, strong=.55):
    return (glow(text, x, y, pitch, light, strong) if light else "") + '<path d="%s" fill="%s"/>' % (led_path(text, x, y, pitch), color)

def title(text, color=WHITE, light="#000000", top=TITLE_TOP): return letters(text, middle(text, TITLE), top, TITLE, color, light, .75)

def falling(n, x, y, long, drop, every, start, way=-1):
    """A shooting star: a stair of cells that thins out behind its head. Falls for a second and a half, every `every` seconds."""
    cells = "".join('<rect x="%g" y="%g" width="2.5" height="2.5" fill="#fff" opacity="%.2f"/>' % (-way * i * CELL, -round(i * drop / long) * CELL, .95 * (1 - i / 56) ** 1.6) for i in range(56)); share = 100 * 1.5 / every
    return ('<g transform="translate(%g %g)"><g class="f%d" opacity="0">%s</g></g>' % (x, y, n, cells),
            ".f%d{animation:f%d %gs linear -%gs infinite}@keyframes f%d{0%%{opacity:0;transform:translate(0,0)}%.2f%%{opacity:1}%.2f%%{opacity:.8}%.2f%%,100%%{opacity:0;transform:translate(%gpx,%gpx)}}" % (n, n, every, every - start, n, share * .25, share * .6, share, way * long, drop))


# ---- the pictures ----

EMBER = [(0, (0, 0, 0)), (.16, (34, 6, 9)), (.34, (98, 18, 18)), (.52, (178, 38, 24)), (.7, (232, 82, 38)), (.86, (255, 148, 78)), (1, (255, 220, 164))]      # the red of the first light, dark to bright

SUN_R = 13      # cells

def ramp(stops, n=14):
    """n shades between the colours of `stops`."""
    out = []
    for i in range(n):
        v = i / (n - 1); (a, one), (b, two) = next((p, q) for p, q in zip(stops, stops[1:]) if v <= q[0]); out.append(tuple(round(c + (d - c) * (v - a) / (b - a)) for c, d in zip(one, two)))
    return out

def light(state, rows, unit, times=(0,), things=(), shift=0, stars=False, glint=None, quiet=None, dawn=None, dark=1):
    """Like paint(), for pictures about light. The sun's disc is left out (sun_svg draws it, so that it can move by itself), only its glow is there; `glint` is how
    strong its path on the water is. `quiet`: (left, top, right, bottom, how much), in cells, a place for letters where the sky steps back, as it does for lyrics in the theme. `dawn`: (x, wide,
    low, [(high, strong), ...]), red light along the horizon, brightest at x, `low` cells under the mountains' mean height, one layer for each height it fades out over. `dark` is what's left of the mountains' own light."""
    wide = COLS + shift; here = dict(state, **{b: dict(state[b], x=(state[b]["x"] * COLS + shift) / wide) for b in ("sun", "moon") if state.get(b)})
    sky, water, points, paints, air = json.loads(javascript("""
SCENE_SUN_R = -1;
var given = %s, wide = given.wide, shift = given.shift, scene = sceneMake(wide, given.rows, given.state, given.unit), lake = scene.lake, warm = given.state.warmth, stars = [], sky, water = [], paints = [], air = [], x, y, i, at;
if (given.stars) { stars = scene.twinklers.filter(function (s) { return s.at %% wide >= shift; }).map(function (s) { return [s.at %% wide - shift, Math.floor(s.at / wide), scene.base[s.at] + s.light * 0.9, s.arm]; }); scene.twinklers = []; }
if (given.glint !== null) scene.glint = given.glint ? { x: scene.width * given.state.sun.x, strong: given.glint } : null;
for (x = 0; x < wide; x++) { for (y = 0; y < lake && scene.open[y * wide + x]; y++); air.push(y); }
scene.things = given.things.map(function (t) { var one = new Float32Array(t.mask.length); for (var i = 0; i < one.length; i++) one[i] = t.mask[i] === "1" ? 0.92 : -1; return { x: t.x + shift, y: t.y, wide: t.wide, high: t.high, light: one, hue: null, turn: 1 }; });
var red = new Uint8Array(wide * lake);
for (y = 0; y < lake; y++) for (x = 0; x < wide; x++) if (y >= air[x]) scene.base[y * wide + x] *= given.dark;
if (given.dawn) {
  var seen = { x: 0, y: 0, wide: wide, high: lake, light: new Float32Array(wide * lake).fill(-1), hue: new Uint8Array(wide * lake * 3).fill(255), turn: 1 };
  for (x = shift; x < wide; x++) {
    var line = 0, n = 0, off = (x - shift - given.dawn[0] * (wide - shift)) / given.dawn[1], near = 0.22 + 0.78 * Math.exp(-off * off);
    for (i = Math.max(0, x - 70); i < Math.min(wide, x + 70); i++) { line += air[i]; n++; }
    for (y = 0, line = line / n + given.dawn[2]; y < air[x]; y++) {
      var v = 0; at = y * wide + x; given.dawn[3].forEach(function (one) { v += one[1] * near * Math.exp(-Math.max(0, line - y) / one[0]); });
      var plain = scene.base[at] * (1 - Math.min(1, v * 1.6));
      if (v / (v + plain * 0.35) > SCENE_BAYER[(y & 7) * 8 + (x & 7)] * 0.8) { red[at] = 1; seen.light[at] = Math.min(0.55, scene.base[at] = v + plain * 0.5); } else scene.base[at] = plain;
    }
  }
  scene.things.push(seen);
}
scene.sky.set(scene.base); scene.now.set(scene.base);
if (given.quiet) { scene.discs = []; sceneHush(scene, [given.quiet.slice(0, 4).map(function (v, i) { return i %% 2 ? v : v + shift; })], true); for (i = 0; i < scene.hush.length; i++) scene.hush[i] *= given.quiet[4]; }
for (i = 0; i < 14; i++) paints.push(skyColor(Math.round(i / 13 * 255), warm));
given.times.forEach(function (time, n) {
  var grid = sceneFrame(scene, time), line = ""; if (!n) sky = "";
  for (y = n ? lake : 0; y < scene.rows; y++) for (x = shift; x < wide; x++) {
    at = y * wide + x; var one = String.fromCharCode(65 + Math.round(grid[at] / 255 * 13) + ((y < lake ? red[at] : scene.tint && scene.tint[at]) ? 14 : 0));
    if (y < lake) sky += one; else line += one;
  }
  water.push(line);
});
JSON.stringify([sky, water, stars, paints, air.slice(shift)]);""" % json.dumps({"wide": wide, "shift": shift, "rows": rows, "unit": unit, "state": here, "things": list(things), "times": list(times), "stars": stars, "glint": glint, "quiet": quiet, "dawn": dawn, "dark": dark})))
    paints = [tuple(p) for p in paints] + (ramp(EMBER) if dawn else []); cut = lambda t: [bytes(ord(c) - 65 for c in t[i:i + COLS]) for i in range(0, len(t), COLS)]
    return {"lake": len(sky) // COLS, "rows": rows, "sky": cut(sky), "water": [cut(w) for w in water], "stars": points, "warm": state["warmth"], "paints": paints, "water_paints": paints, "air": air}

def sun_svg(p, x, y, paints):
    """The sun, standing behind the mountains of p, as (clip path, picture). `paints` are its colours, one over the other, as (css class, colour). It rests at x, y;
    the groups .sx and .sy move it across and down, each by whole cells (both ends spelled out: Safari doesn't know the resting place)."""
    disc = ["".join("1" if math.hypot(x, y) < SUN_R + .4 else "0" for x in range(-SUN_R, SUN_R + 1)) for y in range(-SUN_R, SUN_R + 1)]; n = 2 * SUN_R + 1
    path = "M0 0" + "".join("V%gH%g" % (h * CELL, (i + 1) * CELL) for i, h in enumerate(p["air"])) + "V0z"
    return ('<clipPath id="behind"><path d="%s"/></clipPath>' % path, '<g clip-path="url(#behind)"><g class="sx" transform="translate(%g 0)"><g class="sy" transform="translate(0 %g)">%s</g></g></g>' % (x, y, "".join(
        pixels(uri(png([bytes(map(int, row)) for row in disc], [(0, 0, 0, 0), color])), -SUN_R * CELL, -SUN_R * CELL, n * CELL, n * CELL, 'class="%s"' % name) for name, color in paints)))

NAME, NAME_PITCH, TAGLINE = "AFTERHOURS", 16, "A LIVING SKY FOR SPOTIFY"

SKY, HERO_ROWS = 216, 288      # rows of sky and shore, and of the whole picture

def evening(side=1):
    """The sky's moments from sunset to night: the sun sinks a little to the right. With side=-1 the way back, a sunrise on the left."""
    out = [{"sun": {"x": .5 + side * .0088 * i, "y": .445 + .036 * i}, "moon": None, "stars": max(0, .1 * (i - 6)), "lift": .43 - .027 * i, "warmth": min(1, .93 + .012 * i)} for i in range(9)]
    for y, lift, warm, stars in ((.80, .14, .8, .4), (.88, .075, .52, .64), (.99, .03, .22, .86)): out.append({"sun": {"x": .5 + side * .075, "y": y}, "moon": None, "stars": stars, "lift": lift, "warmth": warm})
    return out + [dict(NIGHT, moon=dict(NIGHT["moon"], x=.84, y=.3))]

def moment(job):
    """One of them. While the sun is behind the name, the sky there steps back; its light on the water goes when it has gone."""
    n, state, last = job; x, y = middle(NAME, NAME_PITCH), round(SKY * .77) * CELL - 7 * NAME_PITCH - 28; wide = led_width(NAME, NAME_PITCH)
    place = (x / CELL, y / CELL, (x + wide) / CELL, y / CELL + 7 * NAME_PITCH / CELL, min(1, .25 + .25 * n) if n < 9 else .5)
    return light(state, HERO_ROWS, SKY, RIPPLES if n in (0, last) else RIPPLES[:4], [mask(NAME, x, y, NAME_PITCH)], 0, n == last, None if n == last else max(0, min(1, (6.3 - n) / 1.6)), None if n == last else place)

def hero():
    """A whole night in 40 seconds: each moment fades in over the one before it. The sun sinks behind the name and the mountains, the moon and the stars come out, and the sun rises again
    further left. Behind the letters it's a dark orange, so they stay easy to read."""
    dusk = evening(); last = len(dusk) - 1; states = dusk + evening(-1)[last - 1:0:-1]; first, dawn, step, turn = 3.5, 25.3, 1.1, 40.
    with ThreadPool(6) as pool: moments = pool.map(moment, [(n if n <= last else 2 * last - n, s, last) for n, s in enumerate(states)])
    body = css = ""; x, y = middle(NAME, NAME_PITCH), moments[0]["lake"] * CELL - 7 * NAME_PITCH - 28; share = lambda t: 100 * t / turn
    star, star_css = falling(0, 900, 60, 420, 120, turn, 19.5)
    for n, p in enumerate(moments):
        inside = sky_svg(p) + (stars_svg(p) + star if n == last else "") + water_svg(p, 0, "w%d" % n)
        warm = states[n]["warmth"]; inside += glow(NAME, x, y, NAME_PITCH, "#%02x%02x%02x" % tuple(round(w + (255 - w) * (1 - warm)) for w in (255, 140, 70)), .24 + .14 * warm)      # the letters' light has the sky's colour
        css += water_css(p, "w%d" % n)
        if n:      # it comes, the next one covers it, it goes unseen; the last one uncovers the first
            start = lambda k: first + (k - 1) * step if k <= last else dawn + (k - last - 1) * step
            end = start(n + 1) + step; gone = "visibility:hidden;opacity:0"; there = "visibility:visible;opacity:1"
            css += ".m%d{%s;animation:m%d %gs linear infinite}@keyframes m%d{0%%,%.2f%%{%s}%.2f%%,%.2f%%{%s}%.2f%%,100%%{%s}}" % (n, gone, n, turn, n, share(start(n)), gone, share(start(n) + step), share(end - (step if n == len(states) - 1 else 0)), there, share(end) + .01, gone)
        body += '<g class="m%d"%s>%s</g>' % (n, ' opacity="0"' if n else "", inside)
    sink = first + 8 * step; rise = dawn + 4 * step; back = rise + 8 * step; left, right, high, low = round(COLS * (.5 - .0704)), round(COLS * .5704), round(SKY * .445), round(SKY * .733); mid = COLS // 2
    at = lambda way, v: "transform:translate%s(%gpx)" % (way, v * CELL); jump = lambda a, b: ";animation-timing-function:steps(%d)" % abs(a - b)
    css += "".join(".s%s{%s;animation:s%s %gs infinite}" % (w.lower(), at(w, v), w.lower(), turn) for w, v in (("X", mid), ("Y", high)))
    css += frames("sx", turn, [(0, at("X", mid)), (first, at("X", mid) + jump(mid, right)), (sink, at("X", right)), (21, at("X", right) + ";animation-timing-function:step-end"), (21.1, at("X", left)), (rise, at("X", left) + jump(left, mid)), (back, at("X", mid)), (turn, at("X", mid))])
    css += frames("sy", turn, [(0, at("Y", high)), (first, at("Y", high) + jump(high, low)), (sink, at("Y", low)), (rise, at("Y", low) + jump(low, high)), (back, at("Y", high)), (turn, at("Y", high))])
    css += "".join(".%s{animation:%s %gs linear infinite}" % (c, c, turn) + frames(c, turn, [(0, "opacity:1"), (first + a * step, "opacity:1"), (first + b * step, "opacity:0"), (back - b * step, "opacity:0"), (back - a * step, "opacity:1"), (turn, "opacity:1")]) for c, a, b in (("pale", 0, 1.8), ("amber", 1.2, 3.8)))
    clip, sun = sun_svg(moments[0], mid * CELL, high * CELL, [("ember", (186, 66, 34)), ("amber", (240, 146, 66)), ("pale", (255, 240, 212))])
    body += sun + letters(NAME, x, y, NAME_PITCH, "#fffaf0") + letters(TAGLINE, middle(TAGLINE, 5), 622, 5, WHITE, "#000000", .8)
    save_svg("hero.svg", W, HERO_ROWS * CELL, body, css + star_css + STARS + CALM, clip, title="Afterhours, a living sky for Spotify.")

def read_png(path):
    """An 8-bit RGB PNG as rows of bytes."""
    data = open(path, "rb").read(); at, body = 8, b""
    while at < len(data):
        size, kind = struct.unpack(">I4s", data[at:at + 8])
        if kind == b"IHDR": wide, high, bits, sort = struct.unpack(">IIBB", data[at + 8:at + 18])
        if kind == b"IDAT": body += data[at + 8:at + 8 + size]
        at += size + 12
    each = {2: 3, 6: 4}[sort]; raw = zlib.decompress(body); line = wide * each; before = bytearray(line); rows = []
    for r in range(high):
        how = raw[r * (line + 1)]; now = bytearray(raw[r * (line + 1) + 1:(r + 1) * (line + 1)])
        for i in range(line):
            a = now[i - each] if i >= each else 0; b = before[i]; c = before[i - each] if i >= each else 0
            if how == 1: now[i] = (now[i] + a) & 255
            elif how == 2: now[i] = (now[i] + b) & 255
            elif how == 3: now[i] = (now[i] + (a + b) // 2) & 255
            elif how == 4:
                q = a + b - c; pa, pb, pc = abs(q - a), abs(q - b), abs(q - c); now[i] = (now[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(now); before = now
    return [[tuple(row[i:i + 3]) for i in range(0, line, each)] for row in rows]

def window(name, shot, text, state, words, shift):
    """A photograph of the app floating over the lake, mirrored in it."""
    wide, high = 1040, 665; x, y = (W - wide) / 2, 142; unit = 440; rows = 406; lake = round(unit * .77); top = lake - int((y + high + 22) / CELL)
    path = os.path.join(SHOTS, shot); cells = (round(wide / CELL), round(high / CELL))
    with tempfile.TemporaryDirectory() as tmp:
        small = os.path.join(tmp, "small.png"); subprocess.run(["sips", "-z", str(cells[1]), str(cells[0]), path, "--out", small], check=True, capture_output=True); art = read_png(small)
    p = paint(state, rows, unit, RIPPLES[:5], [{"x": int(x / CELL), "y": int(y / CELL) + top, "wide": cells[0], "high": cells[1], "rgb": [v for row in art for c in row for v in c]}], shift, state["stars"] > .9)
    frame = '<rect x="%g" y="%g" width="%g" height="%g" rx="13" ' % (x - .5, y - .5, wide + 1, high + 1)
    body = (sky_svg(p, top) + stars_svg(p, top) + water_svg(p, top) + '<rect x="%g" y="%g" width="%g" height="%g" rx="20" fill="#000" opacity=".5" filter="url(#soft)"/>' % (x - 6, y - 2, wide + 12, high + 14)
            + '<g clip-path="url(#window)"><image href="%s" x="%g" y="%g" width="%g" height="%g" preserveAspectRatio="none"/></g>' % (uri(open(path, "rb").read()), x, y, wide, high) + frame + 'fill="none" stroke="#fff" stroke-opacity=".22"/>' + title(text))
    save_svg(name + ".svg", W, (rows - top) * CELL, body, water_css(p) + STARS + CALM,
             '<clipPath id="window"><rect x="%g" y="%g" width="%g" height="%g" rx="12.5"/></clipPath><filter id="soft" x="-10%%" y="-10%%" width="120%%" height="125%%"><feGaussianBlur stdDeviation="16"/></filter>' % (x, y, wide, high), words)

def app(): window("app", "app.png", "BLACK GLASS", {"sun": {"x": .5, "y": .7}, "moon": None, "stars": .3, "lift": .2, "warmth": .85}, "The whole app in the theme.", 210)

def covers(): window("covers", "playlist.png", "WHOLE COVERS", dict(MOONLESS, stars=.95), "A playlist's page in the theme.", 1800)

BAND = 150      # the black band above a scene, for its title

def under_band(body): return '<g transform="translate(0 %d)">%s</g>' % (BAND, body)

def day():
    """One place, one day: eight strips, each a later hour, with the sun and then the moon crossing them in an arc. The water moves."""
    unit, rows, n, shift = 216, 262, 8, 1120; wide = COLS // n
    hours = [("sun", .555, .36, 1), ("sun", .40, .58, .35), ("sun", .325, .75, 0), ("sun", .40, .6, .3), ("sun", .555, .42, .97), (None, 0, .10, .62), ("moon", .385, 0, 0), ("moon", .275, 0, 0)]
    def strip(i):
        body, y, lift, warm = hours[i]; at = (i + .5) / n
        s = {"sun": {"x": at, "y": y} if body == "sun" else {"x": .62, "y": .78} if i == 5 else None, "moon": {"x": at - 5 / COLS, "y": y, "phase": .17, "lean": .7} if body == "moon" else None,      # the crescent stands in the middle, not the whole disc
             "stars": 1 if i > 5 else .5 if i == 5 else 0, "lift": lift, "warmth": warm}
        p = paint(s, rows, unit, RIPPLES, (), shift); cut = lambda lines: [l[i * wide:(i + 1) * wide] for l in lines]; high = rows - p["lake"]
        return (pixels(uri(png(cut(p["sky"]), p["paints"])), i * wide * CELL, 0, wide * CELL, p["lake"] * CELL) + '<svg x="%g" y="%g" width="%g" height="%g" viewBox="0 0 %d %d" preserveAspectRatio="none">%s</svg>' % (
            i * wide * CELL, p["lake"] * CELL, wide * CELL, high * CELL, wide, high, pixels(uri(png([l for f in p["water"] for l in cut(f)], p["water_paints"])), 0, 0, wide, high * len(RIPPLES), 'class="w"')), water_css(p))
    with ThreadPool(6) as pool: strips = pool.map(strip, range(n))
    body = "".join(s for s, _ in strips) + "".join('<rect x="%g" width="2.5" height="%g" fill="#000"/>' % (i * wide * CELL - 1.25, rows * CELL) for i in range(1, n))
    save_svg("day.svg", W, BAND + rows * CELL, under_band(body) + title("THE REAL SKY"), strips[0][1] + CALM, title="The same mountains and lake from sunrise to night.")

MOON_REST = .6      # how bright the small moons are that aren't it

def moon_cells(phases, r, dark=0, rim=0):
    """The theme's moon at these phases, each as 2r rows of 2r greys (0-13). It lies on its back at both ends of the month, as in the theme's sky. `dark` and `rim`
    are the least its disc and its edge show of the side without light."""
    out = json.loads(javascript("""
JSON.stringify(%s.map(function (p) { var r = %d, dark = %d, rim = %d, rows = [], lean = 0.9 * Math.sin(2 * Math.PI * p) * Math.abs(Math.cos(Math.PI * p));
  for (var y = 0; y < 2 * r; y++) { var line = ""; for (var x = 0; x < 2 * r; x++) {
    var u = x + 0.5 - r, v = y + 0.5 - r, d = Math.hypot(u, v), light = _sceneStep(r + 0.6, r - 0.6, d) * _sceneMoon(u / r, v / r, p, lean);
    var grey = d > r ? 0 : Math.max(d > r - 1 ? rim : dark, Math.floor(Math.min(13, Math.pow(Math.max(0, light), 0.92) * 13 + SCENE_BAYER[(y & 7) * 8 + (x & 7)])));
    line += String.fromCharCode(65 + grey); } rows.push(line); }
  return rows; }));""" % (json.dumps(phases), r, dark, rim)))
    return [[bytes(ord(c) - 65 for c in row) for row in moon] for moon in out]

def moon_water(moon, gap, deep, times, seed):
    """That moon in the water, `gap` rows under the shore line, once for every time: rows of greys, `side + 16` wide, that sway more the deeper they are."""
    side = len(moon); wide = side + 16
    out = json.loads(javascript("""
var moon = %s, side = %d, wide = %d, gap = %d, deep = %d;
JSON.stringify(%s.map(function (time) { var rows = [];
  for (var d = 0; d < deep; d++) { var line = ""; for (var x = 0; x < wide; x++) {
    var wave = (_sceneNoise((x + %d) / 9 + time, d * 1.7 + time * 0.4) - 0.5) * (1.2 + d * 0.2), from = side - 1 - Math.round((d - gap) * 1.2 + wave * 0.4), at = Math.round(x - 8 + wave);
    var v = from >= 0 && from < side && at >= 0 && at < side ? (moon[from].charCodeAt(at) - 65) / 13 * 0.8 * Math.pow(1 - d / deep, 0.7) : 0;
    line += String.fromCharCode(65 + (v > 0 ? Math.floor(Math.min(12.99, v * 13 + SCENE_BAYER[(d & 7) * 8 + (x & 7)])) : 0)); } rows.push(line); }
  return rows; }));""" % (json.dumps(["".join(chr(65 + c) for c in row) for row in moon]), side, wide, gap, deep, json.dumps(list(times)), seed)))
    return [[bytes(ord(c) - 65 for c in row) for row in f] for f in out], wide

def moons():
    """One big moon goes slowly through its month. Under it hang eleven small ones over black water, and the one it's passing is lit."""
    n, turn, steps, across = 11, 72, 216, 18; big, r = 66, 11; top, line, rows = 62, 252, 300      # in cells: the big moon's top, the shore, the whole picture
    greys = [(round(255 * i / 13),) * 3 for i in range(14)]; clear = [(0, 0, 0, 0)] + greys[1:]; first = 2 / (n + 1)      # standing still it's a crescent, the second of the row
    many = moon_cells([(first + i / steps) % 1 for i in range(steps)], big, 1, 2); side = 2 * big; x, y = (COLS - side) / 2 * CELL, top * CELL
    sheet = [b"".join(many[a * across + i][row] for i in range(across)) for a in range(steps // across) for row in range(side)]
    css = ".big{animation:big %gs step-end infinite}@keyframes big{%s}" % (turn, "".join("%.3f%%{transform:translate(%dpx,%dpx)}" % (100 * i / steps, -side * (i % across), -side * (i // across)) for i in range(steps)))
    dice = random.Random(11); stars = []
    while len(stars) < 46:
        sx, sy = dice.randrange(12, COLS - 12), dice.randrange(8, line - 60)
        if math.hypot(sx - COLS / 2, sy - top - big) > big + 26 and not (sy < 50 and abs(sx - COLS / 2) < 130) and all(math.hypot(sx - s[0], sy - s[1]) > 16 for s in stars): stars.append((sx, sy, dice.choice([.2, .3, .45, .7]), 0))
    body = stars_svg({"stars": stars, "paints": greys}) + '<circle class="air" cx="%g" cy="%g" r="300" fill="url(#air)"/>' % (W / 2, y + big * CELL)
    body += '<svg x="%g" y="%g" width="%g" height="%g" viewBox="0 0 %d %d">%s</svg>' % (x, y, side * CELL, side * CELL, side, side, pixels(uri(png(sheet, clear)), 0, 0, side * across, len(sheet), 'class="big"'))
    css += ".air{animation:air %gs linear infinite}" % turn + frames("air", turn, [(turn * i / 24, "opacity:%.2f" % (.25 + .75 * (.5 - .5 * math.cos(2 * math.pi * (first + i / 24))))) for i in range(25)])
    body += '<rect y="%g" width="%d" height="2.5" fill="%s"/>' % (line * CELL, W, "#383838")
    gap, step, left = 14, 40, 29; deep = rows - line - 1; fade = .8; edges = [0] + [(i + 1.5) / (n + 1) for i in range(n - 1)] + [1]      # from when to when each one is the nearest
    for i, moon in enumerate(moon_cells([min(.9, max(.1, (i + 1) / (n + 1))) for i in range(n)], r)):
        mx = left + i * step; water, wide = moon_water(moon, round(gap / 1.2), deep, RIPPLES, i * step); long = (edges[i + 1] - edges[i]) * turn; since = ((first - edges[i]) * turn + fade / 2) % turn
        name = "n" if 0 < i < n - 1 else "e"      # the first and the last share the new moon, so they stay a little longer
        body += '<g class="%s" opacity="%g" style="animation-delay:-%.2fs">%s<svg x="%g" y="%g" width="%g" height="%g" viewBox="0 0 %d %d">%s</svg></g>' % (name, 1 if i == 1 else MOON_REST, since, pixels(uri(png(moon, clear)), mx * CELL, (line - gap - 2 * r) * CELL, 2 * r * CELL, 2 * r * CELL),
            (mx - 8) * CELL, (line + 1) * CELL, wide * CELL, deep * CELL, wide, deep, pixels(uri(png([l for f in water for l in f], greys)), 0, 0, wide, deep * len(water), 'class="w"'))
        if i < 2: css += ".%s{animation:%s %gs linear infinite}" % (name, name, turn) + frames(name, turn, [(0, "opacity:%g" % MOON_REST), (fade, "opacity:1"), (long, "opacity:1"), (long + fade, "opacity:%g" % MOON_REST), (turn, "opacity:%g" % MOON_REST)])
    save_svg("moons.svg", W, rows * CELL, body + title("TONIGHT'S MOON"), css + water_css({"water": RIPPLES, "rows": rows, "lake": line + 1}) + STARS + CALM,
             '<radialGradient id="air"><stop offset=".5" stop-color="#fff" stop-opacity=".075"/><stop offset=".7" stop-color="#fff" stop-opacity=".025"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>', "The moon through a month.")

ROAD = {"sky": [(0, (22, 11, 46)), (.5, (122, 46, 77)), (.7, (255, 154, 90))], "sun": (50, 58, 17, (255, 226, 176)), "shapes": [((42, 21, 48), "0,70 16,54 27,64 40,50 52,66 66,56 80,66 100,52 100,100 0,100"),
        ((20, 8, 24), "0,74 100,74 100,100 0,100"), ((52, 26, 56), "49,74 51,74 72,100 28,100"), ((255, 226, 176), "49.7,75.5 50.3,75.5 50.6,78.5 49.4,78.5"), ((255, 226, 176), "49.4,81 50.6,81 51.1,85.5 48.9,85.5"), ((255, 226, 176), "48.8,89 51.2,89 51.9,97 48.1,97")]}

def cover_svg(art, x, y, size):
    hue = lambda c: "#%02x%02x%02x" % c
    return ('<linearGradient id="art" x2="0" y2="1">%s</linearGradient><clipPath id="cover"><rect width="100" height="100" rx="3.4"/></clipPath>' % "".join('<stop offset="%g" stop-color="%s"/>' % (a, hue(c)) for a, c in art["sky"]),
            '<g transform="translate(%g %g) scale(%g)"><g clip-path="url(#cover)"><rect width="100" height="100" fill="url(#art)"/><circle cx="%g" cy="%g" r="%g" fill="%s"/>%s</g><rect x=".12" y=".12" width="99.76" height="99.76" rx="3.3" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width=".25"/></g>' % (
                (x, y, size / 100) + art["sun"][:3] + (hue(art["sun"][3]), "".join('<polygon points="%s" fill="%s"/>' % (p, hue(c)) for c, p in art["shapes"]))))

def cover_rgb(art, n):
    """The same cover in n x n cells, for the lake."""
    shapes = [(c, [tuple(map(float, q.split(","))) for q in p.split()]) for c, p in art["shapes"]]; out = []
    for j in range(n):
        for i in range(n):
            x, y = (i + .5) * 100 / n, (j + .5) * 100 / n; stops = art["sky"]; c = stops[-1][1]
            for (a, one), (b, two) in zip(stops, stops[1:]):
                if y / 100 < b: k = max(0, (y / 100 - a) / (b - a)); c = tuple(round(u + (v - u) * k) for u, v in zip(one, two)); break
            if math.hypot(x - art["sun"][0], y - art["sun"][1]) < art["sun"][2]: c = art["sun"][3]
            for color, pts in shapes:
                if sum((a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(pts, pts[1:] + pts[:1])) % 2: c = color
            out += c
    return out

def fullscreen():
    unit, rows = 300, 344; lake = round(unit * .77); high = 156; left, top = 29, lake - 14 - high; x = (left + high + 13) * CELL; floor = (top + high) * CELL
    pitch = (W - left * CELL - x) / (led_width("NIGHT DRIVE", 1) - .2); y = floor - 7 * pitch + pitch * .2; small = 5; above = y - 7 * small - 30
    p = paint(dict(NIGHT, moon=dict(NIGHT["moon"], x=.83, y=.36)), rows, unit, RIPPLES, [{"x": left, "y": top, "wide": high, "high": high, "rgb": cover_rgb(ROAD, high)}, mask("NIGHT DRIVE", x, y, pitch), mask("MARA VALE", x, above, small)], 0, True)
    defs, art = cover_svg(ROAD, left * CELL, top * CELL, high * CELL); star, star_css = falling(0, 960, 170, 380, 105, 23, 6)
    halo = '<rect x="%g" y="%g" width="%g" height="%g" fill="#8a3a5a" opacity=".5" filter="url(#halo)"/>' % (left * CELL, top * CELL, high * CELL, high * CELL)
    body = sky_svg(p) + stars_svg(p) + star + water_svg(p) + '<g clip-path="url(#air)">%s</g>' % halo + art + letters("MARA VALE", x, above, small, "#d8d8d8", "#000000", .7) + letters("NIGHT DRIVE", x, y, pitch, "#ffffff", "#e08a8a", .5)
    save_svg("fullscreen.svg", W, BAND + rows * CELL, under_band('<svg width="%d" height="%g">%s</svg>' % (W, rows * CELL, body)) + title("FULL SCREEN"), water_css(p) + STARS + star_css + CALM, defs + '<clipPath id="air"><rect width="%d" height="%g"/></clipPath><filter id="halo" x="-40%%" y="-40%%" width="180%%" height="180%%"><feGaussianBlur stdDeviation="46"/></filter>' % (W, lake * CELL), "Full screen: the song's cover floats over a dark lake.")

BOATS = {"sky": [(0, (36, 22, 58)), (.34, (122, 46, 77)), (.62, (255, 154, 90))], "sun": (50, 54, 16, (255, 226, 176)), "shapes": [((26, 14, 38), "0,64 100,64 100,100 0,100")]
         + [((255, 154, 90), "%g,%g %g,%g %g,%g %g,%g" % (a, y, b, y, b, y + 1.4, a, y + 1.4)) for a, b, y in ((33, 67, 67), (38, 62, 71), (30, 70, 88), (38, 62, 92))]
         + [((246, 241, 232), "50,44 50,71 36,71"), ((214, 190, 178), "50,44 50,71 64,71"), ((246, 241, 232), "24,71 52,71 56,85 37,85"), ((214, 190, 178), "52,71 76,71 63,85 56,85")]}

SONG = ["PAPER BOATS ON THE BAY", "COUNT THE LIGHTS AGAIN", "NOBODY HOME YET", "LEAVE THE RADIO ON"]

EMBERS = [(0, (0, 0, 0)), (.07, (17, 7, 11)), (.2, (52, 19, 21)), (.4, (122, 42, 29)), (.62, (190, 70, 41)), (.82, (236, 108, 62)), (1, (255, 146, 88))]      # the last red of the day: the theme's warm sky, deeper

def frames(name, turn, stops):
    """@keyframes from (second, css) pairs, eased between them."""
    return "@keyframes %s{%s}" % (name, "".join("%.2f%%{%s}" % (100 * t / turn, c) for t, c in stops))

def ember(v):
    """The colour of light v, 0 to 1, in the last red of the day."""
    for (a, one), (b, two) in zip(EMBERS, EMBERS[1:]):
        if v <= b: return tuple(round(p + (q - p) * (v - a) / (b - a)) for p, q in zip(one, two))

def each_letter(text):
    """The lit dots of every letter, as (which letter, [(column, row), ...])."""
    at, out = 0, []
    for n, letter in enumerate(text):
        bits = GLYPHS[letter].split("/"); out.append((n, [(at + c, r) for r, row in enumerate(bits) for c, bit in enumerate(row) if bit == "1"])); at += len(bits[0]) + 1
    return [(n, cells) for n, cells in out if cells]

def leds(cells, pitch):
    """Dots as a short path. With led_ink's outline their corners are as round as led_path's."""
    return "".join("M%g %gh%gv%gh-%gz" % ((round(c * pitch + pitch * .144, 2), round(r * pitch + pitch * .144, 2)) + (round(pitch * .512, 2),) * 3) for c, r in cells)

def led_ink(color, pitch): return 'fill="%s" stroke="%s" stroke-width="%g" stroke-linejoin="round"' % (color, color, round(pitch * .288, 2))

def ripples(text, pitch):
    """A line's rows of dots, each swaying on its own: words in the water. Stands under .r's animation."""
    return "".join('<path class="r" style="animation-delay:-%.2fs" opacity="%.2f" d="%s"/>' % (r * 2.6 % 5.8, .6 + r * .06, leds([c for c in led_dots(text) if c[1] == r], pitch)) for r in range(7))

def step_back(p, x, y, r, soft=95):
    """The sky around the sun once more, with the sun dimmed: it steps back behind words. Lies over the sky (cells)."""
    bayer = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21]
    reach = int(r + soft); left, top = max(0, int(x) - reach), max(0, int(y) - reach); right, low = min(COLS, int(x) + reach), min(p["lake"], int(y) + reach); rows = []
    for cy in range(top, low):
        row = bytearray()
        for cx in range(left, right):
            v, far = p["sky"][cy][cx], math.hypot(cx + .5 - x, cy + .5 - y); near = max(0, min(1, 2.6 * (1 - (far - r) / soft)))
            calm = v + (min(v, 3.7 + max(0, v - 3.7) * .26) - v) * near; row.append(0 if not near else 9 if far < r + 1 and v > 10 else 1 + min(13, int(calm + (bayer[(cy & 7) * 8 + (cx & 7)] + .5) / 64)))
        rows.append(bytes(row))
    return pixels(uri(png(rows, [(0, 0, 0, 0)] + p["paints"])), left * CELL, top * CELL, (right - left) * CELL, (low - top) * CELL)

def water():
    """The lyrics in full screen, at the last red of dusk: beside the cover the song's name and the line that's sung, lighting up letter by letter. The next one waits under it, smaller, and grows into
    its place; the last one drifts off towards the sky, and one more rises out of the lake. When a long line passes in front of the sun, the sun steps back."""
    unit, rows, shift = SKY, 260, 640; lake = round(unit * .77); high, left, floor = 108, 29, (lake - 12) * CELL; top = floor - high * CELL; shore = lake * CELL
    pitch, small, each, turn = 6, .7, 6, 24.; x = 379; sing, wait = floor - 7 * pitch * small - 22 - 7 * pitch, floor - 7 * pitch * small + 1; now, quick = each + 3.3, .155      # at the first moment line 1 is half lit
    sun = (.872, .53); p = paint({"sun": {"x": sun[0], "y": sun[1]}, "moon": None, "stars": .3, "lift": .16, "warmth": .9}, rows, unit, RIPPLES,
                                [{"x": left, "y": lake - 12 - high, "wide": high, "high": high, "rgb": cover_rgb(BOATS, high)}], shift, True)
    p["paints"] = [ember(i / 13) for i in range(14)]; p["water_paints"] = p["paints"] + p["water_paints"][14:]
    ago = lambda second: "animation-delay:-%.2fs" % (second % turn); slow = ";animation-timing-function:cubic-bezier(.45,0,.2,1)"
    put = lambda y, size, see: "transform:translate(%gpx,%.1fpx) scale(%g);opacity:%g" % (x, y, size, see)
    css = frames("u", turn, [(0, put(shore + 8, small, 1)), (.5, put(shore + 8, small, 1) + ";animation-timing-function:cubic-bezier(.2,.6,.3,1)"), (2.7, put(wait, small, 1)), (each, put(wait, small, 1) + slow), (each + 1.4, put(sing, 1, 1)),
                             (2 * each, put(sing, 1, 1) + slow), (2 * each + 1.2, put(sing - 44, 1, 0)), (turn, put(sing - 44, 1, 0))]) + ".u{animation:u %gs infinite}" % turn
    css += frames("t", turn, [(0, "opacity:0"), (each + 1.5, "opacity:0"), (each + 1.7, "opacity:1"), (2 * each + 5, "opacity:1"), (2 * each + 5.1, "opacity:0"), (turn, "opacity:0")]) + ".t{animation:t %gs linear infinite}" % turn
    css += frames("b", turn, [(0, "opacity:0"), (each, "opacity:0"), (each + 1.2, "opacity:1"), (3 * each, "opacity:1"), (3 * each + 1.8, "opacity:0"), (turn, "opacity:0")]) + ".b{animation:b %gs ease-in-out infinite;%s}" % (turn, ago(now))      # lines 1 and 2 are the long ones
    css += ".r{animation:r 2.9s ease-in-out infinite alternate}@keyframes r{from{transform:translateX(-2.5px)}to{transform:translateX(2.5px)}}"
    air = water = ""
    for i, line in enumerate(SONG):
        group = '<g class="u" style="%s" transform="translate(%g %g) scale(%g)" opacity="%d">' % ((ago(now - i * each), x) + ((sing, 1, 1), (wait, small, 1), (shore + 8, small, 0))[min(i, 2)])
        air += group + glow(line, 0, 0, pitch, "#0a0305", .7, 1.4) + '<path d="%s" %s/><g %s>%s</g></g>' % (leds(led_dots(line), pitch), led_ink("#c0b6b2", pitch), led_ink("#fff", pitch), "".join(
            '<path class="t" style="%s" opacity="%d" d="%s"/>' % (ago(now - i * each - n * quick), not i and now - n * quick > each + 1.6, leds(cells, pitch)) for n, cells in each_letter(line)))
        water += group + ripples(line, pitch) + "</g>"
    for text, y, dots in (("PAPER BOATS", top, 5), ("MARA VALE", top + 51, 4)): water += '<g opacity=".7" transform="translate(%g %g)" %s>%s</g>' % (x, y, led_ink("#ffe6da", dots), ripples(text, dots))
    k = 1 / 1.75; defs, art = cover_svg(BOATS, left * CELL, top, high * CELL); sx, sy = sun[0] * W, sun[1] * unit * CELL
    halo = '<rect x="%g" y="%g" width="%g" height="%g" fill="#8a3a4a" opacity=".45" filter="url(#halo)"/>' % (left * CELL, top, high * CELL, high * CELL)
    scene = (sky_svg(p) + stars_svg(p) + '<g class="b">%s</g>' % step_back(p, sx / CELL, sy / CELL, unit * .062) + water_svg(p) + '<rect class="b" x="%g" y="%g" width="420" height="%g" fill="url(#hush)"/>' % (sx - 210, shore, rows * CELL - shore)
             + '<g clip-path="url(#lake)"><g opacity=".3" transform="translate(0 %.2f) scale(1 -%.4f)" %s>%s</g></g>' % (shore + shore * k, k, led_ink("#ffe6da", pitch), water)
             + '<g clip-path="url(#air)">%s%s</g>' % (halo, air) + art + letters("PAPER BOATS", x, top, 5, "#ffffff", "#0a0305", .8) + letters("MARA VALE", x, top + 51, 4, "#dccfc9", "#0a0305", .8))
    defs += ('<clipPath id="air"><rect width="%d" height="%g"/></clipPath><clipPath id="lake"><rect y="%g" width="%d" height="%g"/></clipPath><radialGradient id="hush"><stop offset="0" stop-opacity=".5"/><stop offset="1" stop-opacity="0"/></radialGradient>'
             '<filter id="halo" x="-40%%" y="-40%%" width="180%%" height="180%%"><feGaussianBlur stdDeviation="40"/></filter>') % (W, shore, shore, W, rows * CELL - shore)
    save_svg("water.svg", W, BAND + rows * CELL, '<g transform="translate(0 %d)">%s</g>' % (BAND, scene) + title("LYRICS ON THE WATER"), water_css(p) + STARS + css + CALM, defs, "Lyrics on the water: the line being sung lights up beside the song's cover, over a lake at dusk.")

def sign():
    """The LED board: every dot there, lit or not. The line that's sung lights up letter by letter between the last one and the next; three round dots count through the part without words, each
    filling up from below. Then the board moves on, dot by dot."""
    pitch, rows, each, gap, first, glide = 8, 66, 5, 15, 21, 1.2; lines = ["LEAVE THE RADIO ON", "COUNT THE LIGHTS AGAIN", "NOBODY HOME YET", None, "LEAVE THE RADIO ON", "COUNT THE LIGHTS AGAIN", "NOBODY HOME YET"]; turn, now = 4. * each, 1.6
    disc = [(c, r) for r, row in enumerate(("01110", "11111", "11111", "11111", "01110"), 1) for c, bit in enumerate(row) if bit == "1"]; ago = lambda second: "animation-delay:-%.2fs" % (second % turn)
    body = ""
    for i, line in enumerate(lines):
        wide = led_width(line, 1) if line else 25; parts = each_letter(line) if line else [(k * 5 + 5 - r, [(k * 10 + c, y) for c, y in disc if y == r]) for k in range(3) for r in range(5, 0, -1)]
        body += '<g transform="translate(%g %g)"><path d="%s" %s/>' % ((W - wide * pitch) / 2 + pitch * .1, (first + i * gap) * pitch + pitch * .1, leds([c for _, cells in parts for c in cells], pitch), led_ink("#8a8a8a", pitch))
        if 1 <= i <= 4: body += '<g class="o" style="%s" %s>%s</g>' % (ago(now - (i - 1) * each), led_ink("#fff", pitch), "".join('<path class="t" style="%s" opacity="%d" d="%s"/>' % (ago(now - (i - 1) * each - n * (.13 if line else .2)), i == 1 and now - n * .13 > .4, leds(cells, pitch)) for n, cells in parts))
        body += "</g>"
    css = ".t{animation:t %gs linear infinite}.o{animation:o %gs linear infinite}" % (turn, turn)
    css += ".go{animation:go %gs linear -%gs infinite}" % (turn, now)
    at = lambda k: "transform:translateY(%gpx)" % (-k * gap * pitch)
    css += frames("go", turn, [s for k in range(4) for s in ((k * each, at(k)), ((k + 1) * each - glide, at(k) + ";animation-timing-function:steps(%d)" % gap))] + [(turn, at(4))])
    css += frames("t", turn, [(0, "opacity:0"), (.35, "opacity:0"), (.5, "opacity:1"), (2 * each, "opacity:1"), (2 * each + .1, "opacity:0"), (turn, "opacity:0")])
    css += frames("o", turn, [(0, "opacity:1"), (each - glide, "opacity:1"), (each, "opacity:0"), (turn - .1, "opacity:0"), (turn, "opacity:1")])
    off = (W / 2 - pitch / 2) % pitch
    defs = ('<pattern id="off" x="%g" width="%d" height="%d" patternUnits="userSpaceOnUse"><rect x=".8" y=".8" width="6.4" height="6.4" rx="1.15" fill="#1a1a1a"/></pattern><linearGradient id="edge" x2="0" y2="1">%s</linearGradient>') % (
        off, pitch, pitch, "".join('<stop offset="%.3f" stop-opacity="%g"/>' % (y / (rows * pitch), a) for y, a in ((104, 1), (124, .86), (146, .4), (168, 0), (464, 0), (486, .4), (508, .86), (526, 1))))
    save_svg("sign.svg", W, rows * pitch, '<rect width="%d" height="%d" fill="url(#off)"/><g class="go">%s</g><rect width="%d" height="%d" fill="url(#edge)"/>' % (W, rows * pitch, body, W, rows * pitch) + title("LYRICS IN LIGHTS"), css + CALM, defs,
             "Lyrics on an LED sign, lighting up letter by letter as they're sung.")

ALPHABET, TURNS = ["ΔŠЖÜÆБŁÉ", "ЯØΣÇΩЩŽФ", "ΞÑДЭΘÅЮΨ"], "ΔΩЮŁÑŠÇÅБÉΨØЭÜЩФЯДЖÆΘŽΞΣ"      # the letters in their cells, and the order they light up in (never two neighbours)

def dots_path(dots, x, y, pitch, dot=.8):
    """d="..." of any dots, (column, row), as squares with the letters' slightly round corners."""
    s = pitch * dot; r = s * .18; e = s - 2 * r; turn = lambda a, b: "a%.2f %.2f 0 0 1 %.2f %.2f" % (r, r, a * r, b * r)
    return "".join("M%.2f %.2fh%.2f%sv%.2f%sh-%.2f%sv-%.2f%sz" % (x + c * pitch + r, y + w * pitch, e, turn(1, 1), e, turn(-1, 1), e, turn(-1, -1), e, turn(1, -1)) for c, w in dots)

def small():
    """The LED alphabets, one letter to a cell. Five are lit, and slowly others take their turn, like stars."""
    cell, pitch, beat, fade = BAND, 10, 3, 2.4; turn = beat * len(TURNS); lines = body = ""
    for r, row in enumerate(ALPHABET):
        lines += "M0 %gH%d" % (BAND + r * cell, W)
        for c, letter in enumerate(row):
            tall, _, tail = GLYPHS[letter].partition("|"); tall = tall.split("/"); above = len(tall) - 7      # accents stand above the seven rows, tails hang below
            lit = [(i, j - above) for j, bits in enumerate(tall + (tail.split("/") if tail else [])) for i, bit in enumerate(bits) if bit == "1"]; edge = [i for i, _ in lit]
            x = (c + .5) * cell - (max(edge) + min(edge) + .8) * pitch / 2; y = BAND + (r + .5) * cell - 3.4 * pitch; n = TURNS.index(letter)
            body += '<path class="g" style="animation-delay:%.1fs" opacity="%s" d="%s"/>' % ((n - 5) * beat + fade + .3 - (turn if n > 4 else 0), 1 if n < 5 else .57, dots_path(lit, x, y, pitch))
    lines += "".join("M%g %gV%g" % (c * cell, BAND, BAND + len(ALPHABET) * cell) for c in range(1, len(ALPHABET[0])))
    on, soft = 100 * (5 * beat - fade) / turn, 100 * fade / turn      # one goes while the next one comes
    css = ".g{animation:g %gs ease-in-out infinite}@keyframes g{0%%,%.2f%%{opacity:1}%.2f%%,%.2f%%{opacity:.57}to{opacity:1}}" % (turn, on, on + soft, 100 - soft)
    save_svg("small.svg", W, BAND + len(ALPHABET) * cell, '<path d="%s" stroke="%s"/><g fill="%s">%s</g>' % (lines, LINE, WHITE, body) + title("SMALL THINGS"), css + CALM, title="The theme's LED letters: Latin, Greek and Cyrillic.")

def dawn_page(name, state, text, words, shift, color, halo, strong, **how):
    """A chapter: big letters standing on the lake, mirrored in it, and behind the mountains a little more light than in the chapter before."""
    rows, pitch, top = 222, 11, 54; lake = round(SKY * .77) * CELL; x, y = middle(text, pitch), lake - 7 * pitch - 26
    if "quiet" in how: how["quiet"] = (x / CELL, y / CELL, (W - x) / CELL, y / CELL + 7 * pitch / CELL, how["quiet"])
    p = light(state, rows, SKY, RIPPLES, [mask(text, x, y, pitch)], shift, state["stars"] > 0, **how)
    body = sky_svg(p, top) + stars_svg(p, top) + water_svg(p, top) + '<g transform="translate(0 %g)">%s</g>' % (-top * CELL, letters(text, x, y, pitch, color, halo, strong))
    save_svg(name + ".svg", W, (rows - top) * CELL, body, water_css(p) + STARS + CALM, title=words)

DIALS = ["GLASS", "GLOW", "MOTION", "WORDS", "STARS", "GREY COVERS", "LEAD"]

def defaults():
    """The dials as they are in the theme: [(name, number)]."""
    code = "".join(open(os.path.join(ROOT, "src", "css", f), encoding="utf-8").read() for f in ("00-dials.css", "01-dials.css"))
    return [(name, re.search(r"--nateay-%s:\s*([-.\d]+);" % name.lower().replace(" ", "-"), code).group(1)) for name in DIALS]

def panel():
    """The seven dials as bars of LED dots, lit up to their defaults. Every twenty seconds a slow breath runs through the lit ones, column by column."""
    dials = defaults(); side, row, pitch, dot, long = 72, 84, 6, 12, 40; edge = side - (row - 6.8 * pitch) / 2; high = 2 * edge + len(dials) * row      # the same black on all four sides
    name_end, number = side + (led_width("GREY COVERS", 1) - .2) * pitch, W - side - (led_width(".45", 1) - 1.2) * pitch; bar = (name_end + number - (long - .2) * dot) / 2      # midway between the longest name and the longest number (the point's first column is empty)
    names = lines = unlit = ""; columns = [[] for _ in range(long)]
    for n, (name, value) in enumerate(dials):
        top = edge + n * row; y = top + (row - 6.8 * pitch) / 2; by = (top + (row - 2.8 * dot) / 2) / dot
        ink = max(c for c, _ in led_dots(value)) + .8; names += led_path(name, side, y, pitch) + led_path(value, W - side - ink * pitch, y, pitch)
        lit = (long // 2 - 1, long // 2) if name == "LEAD" else range(round(float(value) * long))      # LEAD goes both ways: its zero is in the middle
        for c in range(long):
            if c in lit: columns[c] += [(c, by + r) for r in range(3)]
        unlit += dots_path([(c, by + r) for c in range(long) if c not in lit for r in range(3)], bar, 0, dot)
        if n: lines += "M%d %gH%d" % (side, top, W - side)
    body = '<path d="%s" stroke="%s"/><path d="%s" fill="#222"/><g fill="%s"><path d="%s"/>%s</g>' % (lines, LINE, unlit, WHITE, names, "".join('<path class="b" style="animation-delay:%.2fs" d="%s"/>' % (3 + c * .12, dots_path(d, bar, 0, dot)) for c, d in enumerate(columns)))
    save_svg("panel.svg", W, high, body, ".b{animation:b 20s ease-in-out infinite}@keyframes b{0%,10%,to{opacity:1}5%{opacity:.7}}" + CALM, title="The seven dials at their defaults: " + ", ".join("%s %s" % (n.lower(), v) for n, v in dials) + ".")

def install(name="install", text="INSTALL", words="Install"):
    """Still night, black and white, the last stars; only along the horizon a thin red line."""
    dawn_page(name, dict(MOONLESS, stars=.8), text, words, 800, WHITE, "#000000", .5, dawn=(.5, 230, 3, [(4, .47), (13, .1)]), dark=.5)

def dials():
    """The first real glow: red over the mountains, orange where the sun is going to be."""
    dawn_page("dials", dict(MOONLESS, stars=.4, warmth=.3), "MAKE IT YOURS", "Make it yours", 960, "#fff8ee", "#ff7a48", .3, dawn=(.5, 150, 0, [(9, .42), (34, .36)]), dark=.42)

def know():
    """The sun is just behind the peaks, and the whole sky knows."""
    dawn_page("know", {"sun": {"x": .5, "y": .675}, "moon": None, "stars": 0, "lift": .25, "warmth": 1}, "GOOD TO KNOW", "Good to know", 1130, "#fffaf0", "#2a0c08", .55, quiet=.3, glint=.8, dark=.5)

def record():
    """The end: a huge moon stands half out of black water, and at the second look it's a record. The light turns over its grooves, very slowly, and the lake mirrors it.
    `n` moments, half a turn in all (then the two beams have changed places), and each fades into the next."""
    r, top, deep, n, beat = 112, 34, 90, 24, 1.; shore = top + r; wide = 2 * (r + 16); turn = n * beat; sheet = json.loads(javascript("""
var R = %d, deep = %d, wide = %d, n = %d, songs = [0.885, 0.74, 0.56, 0.43], out = [];
function shade(u, v, turned) {
  var d = Math.hypot(u, v), part = d / R; if (d > R + 0.6) return -1;
  var c = Math.cos(2 * (Math.atan2(v, u) - turned)) - 1, beam = 0.75 * Math.exp(c * 0.75) + 0.25 * Math.exp(c * 6);
  var groove = 0.17 * (0.2 + 0.8 * _sceneHash(Math.floor(d), 5));
  songs.forEach(function (at) { groove = Math.max(groove, 0.255 * _sceneStep(1.5, 0.5, Math.abs(d - at * R))); });
  if (part > 0.98) groove = 0; else if (part > 0.2 && part < 0.26) groove = 0.17;
  var light = part < 0.2 ? 1.1 : (0.42 + 0.58 * beam) * (1.06 - 0.22 * _sceneStep(1.02, 0, v / R)) * (1 - groove) * (d < 0.2 * R + 1.2 ? 0.5 : 1);
  return d < 2.2 ? 0 : light * _sceneStep(R + 0.6, R - 0.6, d);
}
function cell(v, x, y) { return String.fromCharCode(65 + (v < 0 ? 0 : v ? Math.floor(Math.min(13, Math.pow(v, 0.92) * 13 + SCENE_BAYER[(y & 7) * 8 + (x & 7)])) : 14)); }      // 0: nothing there, 14: the hole
for (var k = 0; k < n; k++) {
  var angle = Math.PI * (0.5 - k / n), go = 2 * Math.PI * k / n, sway = 0.9 * Math.sin(go), swim = 0.9 * Math.cos(go), x, y, line;
  for (y = 0; y < R + 1; y++) { for (line = "", x = 0; x < wide; x++) line += cell(shade(x + 0.5 - wide / 2, R + 0.5 - y, angle), x, y); out.push(line); }
  for (y = 0; y < deep; y++) { for (line = "", x = 0; x < wide; x++) {
    var t = y / deep, slip = (_sceneNoise(x / 43 + swim * 0.3, y * 0.7 + sway) - 0.5) * (2.4 + 18 * t) + (_sceneNoise(x / 10 + 40, y * 1.2 + sway * 1.6) - 0.5) * (1.2 + 4.8 * t); slip *= Math.max(0, Math.min(1, (y - 2) / 8));
    var v = shade(x + 0.5 - wide / 2 + slip, y + 0.5 + slip * 0.25, angle), open = 0.12 + 0.75 * t;
    line += v < 0 ? "A" : cell(v * _sceneStep(open - 0.12, open + 0.12, _sceneNoise(x / 26 + 80 + swim * 0.4, y * 0.95 + sway)) * 0.62 * Math.pow(1 - t, 0.6), x, y); } out.push(line); }
}
JSON.stringify(out);""" % (r, deep, wide, n))); high = r + 1 + deep
    bayer = lambda x, y: (lambda q: ((q & 1) << 5 | (y & 1) << 4 | (q & 2) << 2 | (y & 2) << 1 | (q & 4) >> 1 | (y & 4) >> 2) + .5)((x ^ y) & 7) / 64
    air = [bytes(int(41 * max(0, 1 - max(0, math.hypot(x + .5 - COLS / 2, y + .5 - shore) - 100) / 110) ** 2.2 + bayer(x, y)) for x in range(COLS)) for y in range(shore)]      # its light in the air, down to the water
    dice = random.Random(5); stars = []
    while len(stars) < 14:
        x, y = dice.randrange(12, COLS - 12), dice.randrange(8, shore - 24)
        if (x < COLS / 2) == (len(stars) % 2 == 0) and math.hypot(x - COLS / 2, y - shore) > r + 46 and all(math.hypot(x - s[0], y - s[1]) > 30 for s in stars): stars.append((x, y, dice.choice([.3, .45, .6, .8]), 0))
    greys = [(round(255 * i / 13),) * 3 for i in range(14)]; body = pixels(uri(png(air, [(i,) * 3 for i in range(42)])), 0, 0, W, shore * CELL) + stars_svg({"stars": stars, "paints": greys})
    for k in range(n):
        rows = [bytes(ord(c) - 65 for c in row) for row in sheet[k * high:(k + 1) * high]]
        body += pixels(uri(png(rows, [(0, 0, 0, 0)] + greys[1:] + [(0, 0, 0)])), (COLS - wide) / 2 * CELL, (top - 1) * CELL, wide * CELL, high * CELL, *('class="%s" opacity="0"' % ("l" if k == n - 1 else "f"), ";animation-delay:%gs" % ((k - 1) * beat - turn)) if k else ())
    gone = "opacity:0;visibility:hidden"; there = "opacity:1;visibility:visible"; come = "opacity:0;visibility:visible"
    css = ".f{animation:f %gs linear infinite}.l{animation:l %gs linear infinite}" % (turn, turn) + frames("f", turn, [(0, come), (beat, there), (2 * beat, there), (2 * beat + .01, gone), (turn, gone)]) + frames("l", turn, [(0, come), (beat, there), (2 * beat, come), (2 * beat + .01, gone), (turn, gone)])
    save_svg("record.svg", W, (shore + deep) * CELL, body, css + STARS + CALM, title="The moon, half risen over still water. It's a record.")

def button(name, text, place):
    """One of three doors, equally wide, together as wide as the pictures. They stand side by side at 33.33% with nothing between them, so the gaps of 14 px are inside: right, both sides, left (`place` 0, 1, 2)."""
    high, gap, pitch = 92, 14, 4.5; third = W / 3; wide = (W - 2 * gap) / 3; x = place * (third - wide) / 2; words = text.capitalize()
    out = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %g %g" width="%g" height="%g" role="img" aria-label="%s"><title>%s</title><rect x="%.3f" width="%.3f" height="%g" rx="14"/>'
           '<rect x="%.3f" y=".5" width="%.3f" height="%g" rx="13.5" fill="none" stroke="#fff" stroke-opacity=".13"/><path d="%s" fill="%s"/></svg>\n'
           % (third, high, third, high, words, words, x, wide, high, x + .5, wide - 1, high - 1, led_path(text, x + middle(text, pitch, wide), (high - 6.8 * pitch) / 2, pitch), WHITE))
    save(name + ".svg", out)

def buttons():
    for place, (name, text) in enumerate((("to-install", "INSTALL"), ("to-dials", "MAKE IT YOURS"), ("to-know", "GOOD TO KNOW"))): button(name, text, place)


PICTURES = [hero, buttons, app, day, moons, fullscreen, water, sign, covers, small, install, dials, panel, know, record]


if __name__ == "__main__":
    wanted, names = sys.argv[1:], [draw.__name__ for draw in PICTURES]
    if set(wanted) - set(names): sys.exit("No such picture: %s. There are: %s" % (", ".join(n for n in wanted if n not in names), " ".join(names)))
    for draw in PICTURES:
        if not wanted or draw.__name__ in wanted: draw()
