#!/usr/bin/env python3
"""Draws the README's pictures into docs/art/, with the theme's own code (src/js) and LED letters (src/led-glyphs.json).

    python3 tools/readme_art.py              all of them
    python3 tools/readme_art.py hero moons   only these

- hero.gif: the night sky in motion, with the name in LED letters.
- skies.png: the same place at sunrise, noon, sunset and night.
- moons.png: the moon through a month.
- lyrics.gif: the LED lyrics board, lighting up as it's sung (made-up lyrics).
- sings.gif: the full-screen lyrics: the song's cover over the lake, and beside it the line being sung and the next one, mirrored in the water.
- fullscreen.png: the full screen's artwork mode, as the built theme shows it in Google Chrome (run tools/build.py first).

The songs, the words and the covers are made up. The pictures are computed by macOS's JavaScriptCore (osascript); the GIF and PNG
files are written here. Standard library only.
"""
import json
import multiprocessing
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


def gif_frame(job):
    """One frame of a GIF: only the box around what has changed since the last one, and in it only what has."""
    frame, before, cols, rows, scale, delay, bits = job
    same, top, bottom, left, right = (1 << bits) - 1, 0, rows, 0, cols
    grid = [frame[y * cols:(y + 1) * cols] for y in range(rows)]
    if before is not None:
        last = [before[y * cols:(y + 1) * cols] for y in range(rows)]
        changed = [y for y in range(rows) if grid[y] != last[y]] or [0]
        top, bottom = changed[0], changed[-1] + 1
        columns = [x for x in range(cols) if any(grid[y][x] != last[y][x] for y in changed)] or [0]
        left, right = columns[0], columns[-1] + 1
    lines = []
    for y in range(top, bottom):
        row = grid[y][left:right]
        if before is not None:
            row = bytes(same if a == b else a for a, b in zip(row, last[y][left:right]))
        lines.append(b"".join(bytes([p]) * scale for p in row) * scale)
    data = lzw(b"".join(lines), bits)
    out = [b"\x21\xf9\x04" + struct.pack("<BHB", 0x05, delay, same) + b"\0",
           b"\x2c" + struct.pack("<HHHHB", left * scale, top * scale, (right - left) * scale, (bottom - top) * scale, 0) + bytes([bits])]
    out.extend(bytes([len(data[i:i + 255])]) + data[i:i + 255] for i in range(0, len(data), 255))
    return b"".join(out) + b"\0"


def write_gif(name, frames, cols, rows, scale, palette, delays, bits=5):
    """`frames` are bytes of palette numbers, `delays` their hundredths of a second. The last of the palette's 2 ** `bits` places stands
    for "unchanged"."""
    colours = b"".join(bytes(palette[i]) if i < len(palette) else b"\0\0\0" for i in range(1 << bits))
    head = [b"GIF89a", struct.pack("<HHBBB", cols * scale, rows * scale, 0x80 | 0x70 | (bits - 1), 0, 0), colours, b"\x21\xff\x0bNETSCAPE2.0\x03\x01\0\0\0"]
    with multiprocessing.Pool() as pool:
        packed = pool.map(gif_frame, [(frame, before, cols, rows, scale, delay, bits) for frame, before, delay in zip(frames, [None] + frames[:-1], delays)])
    save(name, b"".join(head + packed) + b"\x3b")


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


# A made-up cover: a paper boat on the bay at dusk.
DUSK = [(36, 22, 58), (122, 46, 77), (255, 154, 90), (255, 226, 176), (26, 14, 38), (246, 241, 232), (214, 190, 178)]


def paper_boat(size):
    """The cover as rows of numbers into DUSK, `size` pixels square."""
    rows, unit = [], size / 110
    for py in range(size):
        row = []
        for px in range(size):
            x, y = (px + 0.5) / unit, (py + 0.5) / unit
            band = y / 26 + ((px + py) % 2) * 0.45 * (abs((y % 26) - 13) > 7)  # the sky's three colours, dithered where they meet
            c = min(2, int(band)) if y < 70 else 4
            if (x - 55) ** 2 + (y - 60) ** 2 < 17 ** 2 and y < 70:
                c = 3
            if y >= 70 and int(y - 70) % 5 == 2 and abs(x - 55) < 21 - (y - 70) * 0.35 + 6 * ((int(y) * 7) % 3 - 1):
                c = 2 if y < 88 else 1
            if 78 <= y <= 93 and 27 + (y - 78) * 0.95 <= x <= 83 - (y - 78) * 0.95:  # the hull
                c = 5 if x < 55 + (y - 78) * 0.2 else 6
            if 50 <= y < 79 and abs(x - 55) <= (y - 50) * 0.5:  # the sail
                c = 5 if x < 55 else 6
            row.append(c)
        rows.append(row)
    return rows


