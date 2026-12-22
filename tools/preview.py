#!/usr/bin/env python3
"""Writes docs/preview.gif: ten seconds of the night sky, drawn by the theme's own code (src/js), for the README.

    python3 tools/preview.py

Runs scene.js under macOS's JavaScriptCore (osascript) and writes the GIF itself: standard library only. Each frame
stores only the pixels that changed.
"""
import os
import struct
import subprocess
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COLS, ROWS, SCALE, FPS, SECONDS = 480, 190, 2, 10, 10

SCRIPT = """
var scene = sceneMake(%d, %d, { sun: null, moon: { x: 0.62, y: 0.27, phase: 0.5 }, stars: 1, lift: 0, warmth: 0 });
var from = 0;
for (var t = 0; t < 900 && !from; t += 0.1) if (sceneShootingStars(scene, t).length > 1) from = t - 4;
var shades = [], names = {}, out = [];
for (var f = 0; f < %d; f++) {
  var grid = sceneFrame(scene, from + f / %d), line = "";
  for (var i = 0; i < grid.length; i++) {
    if (names[grid[i]] === undefined) { names[grid[i]] = String.fromCharCode(65 + shades.length); shades.push(skyColor(grid[i], 0).join(",")); }
    line += names[grid[i]];
  }
  out.push(line);
}
shades.join(" ") + "\\n" + out.join("\\n");
"""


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


def main():
    js = "".join(open(os.path.join(ROOT, "src", "js", name), encoding="utf-8").read() + "\n" for name in ("places.js", "sky.js", "scene.js"))
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "preview.js")
        with open(path, "w", encoding="utf-8") as f:
            f.write(js + SCRIPT % (COLS, ROWS, FPS * SECONDS, FPS))
        lines = subprocess.run(["osascript", "-l", "JavaScript", path], check=True, capture_output=True, text=True).stdout.split("\n")
    palette = [tuple(int(v) for v in c.split(",")) for c in lines[0].split(" ")]
    bits, clear_pixel = 5, 31
    colours = b"".join(bytes(palette[i]) if i < len(palette) else b"\0\0\0" for i in range(1 << bits))
    width, height = COLS * SCALE, ROWS * SCALE
    gif = [b"GIF89a", struct.pack("<HHBBB", width, height, 0x80 | 0x70 | (bits - 1), 0, 0), colours,
           b"\x21\xff\x0bNETSCAPE2.0\x03\x01\0\0\0"]
    last = None
    for line in lines[1:FPS * SECONDS + 1]:
        frame = bytes(ord(ch) - 65 for ch in line)
        rows = []
        for y in range(ROWS):
            row = frame[y * COLS:(y + 1) * COLS]
            if last is not None:
                old = last[y * COLS:(y + 1) * COLS]
                row = bytes(clear_pixel if a == b else a for a, b in zip(row, old))
            rows.append(b"".join(bytes([p]) * SCALE for p in row) * SCALE)
        last = frame
        data = lzw(b"".join(rows), bits)
        gif.append(b"\x21\xf9\x04" + struct.pack("<BHB", 0x05, 100 // FPS, clear_pixel) + b"\0")
        gif.append(b"\x2c" + struct.pack("<HHHHB", 0, 0, width, height, 0) + bytes([bits]))
        gif.extend(bytes([len(data[i:i + 255])]) + data[i:i + 255] for i in range(0, len(data), 255))
        gif.append(b"\0")
    gif.append(b"\x3b")
    out = os.path.join(ROOT, "docs", "preview.gif")
    with open(out, "wb") as f:
        f.write(b"".join(gif))
    print("wrote docs/preview.gif (%d frames, %d KB)" % (FPS * SECONDS, os.path.getsize(out) // 1024))


if __name__ == "__main__":
    main()
