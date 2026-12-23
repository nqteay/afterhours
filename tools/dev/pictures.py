#!/usr/bin/env python3
"""Development only: photographs the real app for the README, with everything personal swapped for made-up names, covers and
lyrics: docs/screenshots/app.png (Home) and playlist.png (a playlist).

    python3 tools/dev/pictures.py

Spotify has to be open with its debug port (see cdp.py), the Now Playing panel showing, and a song with lyrics in the
player, paused in the middle of a line (python3 tools/dev/song.py play URI SECONDS, then stop). A picture is only saved when every word and image that shows in it is made up or Spotify's own.
Look at both closely all the same before publishing them.
"""
import base64
import os
import time

import cdp

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WIDTH, HEIGHT = 1500, 960  # the page in CSS px; the picture is as sharp as a Retina screen
SHOOTING_STAR = 924730     # a moment (ms) when one falls beside the moon; the theme draws the same sky for the same moment

DISGUISE = r"""(async () => {
  const all = (s, r = document) => [...r.querySelectorAll(s)], root = document.querySelector(".Root");
  const TITLES = ["Late session","Market open","Low light","Halcyon","Slow burn","Night drive","Afterhours","Grey area","Focus","Tidewater","Paper moon","Static","North line","Glasshouse","Undertow","Open water","Signal","Long way home"];
  const ARTISTS = ["Mara Vale","Oda","Blue Parade","Kestrel","Nine Rivers"], SHELVES = ["Made for you","Jump back in","Recently played","Your top mixes","Recommended for today","New releases"];
  const LYRICS = ["City lights in the mirror","Headlights on the water","Nowhere left to be","So let it play","Counting stars on the river","Every window glowing","Drive until it's morning"];
  const OTHER = ["Playlist","128 songs","7 hr 12 min","0:52","3:36","812,409 monthly listeners","Mara Vale writes slow songs for fast roads."];
  const TIMES = ["3:12","2:58","4:05","3:36","2:47","3:51","4:20","3:03","2:39","3:28"];
  /* Spotify's own words. */
  const KEEP = /^(⌘|K|L|your library|create|recents|all|music|podcasts|audiobooks|playlists|by you|by spotify|mixed|downloaded|show all|show less|show more|good evening|lossless|#|title|album|date added|custom order|add|mix|name & details|public playlist|choose photo|lyrics|lyrics preview|\d{1,2}|[,•\s]+)$/i;

  /* Words. */
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3; };
  const only = (box, words) => { const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), found = []; while (walk.nextNode()) if (seen(walk.currentNode.parentElement)) found.push(walk.currentNode); found.forEach((t, i) => { t.textContent = i ? "" : words; }); };
  all('[data-testid="lyrics-npv-section"] [dir="auto"]:not(p)').filter(e => e.textContent.trim()).forEach((e, i) => only(e, LYRICS[i % LYRICS.length]));
  all('[data-testid="now-playing-widget-v2"] [data-testid="context-item-link"]').forEach(e => only(e, "Night drive"));
  all('[data-testid="now-playing-widget-v2-byline"]').forEach(e => only(e, "Mara Vale"));
  all('[data-testid="playback-position"]').forEach(e => only(e, "0:52"));
  all('[data-testid="playback-duration"]').forEach(e => only(e, "3:36"));
  /* The side panel: the playlist's name, the song and its artist, each in a box of its own that slides long names along. */
  all(".main-nowPlayingView-container .main-trackInfo-overlay").forEach((box, i) => {
    only(box, ["Late session", "Night drive", "Mara Vale"][i] || "");
    all("*", box).forEach(e => e.getAnimations().forEach(a => a.cancel()));
  });
  all(".main-entityHeader-title").forEach(e => only(e, "Market open"));
  all(".main-trackList-rowBadges").forEach(e => { e.parentElement.style.columnGap = "0"; e.style.display = "none"; });
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [], lines = new Set(), done = new Set([...TITLES, ...ARTISTS, ...SHELVES, ...LYRICS, ...OTHER, ...TIMES]);
  while (walk.nextNode()) nodes.push(walk.currentNode);
  let title = 0, artist = 0, shelf = 0, length = 0;
  nodes.forEach(t => {
    const s = t.textContent.trim(), e = t.parentElement;
    if (s === "," && e.closest(".main-trackList-trackListRow")) { t.textContent = ""; return; } /* between a song's artists */
    if (!s || !e || !seen(e) || KEEP.test(s) || e.closest('[data-testid="lyrics-npv-section"], [data-testid="now-playing-widget-v2"], [data-testid="playback-position"], [data-testid="playback-duration"], .main-trackInfo-overlay, .main-entityHeader-title, script, style, option')) return;
    if (e.closest(".main-entityHeader-metaData")) t.textContent = /song|item/.test(s) ? "128 songs" : /^\d+ (hr|min)/.test(s) ? "7 hr 12 min" : "Oda";
    else if (/^\d+:\d\d$/.test(s)) t.textContent = TIMES[length++ % TIMES.length];
    else if (e.closest('[data-testid="component-shelf"] h2')) t.textContent = SHELVES[shelf++ % SHELVES.length];
    else if (e.closest('[aria-colindex="3"]')) t.textContent = TITLES[(length * 5 + 12) % TITLES.length];
    else if (/listeners/.test(s)) t.textContent = "812,409 monthly listeners";
    else if (s.length > 60) t.textContent = "Mara Vale writes slow songs for fast roads.";
    else {
      let line = e;
      while (line.parentElement && line.parentElement.getBoundingClientRect().height < 45) line = line.parentElement;
      const bright = +getComputedStyle(e).color.match(/\d+/)[0] > 180;
      if (!bright && lines.has(line)) { t.textContent = ""; return; } /* the rest of a second line, "• Name" */
      if (!bright) lines.add(line);
      t.textContent = bright ? TITLES[title++ % TITLES.length] : e.closest(".Root__nav-bar") ? "Playlist" : ARTISTS[artist++ % ARTISTS.length];
    }
  });

  /* Pictures: each name has a cover of its own, the same wherever it turns up. */
  const COLOURS = [["#2a1740","#ff7a3d"],["#14532d","#5bb98c"],["#c1272d","#111111"],["#d9d5cc","#e0a93b"],["#111827","#f4f4f4"],["#5b2333","#f2a45e"],["#1d4ed8","#93c5fd"],["#e7e05a","#2f6b3a"],["#0d3b4a","#19a7ae"],["#f4a6cf","#7b2cbf"]];
  const svg = (box, inside) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box}" width="600">${inside}</svg>`);
  const cover = i => { const [a, b] = COLOURS[i % 10]; return svg("100 100", `<rect width="100" height="100" fill="${a}"/>` + [`<circle cx="50" cy="54" r="26" fill="${b}"/>`, `<path d="M0 78L32 34 56 66 74 46 100 78V100H0z" fill="${b}"/>`, `<circle cx="38" cy="42" r="30" fill="${b}"/><circle cx="66" cy="66" r="20" fill="none" stroke="#fff" stroke-width="9" opacity=".8"/>`, `<path d="M22 22h56v56H22z" fill="${b}"/><path d="M38 38h24v24H38z" fill="${a}"/>`, `<path d="M0 60q25-22 50 0t50 0V100H0z" fill="${b}"/><circle cx="72" cy="26" r="10" fill="#fff" opacity=".9"/>`][(i * 2 + 3 * Math.floor(i / 10)) % 5]); };
  const DUSK = svg("90 160", '<defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#160b2e"/><stop offset=".45" stop-color="#7a2e4d"/><stop offset=".62" stop-color="#ff9a5a"/><stop offset="1" stop-color="#1a0d24"/></linearGradient></defs><rect width="90" height="160" fill="url(#g)"/><circle cx="45" cy="92" r="15" fill="#ffe2b0"/><path d="M0 108L18 88 34 104 52 84 70 102 90 90V160H0z" fill="#2a1533"/><path d="M0 122q22-9 45 0t45 0V160H0z" fill="#120818"/>');
  const FACE = svg("100 100", '<rect width="100" height="100" fill="#3a3a3a"/><circle cx="50" cy="50" r="22" fill="#e8e8e8"/>');
  const named = e => { for (let i = 0; e && i < 9; i++, e = e.parentElement) { const at = TITLES.map((t, n) => [e.textContent.indexOf(t), n]).filter(p => p[0] >= 0).sort((p, q) => p[0] - q[0])[0]; if (at) return at[1]; } return 0; };
  all(".Root video").forEach(v => { v.pause(); v.removeAttribute("src"); all("source", v).forEach(s => s.remove()); v.load(); v.poster = DUSK; v.style.objectFit = "cover"; });
  all('.Root [style*="background-image"]').forEach(e => { e.style.backgroundImage = `url("${cover(named(e))}")`; });
  all(".Root img").forEach(m => { if (/equaliser/.test(m.src)) return; m.removeAttribute("srcset"); m.src = m.closest("figure") ? FACE : cover(named(m)); m.alt = ""; });
  all("[title]").forEach(e => e.removeAttribute("title"));
  await new Promise(r => setTimeout(r, 900));
  document.getAnimations().forEach(m => { if (m instanceof CSSTransition) m.finish(); }); /* the glow fades from the real cover */

  /* Is anything real left? */
  const inside = e => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
  const words = [], real = [], again = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), outside = u => /url\((?!["']?data:)/.test(u);
  while (again.nextNode()) { const t = again.currentNode, s = t.textContent.trim(), e = t.parentElement; if (s && inside(e) && !e.closest("script, style, option")) { words.push(s); if (!done.has(s) && !KEEP.test(s)) real.push("the words: " + s); } }
  all("img").filter(m => inside(m) && !/^data:/.test(m.src) && !/equaliser/.test(m.src)).forEach(m => real.push("an image: " + m.src));
  all("video").filter(v => inside(v) && (v.readyState || v.hasAttribute("src"))).forEach(v => real.push("a video"));
  all("body *").filter(inside).forEach(e => ["", "::before", "::after"].forEach(p => { if (outside(getComputedStyle(e, p || null).backgroundImage)) real.push("a background: " + getComputedStyle(e, p || null).backgroundImage.slice(0, 120)); }));
  return { words: [...new Set(words)].join(" | "), real: [...new Set(real)] };
})()"""

