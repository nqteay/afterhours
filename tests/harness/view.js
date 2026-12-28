/* A pretend big view, built box for box like Spotify 1.3.14's expanded Now Playing view, and the tests of the scene the theme makes
   of it: the sky over a long lake, the song's cover over the water, and beside it the song's name or the line being sung. harness.js
   runs viewTests() and verseTests() once theme.js is in the page. */
function box(element) { return element.getBoundingClientRect(); }
function boxes(elements) { return elements.map(function (e) { var b = box(e); return [b.left, b.top, b.width, b.height].map(function (n) { return n.toFixed(1); }).join(" "); }).join(" | "); }

/* Once the mouse rests in Canvas and artist mode, Spotify names the song in a corner. */
var SPOTIFY_NAMES = '<div style="position: absolute; left: 48px; bottom: 32px"><div class="spotify-names"><div class="cover-art" style="width: 92px; height: 92px"></div><div class="main-trackInfo-container"><a>Night drive</a></div></div></div>';

/* show(kind) swaps the picture, as pressing a mode's button does. bars(false) is what happens when the mouse rests: Spotify's bars go,
   the view grows into their room, and its first screen loses its lasting name. */
function stageView(width, resized) {
  var made = document.createElement("div"), shown = null;
  made.className = "spotify-view";
  made.style.cssText = "position: fixed; left: 8px; overflow: hidden; z-index: 50; width: " + width + "px";
  made.innerHTML = '<div class="spotify-bar" style="position: absolute; z-index: 4; inset: 0 0 auto; height: 72px; padding: 16px; --header-text-color: #fff"><button class="spotify-mode" aria-label="Show artwork" style="width: 32px; height: 32px"></button><button aria-label="Show Canvas" aria-checked="false"></button></div>' +
    '<div style="position: relative; height: 100%; overflow: hidden; container: spotify-view / size"><div data-overlayscrollbars-viewport="scrollbarHidden overflow" style="position: relative; height: 100%; overflow: hidden scroll">' +
    '<div class="spotify-first _globalTranslateSubtitlesForBelowFoldCards" style="position: relative; height: 100%; overflow-x: clip"></div><div style="height: 1200px">Related music videos</div></div></div>';
  document.querySelector(".Root__top-container").appendChild(made);
  var first = made.querySelector(".spotify-first");
  var inside = {
    cover: '<div style="transform: translateX(0px)"><div style="cursor: grab; width: 58vh; height: 58vh"><img class="spotify-art" alt="" style="width: 100%" src="' + cover("#ff7a3d") + '"></div></div>',
    video: SPOTIFY_NAMES + '<div class="spotify-canvas" style="height: 58vh; aspect-ratio: 9 / 16; overflow: hidden; background: rgba(0, 0, 0, .5)"><video style="width: 100%; height: 100%"></video></div>',
    photo: SPOTIFY_NAMES + '<div class="spotify-photo" style="width: 100%; height: 100%"></div>',
    empty: "",
    lyrics: SPOTIFY_COLUMN,
    movie: '<div class="VideoPlayer__container"><video></video></div>'
  };
  var view = { made: made, first: first,
    show: function (kind, song, options) {
      made.querySelector('[aria-label="Show Canvas"]').setAttribute("aria-checked", kind === "video");
      var next = document.createElement("div");
      next.style.cssText = "position: absolute; inset: 0; transform: translateX(0%); opacity: 1";
      next.innerHTML = '<div style="height: 100%; display: flex; flex-direction: column; position: relative"><div style="flex-shrink: 0; height: 100%; position: relative; --cinema-mode-bg-color-from: #535353FF' +
        (kind === "photo" ? "; --cinema-mode-bg-image: url(&quot;" + (view.photo || cover("#335577")) + "&quot;)" : "") + '"><div class="spotify-sheet" style="position: absolute; inset: 0; z-index: -1; background: #000"></div><div style="width: 100%; height: calc(100vh - 16px); display: flex; justify-content: center; align-items: ' + (kind === "lyrics" ? "flex-start" : "center") + '">' + inside[kind] + "</div></div></div>";
      if (kind === "lyrics") {
        view.sing = singer(next.querySelector(".spotify-song"), song || SONG, options);
        view.lines = next.querySelector(".spotify-song").children;
        view.column = next.querySelector(".spotify-column");
      }
      if (shown) shown.replaceWith(next); else first.insertBefore(next, first.firstChild);
      shown = next;
      return next;
    },
    bars: function (there) {
      made.style.top = there ? "64px" : "8px";
      made.style.bottom = there ? "89px" : "9px";
      first.classList.toggle("_globalTranslateSubtitlesForBelowFoldCards", there);
      return resized(made);
    },
    end: function () { made.remove(); }
  };
  made.style.top = "64px";
  made.style.bottom = "89px";
  return view;
}
/* Gives the player a cover, which the page has none of at this point. Returns the image and how to take it away again. */
function dressPlayer(colour) {
  var widget = document.querySelector('[data-testid="now-playing-widget-v2"]'), small = widget.querySelector("img"), mine = !small;
  if (mine) small = widget.querySelector(".cover-art").appendChild(document.createElement("img"));
  small.src = cover(colour);
  return { img: small, undress: function () { if (mine) small.remove(); } };
}

/* Where a text's LED letters are, without the air above and below them: they stand on the line at 0.8 of its size, 0.7 tall. */
function letters(element) {
  var range = document.createRange(), size = px(element);
  range.selectNodeContents(document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode());
  var b = range.getBoundingClientRect(), rows = new Set([].map.call(range.getClientRects(), function (r) { return Math.round(r.top); }));
  return { left: b.left, right: b.right, top: b.top + 0.1 * size, bottom: b.bottom - 0.2 * size, rows: rows.size, width: b.width };
}
function shine(colour) { var n = colour.match(/[\d.]+/g).map(Number); return Math.max(n[0], n[1], n[2]) * (n[3] === undefined ? 1 : n[3]); }
/* A cover's glow: its colour in the middle, how solid it is there, at the middle of the cover's edges and at the glow's own edge (0 to 1), and how
   much further than the cover it reaches. */
