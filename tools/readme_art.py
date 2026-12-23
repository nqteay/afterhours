#!/usr/bin/env python3
"""Draws the README's pictures into docs/art/, with the theme's own code (src/js) and LED letters (src/led-glyphs.json).

    python3 tools/readme_art.py              all of them
    python3 tools/readme_art.py hero moons   only these

- hero.gif: the night sky in motion, with the name in LED letters.
- skies.png: the same place at sunrise, noon, sunset and night.
- moons.png: the moon through a month.
- lyrics.gif: the LED lyrics board, lighting up as it's sung (made-up lyrics).
- sings.gif: the full-screen lyrics when the mouse rests: the sky, and the line being sung on a sign under the lake.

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
    code = "".join(open(os.path.join(ROOT, "src", "js", name), encoding="utf-8").read() + "\n" for name in ("places.js", "sky.js", "scene.js", "lyrics.js"))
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
        grid = [frame[y * cols:(y + 1) * cols] for y in range(rows)]
        top, bottom, left, right = 0, rows, 0, cols
        if last is not None:  # just the box around what changed, and in it only what changed
            changed = [y for y in range(rows) if grid[y] != last[y]] or [0]
            top, bottom = changed[0], changed[-1] + 1
            columns = [x for x in range(cols) if any(grid[y][x] != last[y][x] for y in changed)] or [0]
            left, right = columns[0], columns[-1] + 1
        lines = []
        for y in range(top, bottom):
            row = grid[y][left:right]
            if last is not None:
                row = bytes(same if a == b else a for a, b in zip(row, last[y][left:right]))
            lines.append(b"".join(bytes([p]) * scale for p in row) * scale)
        last = grid
        data = lzw(b"".join(lines), bits)
        gif.append(b"\x21\xf9\x04" + struct.pack("<BHB", 0x05, delay, same) + b"\0")
        gif.append(b"\x2c" + struct.pack("<HHHHB", left * scale, top * scale, (right - left) * scale, (bottom - top) * scale, 0) + bytes([bits]))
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
var scene = sceneMake(%d, %d, { sun: null, moon: { x: 0.905, y: 0.40, phase: 0.17, lean: 0.75 }, stars: 1, lift: 0, warmth: 0 }), from = 0, out = [];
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
var C = %d, R = %d, M = { x: 0.74, y: 0.40, phase: 0.17, lean: 0.75 };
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
    phases, r, cell, rows = [0.085, 0.15, 0.25, 0.34, 0.5, 0.66, 0.75, 0.85, 0.915], 17, 53, 62
    text = javascript("""
