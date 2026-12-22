"""A tiny TrueType reader for the tests: just enough to check what tools/ledfont.py writes (standard library only)."""
import struct


class TTF:
    def __init__(self, path):
        with open(path, "rb") as f:
            self.data = f.read()
        count = struct.unpack(">H", self.data[4:6])[0]
        self.tables = {}
        for i in range(count):
            tag, _check, offset, length = struct.unpack(">4sLLL", self.data[12 + 16 * i:28 + 16 * i])
            self.tables[tag.decode("latin-1")] = (offset, length)

    def table(self, tag):
        offset, length = self.tables[tag]
        return self.data[offset:offset + length]

    def cmap(self):
        """Code point -> glyph id, from the (3, 1) format 4 subtable."""
        data = self.table("cmap")
        count = struct.unpack(">H", data[2:4])[0]
        for i in range(count):
            platform, encoding, offset = struct.unpack(">HHL", data[4 + 8 * i:12 + 8 * i])
            if (platform, encoding) == (3, 1):
                break
        else:
            raise AssertionError("no (3, 1) cmap subtable")
        sub = data[offset:]
        assert struct.unpack(">H", sub[0:2])[0] == 4, "cmap subtable is not format 4"
        segs = struct.unpack(">H", sub[6:8])[0] // 2
        ends = struct.unpack(">%dH" % segs, sub[14:14 + 2 * segs])
        base = 16 + 2 * segs
        starts = struct.unpack(">%dH" % segs, sub[base:base + 2 * segs])
        deltas = struct.unpack(">%dh" % segs, sub[base + 2 * segs:base + 4 * segs])
        ranges = struct.unpack(">%dH" % segs, sub[base + 4 * segs:base + 6 * segs])
        out = {}
        for start, end, delta, rng in zip(starts, ends, deltas, ranges):
            assert rng == 0, "idRangeOffset is not used by ledfont"
            for code in range(start, end + 1):
                if code != 0xFFFF:
                    out[code] = (code + delta) & 0xFFFF
        return out

    def advance(self, gid):
        metrics = struct.unpack(">H", self.table("hhea")[34:36])[0]
        hmtx = self.table("hmtx")
        index = min(gid, metrics - 1)
        return struct.unpack(">H", hmtx[4 * index:4 * index + 2])[0]

    def glyph(self, gid):
        """(number of contours, xMin, yMin, xMax, yMax), or None for an empty glyph."""
        long_loca = struct.unpack(">h", self.table("head")[50:52])[0] == 1
        loca = self.table("loca")
        if long_loca:
            start, end = struct.unpack(">LL", loca[4 * gid:4 * gid + 8])
        else:
            start, end = (2 * v for v in struct.unpack(">HH", loca[2 * gid:2 * gid + 4]))
        if start == end:
            return None
        return struct.unpack(">hhhhh", self.table("glyf")[start:start + 10])
