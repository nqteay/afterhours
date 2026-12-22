#!/usr/bin/env python3
"""Draws the README's pictures into docs/art/, with the theme's own code (src/js) and LED letters (src/led-glyphs.json).

    python3 tools/readme_art.py              all of them
    python3 tools/readme_art.py hero moons   only these

- hero.gif: the night sky in motion, with the name in LED letters.
- skies.png: the same place at sunrise, noon, sunset and night.
- moons.png: the moon through a month.
- lyrics.gif: the LED lyrics board, one line at a time (made-up lyrics).

The pictures are computed by macOS's JavaScriptCore (osascript); the GIF and PNG files are written here. Standard library
only.
"""
import json
import os
import struct
import subprocess
import sys
import tempfile
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "art")
GLYPHS = json.load(open(os.path.join(ROOT, "src", "led-glyphs.json"), encoding="utf-8"))
GREYS = [0, 20, 38, 56, 75, 94, 113, 131, 150, 169, 188, 206, 225, 244]  # the theme's 14 greys


def javascript(script):
    """Runs `script` after the theme's sky code and returns what its last line says."""
    code = "".join(open(os.path.join(ROOT, "src", "js", name), encoding="utf-8").read() + "\n" for name in ("places.js", "sky.js", "scene.js"))
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "art.js")
        with open(path, "w", encoding="utf-8") as f:
            f.write(code + script)
        done = subprocess.run(["osascript", "-l", "JavaScript", path], check=True, capture_output=True, text=True)
    return done.stdout.rstrip("\n")


# ---- files ----

def lzw(pixels, bits):
    """GIF's own compression: codes of growing length, packed low bit first."""
    clear, end = 1 << bits, (1 << bits) + 1
    out, acc, held = bytearray(), 0, 0
    table, size = {bytes([i]): i for i in range(clear)}, bits + 1
    codes = [(clear, size)]
    word, following = b"", end + 1
    for p in pixels:
        longer = word + bytes([p])
        if longer in table:
            word = longer
            continue
        codes.append((table[word], size))
        table[longer] = following
        if following == 1 << size and size < 12:
            size += 1
        following += 1
        if following == 4096:
            codes.append((clear, size))
            table, size, following = {bytes([i]): i for i in range(clear)}, bits + 1, end + 1
        word = bytes([p])
    codes.append((table[word], size))
    codes.append((end, size))
    for code, width in codes:
        acc |= code << held
        held += width
        while held >= 8:
            out.append(acc & 255)
            acc >>= 8
            held -= 8
    if held:
        out.append(acc & 255)
    return bytes(out)


def write_gif(name, frames, cols, rows, scale, palette, delays):
    """`frames` are bytes of palette numbers, `delays` their hundredths of a second. Only changed pixels are stored."""
    bits, same = 5, 31
    colours = b"".join(bytes(palette[i]) if i < len(palette) else b"\0\0\0" for i in range(1 << bits))
    width, height = cols * scale, rows * scale
    gif = [b"GIF89a", struct.pack("<HHBBB", width, height, 0x80 | 0x70 | (bits - 1), 0, 0), colours, b"\x21\xff\x0bNETSCAPE2.0\x03\x01\0\0\0"]
    last = None
    for frame, delay in zip(frames, delays):
        lines = []
        for y in range(rows):
            row = frame[y * cols:(y + 1) * cols]
            if last is not None:
                row = bytes(same if a == b else a for a, b in zip(row, last[y * cols:(y + 1) * cols]))
            lines.append(b"".join(bytes([p]) * scale for p in row) * scale)
        last = frame
        data = lzw(b"".join(lines), bits)
        gif.append(b"\x21\xf9\x04" + struct.pack("<BHB", 0x05, delay, same) + b"\0")
        gif.append(b"\x2c" + struct.pack("<HHHHB", 0, 0, width, height, 0) + bytes([bits]))
        gif.extend(bytes([len(data[i:i + 255])]) + data[i:i + 255] for i in range(0, len(data), 255))
        gif.append(b"\0")
    save(name, b"".join(gif) + b"\x3b")