var r = %d;
%s.map(function (p) {
  var out = "", lean = 0.9 * Math.sin(2 * Math.PI * p) * Math.abs(Math.cos(Math.PI * p)); /* young moons lean one way, old ones the other */
  for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) {
    var d = Math.hypot(x, y), v = d > r + 0.5 ? 0 : _sceneStep(r + 0.6, r - 0.6, d) * _sceneMoon(x / r, y / r, p, lean);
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


# The sign's greys go from 0 to 244 in 31 steps, which is all a GIF of 32 colours has room for (the last one means "unchanged").
STEPS = 30


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def lit_letters(song, times):
    """For each moment, how many letters of each line are lit, by the theme's own timing. `song` is (start, seconds sung, words)."""
    return json.loads(javascript("""JSON.stringify(%s.map(function (t) {
  return %s.map(function (line) { return lyricLit(line[2], (t - line[0]) / line[1]); });
}));""" % (json.dumps(times), json.dumps(song))))


def words_on(board, text, x, y, grey):
    """Lights a line's dots on a board of greys (rows of dots). `grey` is asked for each letter; bright dots spill a little light."""
    high, wide, bright = len(board), len(board[0]), []
    for r, bits in enumerate(led(text)):
        for c, bit in enumerate(bits):
            if bit == "1" and 0 <= y + r < high and 0 <= x + c < wide:
                value = grey(c // 6)
                board[y + r][x + c] = max(board[y + r][x + c], value)
                if value > 170:
                    bright.append((x + c, y + r))
    for cx, cy in bright:
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1)):
            if 0 <= cy + dy < high and 0 <= cx + dx < wide and board[cy + dy][cx + dx] < 44:
                board[cy + dy][cx + dx] = min(44, board[cy + dy][cx + dx] + 10)


def pause_on(board, x, y, filled, off):
    """The three dots of an instrumental part, `filled` from 0 to 1."""
    for d in range(3):
        for r, bits in enumerate(("01110", "11111", "11111", "11111", "01110")):
            for c, bit in enumerate(bits):
                if bit == "1" and 0 <= y + 1 + r < len(board):
                    board[y + 1 + r][x + d * 8 + c] = 244 if d * 8 + c < filled * 21 else off


def in_cells(board, pitch):
    """A board of dots as rows of palette numbers: each dot is a square with a dark gap to its right and below."""
    out = []
    for row in board:
        line = b"".join(bytes([round(v * STEPS / 244)]) * (pitch - 1) + b"\0" for v in row)
        out += [line] * (pitch - 1) + [bytes(len(line))]
    return out


def lyrics():
    song = [(0.4, 2.0, "CITY LIGHTS IN THE MIRROR"), (2.7, 1.8, "HEADLIGHTS ON THE WATER"), (4.8, 2.6, "\u266a"), (7.6, 1.4, "NOWHERE LEFT TO BE"),
            (9.4, 1.7, "LET IT PLAY (IT PLAY)"), (11.6, 1.8, "COUNTING STARS AGAIN"), (13.9, 1.8, "EVERY WINDOW GLOWING")]
    across, down, pitch, fps, seconds = 160, 72, 3, 10, 13.6
    times = [i / fps for i in range(int(seconds * fps))]
    frames = []
    for t, lit in zip(times, lit_letters(song, times)):
        now = max([i for i, line in enumerate(song) if line[0] <= t] or [0])
        since, board = t - song[now][0], [[20] * across for _ in range(down)]
        at = max(0, now - 1 + ease(since / 0.5))  # the board follows the singer
        for i, (start, sung, text) in enumerate(song):
            y, far = round(29 + (i - at) * 16), i - now
            if not -8 < y < down:
                continue
            rest = {0: 138, 1: 108, 2: 84, 3: 62, -1: 72, -2: 52}.get(far, 42)
            if far == -1:
                rest = round(72 + 172 * (1 - ease(since / 1.2)))  # the line just sung cools down
            if text == "\u266a":
                pause_on(board, 8, y, (t - start) / sung if far == 0 else 0, 84 if far == 0 else rest)
                continue
            quiet = text.find("(") if "(" in text else 999
            words_on(board, text, 8, y, lambda n: round((244 if far == 0 and n < lit[i] else rest) * (0.68 if n >= quiet else 1)))
        fade = [min(1, ease((y + 1) / 14), ease((down - y) / 18)) * ease(min(t + 0.1, seconds - t) / 0.4) for y in range(down)]
        board = [[round(v * fade[y]) for v in row] for y, row in enumerate(board)]
        frames.append(b"".join(in_cells(board, pitch)))
    frames = frames[15:] + frames[:15]  # whoever has motion switched off sees only the first one, so it's in the middle of a line
    write_gif("lyrics.gif", frames, across * pitch, down * pitch, 2, [(round(i * 244 / STEPS),) * 3 for i in range(STEPS + 1)], [100 // fps] * len(frames))


def sings():
    song = [(0.3, 1.9, "PAPER BOATS ON THE BAY"), (2.6, 1.9, "COUNT THE LIGHTS AGAIN"), (4.9, 1.6, "NOBODY HOME YET"), (6.9, 1.8, "LEAVE THE RADIO ON"), (9.0, 1, "PAPER BOATS ON THE BAY")]
    cols, rows, pitch, fps, seconds = 480, 204, 3, 10, 9
    times = [i / fps for i in range(seconds * fps)]
    # fourteen greys for the sky, in the sunset's colours, and the sign's own after them
    sky = javascript("""
var state = { sun: { x: 0.7, y: 0.52 }, moon: null, stars: 0, lift: 0.4, warmth: 1 }, scene = sceneMake(%d, %d, state), out = [];
for (var f = 0; f < %d; f++) {
  var grid = sceneFrame(scene, 40 + f / %d), line = "";
  for (var i = 0; i < grid.length; i++) line += String.fromCharCode(65 + Math.round(grid[i] / 255 * 13));
  out.push(line);
}
var paint = [];
for (var g = 0; g < 14; g++) paint.push(skyColor(Math.round(g / 13 * 255), 1));
JSON.stringify(paint) + "\\n" + out.join("\\n");""" % (cols, rows, len(times), fps)).split("\n")
    greys = [3, 6, 9, 12, 16, 20, 26, 34, 44, 60, 78, 104, 122, 138, 200, 244]
    palette = [tuple(c) for c in json.loads(sky[0])] + [(g, g, g) for g in greys]
    nearest = [0 if v < 2 else 14 + min(range(len(greys)), key=lambda i: abs(greys[i] - v)) for v in range(256)]
    across, down, frames = cols // pitch, 34, []
    for t, picture, lit in zip(times, sky[1:], lit_letters(song, times)):
        now = max([i for i, line in enumerate(song) if line[0] <= t] or [0])
        board = [[20] * across for _ in range(down)]
        words_on(board, song[now][2], 12, 5, lambda n: 244 if n < lit[now] else 138)
        words_on(board, song[now + 1][2], 12, 21, lambda n: 104)
        fade = [min(1, (y + 0.5) / 4, (down - y - 0.5) / 4) for y in range(down)]
        board = [[round(v * fade[y] * min(1, (x + 1) / 14, (across - x) / 40)) for x, v in enumerate(row)] for y, row in enumerate(board)]
        cells = []
        for row in board:
            line = b"".join(bytes([nearest[v]]) * (pitch - 1) + b"\0" for v in row)
            cells += [line] * (pitch - 1) + [bytes(len(line))]
        lake = bytearray(ord(c) - 65 for c in picture)
        for y in range(rows - 16, rows):  # the water melts into the black above the sign
            for x in range(cols):
                lake[y * cols + x] = int(lake[y * cols + x] * (rows - y) / 17)
        frames.append(bytes(lake) + b"".join(cells))
    frames = frames[14:] + frames[:14]  # the same here
    write_gif("sings.gif", frames, cols, rows + down * pitch, 2, palette, [100 // fps] * len(frames))


PICTURES = {"hero": hero, "skies": skies, "moons": moons, "lyrics": lyrics, "sings": sings}

if __name__ == "__main__":
    for wanted in sys.argv[1:] or PICTURES:
        PICTURES[wanted]()
