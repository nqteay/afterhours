/* A pretend Spotify that sings a made-up song, built box for box like the real one (1.3.14), and the tests of the theme's
   lyrics on it. harness.js runs lyricTests() once theme.js is in the page. */
var SONG = [[1000, "Paper boats on silver rain"], [3000, "Hold the night (hold the night)"], [5000, "\u266a"], [9000, "Count the seconds"], [11000, "Let them go"],
  [13000, "All the city moving slow"], [15000, "Leave the radio on low"], [17000, "Neon turning into hush"], [19000, "Half a mile of empty road"], [21000, "Home"]];
var LYRIC_COLOURS = "--lyrics-color-active: rgba(255, 255, 255, 1); --lyrics-color-inactive: rgba(254, 193, 137, 1); --lyrics-color-passed: rgba(255, 255, 255, 1); --lyrics-color-background: rgba(90, 35, 0, 1);";

/* The bar under the player's buttons. While the song plays it's told once a second where the song will be a second later: play(). As
   it pauses or jumps it's told where the song is, and as it goes on from there, about 10 ms later, the first again: clock(). Every
   time in the same words, as in 1.3.14. */
var goesOn = null;
function tell(ms) {
  var bar = document.querySelector('[data-testid="progress-bar"]');
  bar.style.setProperty("--progress-bar-transform", ms / 200000 * 100 + "%");
  bar.style.setProperty("--progress-bar-duration", "1000ms");
}
function clock(ms, paused) {
  clearTimeout(goesOn);
  tell(ms);
  if (!paused) goesOn = setTimeout(function () { tell(ms + 1010); }, 10);
}
async function play(from, ms) {
  clock(from);
  for (var at = 0; at <= ms; at += 1000) { if (at) tell(from + at + 1000); await wait(Math.min(1000, ms - at)); }
}

/* What hangs on the elements Spotify draws: the notes of React, which its page is made with. It keeps every part twice, the one in use
   and the one from before, and takes turns as the part changes. An element goes on hanging on the first of the two, in use or not: only
   the way down from the root tells. The function it returns is told all lines, top to bottom, as [element, words, start]. */
function reactNotes(column) {
  function twins(make) { var both = [make(), make()]; both[0].alternate = both[1]; both[1].alternate = both[0]; return both; }
  var page = {}, turn = 1, kept = new Map(), nothing = function () { return {}; };
  var roots = twins(function () { return { stateNode: page, return: null }; }), tops = twins(function () { return { stateNode: column, memoizedProps: {} }; });
  column["__reactFiber$test"] = tops[0];
  return function (lines) {
    turn = 1 - turn;
    page.current = roots[turn];
    roots[turn].child = tops[turn];
    tops[turn].return = roots[turn];
    tops[turn].child = null;
    lines.reduce(function (before, line) {
      var el = line[0], one = kept.get(el);
      if (!one) {
        kept.set(el, one = { used: null, outer: twins(nothing), inner: twins(nothing), own: twins(function () { return { stateNode: el, memoizedProps: { dir: "auto" } }; }) });
        el["__reactFiber$test"] = one.own[0];
      }
      var here = one.outer[turn], was = one.used === null ? null : one.inner[one.used].memoizedProps;
      if (!was || was.text !== line[1] || was.start !== line[2]) { /* what hasn't changed isn't done again */
        one.used = was ? 1 - one.used : 0;
        Object.assign(one.inner[one.used], { memoizedProps: { text: line[1], start: line[2] }, return: here, child: one.own[one.used] });
        one.own[one.used].return = one.inner[one.used];
      }
      Object.assign(here, { child: one.inner[one.used], return: tops[turn], sibling: null });
      if (before) before.sibling = here; else tops[turn].child = here;
      return here;
    }, null);
  };
}

