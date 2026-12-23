/* A pretend Spotify that sings a made-up song, built box for box like the real one (1.3.14), and the tests of the theme's
   lyrics on it. harness.js runs lyricTests() once theme.js is in the page. */
var SONG = [[1000, "Paper boats on silver rain"], [3000, "Hold the night (hold the night)"], [5000, "\u266a"], [9000, "Count the seconds"], [11000, "Let them go"],
  [13000, "All the city moving slow"], [15000, "Leave the radio on low"], [17000, "Neon turning into hush"], [19000, "Half a mile of empty road"], [21000, "Home"]];
var LYRIC_COLOURS = "--lyrics-color-active: rgba(255, 255, 255, 1); --lyrics-color-inactive: rgba(254, 193, 137, 1); --lyrics-color-passed: rgba(255, 255, 255, 1); --lyrics-color-background: rgba(90, 35, 0, 1);";

/* The bar under the player's buttons. While the song plays it's told once a second where the song will be a second later. */
function clock(ms, paused) {
  var bar = document.querySelector('[data-testid="progress-bar"]');
  bar.style.setProperty("--progress-bar-transform", (ms + (paused ? 0 : 1000)) / 200000 * 100 + "%");
  bar.style.setProperty("--progress-bar-duration", "1000ms");
}
async function play(from, ms) { for (var at = 0; at <= ms; at += 1000) { clock(from + at); await wait(Math.min(1000, ms - at)); } }

/* The lyrics view ("full") or the side panel's live card ("card"). sing(n) makes line n the sung one, as Spotify does: every line
   whose state changes is thrown away and made again. */
function stageLyrics(kind, song, options) {
  options = options || {};
  var lines = '<div class="spotify-song"><div><p class="e-101111-text encore-text-body-small" dir="auto">Lyrics provided by Nobody</p></div></div>', made = document.createElement("div");
  if (kind === "full") {
    made.className = "spotify-view";
    made.style.cssText = "position: relative; overflow: hidden; width: " + (options.width || 2000) + "px; height: 900px";
    made.innerHTML = '<div data-overlayscrollbars="host" style="position: relative; overflow: hidden; height: 900px"><div data-overlayscrollbars-viewport="scrollbarHidden overflow" style="overflow-y: scroll; height: 900px">' +
      '<div class="_globalTranslateSubtitlesForBelowFoldCards"><div class="spotify-column" style="' + LYRIC_COLOURS + '"><div style="display: flex; flex-direction: column; align-items: center; padding-top: 300px"><div class="spotify-words" style="font: 700 64px serif">' + lines + "</div></div></div></div></div></div>";
    document.querySelector(".Root__top-container").appendChild(made);
  } else {
    made.innerHTML = '<div data-testid="lyrics-npv-section" class="spotify-column" style="' + LYRIC_COLOURS + '"><div class="encore-text-body-medium-bold">Lyrics</div><div class="spotify-lines">' + lines + "</div></div>";
    document.querySelector(".main-nowPlayingView-container").appendChild(made);
  }
  var box = made.querySelector(".spotify-song"), states = [];
  var sing = function (now) {
    song.forEach(function (line, i) {
      var state = options.untimed ? "still" : i < now ? "past" : i === now ? "now" : "next";
      if (states[i] === state) return;
      var el = document.createElement("div");
      el.dir = "auto";
      el.className = "spotify-" + state;
      el.innerHTML = "<div></div>";
      el.firstChild.textContent = line[1];
      if (!options.timeless) el["__reactFiber$test"] = { memoizedProps: { dir: "auto" }, return: { memoizedProps: { text: line[1], start: line[0] }, return: null } };
      if (states[i]) box.replaceChild(el, box.children[i]); else box.insertBefore(el, box.lastChild);
      states[i] = state;
    });
    return box.children[now];
  };
  sing(-1);
  return { made: made, column: made.querySelector(".spotify-column"), lines: box.children, sing: sing, end: function () { made.remove(); } };
}
/* What theme.js has coloured, as text: marked("nateay-unsung") is what's still to be sung of the lines being sung. */
function marked(name, inside) {
  var found = [];
  (CSS.highlights.get(name) || []).forEach(function (r) {
    if (inside && !inside.contains(r.startContainer)) return;
    /* The browser draws nothing for a mark that runs past the end of its text. */
    found.push(r.endOffset > r.startContainer.data.length ? "(past the end)" : r.startContainer.data.slice(r.startOffset, r.endOffset));
  });
  return found.join("|");
}