HOME = "!!document.querySelector('[data-testid=\"home-page\"] [data-testid=\"component-shelf\"]')"
LYRICS = "!!document.querySelector('[data-testid=\"lyrics-npv-section\"] [data-nateay-now]')"  # the theme opens the card by itself


def main():
    ws = cdp.WebSocket(cdp.page_socket_url())

    def js(expression):
        result = cdp.call(ws, "Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True, "userGesture": True})
        if "exceptionDetails" in result:
            raise SystemExit("the page said: %s" % result["exceptionDetails"].get("exception", {}).get("description"))
        return result["result"].get("value")

    def until(condition, limit=12):
        end = time.time() + limit
        while time.time() < end:
            try:
                if js(condition):
                    return
            except SystemExit:  # the page is between two loads
                pass
            time.sleep(0.1)
        raise SystemExit("gave up waiting for: " + condition)

    def fresh():
        js("window.before = 1")
        cdp.call(ws, "Page.reload", {})
        until("!window.before && %s && %s" % (HOME, LYRICS))
        time.sleep(0.8)

    def picture(name):
        found = js(DISGUISE)
        if found["real"]:
            raise SystemExit("%s NOT saved, it still shows:\n  %s" % (name, "\n  ".join(found["real"])))
        shot = cdp.call(ws, "Page.captureScreenshot", {"format": "png"})["data"]
        with open(os.path.join(ROOT, "docs", "screenshots", name), "wb") as f:
            f.write(base64.b64decode(shot))
        print("%s: %s\n" % (name, found["words"]))

    zoom = js("outerWidth / innerWidth")  # Spotify's own zoom (Cmd + and -)
    try:
        cdp.call(ws, "Emulation.setDeviceMetricsOverride", {"width": round(WIDTH * zoom), "height": round(HEIGHT * zoom), "deviceScaleFactor": 2, "mobile": False})
        fresh()
        # an evening with a crescent moon, the Milky Way and a shooting star
        js("window.NATEAY_DEBUG_TIME = new Date(2026, 11, 13, 20, 20).getTime(); window.nateayRedraw(); performance.now = () => %d" % SHOOTING_STAR)
        time.sleep(0.3)
        picture("app.png")
        fresh()
        second = js("[...document.querySelectorAll('.Root__nav-bar [id^=\"listrow-title-spotify:playlist:\"]')][1].id.split(':').pop()")
        js("Spicetify.Platform.History.push('/playlist/%s')" % second)
        until("document.querySelectorAll('.main-trackList-trackListRow img').length > 6 && !!document.querySelector('.main-entityHeader-imageContainer img')")
        time.sleep(1)
        picture("playlist.png")
    finally:
        cdp.call(ws, "Emulation.clearDeviceMetricsOverride", {})
        cdp.call(ws, "Page.reload", {})


if __name__ == "__main__":
    main()
