#!/usr/bin/env python3
"""Writes src/js/places.js: where every time zone's main city is, from the Mac's own time zone database, so Home's sky
follows the real sun wherever the Mac's clock is set. Old zone names are included (Chrome still reports some of them).
Only needs running again if a new time zone is ever added.

    python3 tools/places.py
"""
import os
import re

ZONES = "/usr/share/zoneinfo"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "js", "places.js")


def degrees(text):
    """"-1630" or "+0740023" (degrees and minutes, maybe seconds) as decimal degrees."""
    sign, digits = (-1 if text[0] == "-" else 1), text[1:]
    whole = 2 if len(digits) in (4, 6) else 3
    seconds = digits[whole + 2:] or "0"
    return round(sign * (int(digits[:whole]) + int(digits[whole:whole + 2]) / 60 + int(seconds) / 3600), 2)


def main():
    places = {}
    with open(os.path.join(ZONES, "zone.tab"), encoding="utf-8") as f:
        for line in f:
            if not line.startswith("#"):
                _, where, zone = line.rstrip("\n").split("\t")[:3]
                lat, lon = re.match(r"([+-]\d+)([+-]\d+)$", where).groups()
                places[zone] = (degrees(lat), degrees(lon))
    with open(os.path.join(ZONES, "tzdata.zi"), encoding="utf-8") as f:
        for line in f:
            if line.startswith("L "):
                _, zone, old = line.split()
                if zone in places and "/" in old:
                    places.setdefault(old, places[zone])
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* Where each time zone's main city is: [latitude, longitude]. Written by tools/places.py. */\nvar SKY_PLACES = {\n")
        f.write(",\n".join('  "%s": [%s, %s]' % (zone, lat, lon) for zone, (lat, lon) in sorted(places.items())))
        f.write("\n};\n")
    print("wrote src/js/places.js (%d zones)" % len(places))


if __name__ == "__main__":
    main()
