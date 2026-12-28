"""tools/build.py: turns src/ into the theme folder Spicetify reads."""
import base64
import hashlib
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

    def test_no_rule_starts_with_any_element_that_has(self):
        """`:has(> .x) > y` with nothing in front of it makes the browser go through a big part of the page at every small change
        anywhere in it, also while there's no .x at all: 1,100 of Spotify's 6,600 elements, 8 ms each time."""
        for name in sorted(os.listdir(os.path.join(ROOT, "src", "css"))):
            css = re.sub(r"/\*.*?\*/", "", open(os.path.join(ROOT, "src", "css", name), encoding="utf-8").read(), flags=re.S)
            for selectors in re.findall(r"(?:^|[{};])([^{};]*:has\([^{};]*)\{", css):
                plain, depth = "", 0  # the selectors without what's in brackets: ":has() > [style]::before"
                for letter in selectors:
                    depth -= letter == ")"
                    plain += letter if depth == 0 else ""
                    depth += letter == "("
                for selector in plain.split(","):
                    self.assertNotRegex(selector.strip(), r"^\*?(:not\(\))*:has\(\)", name)

    def test_nothing_vague_is_looked_for_inside_an_element(self):
        """A part of a class name or of a style inside :has() has to be looked for again at every change of any class or style: in a
        song list each changed row cost 1,600 elements and 10 ms that way, instead of 820 and 5. Whole names are cheap."""
        for name in sorted(os.listdir(os.path.join(ROOT, "src", "css"))):
            css = re.sub(r"/\*.*?\*/", "", open(os.path.join(ROOT, "src", "css", name), encoding="utf-8").read(), flags=re.S)
            for inside in re.findall(r":has\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)", css):
                self.assertNotRegex(inside, r"\[(class|style)[*^$~|]?=", name)

    def test_the_panels_blur_nothing(self):
        """There's only black behind the panels. A blur there was worked out again at every step of the progress bar: 15 to 30% of a
        processor core for as long as music played."""
        with open(os.path.join(ROOT, "src", "css", "20-backdrop.css"), encoding="utf-8") as f:
            self.assertNotIn("backdrop-filter", re.sub(r"/\*.*?\*/", "", f.read(), flags=re.S))

    def test_theme_js_shape(self):
        self.assertTrue(self.js.startswith("(function(){"))
        self.assertNotIn("GLYPHS", self.js)  # the letters are in the font; the script draws none
        self.assertNotIn("Spicetify.", self.js)
        self.assertLess(self.js.index("function skyState"), self.js.index("function nateayNow"))

    def test_color_ini_is_copied(self):
        with open(os.path.join(ROOT, "src", "color.ini"), encoding="utf-8") as f:
            self.assertEqual(self.ini, f.read())
        self.assertIn("[night]", self.ini)

    def test_the_dials_file_stays_as_it_is(self):
        """`git pull` refuses to touch a file that somebody has changed, and this one is there to be changed. So it has to stay what it was
        in version 1.1, to the byte. New dials go into 01-dials.css."""
        with open(os.path.join(ROOT, "src", "css", "00-dials.css"), "rb") as f:
            self.assertEqual(hashlib.sha256(f.read()).hexdigest(), "c320b6fcc883ba5bdc2270f9fa9dc98fd79c451fa4d691318a74c37f2f86d101")

    @unittest.skipUnless(os.path.exists(os.path.join(ROOT, ".git")), "not a git repository")
    def test_theme_dir_ignored(self):
        result = subprocess.run(["git", "check-ignore", "-q", "theme/user.css"], cwd=ROOT)
        self.assertEqual(result.returncode, 0)


class StarStripTest(unittest.TestCase):
    """The still stars behind the top bar (src/css/20-backdrop.css)."""

    def setUp(self):
        with open(os.path.join(ROOT, "src", "css", "20-backdrop.css"), encoding="utf-8") as f:
            css = f.read()
        svg = re.search(r"viewBox='0 0 (\d+) (\d+)'(.*?)%3C/svg", css)
        self.wide, self.tall = int(svg.group(1)), int(svg.group(2))
        self.stars = sorted((int(x), int(y)) for x, y in re.findall(r"M(\d+) (\d+)h1v1h-1z", svg.group(3)))

    def test_stars_are_scattered_not_lined_up(self):
        self.assertGreater(len(self.stars), 40)
        rows = [y for _, y in self.stars]
        for y in set(rows):
            self.assertLessEqual(rows.count(y), len(rows) / 8, "too many stars share row %d" % y)
        for (x1, y1), (x2, y2) in zip(self.stars, self.stars[1:]):
            self.assertGreaterEqual(abs(y1 - y2), 2, "neighbours at %d and %d stand level" % (x1, x2))

    def test_stars_keep_clear_of_buttons_and_panels(self):
        # the window's own three buttons, back, forward and Marketplace take the first 90 cells
        self.assertGreater(min(x for x, _ in self.stars), 90)
        self.assertLessEqual(max(y for _, y in self.stars), self.tall - 5, "a star hugs the panels' top edge")
        self.assertGreaterEqual(self.wide, 1280, "the strip repeats inside a wide window")


class TestsLeaveTheMacAloneTest(unittest.TestCase):
    """The tests and tools open Google Chrome with no window. That must never reach the person's own things."""

    def scripts(self):
        for folder in ("tests", "tools"):
            for here, _, names in os.walk(os.path.join(ROOT, folder)):
                for name in names:
                    if name.endswith((".py", ".sh")) and os.path.join(here, name) != os.path.abspath(__file__):
                        with open(os.path.join(here, name), encoding="utf-8") as f:
                            yield name, f.read()

    def test_chrome_gets_a_throwaway_profile_and_no_keychain(self):
        """Without the mock keychain, Chrome looks for its password in the login keychain, and macOS asks about it on screen."""
        using = [(name, text) for name, text in self.scripts() if "--headless" in text]
        self.assertGreaterEqual(len(using), 3)
        for name, text in using:
            self.assertEqual(text.count("--use-mock-keychain"), text.count("--headless"), name)
            self.assertEqual(text.count("--user-data-dir"), text.count("--headless"), name)

    def test_page_tests_dont_install_the_theme(self):
        """tools/build.py also copies the theme to where Spicetify reads it; the tests only need it built."""
        with open(os.path.join(ROOT, "tests", "harness", "run.sh"), encoding="utf-8") as f:
            run = f.read()
        self.assertNotRegex(run, r'python3 "\$root/tools/build\.py"')


if __name__ == "__main__":
    unittest.main()
