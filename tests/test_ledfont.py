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

import ledfont  # noqa: E402
from ttf_reader import TTF  # noqa: E402

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
GLYPHS_PATH = os.path.join(ROOT, "src", "led-glyphs.json")
FONT_PATH = os.path.join(ROOT, "src", "fonts", "nateay-led.ttf")


def load_glyphs():
    with open(GLYPHS_PATH, encoding="utf-8") as f:
        return json.load(f)


class GlyphTests(unittest.TestCase):
    def test_accented_letters_are_full_height(self):
        """É is E with an accent on top, not a small e: the same seven rows, two more above; Ç has its tail below the line."""
        glyphs = load_glyphs()
        for ch, plain in zip("ÁÉÍÓÚÜÑÀÊÖÅŠŻŬĴЙЎЌѓΉΏ".upper(), "AEIOUUNAEOASZUJИУKГHΩ"):
            self.assertEqual(glyphs[ch].split("/")[2:], glyphs[plain].split("/"), ch)
        for ch, plain in zip("ÇŞĘȚ", "CSET"):
            body, below = glyphs[ch].split("|")
            self.assertEqual((body, len(below.split("/"))), (glyphs[plain], 2), ch)

    def test_every_glyph_is_well_formed(self):
        """Seven rows, or nine with an accent; at most two more below the line, after a "|"."""
        for ch, drawing in load_glyphs().items():
            self.assertRegex(drawing, r"^[01]+(/[01]+){6}((/[01]+){2})?(\|[01]+(/[01]+)?)?$", ch)
            self.assertEqual(len({len(r) for r in drawing.replace("|", "/").split("/")}), 1, ch)

    def test_no_two_characters_look_the_same(self):
        seen = {}
        for ch, drawing in load_glyphs().items():
            if ch != " ":
                self.assertFalse(drawing in seen, "%s looks like %s" % (ch, seen.get(drawing)))
            seen[drawing] = ch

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

    def test_accents_sit_above_and_tails_below(self):
        self.assertEqual(self.font.glyph(self.cmap[ord("É")])[1:], (0, 0, 478, 878))
        self.assertEqual(self.font.glyph(self.cmap[ord("Ç")])[1:], (0, -200, 478, 678))
        self.assertEqual(self.font.advance(self.cmap[ord("É")]), 600)

    def test_european_alphabets(self):
        """A letter the font doesn't have falls back to another font in the middle of a word."""
        for language, letters in {
            "French": "àâæçéèêëîïôœùûüÿ", "German": "äöüß", "Portuguese": "ãõáâàçéêíóôú", "Spanish": "áéíóúüñ", "Italian": "àèéìòù",
            "Danish, Norwegian": "æøå", "Swedish, Finnish": "åäö", "Icelandic, Faroese": "áðéíóúýþæö", "Polish": "ąćęłńóśźż",
            "Czech, Slovak": "áäčďéěíĺľňóôřŕšťúůýž", "Hungarian": "áéíóöőúüű", "Romanian": "ăâîșşțţ", "Turkish": "çğıİöşü",
            "Croatian, Slovene": "čćđšž", "Maltese": "ċġħż", "Esperanto": "ĉĝĥĵŝŭ", "Azerbaijani": "çəğıİöşü", "Guarani": "ãẽĩõũỹñ", "Pinyin": "āáǎàēéěèīíǐìōóǒòūúǔùü",
            "Russian": "абвгдеёжзийклмнопрстуфхцчшщъыьэюя", "Ukrainian": "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя", "Belarusian": "іўё", "Bulgarian": "ъщюя",
            "Serbian": "ђјљњћџ", "Macedonian": "ѓѕќѐѝ", "Greek": "αβγδεζηθικλμνξοπρσςτυφχψωάέήίόύώϊϋ", "Lithuanian": "ąčęėįšųūž", "Latvian": "āčēģīķļņšūž", "Estonian": "äõöüšž", "Welsh": "âêîôûŵŷ", "Catalan": "àçèéíïòóúü",
        }.items():
            for ch in letters + letters.upper():
                self.assertTrue(all(ord(c) in self.cmap for c in ch), "%s: %s" % (language, ch))
        self.assertEqual(self.cmap[ord("é")], self.cmap[ord("É")])
        self.assertEqual(self.cmap[ord("ø")], self.cmap[ord("Ø")])

    def test_letters_that_look_alike_share_a_drawing(self):
        """Greek and Cyrillic capitals with a Latin double are the same letter to the eye, so to the font too."""
        for twins, latin in {"АВЕКМНОРСТХІЈЅЁЇѐ".upper(): "ABEKMHOPCTXIJSËÏÈ", "ΑΒΕΖΗΙΚΜΝΟΡΤΥΧΪΫΆΈΊΌΎ": "ABEZHIKMNOPTYXÏŸÁÉÍÓÝ", "ΓΠΦ": "ГПФ"}.items():
            for ch, twin in zip(twins, latin):
                self.assertEqual(self.cmap.get(ord(ch)), self.cmap[ord(twin)], "%s and %s" % (ch, twin))
                self.assertEqual(self.cmap.get(ord(ch.lower())), self.cmap[ord(twin)], "%s and %s" % (ch.lower(), twin))
        self.assertEqual(self.cmap[ord("ς")], self.cmap[ord("Σ")])

    def test_symbols_in_titles_and_lyrics(self):
        for ch in "\\[]{}|;=<>^`♪♫…–—•°×÷€£¥¢←→↑↓♥♡★●■«»ªº":
            self.assertTrue(ord(ch) in self.cmap, ch)
        # Typographic twins share a drawing: curly quotes, dashes, no-break spaces.
        for ch, twin in {"‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "‑": "-", "\u00a0": " ", "\u2009": " "}.items():
            self.assertEqual(self.cmap[ord(ch)], self.cmap[ord(twin)], repr(ch))

    def test_unlit_dots_match_the_fonts_dots(self):
        """The lyrics' unlit dots are a picture in the stylesheet: the same place and size in the grid as a letter's dot."""
        folder, css = os.path.join(ROOT, "src", "css"), ""
        for name in sorted(os.listdir(folder)):
            with open(os.path.join(folder, name), encoding="utf-8") as f:
                css += f.read()
        tiles = re.findall(r"viewBox='0 0 100 100'%3E%3Crect y='(\d+)' width='(\d+)' height='(\d+)' rx='(\d+)'", css)
        self.assertEqual(len(tiles), 3, "the big board, the side panel's card and the night watch's sign")
        for y, width, height, radius in tiles:
            # 10 dots to the size; the line's top is the font's ascent (800), so the seventh row (0 to DOT) ends 0 above the 8th.
            self.assertEqual((int(y), int(width), int(height), int(radius)),
                             ((ledfont.ASCENT - ledfont.DOT) % ledfont.PIXEL, ledfont.DOT, ledfont.DOT, ledfont.RADIUS))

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
        out = subprocess.run([CHROME, "--headless=new", "--use-mock-keychain", "--user-data-dir=" + os.path.join(self.tmp, "chrome"),
                              "--disable-gpu", "--virtual-time-budget=3000", "--dump-dom",
                              "file://" + page], capture_output=True, text=True, timeout=60).stdout
        result = re.search(r'<div id="o">([^<]*)</div>', out).group(1)
        self.assertEqual(result, "loaded 240")


if __name__ == "__main__":
    unittest.main()