def write_png(name, pixels, cols, rows, scale):
    """`pixels` is a list of rows of (red, green, blue)."""
    raw = b"".join((b"\0" + b"".join(bytes(p) * scale for p in row)) * scale for row in pixels)
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    head = struct.pack(">IIBBBBB", cols * scale, rows * scale, 8, 2, 0, 0, 0)
    save(name, b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def save(name, data):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "wb") as f:
        f.write(data)
    print("wrote docs/art/%s (%d KB)" % (name, len(data) // 1024))


# ---- LED letters ----

def led(text):
    """`text` as seven strings of 0 and 1, like the theme's font: a blank column between letters."""
    rows = [""] * 7
    for i, letter in enumerate(text.upper()):
        for r, bits in enumerate(GLYPHS[letter].split("/")):
            rows[r] += ("0" if i else "") + bits
    return rows


def dots(text, left, top, pitch, size):
    """The pixels lit by `text`: LED dots `size` across, one every `pitch`."""
    return [(left + c * pitch + dx, top + r * pitch + dy) for r, row in enumerate(led(text)) for c, bit in enumerate(row) if bit == "1"
            for dx in range(size) for dy in range(size)]


# ---- pictures ----

def hero():
    cols, rows, fps, seconds = 480, 200, 10, 10
    text = javascript("""
var scene = sceneMake(%d, %d, { sun: null, moon: { x: 0.74, y: 0.27, phase: 0.5 }, stars: 1, lift: 0, warmth: 0 }), from = 0, out = [];
for (var t = 0; t < 900 && !from; t += 0.1) if (sceneShootingStars(scene, t).length > 1) from = t - 4;
for (var f = 0; f < %d; f++) {
  var grid = sceneFrame(scene, from + f / %d), line = "";
  for (var i = 0; i < grid.length; i++) line += String.fromCharCode(65 + Math.round(grid[i] / 255 * 13));
  out.push(line);
}
out.join("\\n");""" % (cols, rows, fps * seconds, fps))
    name = dots("AFTERHOURS", 26, 30, 3, 2)
    line = dots("A LIVING SKY FOR SPOTIFY", 27, 60, 1, 1)
    # a soft dark patch behind the words, so stars never touch the letters
    clear = {(x + dx, y + dy) for x, y in name + line for dx in (-2, -1, 0, 1, 2) for dy in (-2, -1, 0, 1, 2)}
    frames = []
    for row in text.split("\n"):
        frame = bytearray(ord(c) - 65 for c in row)
        for x, y in clear:
            frame[y * cols + x] = min(frame[y * cols + x], 0)
        for x, y in line:
            frame[y * cols + x] = 8
        for x, y in name:
            frame[y * cols + x] = 13
        frames.append(bytes(frame))
    write_gif("hero.gif", frames, cols, rows, 2, [(g, g, g) for g in GREYS], [100 // fps] * len(frames))


def skies():
    cols, rows, gap = 116, 156, 5
    text = javascript("""
var C = %d, R = %d, M = { x: 0.62, y: 0.26, phase: 0.2 };
[["SUNRISE", { sun: { x: 0.42, y: 0.56 }, moon: null, stars: 0, lift: 0.3, warmth: 1 }], ["NOON", { sun: { x: 0.58, y: 0.25 }, moon: null, stars: 0, lift: 0.75, warmth: 0 }],
 ["SUNSET", { sun: { x: 0.66, y: 0.5 }, moon: null, stars: 0, lift: 0.42, warmth: 0.95 }], ["NIGHT", { sun: null, moon: M, stars: 1, lift: 0, warmth: 0 }]].map(function (s, n) {
  var grid = skyGrid(C, R, s[1]), out = [];
  for (var i = 0; i < grid.length; i++) out.push(skyColor(grid[i], s[1].warmth).map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join(""));
  return s[0] + " " + out.join("");
}).join("\\n");""" % (cols, rows))
    width = cols * 4 + gap * 3
    picture = [[(0, 0, 0)] * width for _ in range(rows + 20)]
    for n, panel in enumerate(text.split("\n")):
        label, data = panel.split(" ")
        left = n * (cols + gap)
        for i in range(cols * rows):
            picture[i // cols][left + i % cols] = tuple(bytes.fromhex(data[i * 6:i * 6 + 6]))
        for x, y in dots(label, left + (cols - len(led(label)[0])) // 2, rows + 8, 1, 1):
            picture[y][x] = (154, 154, 154)
    write_png("skies.png", picture, width, rows + 20, 2)


def moons():
    phases, r, cell, rows = [0.07, 0.14, 0.25, 0.33, 0.5, 0.67, 0.75, 0.86, 0.93], 17, 53, 62
    text = javascript("""
var r = %d;
%s.map(function (p) {
  var out = "";
  for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) {
    var d = Math.hypot(x, y), v = d > r + 0.5 ? 0 : _sceneStep(r + 0.6, r - 0.6, d) * _sceneMoon(x / r, y / r, p);
    var want = SCENE_CURVE[Math.min(4096, Math.max(0, Math.round(v * 4096)))] + SCENE_BAYER[((y + 64) & 7) * 8 + ((x + 64) & 7)];
    out += String.fromCharCode(65 + Math.min(13, Math.floor(want)));
  }
  return out;
}).join("\\n");""" % (r, json.dumps(phases)))
    width = cell * len(phases)
    picture = [[(0, 0, 0)] * width for _ in range(rows)]
    side = 2 * r + 1
    for n, moon in enumerate(text.split("\n")):
        left, top = n * cell + (cell - side) // 2, (rows - side) // 2
        for i, letter in enumerate(moon):
            grey = GREYS[ord(letter) - 65]
            picture[top + i // side][left + i % side] = (grey, grey, grey)
    write_png("moons.png", picture, width, rows, 2)


def lyrics():
    lines = ["CITY LIGHTS IN THE MIRROR", "HEADLIGHTS ON THE WATER", "NOWHERE LEFT TO BE", "SO LET IT PLAY"]
    across, down, pitch = 160, 56, 3
    cols, rows = across * pitch, down * pitch
    palette = [(0, 0, 0), (17, 17, 17), (38, 38, 38), (77, 77, 77), (244, 244, 244), (26, 26, 26), (70, 70, 70)]
    board = bytearray(cols * rows)
    for y in range(rows):
        for x in range(cols):
            board[y * cols + x] = 1 if x % pitch < 2 and y % pitch < 2 else 0
    frames = []
    for now in range(len(lines)):
        frame = bytearray(board)
        for n, words in enumerate(lines):
            lit = dots(words, 6 * pitch, (6 + n * 12) * pitch, pitch, 2)
            if n == now:  # a soft glow around the line being sung
                for x, y in lit:
                    for dx, dy in ((-1, 0), (2, 0), (0, -1), (0, 2), (1, 0), (0, 1)):
                        frame[(y + dy) * cols + x + dx] = max(frame[(y + dy) * cols + x + dx], 5)
            for x, y in lit:
                frame[y * cols + x] = 4 if n == now else 2 if n < now else 3
        frames.append(bytes(frame))
    write_gif("lyrics.gif", frames, cols, rows, 2, palette, [170] * len(frames))


PICTURES = {"hero": hero, "skies": skies, "moons": moons, "lyrics": lyrics}

if __name__ == "__main__":
    for wanted in sys.argv[1:] or PICTURES:
        PICTURES[wanted]()