/* A song's lines in a box, as Spotify draws them. The function it returns makes line n the sung one: every line whose state changes is
   thrown away and made again. Its change(song) puts up another song whose lyrics Spotify already has: lines that were still to come stay
   the same elements, with other words. */
function singer(box, song, options) {
  var states = [];
  options = options || {};
  var note = options.timeless || options.untimed ? null : reactNotes(box.closest(".spotify-column"));
  var sing = function (now) {
    for (; states.length > song.length; states.pop()) box.children[states.length - 1].remove();
    song.forEach(function (line, i) {
      var state = options.untimed ? "still" : i < now ? "past" : i === now ? "now" : "next";
      if (states[i] === state) {
        if (box.children[i].textContent !== line[1]) box.children[i].firstChild.textContent = line[1];
        return;
      }
      var el = document.createElement("div");
      el.dir = "auto";
      el.className = "spotify-" + state;
      el.innerHTML = "<div></div>";
      el.firstChild.textContent = line[1];
      if (states[i]) box.replaceChild(el, box.children[i]); else box.insertBefore(el, box.lastChild);
      states[i] = state;
    });
    if (note) note(song.map(function (line, i) { return [box.children[i], line[1], line[0]]; }));
    return box.children[now];
  };
  sing.change = function (other) { song = other; return sing(-1); };
  sing(-1);
  return sing;
}
var SPOTIFY_LINES = '<div class="spotify-song"><div><p class="e-101111-text encore-text-body-small" dir="auto">Lyrics provided by Nobody</p></div></div>';
var SPOTIFY_COLUMN = '<div class="spotify-column" style="' + LYRIC_COLOURS + '"><div style="display: flex; flex-direction: column; align-items: center; padding: 300px 0 900px"><div class="spotify-words" style="font: 700 64px serif">' + SPOTIFY_LINES + "</div></div></div>";

