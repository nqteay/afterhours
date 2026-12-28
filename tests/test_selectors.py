"""tools/check_selectors.py: every Spotify class and data-testid the theme styles must exist in Spotify's files."""
import os
import shutil
import sys
import tempfile
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
FIXTURE = os.path.join(ROOT, "tests", "fixtures", "xpui")

import check_selectors as cs  # noqa: E402


class SelectorTests(unittest.TestCase):
    def test_extract_classes_and_testids_but_not_ours(self):
        self.assertEqual(cs.extract_selectors('.a-b:hover [data-testid="x-y"] .nateay-z [data-encore-id="tag"]{}'), {"a-b", "x-y", "tag"})

    def test_extract_ignores_comments_urls_strings_and_numbers(self):
        css = ('/* .not-me */ .real{background:url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\'/>");'
               'content:"a.b";opacity:.5;transition:opacity 1.5s} [data-testid^=\'pre\']{}')
        self.assertEqual(cs.extract_selectors(css), {"real", "pre"})

    def test_missing_in_folder(self):
        self.assertEqual(cs.missing({"a-b", "x-y", "c-d", "gone"}, cs.haystack(FIXTURE)), ["gone"])

    def test_missing_in_spa_zip(self):
        tmp = tempfile.mkdtemp()
        try:
            spa = os.path.join(tmp, "xpui.spa")
            with zipfile.ZipFile(spa, "w") as z:
                for name in os.listdir(FIXTURE):
                    z.write(os.path.join(FIXTURE, name), name)
            self.assertEqual(cs.missing({"a-b", "x-y", "gone"}, cs.haystack(spa)), ["gone"])
        finally:
            shutil.rmtree(tmp)

    def test_class_substrings_are_checked_as_substrings(self):
        # Spotify's design-system classes carry a build number (e-101111-...), so the theme matches their stable part.
        css = '[class*="legacy-list-row-title"]{} [class*=\'form-toggle__indicator\']{} .a{}'
        self.assertEqual(cs.extract_selectors(css), {"*legacy-list-row-title", "*form-toggle__indicator", "a"})
        text = ".e-101111-legacy-list-row-title{} .a{}"
        self.assertEqual(cs.missing({"*legacy-list-row-title", "*form-toggle__indicator", "a"}, text),
                         ["*form-toggle__indicator"])

    def test_missing_matches_whole_names_only(self):
        # "a" is part of "a-b" but no class is called just "a".
        self.assertEqual(cs.missing({"a", "x"}, ".a-b{} .x-z{}"), ["a", "x"])


if __name__ == "__main__":
    unittest.main()