def sings():
    """The big view in lyrics mode, as runtime.js lays it out, at sunset: what's drawn in the sky's own cells comes from scene.js."""
    song = [(0.5, 1.7, "PAPER BOATS ON THE BAY"), (2.8, 1.7, "COUNT THE LIGHTS AGAIN"), (5.1, 1.4, "NOBODY HOME YET"), (7.1, 1.6, "LEAVE THE RADIO ON")]
    cols, rows, unit, fps, seconds, early, step, drift = 480, 270, 216, 12.5, 9, 0.3, 0.48, 0.85
    times = [i / fps for i in range(int(seconds * fps))]
    size = 117  # the cover, in cells: sceneStand's answer, which is checked below
    left, floor, roof = 2 * (29 + size + 12), 2 * (39 + size), 2 * 39  # in the picture's pixels, two to a cell
    line_y, next_y = floor - 21 - 17 - 28, floor - 21
    frames, lit = [], lit_letters(song, times)
    out = lambda x: 1 - (1 - max(0, min(1, x))) ** 3
    for t, letters in zip(times, lit):  # every text at that moment: words, left, top, dot, how bright (lit, to come), letters lit
        now = max([i for i, line in enumerate(song) if line[0] - early <= t] or [len(song) - 1])
        since = (t - song[now][0] + early) % seconds
        up, away = out(since / step), since / drift
        words = [("NIGHT DRIVE", left, roof, 3, 244, 244, 99), ("MARA VALE", left, roof + 35, 2, 200, 200, 99)]
        if away < 1:
            words.append((song[now - 1][2], left, line_y - round(45 * out(since / step) + 8 * away), 4, 244 * (1 - away), 0, 99))
        words.append((song[now][2], left, line_y + (next_y - line_y) * (1 - up), 3 + up, 244, 176, letters[now]))
        rise = out((since - 0.14) / 0.6)
        words.append((song[(now + 1) % len(song)][2], left, next_y + 15 * (1 - rise), 3, 190 * rise, 0, 99))
        frames.append([w for w in words if w[4] > 24])
    art = paper_boat(size)
    # fourteen greys for the sky, in the sunset's colours; for each of the cover's colours the same greys tinted, for its reflection
    sky = javascript("""
var glyphs = %s, state = { sun: { x: 0.78, y: 0.55 }, moon: null, stars: 0, lift: 0.4, warmth: 1 }, scene = sceneMake(%d, %d, state, %d), out = [];
var colours = %s, art = "%s", picture = sceneStand(scene.cols, scene.unit, 1), place = sceneWords(scene.cols, picture), pixels = [], frames = %s;
var letters = { x: place.x, y: place.roof - 6, wide: place.wide, high: scene.lake - place.roof + 6, light: null, hue: null };
for (var p = 0; p < art.length; p++) pixels.push.apply(pixels, colours[+art[p]].concat(255));
if (picture.wide * picture.high !== art.length) throw new Error("the cover should be " + picture.wide + " cells wide");
sceneSee(picture, pixels);
scene.things = [picture, letters];
frames.forEach(function (words, f) {
  var ink = new Float32Array(letters.wide * letters.high * 4), quiet = [];
  words.forEach(function (word) { /* the letters as the lake sees them */
    var text = word[0], dot = word[3], x = 0;
    if (word[4] > 100) quiet.push([word[1] / 2, word[2] / 2, (word[1] + text.length * 6 * dot) / 2, (word[2] + 7 * dot) / 2].concat(dot < 3 || word[2] < 120 ? [0.4, 0.05] : []));
    text.split("").forEach(function (letter, n) {
      var bits = glyphs[letter].split("/"), strong = 255 * (n < word[6] ? word[4] / 244 : 0.42);
      bits.forEach(function (row, r) { row.split("").forEach(function (bit, c) {
        if (bit !== "1") return;
        for (var py = 0; py < dot; py++) for (var px = 0; px < dot; px++) {
          var cx = ((word[1] + (x + c) * dot + px) >> 1) - letters.x, cy = ((word[2] + r * dot + py) >> 1) - letters.y;
          if (cx >= 0 && cx < letters.wide && cy >= 0 && cy < letters.high) ink[(cy * letters.wide + cx) * 4 + 3] += strong * 0.7 / 4;
        }
      }); });
      x += bits[0].length + 1;
    });
  });
  sceneSpell(letters, ink);
  sceneHush(scene, quiet, !f);
  var grid = sceneFrame(scene, 160 + f / %s), line = ""; /* no cloud on the sun */
  for (var i = 0; i < grid.length; i++) line += String.fromCharCode(200 + Math.round(grid[i] / 255 * 13) + (scene.tint[i] ? 14 + 14 * art[(scene.tint[i] & 0xffffff) - 1] : 0));
  out.push(line);
});
var paint = [];
for (var c = -1; c < colours.length; c++) for (var g = 0; g < 14; g++) {
  var grey = Math.round(g / 13 * 255), most = c < 0 ? 0 : Math.max.apply(null, colours[c]);
  paint.push(c < 0 ? skyColor(grey, 1) : colours[c].map(function (v) { return Math.round(grey * v / most); }));
}
JSON.stringify([paint, picture.x, picture.y, place.x]) + "\\n" + out.join("\\n");""" % (json.dumps({k: GLYPHS[k] for k in GLYPHS if k == " " or k.isalpha() and k.isascii()}), cols, rows, unit, json.dumps(DUSK),
        "".join(str(c) for row in art for c in row), json.dumps(frames), fps)).split("\n")
    paint, x0, y0, column = json.loads(sky[0])
    assert [x0, y0, 2 * column] == [29, 39, left], "the cover or the words stand somewhere else now: %s" % sky[0][-20:]
    greys = [60, 78, 96, 114, 132, 150, 163, 176, 190, 200, 212, 224, 234, 244]
    palette = [tuple(c) for c in paint] + DUSK + [(g, g, g) for g in greys]
    first = len(paint) + len(DUSK)
    with multiprocessing.Pool() as pool:
        frames = pool.map(sung_frame, [(picture, words, art, len(paint), greys, first, x0, y0, cols, rows) for picture, words in zip(sky[1:], frames)])
    frames = frames[16:] + frames[:16]  # whoever has motion switched off sees only the first one, so it's in the middle of a line
    write_gif("sings.gif", frames, cols * 2, rows * 2, 1, palette, [round(100 / fps)] * len(frames), bits=8)