/* The lyrics view ("full") or the side panel's live card ("card"). */
function stageLyrics(kind, song, options) {
  options = options || {};
  var made = document.createElement("div");
  if (kind === "full") {
    made.className = "spotify-view";
    made.style.cssText = "position: fixed; left: 8px; top: 8px; z-index: 50; overflow: hidden; height: calc(100vh - 16px); width: " + (options.width || 2000) + "px";
    made.innerHTML = '<div data-overlayscrollbars="host" style="position: relative; overflow: hidden; height: 100%"><div data-overlayscrollbars-viewport="scrollbarHidden overflow" style="overflow-y: scroll; height: 100%">' +
      '<div class="_globalTranslateSubtitlesForBelowFoldCards">' + SPOTIFY_COLUMN + "</div></div></div>";
    document.querySelector(".Root__top-container").appendChild(made);
  } else {
    made.innerHTML = '<div data-testid="lyrics-npv-section" class="spotify-column" style="' + LYRIC_COLOURS + '"><div class="encore-text-body-medium-bold">Lyrics</div><div class="spotify-lines" style="height: 180px; overflow: hidden">' + SPOTIFY_LINES + "</div></div>";
    document.querySelector(".main-nowPlayingView-container").appendChild(made);
  }
  var box = made.querySelector(".spotify-song");
  return { made: made, column: made.querySelector(".spotify-column"), lines: box.children, sing: singer(box, song, options), end: function () { made.remove(); } };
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

/* A change to a song whose lyrics Spotify already has. The lines stay the same elements, and most of them still hang on the last song's
   notes. In the real Spotify that put up lines six ahead of the singer, and others three behind. */
async function changeTests(ok, reduced) {
  var quick = SONG.map(function (line, i) { return [500 + 600 * i, "Quick words number " + i]; }), slow = SONG.map(function (line, i) { return [1000 + 4000 * i, "Slow words number " + i]; });
  var boards = [stageLyrics("full", quick, { width: 1500 }), stageLyrics("card", quick)];
  var up = function () { return boards.map(function (board) { return [].findIndex.call(board.lines, function (l) { return l.hasAttribute("data-nateay-now"); }); }).join(" and "); };
  var both = function (what, how) { boards.forEach(function (board) { what === "sing" ? board.sing(how) : board.sing.change(how); }); };
  clock(100000, true);
  await wait(20);
  clock(1200);
  both("sing", 1);
  await wait(60);
  ok(up() === "1 and 1", "a quick song's line is up (" + up() + ")");
  both("change", slow);
  clock(5100);
  await wait(60);
  ok(up() === "1 and 1", "after a change to a song whose lyrics Spotify already has, this song's line is up, not the one the last song had at that time (" + up() + ")");
  await play(8800, 250);
  ok(up() === "2 and 2", "...and the next one comes up when it's sung (" + up() + ")");
  await play(9000, 1000);
  var lit = marked("nateay-lit", boards[0].column);
  ok(reduced || (lit.length > 4 && lit.length < 14), "...with letters at this song's pace, not the last one's (" + JSON.stringify(lit) + ")");
  both("sing", 2);
  both("change", quick);
  clock(3000);
  await wait(60);
  ok(up() === "4 and 4", "...and back again (" + up() + ")");
  /* Should React's notes ever look different, the line's own will do. */
  boards.forEach(function (board) { delete board.column["__reactFiber$test"]; });
  both("sing", 4);
  clock(3650);
  await wait(60);
  ok(up() === "5 and 5", "without a way down from the root it goes by what hangs on the lines (" + up() + ")");
  /* An empty line: the singer is done, and nobody sings for a while. */
  both("change", [[1000, "Paper boats on silver rain"], [2200, ""], [9000, "Hold the night"], [13000, ""]]);
  clock(2150, true);
  await wait(60);
  ok(up() === "0 and 0" && marked("nateay-lit", boards[0].column) === "Paper boats on silver rain", "a line is all lit when an empty one says that the singer is done (" + marked("nateay-lit", boards[0].column) + ")");
  clock(6000, true);
  await wait(60);
  ok(up() === "0 and 0", "...and stays up until somebody sings again (" + up() + ")");
  clock(12950, true);
  await wait(60);
  ok(up() === "2 and 2" && marked("nateay-lit", boards[0].column) === "Hold the night", "...the last line of a song too (" + marked("nateay-lit", boards[0].column) + ")");
  boards.forEach(function (board) { board.end(); });
  await wait(100);
}

/* The board keeps time by the song's own clock. Spotify looks at it twice a second, so its own mark comes up to half a second late. */
async function timeTests(ok, reduced) {
  var full = stageLyrics("full", SONG, { width: 1500 }), card = stageLyrics("card", SONG), view = full.made.querySelector("[data-overlayscrollbars-viewport]"), little = card.made.querySelector(".spotify-lines");
  var up = function (where) { return [].findIndex.call(where.lines, function (l) { return l.hasAttribute("data-nateay-now"); }); };
  var off = function (where, i) { var l = box(where.lines[i]), v = box(where === full ? view : little); return l.top + l.height / 2 - v.top - v.height / 2; };
  var tone = function (i) { return getComputedStyle(full.lines[i]).color; }, calm = function () { settle(); document.getAnimations().forEach(function (a) { a.finish(); }); };
  clock(1000);
  full.sing(0);
  card.sing(0);
  await play(1000, 1550);
  ok(up(full) === 0 && up(card) === 0, "a line stays up while it's sung (" + up(full) + ")");
  settle();
  var writes = 0, watch = new MutationObserver(function (changes) { writes += changes.length; });
  watch.observe(full.lines[0], { attributes: true, attributeFilter: ["style"] });
  await play(2800, 200);
  ok(up(full) === 1 && up(card) === 1 && full.lines[0].className === "spotify-now", "the next one comes up 0.1 seconds before it's sung, while Spotify still shows the last (" + up(full) + ")");
  ok(tone(1) === "rgb(244, 244, 244)", "...in white, though Spotify thinks it's still to come (" + tone(1) + ")");
  /* The light moves on by the song's clock too. */
  var warmth = function (i) { return +full.lines[i].style.getPropertyValue("--nateay-warm"); }, bright = function (i) { return +/\d+/.exec(tone(i))[0]; };
  var cooling = warmth(0), nearer = bright(3), moving = full.column.getAnimations({ subtree: true }).length + card.column.getAnimations({ subtree: true }).length;
  ok(reduced ? cooling === 0 : cooling > 0.3 && cooling < 1 && bright(0) > 110 && bright(0) < 244, "...and the last one cools down, though Spotify thinks it's still being sung (" + cooling + ", " + tone(0) + ")");
  ok(reduced ? nearer === 92 : nearer > 77 && nearer < 92, "...while the lines around the singer grow a bit brighter or dimmer (" + nearer + ")");
  await play(3030, 1450);
  watch.disconnect();
  ok(tone(0) === "rgb(84, 84, 84)" && bright(3) === 92, "...until it's grey, and they are as they should be (" + [tone(0), bright(3)].join(", ") + ")");
  ok(reduced || (moving === 0 && writes > 6 && writes < 24), "...in a few steps: an animation would be drawn 120 times a second, all through the song (" + moving + " animations, " + writes + " steps)");
  ok([].every.call(full.lines, function (l) { return !l.style.length; }), "...and leaves nothing behind on Spotify's lines");
  var looks = 0, later = window.setTimeout;
  window.setTimeout = function (what) { if (what.name === "nateayKeepTime") looks++; return later.apply(window, arguments); };
  await play(2950, 550);
  window.setTimeout = later;
  var lit = marked("nateay-lit", full.column), first = SONG[1][1];
  ok((reduced || looks > 2) && looks < lit.length + 8, "it only looks at the clock when a letter is due (" + looks + " times for " + lit.length + " letters)");
  ok(reduced ? lit === first : lit.length > 2 && lit.length < first.length && first.indexOf(lit) === 0, "its letters light up from the moment it's sung (" + JSON.stringify(lit) + ")");
  full.sing(1);
  card.sing(1);
  await Promise.resolve();
  var after = marked("nateay-lit", full.column);
  ok(up(full) === 1 && after.length >= lit.length && after.length <= lit.length + 3 && full.lines[1].className === "spotify-now", "when Spotify's own mark gets there at last, nothing happens (" + JSON.stringify(after) + ")");
  ok(warmth(0) === 0, "...and the line before, which Spotify makes again, doesn't light up once more");
  if (!reduced) {
    clock(100000, true); /* a jump of just a second would look like the song playing on */
    await wait(20);
    clock(4890, true);
    await wait(60);
    ok(marked("nateay-unsung", full.column).length < 2 && up(full) === 1, "the last letter is lit when the singer is done, before the next line comes up (" + JSON.stringify(marked("nateay-unsung", full.column)) + ")");
  }

  /* The board glides along: it's in place when the singer starts. */
  clock(9000);
  full.sing(3);
  card.sing(3);
  await wait(900);
  var was = view.scrollTop, page = window.scrollY;
  await play(10800, 200);
  await wait(700);
  ok(up(full) === 4 && view.scrollTop > was + 20 && Math.abs(off(full, 4)) < 2, "the board brings the line to its middle, without waiting for Spotify (" + off(full, 4).toFixed(1) + " px off; scrolled from " + was + " to " + view.scrollTop + " of " + view.scrollHeight + ", " + up(full) + " is up)");
  ok(Math.abs(off(card, 4)) < 2 && window.scrollY === page, "...the side panel's too, and nothing else on the page moves (" + off(card, 4).toFixed(1) + " px off)");
  view.scrollTop = 9999;
  var away = view.scrollTop;
  await play(12800, 300);
  await wait(700);
  ok(up(full) === 5 && view.scrollTop === away, "somebody who has scrolled away isn't pulled back");
  clock(1100);
  await wait(60);
  clock(19000);
  full.sing(8);
  await wait(900);
  ok(up(full) === 8 && Math.abs(off(full, 8)) < 2, "after a jump in the song the board jumps along (" + off(full, 8).toFixed(1) + " px off)");
  clock(1100);
  await wait(60);
  ok(up(full) === 0 && (reduced || marked("nateay-lit", full.column).length < 6), "...backwards too, at once");
  clock(2890, true);
  await wait(1800);
  ok(up(full) === 0, "a paused song's next line doesn't come up by itself");
  /* As it pauses, Spotify finds the song a bit behind where it seemed to be. */
  clock(50000, true);
  await wait(20);
  clock(3700);
  await wait(90);
  var far = marked("nateay-lit", full.column);
  clock(3480, true);
  await wait(60);
  ok(up(full) === 1 && marked("nateay-lit", full.column) === far, "as it pauses no letter goes dark again (" + JSON.stringify(far) + ", then " + JSON.stringify(marked("nateay-lit", full.column)) + ")");
  clock(50000, true);
  await wait(20);
  clock(2920);
  await wait(30);
  clock(2700, true);
  await wait(60);
  ok(up(full) === 1, "...and no line goes back down");
  clock(1200, true);
  await wait(60);
  ok(up(full) === 0, "...but a real step back is one");
  clock(9100, true);
  await wait(60);
  clock(11100, true);
  await wait(60);
  full.sing(4); /* Spotify's own mark: line 3 is made anew in the middle of cooling down */
  await wait(30);
  ok(up(full) === 4 && (reduced || (warmth(3) > 0.3 && warmth(3) < 1)), "a line that Spotify makes anew while it cools down goes on from where it was (" + warmth(3) + ")");
  await wait(600);
  ok(warmth(3) < 0.4, "...also when the song has been paused");
  await wait(700);
  ok(warmth(3) === 0 && !full.lines[3].style.length, "...to the end");
  await play(12600, 900);
  await play(14800, 200);
  ok(up(full) === 6 && bright(2) === 54 && (reduced ? bright(3) === 54 : bright(3) > 54 && bright(3) < 66), "lines far behind stay as they are as the light moves on (" + [up(full), bright(2), bright(3)].join(", ") + ")");
  clock(11100, true);
  await wait(60);
  /* Reading a bit further on, with the sung line still in sight. */
  await wait(600);
  full.column.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  view.scrollTop += 330;
  await wait(1200);
  var read = off(full, 4);
  await wait(4200);
  ok(read < -300 && Math.abs(off(full, 4)) < 2, "after some reading the board comes back to the singer by itself (" + read.toFixed(0) + " px off, then " + off(full, 4).toFixed(0) + ")");

  /* Headphones with a delay of their own, or somebody who likes it earlier. */
  clock(50000, true);
  await wait(20);
  document.documentElement.style.setProperty("--nateay-lead", "500");
  window.nateayRedraw();
  clock(2450);
  await wait(60);
  var ahead = up(full);
  document.documentElement.style.setProperty("--nateay-lead", "-500");
  window.nateayRedraw();
  clock(2750);
  await wait(60);
  ok(ahead === 1 && up(full) === 0, "the lead dial makes all of it earlier or later (" + [ahead, up(full)].join(", ") + ")");
  document.documentElement.style.setProperty("--nateay-lead", "0");
  window.nateayRedraw();

  /* Bluetooth headphones: what's played is heard a good while later. */
  var asked = headphones.asked;
  clock(4000);
  await wait(300);
  ok(headphones.open === 0 && headphones.asked === asked, "while the song just plays on nothing is asked");
  clock(4000, true);
  headphones.late = 230;
  await wait(6000);
  clock(2600);
  await wait(300);
  var early = up(full);
  await play(3010, 160);
  ok(early === 0 && up(full) === 1 && headphones.asked === asked + 1 && headphones.open === 0, "with headphones that play it 0.2 seconds later the lyrics are that much later too, from the moment the music goes on (" + [early, up(full), headphones.asked - asked, headphones.open].join(", ") + ")");
  headphones.late = 30;
  navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
  await play(4000, 2200);
  clock(2920);
  await wait(60);
  ok(up(full) === 1 && headphones.asked === asked + 2, "...and when they're taken off, on time again (" + up(full) + ")");
  for (const [from, when] of [[1950, "in the middle of a line"], [1330, "just after a line has come up"]]) {
    headphones.late = 30;
    navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
    await play(15000, 2200);
    clock(100000, true);
    await wait(20);
    headphones.late = 200;
    navigator.mediaDevices.dispatchEvent(new Event("devicechange")); /* it's known 1.65 seconds from now */
    asked = headphones.asked;
    var back = [], last = [-1, 0], over = false;
    play(from, 2600).then(function () { over = true; });
    while (!over) {
      await wait(10);
      var now = [up(full), marked("nateay-lit", full.column).length];
      if (now[0] < last[0] || (now[0] === last[0] && now[1] < last[1])) back.push(last.join(" with ") + " to " + now.join(" with "));
      last = now;
    }
    ok(!back.length && last[0] === 1 && headphones.asked === asked + 1, "headphones that come " + when + ": no line and no letter goes back, the clock waits (" + (back.join(", ") || "line " + last[0]) + ")");
  }
  headphones.late = 30;
  navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
  await play(15000, 2200);
  full.end();
  card.end();
  await wait(100);
}

async function lyricTests(ok, reduced) {
  var all = function () { return ["nateay-unsung", "nateay-lit", "nateay-backing", "nateay-ember"].map(function (name) { return marked(name); }).join("/"); }, before = all();
  var first = SONG[0][1], full = stageLyrics("full", SONG), card = stageLyrics("card", SONG);
  clock(0);
  await wait(200);
  var nows = function (where) { return where.column.querySelectorAll("[data-nateay-now]"); };
  ok(nows(full).length === 0 && nows(card).length === 0 && marked("nateay-unsung", full.column) === "", "before the first line nothing is marked as sung");

  /* The words light up as they're sung. */
  clock(100000, true);
  await wait(20);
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
    clock(2690, true);
    await wait(100);
    ok(marked("nateay-unsung", full.column).length < 2 && marked("nateay-lit", full.column).length > first.length - 2, "at the end of the line all of it is lit");
  }
  clock(2690, true);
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
  ok(reduced ? full.lines[0].style.getPropertyValue("--nateay-warm") === "" : +full.lines[0].style.getPropertyValue("--nateay-warm") > 0.5, "the line just sung cools down (not with reduced motion)");
  var ember = getComputedStyle(full.lines[0], "::highlight(nateay-ember)").textShadow;
  ok(reduced ? marked("nateay-ember") === "" : marked("nateay-ember", full.column) === first && marked("nateay-ember", card.column) === first && /^rgba\((2[0-4]\d), \1, \1, 0\.5\) 0px 0px 14px/.test(ember), "...and so does its glow (" + ember + ")");
  ok([].every.call(full.lines, function (l) { return getComputedStyle(l).textShadow === "none"; }), "...which is only marked text: a shadow that goes from one line to the next makes the browser lay out its page");
  ok(marked("nateay-backing", full.column) === "(hold the night)", "backing vocals, in brackets, are marked");
  ok(getComputedStyle(second, "::highlight(nateay-backing)").color === "rgb(180, 180, 180)" && /^rgb\((6[5-9]|7[0-8]), /.test(getComputedStyle(full.lines[2], "::highlight(nateay-backing)").color), "...and quieter than the lead, sung or not (" + getComputedStyle(full.lines[2], "::highlight(nateay-backing)").color + ")");
  await wait(600);
  settle();
  document.getAnimations().forEach(function (a) { a.finish(); });
  var bright = [].map.call(full.lines, function (l) { return +/\d+/.exec(getComputedStyle(l).color)[0]; });
  ok(bright.slice(1, 10).join() === "244,110,92,77,64,54,54,54,54" && bright[0] < 160, "the further a line is from the singer, the dimmer (" + bright.slice(0, 10).join(", ") + ")");
  ok([].every.call(full.lines, function (l) { return getComputedStyle(l).opacity === "1"; }), "...in plain greys: the browser sorts its page by whatever is see-through, for every picture it draws");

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
  await play(7000, 1800);
  ok(getComputedStyle(full.lines[2].firstChild).backgroundImage.indexOf("rgb(244, 244, 244)") > 0, "...in white");
  await play(8800, 300);
  var gone = getComputedStyle(full.lines[2].firstChild);
  ok(full.lines[3].hasAttribute("data-nateay-now") && gone.backgroundImage === "none" && gone.backgroundColor === getComputedStyle(full.lines[2]).color, "...and cool down with their line (" + gone.backgroundColor + ")");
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
  ok(nows(still).length === 0 && getComputedStyle(still.lines[9]).opacity === "1" && getComputedStyle(still.lines[9]).color === getComputedStyle(still.lines[0]).color, "lyrics with no timings have no sung line, and none is dimmed");
  still.end();
  var blind = stageLyrics("full", SONG, { timeless: true });
  blind.sing(0);
  await wait(200);
  ok(nows(blind).length === 1 && marked("nateay-unsung", blind.column) === "" && marked("nateay-lit", blind.column) === first, "if Spotify stops saying when lines start, a line simply lights up whole");
  blind.end();
}

/* The cover beside the words, in full screen: where there's room, and never over them. */
async function besideTests(ok, reduced, resized) {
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
      /* Spotify's bars: the view is pushed in from the top and the bottom while they're there. */
      var spot = boxes([pic === null ? song : song.querySelector("img"), song]);
      stage.made.style.top = "64px";
      stage.made.style.height = "calc(100vh - 153px)";
      await resized(stage.made);
      ok(boxes([song.querySelector("img"), song]) === spot, "it stays where it is when Spotify's bars come and go");
      stage.made.style.top = "8px";
      stage.made.style.height = "calc(100vh - 16px)";
      await resized(stage.made);
      var t = song.querySelector(".nateay-beside-title"), a = song.querySelector(".nateay-beside-artist");
      ok(t.textContent === was[0] && a.textContent === was[1] && getComputedStyle(t).fontFamily.indexOf('"Nateay LED"') === 0 && same(px(t), led(40)) && getComputedStyle(a).color === "rgb(154, 154, 154)", "the song under it in LED, the artist in grey");
      ok(song.querySelector("img").src === kept, "it's the cover of the song that's playing");
      ok(getComputedStyle(song.closest(".nateay-beside")).pointerEvents === "none" && song.closest("[aria-hidden]"), "it never catches the mouse, and isn't read out twice");
      var glow = glowIn(song.querySelector(".nateay-beside-cover"));
      ok(glow.colour[2] > glow.colour[0] * 1.8 && glow.middle > 0.97 && glow.edge < 0.6 && glow.rim < 0.02 && glow.reach > 60 && glow.reach < 140, "its glow is only around itself (" + JSON.stringify(glow) + ")");
      title.textContent = "Paper Boats";
      by.textContent = "Nobody";
      small.src = "https://127.0.0.1:9/image/ab67616d000011eb0123456789abcdef01234567"; /* nobody there: it fails at once */
      await stir();
      await wait(1500);
      ok(t.textContent === "Paper Boats" && a.textContent === "Nobody" && !song.querySelector("img"), "it follows the song, and never shows the wrong cover");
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