function glowIn(frame) {
  var glow = frame.querySelector(".nateay-glow"), g = box(glow), f = box(frame), pen = glow.getContext && glow.getContext("2d");
  if (!pen) return { colour: [0, 0, 0], middle: 0, edge: 1, rim: 1, reach: 0 };
  var at = function (x, y) { return pen.getImageData(Math.min(glow.width - 1, Math.floor((x - g.left) / g.width * glow.width)), Math.min(glow.height - 1, Math.floor((y - g.top) / g.height * glow.height)), 1, 1).data; };
  var x = f.left + f.width / 2, y = f.top + f.height / 2, middle = at(x, y), edges = [at(f.left, y), at(f.right, y), at(x, f.top), at(x, f.bottom)], rims = [at(g.left + 1, y), at(g.right - 1, y), at(x, g.top + 1), at(x, g.bottom - 1)];
  var most = function (list) { return Math.max.apply(null, list.map(function (c) { return c[3] / 255; })); };
  return { colour: [].slice.call(middle, 0, 3), middle: middle[3] / 255, edge: most(edges), rim: most(rims), reach: (g.width - f.width) / 2, tall: (g.height - f.height) / 2, px: glow.width };
}
/* A moving sky is painted once the browser has noticed it's in view, which headless Chrome does late. */
async function until(test) { for (var tries = 0; tries < 80 && !test(); tries++) await wait(100); }
/* Spotify only ever has one big view. The page's own two wait outside meanwhile. */
function aside() {
  var others = ["npvx", "lyricsview"].map(function (id) { var e = document.getElementById(id), mark = document.createComment(id); e.replaceWith(mark); return [e, mark]; });
  return function () { others.forEach(function (pair) { pair[1].replaceWith(pair[0]); }); };
}
/* Makes the pictures the theme asks for (all of them, or `which`) arrive `ms` late, until the function it returns is called. */
function slowly(ms, player, which) {
  var real = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get: real.get, set: function (v) {
    var image = this;
    if (image === player.img || (which && !which.test(v))) real.set.call(image, v); else setTimeout(function () { real.set.call(image, v); }, ms);
  } });
  return function () { Object.defineProperty(HTMLImageElement.prototype, "src", real); };
}
function stir(ms) { document.body.appendChild(document.createElement("b")); return wait(ms || 250); }
function seen(e) { return getComputedStyle(e).visibility === "visible" && getComputedStyle(e).display !== "none" && box(e).width > 0; }
function finished() { document.getAnimations().forEach(function (a) { a.finish(); }); }

