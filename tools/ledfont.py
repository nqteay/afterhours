#!/usr/bin/env python3
"""Builds the Nateay LED font from the LED glyphs, with the Python standard library only.

    python3 tools/ledfont.py      reads src/led-glyphs.json and writes src/fonts/nateay-led.ttf

Each glyph is seven rows of "0"/"1", top row first, like Tab's PixelFont; an accented letter has two more on top, and one
with a tail has the rows below the line after a "|". Every lit pixel becomes one rounded square dot,
78 units wide on a 100-unit grid, with corners rounded by a fifth of the dot as in Tab's PixelGrid. The seventh row
sits on the baseline. Lowercase letters show the uppercase glyphs, and typographic twins (curly quotes, the en dash,
no-break spaces) their plain ones; Cyrillic and Greek letters that look like Latin ones share their drawing. The output is the same bytes for the same glyphs,
so a test can tell when the committed font is out of date.
"""
import json
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAMILY = "Nateay LED"
UPM, PIXEL, DOT = 1000, 100, 78
RADIUS = round(DOT * 0.2)
ASCENT, DESCENT = 800, 200
TWINS = {"'": "‘’‚′", '"': "“”„″", "-": "‐‑–−", " ": "\u00a0\u2002\u2009\u200a\u202f", "~": "∼", "I": "ı"}
# Cyrillic and Greek capitals that look exactly like a letter that's already drawn.
LOOKALIKES = {"A": "АΑ", "B": "ВΒ", "C": "С", "E": "ЕΕ", "H": "НΗ", "I": "ІΙ", "J": "Ј", "K": "КΚ", "M": "МΜ", "N": "Ν", "O": "ОΟ", "P": "РΡ",
              "S": "Ѕ", "T": "ТΤ", "X": "ХΧ", "Y": "Υ", "Z": "Ζ", "Ë": "Ё", "È": "Ѐ", "Ï": "ЇΪ", "Ÿ": "Ϋ", "Á": "Ά", "É": "Έ", "Í": "Ί",
              "Ó": "Ό", "Ý": "Ύ", "Г": "Γ", "П": "Π", "Ф": "Φ", "Σ": "ς"}
STAMP = 3848774400  # 2026-12-16 00:00 UTC in seconds since 1904: a fixed date keeps the output reproducible


def dot_contour(x0, y0):
    """One rounded square, clockwise, as (x, y, on_curve) points: two on-curve points per side, one off per corner."""
    x1, y1, r = x0 + DOT, y0 + DOT, RADIUS
    return [(x0, y0 + r, 1), (x0, y1 - r, 1), (x0, y1, 0), (x0 + r, y1, 1), (x1 - r, y1, 1), (x1, y1, 0),
            (x1, y1 - r, 1), (x1, y0 + r, 1), (x1, y0, 0), (x1 - r, y0, 1), (x0 + r, y0, 1), (x0, y0, 0)]


def glyph_data(rows, line):
    """The glyf record for one glyph (empty bytes if nothing is lit) and its bounding box. Row `line` sits on the baseline."""
    contours = []
    for r, row in enumerate(rows):
        for c, bit in enumerate(row):
            if bit == "1":
                contours.append(dot_contour(c * PIXEL, (line - r) * PIXEL))
    if not contours:
        return b"", None
    points = [p for contour in contours for p in contour]
    box = (min(p[0] for p in points), min(p[1] for p in points), max(p[0] for p in points), max(p[1] for p in points))
    ends, total = [], 0
    for contour in contours:
        total += len(contour)
        ends.append(total - 1)
    flags = bytes(p[2] for p in points)  # bit 0 = on curve; coordinates are plain 16-bit deltas
    xs, ys, px, py = [], [], 0, 0
    for x, y, _ in points:
        xs.append(x - px)
        ys.append(y - py)
        px, py = x, y
    data = (struct.pack(">hhhhh", len(contours), *box) + struct.pack(">%dH" % len(ends), *ends) + struct.pack(">H", 0)
            + flags + struct.pack(">%dh" % len(xs), *xs) + struct.pack(">%dh" % len(ys), *ys))
    return data + b"\0" * (-len(data) % 4), box


def cmap_table(mapping):
    """A cmap with one Windows Unicode (3, 1) format 4 subtable; runs of codes with consecutive glyphs share a segment."""
    segments = []
    for code in sorted(mapping):
        delta = (mapping[code] - code) % 0x10000
        if segments and segments[-1][1] == code - 1 and segments[-1][2] == delta:
            segments[-1][1] = code
        else:
            segments.append([code, code, delta])
    segments.append([0xFFFF, 0xFFFF, 1])
    count = len(segments)
    power = 1 << (count.bit_length() - 1)
    body = struct.pack(">HHHHHHH", 4, 0, 0, 2 * count, 2 * power, power.bit_length() - 1, 2 * count - 2 * power)
    body += struct.pack(">%dH" % count, *(s[1] for s in segments)) + struct.pack(">H", 0)
    body += struct.pack(">%dH" % count, *(s[0] for s in segments))
    body += struct.pack(">%dH" % count, *(s[2] for s in segments))
    body += struct.pack(">%dH" % count, *([0] * count))
    body = body[:2] + struct.pack(">H", len(body)) + body[4:]
    return struct.pack(">HHHHL", 0, 1, 3, 1, 12) + body


