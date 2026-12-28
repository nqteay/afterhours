"""The README and its pictures (tools/readme_art.py draws them): nothing missing, nothing left over, nothing from outside, and the dials as they are."""
import glob
import os
import re
import subprocess
import sys
import unittest
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = [p for p in ("README.md", "docs/public-README.md") if os.path.exists(os.path.join(ROOT, p))]
PICTURES = sorted(os.path.relpath(p, ROOT) for p in glob.glob(os.path.join(ROOT, "docs", "art", "*")) + glob.glob(os.path.join(ROOT, "docs", "private-art", "*")))


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


class PageTests(unittest.TestCase):
    def test_every_picture_is_there_and_described(self):
        for page in PAGES:
            shown = re.findall(r"<img [^>]*>", read(page))
            self.assertGreater(len(shown), 12, page)
            for img in shown:
                src, alt = re.search(r'src="([^"]+)"', img).group(1), re.search(r'alt="([^"]*)"', img)
                self.assertTrue(os.path.exists(os.path.join(ROOT, src)), "%s: %s isn't there" % (page, src))
                self.assertTrue(alt and len(alt.group(1)) > 3 and "ALT " not in alt.group(1), "%s: %s has no description" % (page, src))

    def test_every_link_on_the_page_leads_somewhere(self):
        for page in PAGES:
            text = read(page)
            for place in re.findall(r'href="#([^"]+)"', text):
                self.assertIn('id="%s"' % place, text, page)
            for path in re.findall(r'href="(?!https?:|#)([^"]+)"', text) + re.findall(r"\]\((?!https?:|#)([^)]+)\)", text):
                self.assertTrue(os.path.exists(os.path.join(ROOT, path)), "%s: %s isn't there" % (page, path))

    def test_the_dials_are_what_the_page_says(self):
        code = dict(re.findall(r"(--nateay-[a-z-]+):\s*([-.\d]+);", read("src/css/00-dials.css") + read("src/css/01-dials.css")))
        self.assertEqual(len(code), 7)
        for page in PAGES:
            told = dict(re.findall(r"<code>(--nateay-[a-z-]+)</code><br>.*?<td[^>]*><code>([-.\d]+)</code></td></tr>", read(page)))
            self.assertEqual(told, code, page)

    def test_every_heading_has_words(self):
        """GitHub lists a page's headings in a menu; one that's only a picture is an empty line there. Titles in pictures stand in paragraphs."""
        for page in PAGES:
            text = re.sub(r"```.*?```", "", read(page), flags=re.S)
            for words in re.findall(r"<h[1-6][^>]*>(.*?)</h[1-6]>", text, re.S) + re.findall(r"^#{1,6} (.*)$", text, re.M):
                self.assertTrue(re.sub(r"<[^>]*>|!\[[^\]]*\]\([^)]*\)", "", words).strip(), page + ": " + words[:80])

    def test_no_picture_is_left_over(self):
        said = "".join(read(page) for page in PAGES)
        for path in PICTURES:
            self.assertIn(path, said)

    @unittest.skipUnless(len(PAGES) == 2, "only one page here")
    def test_both_pages_begin_the_same(self):
        top = [re.sub(r'<p align="center"><a href="#[a-z-]+"><img src="[^"]+" width="33.*?</p>', "", read(page).split('<a id="')[0]) for page in PAGES]
        self.assertGreater(len(top[0]), 3000)
        self.assertEqual(top[0], top[1])


class PictureTests(unittest.TestCase):
    def test_they_are_whole_and_need_nothing_else(self):
        for path in PICTURES:
            text = read(path)
            picture = ET.fromstring(text)
            self.assertTrue(picture.get("aria-label"), path)
            self.assertIsNone(re.search(r"<script|<foreignObject|@import|@font-face|url\((?!#)|href=\"(?!data:image/(?:png|jpeg);base64,|#)", text), path + " asks for something from outside")

    def test_they_stand_still_for_whoever_wants_that(self):
        for path in PICTURES:
            text = read(path)
            if "animation" in text:
                self.assertIn("prefers-reduced-motion", text, path)
            self.assertIsNone(re.search(r"[;{](?:translate|scale|rotate):", text), path + " uses a property that not every browser knows")

    def test_what_moves_says_where_from_and_where_to(self):
        """Without it a browser fills in the element's own place, and Safari doesn't count the one in its transform attribute: things land at 0, 0."""
        for path in PICTURES:
            text = read(path)
            css = "".join(re.findall(r"<style>(.*?)</style>", text, re.S))
            half = set()
            for name, body in re.findall(r"@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}", css):
                moves = [key.strip() for keys, what in re.findall(r"([^{}]+)\{([^{}]*)\}", body) if "transform" in what for key in keys.split(",")]
                ends = {{"from": 0.0, "to": 100.0}.get(key) if key in ("from", "to") else float(key.rstrip("%")) for key in moves}
                if moves and not {0.0, 100.0} <= ends:
                    half.add(name)
            for kind, animation in re.findall(r"\.([\w-]+)\{[^}]*animation:([^;}]+)", css):
                if half & set(re.split(r"[\s,]+", animation)):
                    placed = [tag for tag in re.findall(r"<\w[^>]*>", text) if re.search(r'class="(?:[^"]* )?%s[ "]' % kind, tag) and " transform=" in tag]
                    self.assertEqual(placed, [], "%s: .%s" % (path, kind))

    def test_they_are_light(self):
        sizes = {path: os.path.getsize(os.path.join(ROOT, path)) / 1024 for path in PICTURES}
        for path, size in sizes.items():
            self.assertLess(size, 1250 if path.endswith("hero.svg") else 520, path)
        self.assertLess(sum(sizes.values()), 6 * 1024)

    def test_each_can_be_drawn_by_its_name(self):
        sys.path.insert(0, os.path.join(ROOT, "tools"))
        import readme_art
        names = {draw.__name__ for draw in readme_art.PICTURES}
        drawn = {os.path.basename(path)[:-4] for path in PICTURES if path.startswith("docs/art/")}
        self.assertEqual(names - {"buttons"}, {name for name in drawn if not name.startswith("to-")})
        done = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "readme_art.py"), "mooon"], capture_output=True, text=True)
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("mooon", done.stderr)
        self.assertIn("moons", done.stderr)


if __name__ == "__main__":
    unittest.main()