def sung_frame(job):
    """One picture of it: the sky's cells, two pixels wide, the cover, and the words in LED dots, with a little light around the lit ones."""
    picture, words, art, covers, greys, first, x0, y0, cols, rows = job
    lake, wide = bytearray(ord(c) - 200 for c in picture), cols * 2
    last = len(art) - 1
    for y, row in enumerate(art):
        for x, c in enumerate(row):
            if min(x, last - x) + min(y, last - y) > 2:  # round corners
                lake[(y0 + y) * cols + x0 + x] = covers + c
    out = bytearray()
    for y in range(rows):
        line = bytes(v for p in lake[y * cols:(y + 1) * cols] for v in (p, p))
        out += line + line
    for text, left, top, dot, bright, later, lit in words:
        spots, size = [], max(2, round(dot * 0.78))
        for r, row in enumerate(led(text)):
            for c, bit in enumerate(row):
                if bit == "1":
                    spots.append((round(left + c * dot), round(top + r * dot), bright if c // 6 < lit else later))
        for reach, more in ((5, 1), (3, 2)):  # the glow: the sky's own next shades, around the lit letters
            glow = {(x + dx, y + dy) for x, y, v in spots if v > 225 for dx in range(-reach, size + reach) for dy in range(-reach, size + reach)
                    if max(0, -dx, dx - size + 1) ** 2 + max(0, -dy, dy - size + 1) ** 2 <= reach * reach}
            for x, y in glow:
                if out[y * wide + x] < 14:
                    out[y * wide + x] = min(9, out[y * wide + x] + more) if out[y * wide + x] < 9 else out[y * wide + x]
        for x, y, v in spots:
            shade = first + min(range(len(greys)), key=lambda i: abs(greys[i] - v))
            for dy in range(size):
                out[(y + dy) * wide + x:(y + dy) * wide + x + size] = bytes([shade]) * size
    return bytes(out)


CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PAGE = """<!DOCTYPE html><html class="encore-dark-theme"><head><meta charset="utf-8"><link rel="stylesheet" href="%(theme)s/user.css"><style>body { margin: 0; overflow: hidden }</style></head>
<body><div class="Root__top-container" style="position: relative; height: 100vh"><div style="position: absolute; inset: 8px; overflow: hidden"><div data-overlayscrollbars-viewport style="height: 100%%; overflow: hidden">
<div class="_globalTranslateSubtitlesForBelowFoldCards" style="height: 100%%"><div><img src="%(cover)s"></div></div></div></div>
<div data-testid="now-playing-widget-v2" style="position: absolute; left: -999px; width: 300px"><img src="%(cover)s" width="64"><a data-testid="context-item-link">Night drive</a><span data-testid="now-playing-widget-v2-byline">Mara Vale</span></div></div>
<script>window.NATEAY_DEBUG_TIME = new Date(2026, 11, 13, 19, 40).getTime();</script><script src="%(theme)s/theme.js"></script></body></html>"""
NIGHT_DRIVE = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="1400"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#160b2e"/><stop offset=".5" stop-color="#7a2e4d"/><stop offset=".7" stop-color="#ff9a5a"/></linearGradient>
<linearGradient id="r" x2="0" y2="1"><stop offset="0" stop-color="#3a1c3f"/><stop offset="1" stop-color="#0d0616"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><circle cx="50" cy="58" r="17" fill="#ffe2b0"/>
<path d="M0 70L16 54 27 64 40 50 52 66 66 56 80 66 100 52V100H0z" fill="#2a1533"/><path d="M0 74H100V100H0z" fill="#120818"/><path d="M48.6 74h2.8L74 100H26z" fill="url(#r)"/>
<path d="M49.8 75.500h.4l.2 3h-.8zM49.600 81h.8l.5 4.500h-1.800zM49.200 89h1.600l1 8h-3.600z" fill="#ffe2b0"/></svg>"""


def fullscreen():
    from urllib.parse import quote
    with tempfile.TemporaryDirectory() as tmp:
        page = os.path.join(tmp, "page.html")
        with open(os.path.join(tmp, "view.html"), "w", encoding="utf-8") as f:
            f.write(PAGE % {"theme": "file://" + quote(os.path.join(ROOT, "theme")), "cover": "data:image/svg+xml," + quote(NIGHT_DRIVE)})
        with open(page, "w", encoding="utf-8") as f:  # a frame of a fixed size: headless Chrome changes the window's at the moment it takes the picture
            f.write('<!DOCTYPE html><style>body { margin: 0; overflow: hidden }</style><iframe src="view.html" width="1440" height="900" style="border: 0; display: block"></iframe>')
        os.makedirs(OUT, exist_ok=True)
        # with reduced motion everything is in its place at once; a crescent moon and the Milky Way over New York
        subprocess.run([CHROME, "--headless=new", "--use-mock-keychain", "--user-data-dir=" + os.path.join(tmp, "profile"), "--allow-file-access-from-files", "--hide-scrollbars",
                        "--force-prefers-reduced-motion", "--force-device-scale-factor=2", "--window-size=1440,900", "--virtual-time-budget=6000",
                        "--screenshot=" + os.path.join(OUT, "fullscreen.png"), "file://" + quote(page)], check=True, capture_output=True, env=dict(os.environ, TZ="America/New_York"))
    print("wrote docs/art/fullscreen.png (%d KB)" % (os.path.getsize(os.path.join(OUT, "fullscreen.png")) // 1024))


PICTURES = {"hero": hero, "skies": skies, "moons": moons, "lyrics": lyrics, "sings": sings, "fullscreen": fullscreen}

if __name__ == "__main__":
    for wanted in sys.argv[1:] or PICTURES:
        PICTURES[wanted]()