async function viewTests(ok, reduced, resized) {
  window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 23, 30).getTime(); /* night: the sky itself has no colours */
  window.nateayRedraw();
  var back = aside(), player = dressPlayer("#18a3a8"), view = stageView(1800, resized);
  var watch = function () { return view.first.querySelector(".nateay-watch"); };
  document.body.appendChild(document.createElement("b")); /* the theme has just had a look round, and wouldn't have another at once */
  await Promise.resolve();
  var own = view.show("cover").querySelector("img");
  await Promise.resolve();
  ok(watch() && watch().querySelector("canvas").width > 100 && !seen(own), "the big view is the sky from its very first frame: Spotify's own picture never flashes up");
  await wait(400);
  var stage = watch().querySelector(".nateay-stage"), sky = stage.querySelector(".nateay-sky"), canvas = sky.querySelector("canvas"), frame = stage.querySelector(".nateay-cover");
  var song = stage.querySelector(".nateay-song"), artist = stage.querySelector(".nateay-artist");
  var cell = box(canvas).height / canvas.height, unit = Math.round(canvas.height * 0.8), water = box(sky).top + Math.round(unit * 0.77) * cell, f = box(frame), s = box(sky), pic = frame.querySelector("img");

  /* The cover over the lake. */
  ok(same(s.height, box(stage).height) && same(s.width, box(stage).width) && s.bottom - water > s.height * 0.3, "the sky and its lake fill the whole screen");
  ok(pic && pic.src === player.img.src && seen(pic) && same(f.width, f.height) && same(box(pic).width, f.width) && same(box(pic).height, f.height), "the song's cover is in it, whole and square");
  ok(f.height > s.height * 0.4 && f.top - s.top > s.height * 0.05, "...big (" + Math.round(f.height) + " of " + Math.round(s.height) + " px)");
  ok(f.bottom < water && water - f.bottom < s.height * 0.08, "...floating just over the water");
  ok(f.left - s.left > 40 && f.right < s.left + s.width * 0.45, "...on the left, so the moon and the sun have the rest of the sky");
  ok(whole((f.left - s.left) / cell) && whole((f.top - s.top) / cell) && whole(f.width / cell), "...on the sky's own grid, so its reflection fits under it");
  ok(whole(cell / pixel()) && unit > 200 && unit < 440, "the sky has about 300 rows of whole screen pixels (" + unit + ")");
  var glow = glowIn(frame);
  ok(glow.colour[0] < 30 && Math.abs(glow.colour[1] - 164) < 16 && Math.abs(glow.colour[2] - 170) < 16 && glow.middle > 0.97 && glow.edge > 0.4 && glow.edge < 0.6 && glow.rim < 0.02 && glow.reach > 100 && glow.reach < f.width / 2 && same(glow.reach, glow.tall),
    "...with its glow only around itself, in its own colour (" + JSON.stringify(glow) + ")");
  ok(getComputedStyle(frame.querySelector(".nateay-glow")).filter === "none" && glow.px < 260, "...painted once, and small: a blur in the stylesheet is worked out anew with every picture of the sky under it");
  var colours = function () { /* the coloured cells: how many, and the mean of each colour */
    var c = pixelsOf(canvas).getImageData(0, 0, canvas.width, canvas.height).data, found = { n: 0, stray: 0, r: 0, g: 0, b: 0 }, x0 = (f.left - s.left) / cell - 8, x1 = (f.right - s.left) / cell + 8;
    for (var i = 0; i < c.length; i += 4) if (Math.max(c[i], c[i + 1], c[i + 2]) - Math.min(c[i], c[i + 1], c[i + 2]) > 6) {
      var x = i / 4 % canvas.width, y = Math.floor(i / 4 / canvas.width);
      found.n++; found.r += c[i]; found.g += c[i + 1]; found.b += c[i + 2];
      if (x < x0 || x > x1 || y < Math.round(unit * 0.77)) found.stray++;
    }
    return found;
  };
  await until(function () { return colours().n > 300; });
  var mirrored = colours();
  ok(mirrored.n > 300 && mirrored.stray === 0 && mirrored.r < mirrored.b * 0.5, "the lake mirrors it in its own colours, and only there (" + [mirrored.n, mirrored.stray].join(", ") + ")");

  /* The song's name, beside the cover and over the water like it. */
  var l = letters(song), a = letters(artist);
  ok(song.textContent === "Night drive" && artist.textContent === "Halcyon" && shine(getComputedStyle(song).color) === 244 && shine(getComputedStyle(artist).color) >= 200 &&
    [song, artist].every(function (e) { return getComputedStyle(e).fontFamily.indexOf('"Nateay LED"') === 0 && whole(px(e) / 10 / pixel()); }), "the song's name and the artist in LED letters, both bright");
  ok(!stage.querySelector(".nateay-sign") && getComputedStyle(song).backgroundImage === "none" && l.bottom < water && l.top > s.top, "...in the picture itself, no strip under it");
  ok(Math.abs(l.bottom - f.bottom) < 1.1 && l.left - f.right > 20 && l.left - f.right < s.width * 0.06 && l.right < s.right - 40, "...beside the cover, standing on the same line over the water (" + (l.bottom - f.bottom).toFixed(1) + " px off)");
  ok(a.bottom < l.top && Math.abs(a.left - l.left) < 1.1 && px(song) > px(artist) * 1.6 && px(song) / 10 > s.width * 0.0026, "...the artist smaller above it, the name big (" + px(song) + " and " + px(artist) + " px)");
  var light = getComputedStyle(song).textShadow;
  ok((light.match(/px/g) || []).length === 6 && /rgba\(0, 0, 0/.test(light) && !/^rgba\(0, 0, 0/.test(light), "...glowing, over a thin dark edge that keeps it crisp, and no more than that, as every letter that lights up is drawn anew with it");
  ok(getComputedStyle(watch()).pointerEvents === "none" && watch().getAttribute("aria-hidden") === "true", "none of it catches the mouse, or is read out twice");
  var named = document.querySelector('[data-testid="now-playing-widget-v2"] [data-testid="context-item-link"] span'), was = named.textContent;
  var under = function (part) { /* how bright the water is where that part is mirrored */
    var y0 = Math.round((water - s.top) / cell + (water - part.bottom) / cell / 1.75), y1 = Math.round((water - s.top) / cell + (water - part.top) / cell / 1.75), x0 = Math.round((part.left - s.left) / cell), x1 = Math.round((part.right - s.left) / cell);
    var c = pixelsOf(canvas).getImageData(x0, y0, x1 - x0, y1 - y0).data, sum = 0;
    for (var i = 0; i < c.length; i += 4) sum += c[i];
    return sum / c.length * 4;
  };
  var withName = under(l);
  named.textContent = "";
  await stir(1600);
  await until(function () { return under(l) < withName * 0.8; });
  var without = under(l);
  named.textContent = was;
  await stir(1600);
  await until(function () { return under(l) > without * 1.2; });
  ok(withName > without * 1.25 && under(l) > without * 1.2, "the lake mirrors the name as well (" + [without, withName, under(l)].map(Math.round).join(", ") + ")");

  /* The bars come and go with every movement of the mouse. The picture mustn't. */
  finished();
  await wait(900);
  var place = function () { return boxes([sky, canvas, frame, song, artist]) + " " + canvas.width + " " + canvas.height; }, still = place();
  var unmoved = function () { var now = place().match(/[\d.-]+/g).map(Number); return still.match(/[\d.-]+/g).map(Number).every(function (n, i) { return Math.abs(n - now[i]) < 0.21; }); }; /* at 70% zoom the last digit isn't always the same */
  ok(same(box(stage).top, 8) && Math.abs(box(stage).height - (innerHeight - 16)) < 0.6, "the scene is as tall as the window, and hangs on the window (" + box(stage).top + ")");
  await view.bars(false);
  await stir();
  ok(unmoved() && watch(), "when the mouse rests and Spotify's bars go, nothing in it moves" + (unmoved() ? "" : " (" + still + " / " + place() + ")"));
  await view.bars(true);
  await stir();
  ok(unmoved() && view.first.querySelectorAll(".nateay-watch").length === 1, "...nor when they come back");
  ok(l.bottom < innerHeight - 89, "...and the player's bar never covers a word");

  /* The next song: its cover fades in over the last one, its name rises and the last one drifts off. All of it together, however long
     the cover takes; only when that's really long the name goes ahead. */
  var hangs = function () { return [].map.call(frame.querySelectorAll("img"), function (i) { return i.src; }); }, kept = player.img.src, quick = slowly(260, player);
  player.img.src = cover("#7030c0");
  named.textContent = "Slow Neon";
  await stir(120);
  ok(song.textContent === "Night drive" && hangs().length === 1 && hangs()[0] === kept, "a new song: while its cover is still on its way, nothing changes yet");
  await wait(260);
  ok(song.textContent === "Slow Neon" && hangs().pop() === player.img.src, "...then the cover and the name change together");
  quick();
  quick = slowly(3000, player);
  player.img.src = cover("#208040");
  named.textContent = "Still Waiting";
  await stir(850);
  ok(song.textContent === "Still Waiting" && hangs().pop() !== player.img.src, "a name never waits longer than about half a second for its cover");
  finished();
  await wait(900);
  ok(!frame.querySelector("img"), "...and the last song's cover goes with its name: the wrong one never stands beside the new one (" + hangs().length + " left)");
  quick();
  await wait(1900);
  await until(function () { return hangs().length; });
  ok(hangs().pop() === player.img.src, "...until it's there");
  player.img.src = kept;
  named.textContent = was;
  await stir(300);
  finished();
  await wait(1500);
  player.img.src = cover("#c03020");
  named.textContent = "Paper Boats";
  await stir(150);
  var hung = frame.querySelectorAll(".nateay-picture"), last = hung[hung.length - 1], gone = stage.querySelectorAll(".nateay-gone");
  ok(last.querySelector("img").src === player.img.src && (reduced ? getComputedStyle(last).animationName === "none" : hung.length === 2 && getComputedStyle(last).animationName === "nateay-appear"), "a new song's cover fades in over the last one (not with reduced motion)");
  ok(song.textContent === "Paper Boats" && (reduced ? gone.length === 0 && song.getAnimations().length === 0 : gone.length === 1 && /Night drive/.test(gone[0].textContent) && gone[0].getAnimations().length === 1), "...and its name rises while the last one drifts off (" + gone.length + ")");
  finished();
  await wait(1300);
  await until(function () { return colours().r > colours().b; });
  mirrored = colours();
  ok(frame.querySelectorAll(".nateay-picture").length === 1 && frame.querySelector("img").src === player.img.src && mirrored.n > 300 && mirrored.b < mirrored.r * 0.6 && !stage.querySelector(".nateay-gone"), "...then they're the only ones, and the lake shows the new cover too");
  named.textContent = was;
  var warm = getComputedStyle(stage).getPropertyValue("--nateay-light").split(",").map(Number);
  ok(warm.length === 3 && warm[0] === 255 && warm[2] < 200 && warm[2] > 60, "the words take on a hint of the cover's own light (" + warm.join(", ") + ")");
  var asked = [], real = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get: real.get, set: function (v) { if (this !== player.img) asked.push(String(v).slice(-40) + (this.crossOrigin ? "" : " (plain)")); real.set.call(this, v); } });
  player.img.src = "https://127.0.0.1:9/image/ab67616d000011eb0123456789abcdef01234567"; /* nobody there: it fails at once */
  await stir(1500);
  var songs = asked;
  asked = [];
  player.img.src = "https://127.0.0.1:9/image/ab6765630000f68d0123456789abcdef01234567";
  await stir(900);
  ok(asked.indexOf("ab6765630000ba8a0123456789abcdef01234567") >= 0, "a podcast's cover has its large size too, under another number (" + asked.join(", ") + ")");
  asked = songs;
  Object.defineProperty(HTMLImageElement.prototype, "src", real);
  var wanted = ["ab67616d0000b2730123456789abcdef01234567", "ab67616d000082c10123456789abcdef01234567"].slice(0, f.width * window.devicePixelRatio > 640 ? 2 : 1).concat("ab67616d000011eb0123456789abcdef01234567", "ab67616d000011eb0123456789abcdef01234567 (plain)");
  ok(asked.join() === wanted.join(), "if the sharp ones can't be had it asks for the player's own, and for one the lake can't mirror (" + asked.join(", then ") + ")");
  ok(!frame.querySelector("img") && song.textContent === "Night drive" && seen(sky), "with no cover to be had there's no wrong one either: just the sky and the song");
  player.img.src = cover("#18a3a8");
  await stir(400);
  await until(function () { return colours().n > 300; });
  ok(frame.querySelectorAll("img").length === 1 && colours().n > 300, "...until there is one again (" + colours().n + ")");
  finished();
  await wait(900);
  for (const [name, most] of [["New Person, Same Old Mistakes", 1], ["A name that goes on and on, further than any sign in the world is wide, and then some more of it", 3]]) {
    named.textContent = name;
    await stir();
    finished();
    var long = letters(song);
    ok(long.rows <= most && long.right <= s.right - 40 && long.left >= f.right && Math.abs(long.bottom - f.bottom) < 1.1 && letters(artist).top > s.top + 40 && letters(artist).bottom < long.top && px(song) / 10 >= 2 * pixel(), "a name of " + name.length + " letters: " + long.rows + " row(s), " + px(song) + " px, inside the picture, on the same line");
  }
  named.textContent = was;
  await stir();
  finished();
  await wait(900);

  /* Canvas: the song's video stands where the cover was. Until it has something to show the cover stands in, cut to its shape. */
  var clip = view.show("video").querySelector(".spotify-canvas"), film = clip.querySelector("video"), ready = 0;
  Object.defineProperties(film, { readyState: { configurable: true, get: function () { return ready; } }, videoWidth: { value: 90 }, videoHeight: { value: 160 } });
  await Promise.resolve();
  finished();
  var v = box(clip), g = box(frame), above = view.first.querySelector(":scope > div:not(.nateay-watch)");
  ok(watch() && Math.abs(v.left - g.left) < 0.6 && Math.abs(v.top - g.top) < 0.6 && Math.abs(v.width - g.width) < 0.6 && Math.abs(v.height - g.height) < 0.6 && v.height > v.width * 1.7, "Canvas shows the song's video, upright, in the cover's place (" + [v.left - g.left, v.top - g.top, v.width - g.width, v.height - g.height].map(function (n) { return n.toFixed(1); }).join(", ") + ")");
  ok(strength(clip) < 0.05 && seen(frame.querySelector("img")) && same(box(frame.querySelector("img")).height, g.height), "...but as long as that has nothing to show, the cover is there in its shape");
  var upright = glowIn(frame);
  ok(upright.middle > 0.9 && upright.rim < 0.02 && same(upright.reach, upright.tall) && same(upright.reach, glow.reach), "...with a glow of that shape (" + JSON.stringify(upright) + ")");
  ready = 4;
  film.dispatchEvent(new Event("loadeddata"));
  await wait(150);
  finished();
  ok(strength(clip) === 1 && seen(clip) && +getComputedStyle(above).zIndex > +getComputedStyle(watch()).zIndex, "...then the video comes up in front of it");
  ok(!seen(view.first.querySelector(".spotify-sheet")), "...and Spotify's black sheet behind the video doesn't hide the sky");
  ok(!seen(view.first.querySelector(".spotify-names a")), "...nor does it name the song a second time in the corner");
  l = letters(song);
  ok(g.bottom < water && l.left - v.right > 20 && l.left - v.right < s.width * 0.06 && Math.abs(l.bottom - v.bottom) < 1.1, "...over the water, with the song's name beside it");
  if (!reduced) { /* a pretend video, all one colour. At the end of every loop it has nothing to show for a moment. */
    var pen = OffscreenCanvasRenderingContext2D.prototype, draw = pen.drawImage;
    pen.drawImage = function (what) { if (what !== film) draw.apply(this, arguments); else if (ready > 1) { this.fillStyle = "#c03020"; this.fillRect(0, 0, 999, 999); } };
    await until(function () { var c = colours(); return c.n > 300 && c.r > c.b; });
    var playing = colours().n, least = playing;
    ready = 1;
    for (var look = 0; look < 6; look++) { await wait(100); least = Math.min(least, colours().n); }
    ok(playing > 300 && least > playing * 0.8 && strength(clip) === 1, "...mirrored in the lake, without a blink when the video starts over (" + playing + ", at least " + least + " cells)");
    ready = 4;
    pen.drawImage = draw;
  }
  await view.bars(false);
  ok(Math.abs(box(clip).top - v.top) < 0.6 && Math.abs(box(clip).height - v.height) < 0.6, "...and it stays put when the bars go");
  await view.bars(true);

  /* The artist's picture has the whole screen. */
  var photo = view.show("photo").querySelector(".spotify-photo");
  await stir(100);
  l = letters(song);
  ok(watch() && seen(photo) && !seen(sky) && !seen(frame) && getComputedStyle(stage).backgroundColor === "rgba(0, 0, 0, 0)" && /linear-gradient/.test(getComputedStyle(stage).backgroundImage), "the artist's picture is shown as it is, sinking into black at the bottom");
  ok(!seen(view.first.querySelector(".spotify-names a")), "...without Spotify's own little card in the corner");
  ok(seen(song) && l.left < s.left + s.width * 0.1 && l.bottom < innerHeight - 95 && l.bottom > innerHeight * 0.7, "...with the song's name on that, clear of the player's bar");
  view.show("empty");
  await stir();
  ok(watch() && !seen(sky), "while Spotify has nothing to show yet, what's there stays");
  view.show("cover");
  await stir();
  finished();
  ok(seen(sky) && seen(frame.querySelector("img")) && unmoved(), "...and back at the artwork everything is where it was");

  /* Films are left alone. */
  view.show("movie");
  await Promise.resolve();
  ok(!watch() && !document.querySelector(".nateay-stage"), "a music video is never covered");
  view.show("cover");
  await stir();
  ok(watch(), "...and the next song has its sky back");

  /* Switching from the lyrics while they glide leaves a bit of that scrolling behind. */
  var scroller = view.made.querySelector("[data-overlayscrollbars-viewport]"), scrolled = function (to) { scroller.scrollTop = to; scroller.dispatchEvent(new Event("scroll")); return Math.round(scroller.scrollTop); };
  view.show("lyrics");
  await stir();
  scroller.scrollTop = 700;
  view.show("cover");
  await Promise.resolve();
  ok(scroller.scrollTop === 0 && scrolled(52) === 0, "from the lyrics straight to the artwork: it starts at the top and stays there");
  scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  ok(scrolled(300) === 300, "...unless somebody scrolls on to the credits");
  await wait(100);
  ok(Math.round(scroller.scrollTop) === 300 && Math.abs(box(watch().querySelector(".nateay-stage")).top - (8 - 300)) < 1, "...and then the scene scrolls away with the page");
  view.show("empty");
  view.show("cover");
  await wait(1700);
  ok(scrolled(40) === 40, "after a moment it's left alone");
  scroller.scrollTop = 0;
  player.img.removeAttribute("src");
  await stir();
  ok(!watch().querySelector(".nateay-cover img") && seen(watch().querySelector(".nateay-song")), "a song with no cover: the sky and its name");
  view.end();
  await stir();
  ok(!document.querySelector(".nateay-watch, .nateay-stage"), "closing the view takes the scene with it");
  player.undress();
  back();
  await stir();
}

