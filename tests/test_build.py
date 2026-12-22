"""tools/build.py: turns src/ into the theme folder Spicetify reads."""
import base64
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
MONO = "/System/Library/Fonts/SFNSMono.ttf"


def data_url(css, family):
    """The base64 payload of the @font-face for `family`."""
    match = re.search(r'@font-face\{font-family:"%s";[^}]*url\(data:font/ttf;base64,([A-Za-z0-9+/=]+)\)' % family, css)
    return match and match.group(1)


class BuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import build
        cls.tmp = tempfile.mkdtemp()
        shutil.copytree(os.path.join(ROOT, "src"), os.path.join(cls.tmp, "src"))
        build.build(cls.tmp)
        theme = os.path.join(cls.tmp, "theme")
        with open(os.path.join(theme, "user.css"), encoding="utf-8") as f:
            cls.css = f.read()
        with open(os.path.join(theme, "theme.js"), encoding="utf-8") as f:
            cls.js = f.read()
        with open(os.path.join(theme, "color.ini"), encoding="utf-8") as f:
            cls.ini = f.read()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def test_user_css_order_and_fonts(self):
        self.assertTrue(self.css.startswith("@font-face"))
        led, mono = self.css.index('"Nateay LED"'), self.css.index('"Nateay Mono"')
        dials, base = self.css.index("/* == 00-dials.css == */"), self.css.index("/* == 10-base.css == */")
        self.assertLess(led, mono)
        self.assertLess(mono, dials)
        self.assertLess(dials, base)
        with open(os.path.join(ROOT, "src", "fonts", "nateay-led.ttf"), "rb") as f:
            self.assertEqual(base64.b64decode(data_url(self.css, "Nateay LED")), f.read())

    @unittest.skipUnless(os.path.exists(MONO), "SF Mono isn't on this Mac")
    def test_mono_is_the_macs_sf_mono(self):
        with open(MONO, "rb") as f:
            self.assertEqual(base64.b64decode(data_url(self.css, "Nateay Mono")), f.read())

    def test_still_night_is_embedded(self):
        match = re.search(r'--nateay-night:url\("data:image/png;base64,([A-Za-z0-9+/=]+)"\)', self.css)
        self.assertTrue(match, "user.css defines --nateay-night")
        with open(os.path.join(ROOT, "src", "static-night.png"), "rb") as f:
            self.assertEqual(base64.b64decode(match.group(1)), f.read())

    def test_no_spotify_green(self):
        css = re.sub(r"url\(data:[^)]*\)", "", self.css)  # font payloads are base64, not colours
        css = re.sub(r'\[(?:stroke|fill)="#[0-9a-fA-F]{6}" i\]', "", css)  # selectors that find green to override it
        for text in (css, self.ini):
            for green in ("1db954", "1ed760", "3be477"):
                self.assertNotIn(green, text.lower())

    def test_theme_js_shape(self):
        self.assertTrue(self.js.startswith("(function(){"))
        self.assertIn("const NATEAY_GLYPHS = {", self.js)
        self.assertNotIn("Spicetify.", self.js)
        self.assertLess(self.js.index("function skyState"), self.js.index("function nateayNow"))

    def test_color_ini_is_copied(self):
        with open(os.path.join(ROOT, "src", "color.ini"), encoding="utf-8") as f:
            self.assertEqual(self.ini, f.read())
        self.assertIn("[night]", self.ini)

    def test_theme_dir_ignored(self):
        result = subprocess.run(["git", "check-ignore", "-q", "theme/user.css"], cwd=ROOT)
        self.assertEqual(result.returncode, 0)


if __name__ == "__main__":
    unittest.main()
