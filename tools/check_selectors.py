#!/usr/bin/env python3
"""Checks that every Spotify class, data-testid and data-encore-id the theme styles still exists in Spotify's own files.

    python3 tools/check_selectors.py [xpui path]

The default path is Spotify's unpacked xpui folder (there after Spicetify applies), or its xpui.spa zip. Prints any
selector Spotify no longer has and exits 1, so a Spotify update that renames things is caught. The theme's own
"nateay-" classes are skipped. Standard library only.
"""
import glob
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APPS = "/Applications/Spotify.app/Contents/Resources/Apps"


def extract_selectors(css):
    """Every class name, data-testid and data-encore-id value in `css` (a [class*=...] part as "*part"), except nateay- classes."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    found = set(re.findall(r"\[data-(?:testid|encore-id)\s*[~|^$*]?=\s*[\"']?([^\"'\]\s]+)", css))
    # [class*="..."] matches part of a class name (Spotify's design-system classes carry a build number): "*part".
    found |= {"*" + v for v in re.findall(r"\[class\s*[*^$]=\s*[\"']?([^\"'\]\s]+)", css)}
    css = re.sub(r"url\((?:\"[^\"]*\"|'[^']*'|[^)]*)\)", "", css)
    css = re.sub(r"\"[^\"]*\"|'[^']*'", "", css)
    found |= set(re.findall(r"\.(-?[A-Za-z_][\w-]*)", css))
    return {s for s in found if not s.startswith("nateay-")}


def haystack(xpui):
    """The text of every .css and .js file in an unpacked xpui folder or an xpui.spa zip."""
    texts = []
    if os.path.isdir(xpui):
        for path in glob.glob(os.path.join(xpui, "**", "*"), recursive=True):
            if path.endswith((".css", ".js")):
                with open(path, encoding="utf-8", errors="replace") as f:
                    texts.append(f.read())
    else:
        with zipfile.ZipFile(xpui) as z:
            for name in z.namelist():
                if name.endswith((".css", ".js")):
                    texts.append(z.read(name).decode("utf-8", errors="replace"))
    return "\n".join(texts)


def missing(selectors, text):
    """The selectors that never appear in `text`: names as whole names, "*part"s anywhere. Sorted."""
    names = set(re.findall(r"[\w-]+", text))
    return sorted(s for s in selectors if ((s[1:] not in text) if s.startswith("*") else (s not in names)))


def main(argv):
    xpui = argv[1] if len(argv) > 1 else (os.path.join(APPS, "xpui") if os.path.isdir(os.path.join(APPS, "xpui"))
                                          else os.path.join(APPS, "xpui.spa"))
    selectors = set()
    for path in sorted(glob.glob(os.path.join(ROOT, "src", "css", "*.css"))):
        with open(path, encoding="utf-8") as f:
            selectors |= extract_selectors(f.read())
    gone = missing(selectors, haystack(xpui))
    if gone:
        print("Spotify no longer has %d of the theme's %d selectors:" % (len(gone), len(selectors)))
        for name in gone:
            print("  " + name)
        return 1
    print("all %d selectors found in %s" % (len(selectors), xpui))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
