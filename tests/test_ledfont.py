"""The LED glyphs and the Nateay LED font built from them (tools/ledfont.py)."""
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from ttf_reader import TTF  # noqa: E402

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
GLYPHS_PATH = os.path.join(ROOT, "src", "led-glyphs.json")
FONT_PATH = os.path.join(ROOT, "src", "fonts", "nateay-led.ttf")


def load_glyphs():
    with open(GLYPHS_PATH, encoding="utf-8") as f:
        return json.load(f)


class GlyphTests(unittest.TestCase):
    def test_spanish_glyphs_present(self):
        glyphs = load_glyphs()  # a missing letter falls back to another font
        for ch in "ÁÉÍÓÚÜÑ¿¡":
            self.assertIn(ch, glyphs)
            rows = glyphs[ch].split("/")
            self.assertEqual((len(rows), {len(r) for r in rows}), (7, {5}), ch)

    def test_extra_glyphs_present(self):
        glyphs = load_glyphs()
        for ch in "&'(),?\"*":
            rows = glyphs[ch].split("/")
            self.assertEqual(len(rows), 7, ch)
            for row in rows:
                self.assertRegex(row, r"^[01]{5}$", ch)


class FontTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import ledfont
        cls.tmp = tempfile.mkdtemp()
        cls.path = os.path.join(cls.tmp, "led.ttf")
        ledfont.build_font(load_glyphs(), cls.path)
        cls.font = TTF(cls.path)
        cls.cmap = cls.font.cmap()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def test_font_cmap(self):
        for ch in "Aa0& ":
            self.assertIn(ord(ch), self.cmap, ch)
        self.assertEqual(self.cmap[ord("a")], self.cmap[ord("A")])
        self.assertNotEqual(self.cmap[ord("A")], self.cmap[ord("B")])

    def test_contours_equal_lit_pixels(self):
        # A: 01110 10001 10001 11111 10001 10001 10001 = 3+2+2+5+2+2+2; I: 01110 00100x5 01110 = 3+5+3.
        self.assertEqual(self.font.glyph(self.cmap[ord("A")])[0], 18)
        self.assertEqual(self.font.glyph(self.cmap[ord("I")])[0], 11)

    def test_advance(self):
        self.assertEqual(self.font.advance(self.cmap[ord("A")]), 600)  # 5 columns + 1 gap
        self.assertEqual(self.font.advance(self.cmap[ord(" ")]), 400)  # Tab's space is 3 columns
        self.assertEqual(self.font.advance(self.cmap[ord("▲")]), 1000)  # 9 columns + 1 gap

    def test_glyph_bounds(self):
        # I lights columns 1-3: dots start at x=100 and the last ends at 300+78; rows sit on the baseline, 6*100+78 tall.
        self.assertEqual(self.font.glyph(self.cmap[ord("I")])[1:], (100, 0, 378, 678))
        self.assertIsNone(self.font.glyph(self.cmap[ord(" ")]))

    def test_committed_font_is_current(self):
        with open(self.path, "rb") as fresh, open(FONT_PATH, "rb") as committed:
            self.assertEqual(fresh.read(), committed.read(), "run python3 tools/ledfont.py after editing the glyphs")

    @unittest.skipUnless(os.path.exists(CHROME), "needs Google Chrome")
    def test_chrome_loads_font(self):
        """Spotify draws with Chromium: the font must pass its checks and measure 600 units per letter."""
        page = os.path.join(self.tmp, "load.html")
        with open(self.path, "rb") as f:
            data = base64.b64encode(f.read()).decode()
        with open(page, "w") as f:
            f.write("""<!DOCTYPE html><html><body><div id="o">pending</div><script>
new FontFace('L', 'url(data:font/ttf;base64,%s)').load().then(function (face) {
  document.fonts.add(face);
  var c = document.createElement('canvas').getContext('2d');
  c.font = '100px L';
  document.getElementById('o').textContent = 'loaded ' + c.measureText('AAAA').width;
}, function (e) { document.getElementById('o').textContent = 'rejected ' + e; });
</script></body></html>""" % data)
        out = subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom",
                              "file://" + page], capture_output=True, text=True, timeout=60).stdout
        result = re.search(r'<div id="o">([^<]*)</div>', out).group(1)
        self.assertEqual(result, "loaded 240")


if __name__ == "__main__":
    unittest.main()