/* The lyrics on the artwork: the same scene, with the line being sung in the name's place. */
async function verseTests(ok, reduced, resized) {
  var back = aside(), player = dressPlayer("#18a3a8"), view = stageView(1800, resized), get = function (what) { return document.querySelector(".nateay-stage " + what); };
  var named = function () { return document.querySelector('[data-testid="now-playing-widget-v2"] [data-testid="context-item-link"] span'); };
  var far = async function (ms, paused) { clock(150000, true); await wait(20); clock(ms, paused); await wait(60); };
  await far(300, true);
  view.show("cover");
  await stir(500);
  finished();
  var stage = document.querySelector(".nateay-stage"), hung = get(".nateay-cover img"), song = get(".nateay-song"), artist = get(".nateay-artist"), big = px(song), frame = box(get(".nateay-cover")), sky = box(get(".nateay-sky"));
  view.show("lyrics");
  await Promise.resolve();
  var line = get(".nateay-line"), next = get(".nateay-next");
  ok(document.querySelector(".nateay-stage") === stage && get(".nateay-cover img") === hung && !view.first.querySelector(".nateay-watch") && box(stage).width === sky.width && strength(stage) === 1, "from the artwork to the lyrics it's the same scene, without a blink (" + strength(stage) + ")");
  var board = view.column.closest("[data-overlayscrollbars-viewport]"), showing = function () { return getComputedStyle(board).opacity !== "0"; }, mode = view.made.querySelector(".spotify-mode"), hit = function (e) { var b = box(e); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); };
  ok(stage.parentElement === view.made && !showing(), "...over the lyrics, at once");
  ok(seen(mode) && hit(mode) === mode && +getComputedStyle(stage).zIndex < +getComputedStyle(mode.parentElement).zIndex, "...and behind the view's own buttons, which work");
  ok(getComputedStyle(mode.parentElement, "::before").opacity === "0", "...without the shade Spotify puts behind those over its lyrics");
  ok(seen(song) && px(song) === big && !seen(line), "before the first line it shows the song's name");

  /* The first line. */
  await far(1000);
  finished();
  ok(seen(line) && line.textContent === SONG[0][1] && next.textContent === SONG[1][1], "then the line being sung, and the next one (" + line.textContent + " / " + next.textContent + ")");
  var now = letters(line), then = letters(next), name = letters(song), by = letters(artist), edge = 0.0265 * sky.width;
  ok(Math.abs(then.bottom - frame.bottom) < 1.1 && now.bottom < then.top && now.left - frame.right > 20 && Math.abs(now.left - then.left) < 1.1 && px(line) > px(next) * 1.4, "...standing over the water beside the cover, the next one smaller under it");
  ok(seen(song) && Math.abs(name.top - frame.top) < 1.1 && Math.abs(name.left - now.left) < 1.1 && by.top > name.bottom && by.bottom < now.top && px(song) < big && px(artist) < px(song), "the song's name and the artist move up beside the cover's top edge, small");
  ok(name.right < sky.left + sky.width * 0.62, "...and stay clear of the moon");
  var tones = [getComputedStyle(line).color, getComputedStyle(line, "::highlight(nateay-unsung)").color, getComputedStyle(next).color, getComputedStyle(song).color, getComputedStyle(artist).color].map(shine);
  ok(tones[0] === 244 && tones.slice(1).every(function (t) { return t >= 155; }), "all of it is bright enough to read on the picture (" + tones.join(", ") + ")");
  ok([line, next, song, artist].every(function (e) { return /rgba?\(0, 0, 0/.test(getComputedStyle(e).textShadow) && whole(px(e) / 10 / pixel()); }), "...with a soft shadow behind every word, in whole LEDs");
  if (!reduced) {
    await play(1000, 900);
    var lit = marked("nateay-lit", stage);
    ok(lit.length > 4 && lit + marked("nateay-unsung", stage) === SONG[0][1], "its letters light up with the song (" + JSON.stringify(lit) + ")");
    ok(marked("nateay-lit", view.column) === "" && getComputedStyle(view.lines[4]).transitionProperty === "none", "...while the lyrics under the scene rest, which nobody sees");
    ok(/rgba?\(/.test(getComputedStyle(line, "::highlight(nateay-lit)").textShadow), "...and glow");
    var width = Object.getOwnPropertyDescriptor(OffscreenCanvas.prototype, "width"), pads = 0, letters1 = marked("nateay-lit", stage).length;
    Object.defineProperty(OffscreenCanvas.prototype, "width", { configurable: true, get: width.get, set: function (v) { pads++; width.set.call(this, v); } });
    await play(1900, 450);
    Object.defineProperty(OffscreenCanvas.prototype, "width", width);
    ok(marked("nateay-lit", stage).length > letters1 && pads === 0, "...without a new canvas for every letter, which the browser would have to clear away (" + pads + ")");
    /* What the lake reads of the words, and whether it has them right. */
    var lake = stage.querySelector(".nateay-sky"), pen1 = OffscreenCanvasRenderingContext2D.prototype, read = pen1.getImageData, reads = [], box1 = lake.nateayLetters;
    var again = function () { var had = Array.from(lake.nateayLetters.light); lake.nateayLetters.rows = null; lake.nateayUnspelled = true; return until(function () { return !lake.nateayUnspelled; }).then(function () { return had.filter(function (v, i) { return Math.abs(v - lake.nateayLetters.light[i]) > 0.02; }).length; }); };
    pen1.getImageData = function (x, y, w, h) { reads.push(w * h); return read.apply(this, arguments); };
    await play(2350, 300);
    pen1.getImageData = read;
    var most = Math.max.apply(null, reads);
    clock(2650, true);
    await wait(200);
    var off1 = await again();
    ok(reads.length > 1 && most < box1.wide * box1.high * 0.3 && off1 === 0, "...the lake only looks at the row the letter is in, and still has all of it right (" + [reads.length, most, box1.wide * box1.high, off1].join(", ") + ")");
  }

  /* From line to line. */
  await far(9000);
  view.sing(3);
  finished();
  await wait(700);
  var waiting = letters(next), before = letters(line);
  var thaw = frozen(), show = ImageBitmapRenderingContext.prototype.transferFromImageBitmap, paints = 0;
  ImageBitmapRenderingContext.prototype.transferFromImageBitmap = function () { if (this.canvas === get("canvas")) paints++; return show.apply(this, arguments); };
  await play(10700, 260); /* 10900: the next line comes up */
  var rising = line.getAnimations(), gone = stage.querySelectorAll(".nateay-gone");
  ok(line.textContent === SONG[4][1] && next.textContent === SONG[5][1], "the next line comes up on time, and the one after it waits (" + line.textContent + " / " + next.textContent + ")");
  if (reduced) ok(!rising.length && !gone.length, "with reduced motion they just change");
  else {
    ok(rising.length === 1 && gone.length === 1 && gone[0].textContent === SONG[3][1] && gone[0].getAnimations().length === 1, "it rises out of its place while the last one drifts off into the sky");
    ok(song.getAnimations().length === 0 && artist.getAnimations().length === 0, "...and the song's name stays as it is");
    rising[0].pause();
    rising[0].currentTime = 0;
    var from = line.getBoundingClientRect(), scale = from.width / line.offsetWidth;
    ok(Math.abs(scale - px(next) / px(line)) < 0.02 && Math.abs(from.top + 0.25 * px(line) * scale - (waiting.top)) < 2.5 && Math.abs(from.left - waiting.left) < 1.1, "...growing from just where it waited (" + (from.top + 0.25 * px(line) * scale - waiting.top).toFixed(1) + " px off)");
    finished();
    paints = 0;
    await wait(500);
    ok(paints > 7 && paints < 13, "...the lake keeps up, 20 pictures a second and no more (" + paints + " in half a second)");
    paints = 0;
    await wait(400);
    ok(paints > 2 && paints < 7, "...and once only the last line still drifts off, at its usual pace (" + paints + " in 0.4 seconds)");
    await wait(200);
    var calm1 = 0, calm2 = 0;
    paints = 0;
    await wait(1000);
    calm1 = paints;
    onBattery(true);
    paints = 0;
    await wait(1000);
    calm2 = paints;
    await wait(1500);
    paints = 0;
    await wait(1000);
    calm2 = Math.min(calm2, paints); /* a shooting star is always shown as it should be */
    onBattery(false);
    ok(calm1 > 9 && calm1 < 14 && calm2 > 4 && calm2 < 8, "...and then it's 12 again, or half of that on battery (" + calm1 + ", " + calm2 + ")");
    ok(!stage.querySelector(".nateay-gone") && Math.abs(letters(line).bottom - before.bottom) < 1.1, "...then it stands where the last one stood, alone");
    var hide = function (is) { Object.defineProperty(document, "hidden", { configurable: true, value: is }); document.dispatchEvent(new Event("visibilitychange")); }, was2 = document.hidden;
    clock(100000, true);
    await wait(20);
    clock(12500, true);
    await wait(900);
    await play(12700, 260); /* 12900: a line comes up */
    hide(true);
    await wait(150);
    hide(false);
    paints = 0;
    await wait(500);
    ok(paints > 4, "hidden for a moment while words move, and back again: the lake goes on (" + paints + " pictures in half a second)");
    await wait(1500);
    clock(13900, true);
    await wait(200);
    ok(await again() === 0, "...and shows the words where they are in the end");
    hide(was2);
    clock(11900, true);
    await wait(200);
    ok(await again() === 0, "...in the lake as well, with nothing left of the way there");
  }
  thaw();
  ImageBitmapRenderingContext.prototype.transferFromImageBitmap = show;

  /* A song's end: its words stop a moment before the next song's name is there. */
  await far(9000, true);
  await wait(1100);
  clock(200, true);
  await wait(150);
  var held = seen(line) && !stage.querySelector(".nateay-gone") && px(song) < big;
  named().textContent = "Paper Boats";
  player.img.src = cover("#7030c0");
  await stir(160);
  ok(held && !seen(line) && song.textContent === "Paper Boats" && px(song) === big, "when the words stop just before the next song, nothing moves until that's there, and then all of it at once");
  named().textContent = "Night drive";
  player.img.src = cover("#18a3a8");
  await stir(1000);
  view.show("lyrics");
  await far(9000);
  held = seen(line);
  clock(200, true);
  await wait(900);
  ok(held && !seen(line) && px(song) === big, "...and without a next song the name is back after half a second (" + [held, seen(line), px(song), big].join() + ")");

  /* An instrumental part, and a line too long for one row. */
  await far(5600);
  finished();
  ok(line.hasAttribute("data-nateay-break") && /svg/.test(getComputedStyle(line.firstElementChild).maskImage) && parseFloat(line.style.getPropertyValue("--nateay-break")) > 0.05 && next.textContent === SONG[3][1], "an instrumental part shows three dots that fill up, and the line that comes after it");
  view.show("lyrics", [[0, "\u266a"], [9000, "Paper boats"], [11000, "\u266a"], [20000, "Silver rain"], [23000, "\u266a"]]);
  await far(4000);
  await wait(600);
  var words = [seen(line)];
  await far(12000);
  words.push(seen(line) && line.hasAttribute("data-nateay-break"));
  await far(24000);
  await wait(600);
  words.push(seen(line));
  ok(words.join() === "false,true,false" && px(song) === big, "music before the first words and after the last ones isn't a break: there it's the song's name (" + words.join() + ")");
  view.show("lyrics", [[1000, "Paper boats"], [3000, "Home"]]);
  await far(4000);
  words = [seen(line)];
  await far(30000);
  await wait(1700);
  ok(words[0] && !seen(line) && seen(song), "...also when a song just plays on after its last line (" + [words[0], seen(line), seen(song)].join() + ")");
  view.show("lyrics", [[1000, "Counting every little light along the water until the very last of them goes out and it is morning again"], [9000, "Home"], [11000, "And one more line that is a good deal longer than the space there is for it to wait in, right over here"]]);
  await far(2000);
  finished();
  var tall = letters(line);
  ok(tall.rows >= 2 && tall.rows <= 3 && tall.right <= sky.right - 40 && tall.bottom < letters(next).top && tall.top > letters(artist).bottom, "a long line takes " + tall.rows + " rows, clear of the name above it");
  await far(9500);
  finished();
  ok(letters(next).rows === 1 && box(next).right <= sky.right - 40 && getComputedStyle(next.firstElementChild).textOverflow === "ellipsis", "a long line waits on one row");

  /* The mouse, and reading on. */
  view.show("lyrics");
  await far(1500);
  var there = function (line) { var b = box(line); return b.top > 200 && b.bottom < innerHeight - 100; }, line4 = [].filter.call(view.lines, there)[0];
  window.dispatchEvent(new MouseEvent("mousemove", { screenX: 5, screenY: 5, bubbles: true }));
  await wait(300);
  ok(document.querySelector(".nateay-stage") === stage && !stage.hasAttribute("data-nateay-leaving"), "the mouse doesn't send it away");
  ok(line4 && !view.column.contains(hit(line4)) && board.contains(hit(line4)), "nobody can press a line they can't see, but the wheel still finds the board (" + (line4 ? line4.textContent + " at " + boxes([line4]) + ": " + (hit(line4) ? hit(line4).outerHTML.slice(0, 120) : "nothing there") : "no line in sight") + ")");
  document.querySelector("#main-view").dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  await wait(50);
  ok(!stage.hasAttribute("data-nateay-leaving"), "scrolling somewhere else doesn't either");
  board.dispatchEvent(new WheelEvent("wheel", { deltaY: 1, bubbles: true }));
  await wait(50);
  ok(!stage.hasAttribute("data-nateay-leaving"), "...nor does a finger that only rests on the trackpad");
  board.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  await wait(50);
  ok(stage.hasAttribute("data-nateay-leaving") && showing() && view.column.hasAttribute("data-nateay-reading") && marked("nateay-lit", view.column).length > 2, "scrolling brings the whole song's words, lit as far as they're sung");
  await wait(600);
  ok(!document.querySelector(".nateay-stage") && view.column.contains(hit(line4)), "...to read and to press");
  await wait(2500);
  window.dispatchEvent(new MouseEvent("mousemove", { screenX: 90, screenY: 5, bubbles: true }));
  await wait(2500);
  ok(!document.querySelector(".nateay-stage"), "...for as long as the mouse is busy there");
  await wait(2800);
  ok(document.querySelector(".nateay-stage") === stage && !stage.hasAttribute("data-nateay-leaving") && !view.column.hasAttribute("data-nateay-reading") && get(".nateay-cover img"), "a few seconds after that the scene is back by itself, cover and all");
  await wait(1200);
  ok(!showing(), "...over the board, which nobody sees any more");
  await wait(3200);
  ok(getComputedStyle(board).cursor === "none", "a resting mouse isn't in the picture");
  window.dispatchEvent(new MouseEvent("mousemove", { screenX: 200, screenY: 5, bubbles: true }));
  ok(getComputedStyle(board).cursor !== "none", "...and is back as soon as it moves");
  if (!reduced) {
    board.dispatchEvent(new WheelEvent("wheel", { deltaY: 900, bubbles: true }));
    board.scrollTop = 99999; /* the line being sung is out of sight now */
    var end = board.scrollTop;
    await wait(12000);
    var reading = !document.querySelector(".nateay-stage") && board.scrollTop === end;
    await wait(20000);
    ok(reading && document.querySelector(".nateay-stage") === stage, "whoever has scrolled away from the singer reads on in peace, and has the scene back after half a minute without a movement");
  }

  /* The lyrics under the scene keep up with the singer, also right after the view has opened, so whoever scrolls starts from there. */
  view.show("empty");
  await stir(200);
  view.show("cover");
  await stir(200);
  view.show("lyrics");
  await far(15500);
  await wait(300);
  var sungLine = view.column.querySelector("[data-nateay-now]"), lb = sungLine && box(sungLine), bb = box(board);
  ok(sungLine && !showing() && board.scrollTop > 100 && Math.abs(lb.top + lb.height / 2 - bb.top - bb.height / 2) < 3, "the lyrics under the scene are at the line being sung, also when they've only just opened (" + (lb ? (lb.top + lb.height / 2 - bb.top - bb.height / 2).toFixed(0) : "no line") + " px off, scrolled to " + Math.round(board.scrollTop) + ")");

  /* Lyrics without timings can't be sung. A song without lyrics has its artwork. */
  view.show("lyrics", SONG, { untimed: true });
  await stir(600);
  ok(!document.querySelector(".nateay-stage") && seen(view.lines[2]), "lyrics with no timings keep the board");
  view.show("lyrics");
  await stir(1200);
  ok(document.querySelector(".nateay-stage") && !showing(), "...and the next song's have the scene again");
  await far(3000);
  var sang = seen(line);
  view.show("cover");
  await Promise.resolve();
  ok(sang && view.first.querySelector(".nateay-watch .nateay-stage") && getComputedStyle(view.first).visibility === "visible" && seen(get(".nateay-song")) && !seen(line) && px(song) === big, "a song without lyrics, or somebody pressing the artwork's button: the same scene with the song's name, at once");
  view.show("lyrics");
  await far(3000);
  view.column.closest("[data-overlayscrollbars-viewport]").dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  await wait(120);
  var going = stage.hasAttribute("data-nateay-leaving") || !!document.querySelector(".nateay-stage[data-nateay-leaving]");
  view.end(); /* while the scene is just making room for reading */
  await stir(700);
  ok(going && !document.querySelector(".nateay-stage"), "closing the lyrics takes the scene with them, even in the middle of going");
  var card = stageLyrics("card", SONG);
  card.sing(1);
  await stir(600);
  ok(!document.querySelector(".nateay-stage"), "the side panel's lyrics don't bring it up");
  card.end();
  player.undress();
  back();
  await stir();
}