def name_table():
    names = {1: FAMILY, 2: "Regular", 3: FAMILY + " Regular 1.0", 4: FAMILY, 5: "Version 1.000", 6: "NateayLED-Regular"}
    records, storage = b"", b""
    for name_id, text in names.items():
        raw = text.encode("utf-16-be")
        records += struct.pack(">HHHHHH", 3, 1, 0x409, name_id, len(raw), len(storage))
        storage += raw
    return struct.pack(">HHH", 0, len(names), 6 + len(records)) + records + storage


def checksum(data):
    data += b"\0" * (-len(data) % 4)
    return sum(struct.unpack(">%dL" % (len(data) // 4), data)) & 0xFFFFFFFF


def build_font(glyphs, out_path):
    """Writes a TrueType font holding every glyph in `glyphs` (character -> "rrrrr/...|..." rows)."""
    order = list(glyphs)
    advances, boxes, records = [6 * PIXEL], [None], [b""]  # glyph 0 is an empty .notdef
    for ch in order:
        body, _, below = glyphs[ch].partition("|")
        rows = body.split("/")
        line = len(rows) - 1
        data, box = glyph_data(rows + (below.split("/") if below else []), line)
        advances.append((len(rows[0]) + 1) * PIXEL)
        boxes.append(box)
        records.append(data)
    mapping = {ord(ch): i + 1 for i, ch in enumerate(order)}
    for ch in order:
        if ch.isupper() and len(ch.lower()) == 1:
            mapping.setdefault(ord(ch.lower()), mapping[ord(ch)])
        alike = LOOKALIKES.get(ch, "")
        for twin in TWINS.get(ch, "") + alike + alike.lower():
            mapping.setdefault(ord(twin), mapping[ord(ch)])

    loca, offset = [], 0
    for data in records:
        loca.append(offset)
        offset += len(data)
    loca.append(offset)
    inked = [(adv, box) for adv, box in zip(advances, boxes) if box]
    x_min, y_min = min(b[0] for _, b in inked), min(b[1] for _, b in inked)
    x_max, y_max = max(b[2] for _, b in inked), max(b[3] for _, b in inked)
    max_contours = max(struct.unpack(">h", r[:2])[0] for r in records if r)
    max_points = 12 * max_contours  # every contour is one 12-point dot
    count = len(records)

    tables = {
        "head": struct.pack(">HHlLLHHqqhhhhHHhhh", 1, 0, 0x10000, 0, 0x5F0F3CF5, 0x0009, UPM, STAMP, STAMP,
                            x_min, y_min, x_max, y_max, 0, 8, 2, 1, 0),
        "hhea": struct.pack(">HHhhhHhhhhhhhhhhhH", 1, 0, ASCENT, -DESCENT, 0, max(advances),
                            min(b[0] for _, b in inked), min(adv - b[2] for adv, b in inked),
                            max(b[2] for _, b in inked), 1, 0, 0, 0, 0, 0, 0, 0, count),
        "maxp": struct.pack(">LHHHHHHHHHHHHHH", 0x10000, count, max_points, max_contours, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0),
        "OS/2": struct.pack(">HhHHHhhhhhhhhhhh10s4L4sHHHhhhHHLLhhHHH", 4, sum(advances) // len(advances), 400, 5, 0,
                            650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0, b"\0" * 10, 0b11, 1 << 13, 0, 0, b"NTAY",
                            0x40, min(mapping), min(max(mapping), 0xFFFF), ASCENT, -DESCENT, 0, ASCENT, DESCENT, 1, 0,
                            y_max, y_max, 0, 32, 0),
        "hmtx": b"".join(struct.pack(">Hh", adv, box[0] if box else 0) for adv, box in zip(advances, boxes)),
        "cmap": cmap_table(mapping),
        "loca": struct.pack(">%dL" % len(loca), *loca),
        "glyf": b"".join(records),
        "name": name_table(),
        "post": struct.pack(">LlhhLLLLL", 0x30000, 0, -100, 50, 0, 0, 0, 0, 0),
    }

    tags = sorted(tables)
    power = 1 << (len(tags).bit_length() - 1)
    header = struct.pack(">LHHHH", 0x10000, len(tags), 16 * power, power.bit_length() - 1, 16 * len(tags) - 16 * power)
    directory, body = b"", b""
    offset = len(header) + 16 * len(tags)
    for tag in tags:
        data = tables[tag]
        directory += struct.pack(">4sLLL", tag.encode("latin-1"), checksum(data), offset + len(body), len(data))
        body += data + b"\0" * (-len(data) % 4)
    font = bytearray(header + directory + body)
    head_at = struct.unpack(">L", directory[16 * tags.index("head") + 8:16 * tags.index("head") + 12])[0]
    font[head_at + 8:head_at + 12] = struct.pack(">L", (0xB1B0AFBA - checksum(bytes(font))) & 0xFFFFFFFF)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(font)


if __name__ == "__main__":
    with open(os.path.join(ROOT, "src", "led-glyphs.json"), encoding="utf-8") as f:
        build_font(json.load(f), os.path.join(ROOT, "src", "fonts", "nateay-led.ttf"))
    sys.stdout.write("wrote src/fonts/nateay-led.ttf\n")