async function lyricTests(ok, reduced) {
  var all = function () { return ["nateay-unsung", "nateay-lit", "nateay-backing"].map(function (name) { return marked(name); }).join("/"); }, before = all();
  var first = SONG[0][1], full = stageLyrics("full", SONG), card = stageLyrics("card", SONG);
  clock(0);
  await wait(200);
  var nows = function (where) { return where.column.querySelectorAll("[data-nateay-now]"); };
  ok(nows(full).length === 0 && nows(card).length === 0 && marked("nateay-unsung", full.column) === "", "before the first line nothing is marked as sung");

  /* The words light up as they're sung. */
  clock(1000);
  var line = full.sing(0);
  card.sing(0);
  await Promise.resolve();
  ok(nows(full).length === 1 && nows(full)[0] === line && nows(card).length === 1, "the sung line is known before it's ever drawn, on the big board and in the side panel");
  if (reduced) {
    ok(marked("nateay-unsung", full.column) === "" && marked("nateay-lit", full.column) === first, "with reduced motion the whole line lights at once");
  } else {
    var early = marked("nateay-unsung", full.column);
    ok(early.length > first.length * 0.7 && first.slice(-early.length) === early, "a line starts out unlit (still to sing: " + JSON.stringify(early) + ")");
    await wait(900);
    var middle = marked("nateay-unsung", full.column);
    ok(middle.length < first.length * 0.75 && middle.length > first.length * 0.25 && marked("nateay-lit", full.column) + middle === first, "halfway through, about half of it is lit (still to sing: " + JSON.stringify(middle) + ")");
    ok(marked("nateay-unsung", card.column) === middle, "the side panel lights the same letters");
    clock(1900, true);
    await wait(2500);
    var held = marked("nateay-unsung", full.column);
    ok(held.length > 2 && held.length <= middle.length, "a paused song stops where it is (still to sing: " + JSON.stringify(held) + ")");
    clock(1900);
    await wait(100);
    ok(marked("nateay-unsung", full.column).length <= held.length, "...and goes on from there, never backwards");
    await wait(950);
    ok(marked("nateay-unsung", full.column) === "" && marked("nateay-lit", full.column) === first, "at the end of the line all of it is lit");
  }
  ok(line.innerHTML === "<div>" + first + "</div>", "nothing of Spotify's own line is changed");
  var glow = getComputedStyle(line, "::highlight(nateay-lit)").textShadow, waiting = getComputedStyle(line, "::highlight(nateay-unsung)").color;
  ok(/14px/.test(glow) && getComputedStyle(line).textShadow === "none" && getComputedStyle(line).color === "rgb(244, 244, 244)", "only the lit letters glow");
  ok(waiting === "rgb(138, 138, 138)", "the letters to come are bright enough to read ahead (" + waiting + ")");

  /* A translation, or another spelling, can take the words' place inside the line. */
  line.firstChild.textContent = "Barcos de papel en la lluvia";
  await wait(50);
  ok(marked("nateay-lit", full.column) + marked("nateay-unsung", full.column) === "Barcos de papel en la lluvia", "if Spotify changes a line's words, the new ones are lit");
  line.firstChild.firstChild.nodeValue = "Lluvia"; /* the way Spotify's own page changes a text */
  await wait(50);
  ok(marked("nateay-lit", full.column) + marked("nateay-unsung", full.column) === "Lluvia", "...also when only the text itself is changed");
  line.firstChild.textContent = first;
  await wait(50);

  /* The next line: the last one cools down, and brackets are quieter. */
  clock(3000);
  var second = full.sing(1);
  card.sing(1);
  await wait(50);
  ok(nows(full).length === 1 && nows(full)[0] === second, "the mark moves on with the song");
  ok(getComputedStyle(full.lines[0]).animationName === (reduced ? "none" : "nateay-cool"), "the line just sung cools down slowly (not with reduced motion)");
  ok(marked("nateay-backing", full.column) === "(hold the night)", "backing vocals, in brackets, are marked");
  ok(getComputedStyle(second, "::highlight(nateay-backing)").color === "rgb(180, 180, 180)" && getComputedStyle(full.lines[3], "::highlight(nateay-backing)").color === "rgb(78, 78, 78)", "...and quieter than the lead, sung or not");
  settle();
  document.getAnimations().forEach(function (a) { a.finish(); });
  var bright = [].map.call(full.lines, function (l) { return +getComputedStyle(l).opacity; });
  ok(bright[1] === 1 && bright[2] === 1 && bright[3] < 1 && bright[4] < bright[3] && bright[5] < bright[4] && bright[6] < bright[5] && bright[9] === bright[7] && bright[9] >= 0.3 && bright[0] < 1,
    "the further a line is from the singer, the dimmer (" + bright.join(", ") + ")");

  /* An instrumental part: three dots fill up until the words come back. */
  clock(5000);
  var pause = full.sing(2);
  card.sing(2);
  await wait(300);
  var filled = function () { return parseFloat(pause.style.getPropertyValue("--nateay-break")) || 0; }, drawn = getComputedStyle(pause.firstChild), start = filled();
  ok(pause.hasAttribute("data-nateay-break") && /svg/.test(drawn.maskImage) && drawn.color === "rgba(0, 0, 0, 0)" && !full.lines[0].hasAttribute("data-nateay-break"), "an instrumental part shows three dots, not a note");
  ok(same(parseFloat(drawn.width), 21 * px(pause) / 10) && same(pause.getBoundingClientRect().height, full.lines[3].getBoundingClientRect().height), "...drawn on the sign's own grid, as tall as any line");
  await play(5300, 1700);
  var later = filled();
  await play(7000, 2100);
  ok(start < 0.2 && later > start + 0.2 && later < 0.8 && filled() >= 0.95 && filled() <= 1, "...which fill up while it lasts (" + [start, later, filled()].map(function (v) { return v.toFixed(2); }).join(", ") + ")");

  /* Reading: scrolling lights every line, until the board follows the song again. */
  clock(9000);
  full.sing(3);
  await wait(50);
  full.column.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  await wait(50);
  settle();
  document.getAnimations().forEach(function (a) { a.finish(); });
  ok([0, 1, 5, 9].every(function (i) { return getComputedStyle(full.lines[i]).opacity === (i < 3 ? "0.5" : "1"); }), "scrolling through the words lights them all, to read");
  await wait(4600);
  ok(!full.column.hasAttribute("data-nateay-reading"), "a few seconds later the board follows the singer again");
  var view = full.made.querySelector("[data-overlayscrollbars-viewport]"), edge = getComputedStyle(view).maskImage;
  ok(/^linear-gradient\(rgba\(0, 0, 0, 0\)/.test(edge) && getComputedStyle(document.querySelector(".Root__main-view")).maskImage === "none", "the big board melts into the black at the top and bottom");

  /* Songs without timings, and a Spotify that no longer says when a line starts. */
  full.end();
  card.end();
  await wait(100);
  ok(all() === before, "closing the lyrics leaves no marks behind (" + all() + ")");
  var still = stageLyrics("full", SONG, { untimed: true });
  await wait(200);
  ok(nows(still).length === 0 && getComputedStyle(still.lines[9]).opacity === "1", "lyrics with no timings have no sung line, and none is dimmed");
  still.end();
  var blind = stageLyrics("full", SONG, { timeless: true });
  blind.sing(0);
  await wait(200);
  ok(nows(blind).length === 1 && marked("nateay-unsung", blind.column) === "" && marked("nateay-lit", blind.column) === first, "if Spotify stops saying when lines start, a line simply lights up whole");
  blind.end();
}

/* The cover beside the words, in full screen: where there's room, and never over them. */
async function besideTests(ok, reduced) {
  var widget = document.querySelector('[data-testid="now-playing-widget-v2"]'), small = widget.querySelector("img"), mine = !small;
  if (mine) small = widget.querySelector(".cover-art").appendChild(document.createElement("img"));
  small.src = cover("#3a6ea5");
  var kept = small.src;
  var title = widget.querySelector('[data-testid="context-item-link"] span'), by = widget.querySelector('[data-testid="now-playing-widget-v2-byline"] a'), was = [title.textContent, by.textContent];
  var stir = function () { document.body.appendChild(document.createElement("b")); return wait(250); };
  var beside = function (stage) { return stage.made.querySelector(".nateay-beside .nateay-beside-song"); };
  for (const width of [2576, 1776, 1747, 1476, 1228, 1110, 1060, 917]) {
    var stage = stageLyrics("full", SONG, { width: width });
    stage.sing(1);
    await wait(250);
    var view = stage.made.getBoundingClientRect(), words = stage.made.querySelector(".spotify-words").getBoundingClientRect(), song = beside(stage), at = song && song.getBoundingClientRect(), pic = song && song.querySelector("img").getBoundingClientRect();
    if (width < 1100) {
      ok(!at || at.width === 0, "a view " + width + " px wide has no room for the cover");
      ok(Math.abs(words.left - view.left - (view.right - words.right)) < 1, "...and the words stay in the middle");
    } else {
      ok(at && pic.width >= 220 && pic.width <= 440 && same(pic.width, pic.height) && at.left - view.left >= 40 && words.left - at.right >= 40, "a view " + width + " px wide: the whole cover, clear of the words (" +
        (at ? Math.round(pic.width) + " px, " + Math.round(words.left - at.right) + " px between them" : "none") + ")");
      ok(at && at.top - view.top >= 40 && view.bottom - at.bottom >= 40 && Math.abs((at.top + at.bottom) / 2 - (view.top + view.bottom) / 2) < 40, "...in the middle of the view's height");
      ok(view.right - words.right >= 32 && words.width >= 620 && (width < 1776 || Math.abs(words.left - view.left - (width - 1024) / 2) < 1), "...the words have room too, and only move when they have to (" + Math.round(words.width) + " px)");
    }
    if (width === 2576) {
      var t = song.querySelector(".nateay-beside-title"), a = song.querySelector(".nateay-beside-artist");
      ok(t.textContent === was[0] && a.textContent === was[1] && getComputedStyle(t).fontFamily.indexOf('"Nateay LED"') === 0 && same(px(t), led(40)) && getComputedStyle(a).color === "rgb(154, 154, 154)", "the song under it in LED, the artist in grey");
      ok(song.querySelector("img").src === kept, "it's the cover of the song that's playing");
      ok(getComputedStyle(song.closest(".nateay-beside")).pointerEvents === "none" && song.closest("[aria-hidden]"), "it never catches the mouse, and isn't read out twice");
      var glow = song.querySelector(".nateay-beside-glow"), g = glow.getBoundingClientRect();
      ok(/blur/.test(getComputedStyle(glow).filter) && same(g.width, pic.width) && same(g.top, pic.top) && getComputedStyle(glow).backgroundImage.indexOf(kept.slice(0, 40)) >= 0, "its glow is only around itself");
      title.textContent = "Paper Boats";
      by.textContent = "Nobody";
      small.src = "https://127.0.0.1:9/image/ab67616d000011ebc4fee55d7b51479627c31f89"; /* nobody there: it fails at once */
      var asked = [], big = song.querySelector("img"), spy = new MutationObserver(function () { asked.push(big.getAttribute("src").slice(-40)); });
      spy.observe(big, { attributes: true, attributeFilter: ["src"] });
      await stir();
      await wait(1500);
      ok(t.textContent === "Paper Boats" && a.textContent === "Nobody", "it follows the song");
      ok(asked[0] === "ab67616d0000b273c4fee55d7b51479627c31f89".slice(-40) && asked[1] === "ab67616d000011ebc4fee55d7b51479627c31f89".slice(-40), "it asks for the cover in its large size, and falls back to the small one (" + asked.join(", then ") + ")");
      var named = [];
      for (const [name, artists] of [["Paper Boats (feat. Nobody & with Someone)", "Nobody, Someone"], ["Slow Neon [ft. Nobody] - Remix", "Someone, Nobody"], ["Night Bus (with Someone)", "Nobody, Someone"], ["Stay (With Me)", "Nobody"], ["(feat. Nobody)", "Nobody"]]) {
        title.textContent = name;
        by.textContent = artists;
        await stir();
        named.push(t.textContent);
      }
      ok(named.join(" | ") === "Paper Boats | Slow Neon - Remix | Night Bus | Stay (With Me) | (feat. Nobody)", "guests aren't named twice, in the title and under it (" + named.join(" | ") + ")");
      title.textContent = was[0];
      by.textContent = was[1];
      small.src = kept;
      await stir();
      stage.column.remove();
      await stir();
      ok(!stage.made.querySelector(".nateay-beside"), "it goes when the view shows something else");
    }
    stage.end();
  }
  await stir();
  ok(!document.querySelector(".nateay-beside"), "and with the view");
  var card = stageLyrics("card", SONG);
  card.sing(1);
  await stir();
  ok(!document.querySelector(".nateay-beside"), "the side panel has a cover of its own already");
  card.end();
  if (mine) small.remove();
}

/* The night watch sings: leave the mouse alone in the full-screen lyrics and the sky comes up, with the line being sung on a
   sign of its own under the lake. Touch the mouse and the board is back. */
async function watchTests(ok, reduced) {
  var at = 100, nudge = function (still) { if (!still) at += 5; window.dispatchEvent(new MouseEvent("mousemove", { screenX: at, screenY: at, clientX: at, clientY: at, bubbles: true })); };
  var up = function () { return document.querySelector(".nateay-stage"); }, light = function (c) { var n = c.match(/[\d.]+/g).map(Number); return n[3] === 0 ? 0 : Math.max(n[0], n[1], n[2]); };
  clock(1000);
  nudge();
  var stage = stageLyrics("full", SONG, { width: 2000 }), column = stage.column;
  stage.sing(0);
  await wait(300);
  ok(!up(), "while the mouse is in use there's only the board");
  await play(1300, 3000);
  nudge();
  await play(4300, 3000);
  ok(!up(), "every movement starts the wait again");
  clock(3000);
  stage.sing(1);
  await play(3000, 1500);
  var shown = up();
  ok(shown && shown.parentElement === stage.made && getComputedStyle(shown).pointerEvents === "auto", "four seconds after the last one the sky comes up over the whole view, and catches the mouse");
  if (!shown) return stage.end();
  settle();
  document.getAnimations().forEach(function (a) { a.finish(); });
  var all = stage.made.getBoundingClientRect(), sky = shown.querySelector(".nateay-sky").getBoundingClientRect(), sign = shown.querySelector(".nateay-sign").getBoundingClientRect(), rows = shown.querySelectorAll(".nateay-sign-row");
  ok(same(shown.getBoundingClientRect().height, all.height) && same(sky.width, all.width) && sky.height > all.height * 0.6 && shown.querySelector("canvas").width > 100, "the sky fills the view above the sign");
  ok(sign.top >= sky.bottom - 0.5 && [].every.call(rows, function (r) { return r.getBoundingClientRect().top >= sky.bottom; }) && light(getComputedStyle(shown).backgroundColor) === 0 && getComputedStyle(shown).backgroundImage === "none",
    "the words stand under the picture, on black, never on it");
  ok(rows[0].textContent === SONG[1][1] && rows[1].textContent === "", "the line being sung is on the sign; a break after it leaves the second row empty (" + rows[1].textContent + ")");
  var tones = [getComputedStyle(rows[0]).color, getComputedStyle(rows[0], "::highlight(nateay-unsung)").color, getComputedStyle(rows[1]).color, getComputedStyle(shown.querySelector(".nateay-sign-song")).color].map(light);
  ok(tones[0] === 244 && tones.slice(1).every(function (t) { return t >= 138; }), "all of it is bright enough to read on black (" + tones.join(", ") + ")");
  if (!reduced) ok(marked("nateay-lit", shown) !== "" && marked("nateay-lit", shown) === marked("nateay-lit", column) && marked("nateay-lit", shown) + marked("nateay-unsung", shown) === SONG[1][1], "its letters light up with the song, like the board's");
  ok(marked("nateay-backing", shown) === "(hold the night)", "...backing vocals quieter there too");
  var dot = px(rows[0]) / 10, grid = getComputedStyle(shown.querySelector(".nateay-sign-lines"), "::before"), box = shown.querySelector(".nateay-sign-lines").getBoundingClientRect(), pitch = parseFloat(grid.backgroundSize.split(",").pop());
  var off = function (d) { return Math.abs(d / dot - Math.round(d / dot)) * dot; };
  ok(whole(dot / pixel()) && same(px(rows[1]), px(rows[0])) && same(pitch, dot) && [].every.call(rows, function (r) { var b = r.getBoundingClientRect(); return off(b.left - box.left - parseFloat(grid.left)) < 0.1 && off(b.top - box.top - parseFloat(grid.top)) < 0.1; }),
    "it's a real LED sign: every letter's dots land on the grid of unlit ones (" + dot.toFixed(2) + " px)");
  ok(shown.querySelector(".nateay-sign-song").textContent.indexOf("Night drive") === 0 && getComputedStyle(shown.querySelector(".nateay-sign-song")).fontFamily.indexOf('"Nateay Mono"') === 0, "the song and the artist in small print under it");

  /* It goes on with the song: a break, then the next lines. */
  var height = sky.height;
  await play(5000, 100);
  stage.sing(2);
  await play(5100, 2000);
  ok(up() === shown && rows[0].hasAttribute("data-nateay-break") && parseFloat(rows[0].style.getPropertyValue("--nateay-break")) > 0.3 && rows[1].textContent === SONG[3][1], "an instrumental part shows the three dots, and what comes after it");
  await play(9000, 100);
  stage.sing(3);
  await wait(100);
  ok(rows[0].textContent === SONG[3][1] && !rows[0].hasAttribute("data-nateay-break") && rows[1].textContent === SONG[4][1] && same(shown.querySelector(".nateay-sky").getBoundingClientRect().height, height), "then the words again, and the sky never changes its size");
  ok(document.querySelectorAll(".nateay-stage").length === 1, "there's one of it");

  /* The mouse. */
  nudge(true);
  await wait(100);
  ok(!shown.hasAttribute("data-nateay-leaving"), "the page moving under a resting mouse isn't a movement");
  nudge();
  await wait(50);
  ok(shown.hasAttribute("data-nateay-leaving") && getComputedStyle(shown).pointerEvents === "auto", "a movement sends it away");
  await wait(700);
  ok(!up() && marked("nateay-lit", document.querySelector(".nateay-sky")) === "", "...and the board is back");

  /* Not while somebody reads, not without timings, not over anything else. */
  column.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  stage.lines[3].style.cssText = "position: relative; top: -5000px"; /* scrolled out of sight */
  await play(9500, 6500);
  ok(!up(), "it stays away while you read further on");
  stage.lines[3].style.cssText = "";
  await play(9500, 6500);
  ok(up(), "...and comes back once you're back at the line being sung");
  stage.column.remove();
  await wait(1500);
  ok(up(), "it stays up between two songs, while Spotify fetches the next lyrics");
  await wait(2200);
  ok(!up(), "...and goes when the view shows something else");
  stage.end();
  var still = stageLyrics("full", SONG, { untimed: true });
  nudge();
  await wait(5500);
  ok(!up(), "lyrics with no timings keep the board");
  still.end();
  var card = stageLyrics("card", SONG);
  card.sing(1);
  nudge();
  await wait(5500);
  ok(!up(), "the side panel's lyrics don't bring it up");
  card.end();

  /* Before the first line the sign has the song's name. And long lines take both rows. */
  var words = [[8000, "Counting every little light along the water until the last of them goes out"], [12000, "Home"]], long = stageLyrics("full", words, { width: 1300 });
  nudge();
  await play(1000, 4600);
  var intro = up();
  ok(intro && intro.querySelectorAll(".nateay-sign-row")[0].textContent === "Night drive" && intro.querySelectorAll(".nateay-sign-row")[1].textContent === "Halcyon", "before the first line the sign shows the song and the artist");
  if (intro) {
    clock(8000);
    long.sing(0);
    await wait(100);
    var lines = intro.querySelector(".nateay-sign-lines"), row = intro.querySelector(".nateay-sign-row").getBoundingClientRect(), edge = lines.getBoundingClientRect();
    ok(row.height > 14 * px(intro.querySelector(".nateay-sign-row")) / 10 && row.bottom <= edge.bottom + 3 * px(intro.querySelector(".nateay-sign-row")) / 10 + 0.5 && row.right <= edge.right + 0.5 && same(edge.height, 26 * px(intro.querySelector(".nateay-sign-row")) / 10), "a long line takes both rows and stays inside the sign");
  }
  long.end();
  document.body.appendChild(document.createElement("b"));
  await wait(800);
  ok(!up(), "closing the lyrics takes the sky with them");
}
