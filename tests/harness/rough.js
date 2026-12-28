/* The big view when things don't go smoothly: slow covers, quick skips, a mode or a window that changes in the middle of something, long
   names, other scripts, other screens. The pretend view is view.js's, the pretend singer lyrics.js's. harness.js runs roughTests() once
   theme.js is in the page. */

/* A pretend picture server. Covers have addresses like Spotify's, with the colour in the last six digits; each arrives after
   takes(size) ms (or fails, if that's less than nothing), and `askedFor` lists them. What the player shows already is there at once, but
   not for the lake to look at ("plain": takes(size, true), any time that isn't less than nothing means at once). Artists' pictures (size
   "1016") are never there before, and nothing is if it all goes `slowly`. Returns how to close it. */
var askedFor = [];
function coverAt(colour, size) { return "https://i.scdn.co/image/ab67616d0000" + (size || "4851") + "000000000000000000" + colour.slice(1); }
function pictureServer(player, takes, slowly) {
  var real = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get: function () { return this.asked || real.get.call(this); }, set: function (v) {
    var image = this, found = /ab67616d0000(\w{4})0{18}(\w{6})$/.exec(v), picture = found ? cover("#" + found[2]) : v, plain = found && !image.crossOrigin, ms = found && takes(found[1], plain);
    if (plain && ms > 5 && found[1] !== "1016" && !slowly) ms = 5;
    image.asked = found ? v : "";
    if (found && image !== player.img) askedFor.push(found[1] + " " + found[2] + (plain ? " (plain)" : ""));
    if (!found || image === player.img) real.set.call(image, picture); else setTimeout(function () { if (image.asked === v) real.set.call(image, ms < 0 ? "data:image/png;base64,AAAA" : picture); }, Math.max(0, ms));
  } });
  return function () { Object.defineProperty(HTMLImageElement.prototype, "src", real); };
}
/* The big view's lake and sky, as greys 0-255: how bright a part of the window is there (`mirrored`: where the lake shows it), and how
   much colour there is in the water. */
function skyOf(stage) {
  var canvas = stage.querySelector("canvas"), s = box(stage.querySelector(".nateay-sky")), cell = box(canvas).height / canvas.height, shore = Math.round(Math.round(canvas.height * 0.8) * 0.77);
  function mean(part, mirrored) {
    var up = function (y) { return shore + (shore - (y - s.top) / cell) / 1.75; }, x0 = Math.round((part.left - s.left) / cell), x1 = Math.round((part.right - s.left) / cell);
    var y0 = Math.round(mirrored ? up(part.bottom) : (part.top - s.top) / cell), y1 = Math.round(mirrored ? up(part.top) : (part.bottom - s.top) / cell);
    var c = pixelsOf(canvas).getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data, sum = 0;
    for (var i = 0; i < c.length; i += 4) sum += c[i];
    return sum / c.length * 4;
  }
  return { cell: cell, mean: mean, water: function (part) { return mean(part, true); }, colour: function () {
    var c = pixelsOf(canvas).getImageData(0, shore, canvas.width, canvas.height - shore).data, sum = 0;
    for (var i = 0; i < c.length; i += 4) sum += Math.max(c[i], c[i + 1], c[i + 2]) - Math.min(c[i], c[i + 1], c[i + 2]);
    return sum;
  } };
}
/* The clock of headless Chrome's animations runs in jumps. This makes the ones the theme starts from now on stand still at their
   beginning, so a test can look at any moment of them. Returns how to let them run again. */
function frozen() {
  var real = Element.prototype.animate;
  Element.prototype.animate = function () {
    var moving = real.apply(this, arguments);
    moving.pause();
    moving.currentTime = 0;
    return moving;
  };
  return function () { Element.prototype.animate = real; };
}
/* What comes next, the way Spotify's page keeps it: the player's own data, a few components above the song's name. queue.next lists the
   covers' colours, queue.item is what's playing. Returns how to take it away again. */
function queue(next) {
  queue.next = next;
  var widget = document.querySelector('[data-testid="now-playing-widget-v2"]'), desk = { getQueue: function () {}, getState: function () {
    return { item: queue.item, nextItems: queue.next.map(function (colour) { return { name: "Next", metadata: { image_url: "spotify:image:" + coverAt(colour, "1e02").split("/").pop() } }; }) };
  } };
  widget["__reactFiber$test"] = { memoizedProps: {}, return: { memoizedState: { isMounted: true }, return: { memoizedState: { memoizedState: 5, next: { memoizedState: { deps: [null, "x", desk] }, next: null } }, return: null } } };
  return function () { delete widget["__reactFiber$test"]; };
}
/* How strongly something shows: its own opacity and that of what it's in. */
function strength(element) { for (var all = 1; element && element !== document.body; element = element.parentElement) all *= getComputedStyle(element).opacity; return all; }

async function roughTests(ok, reduced, resized) {
  window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 23, 30).getTime(); /* night: the sky itself has no colours */
  window.nateayRedraw();
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
  var back = aside(), player = dressPlayer("#18a3a8"), view = stageView(1800, resized), get = function (what) { return document.querySelector(".nateay-stage " + what); };
  var named = document.querySelector('[data-testid="now-playing-widget-v2"] [data-testid="context-item-link"] span'), was = named.textContent;
  var hangs = function () { return [].map.call(document.querySelectorAll(".nateay-stage .nateay-cover img"), function (i) { return i.src; }); };
  var song = function (name, colour) { named.textContent = name; player.img.src = coverAt(colour); }, rest = async function (ms) { await stir(ms || 300); finished(); await wait(900); };
  var far = async function (ms, paused) { clock(150000, true); await wait(20); clock(ms, paused); await wait(60); };

  /* --- Sharp covers, at once. Every size takes about as long to come: it's the way that's long. --- */
  var big640 = function () { return document.querySelector(".nateay-stage .nateay-cover").clientWidth * window.devicePixelRatio > 640; };
  var close = pictureServer(player, function (size) { return size === "4851" ? 10 : 300; });
  song("Night drive", "#18a3a8");
  view.show("cover");
  await stir(120);
  var sharp = big640() ? "b273 18a3a8,82c1 18a3a8" : "b273 18a3a8";
  ok(askedFor.join() === sharp && !hangs().length, "a cover is asked for in the size the screen needs, at once, and nothing blurry is shown meanwhile (" + askedFor.join(", ") + ")");
  await wait(400);
  ok(hangs().length === 1 && hangs()[0] === coverAt("#18a3a8", big640() ? "82c1" : "b273"), "...then it's there, as sharp as it gets (" + hangs().join() + ")");
  close();
  askedFor = [];
  close = pictureServer(player, function (size) { return size === "4851" ? 30 : 2000; });
  song("Slow Neon", "#c03020");
  await stir(700);
  var tiny = document.querySelector(".nateay-stage .nateay-picture:last-child img"), label = document.querySelector(".nateay-stage .nateay-song");
  ok(tiny && tiny.src === coverAt("#c03020") && getComputedStyle(tiny).imageRendering === "pixelated" && label.textContent === "Slow Neon", "only if that takes really long the tiny one stands in, in crisp pixels and not blurred");
  await wait(2100);
  ok(hangs().length === 1 && hangs()[0] === coverAt("#c03020", big640() ? "82c1" : "b273"), "...until the sharp one is there");
  close();
  askedFor = [];
  close = pictureServer(player, function () { return 2000; });
  song("Three Harbours", "#30a060");
  await stir(620);
  tiny = document.querySelector(".nateay-stage .nateay-picture:last-child img");
  ok(tiny && tiny.src === coverAt("#30a060") && !tiny.crossOrigin && label.textContent === "Three Harbours", "if even the tiny one takes long, the one the player shows already stands in");
  await wait(2100);
  ok(hangs().length === 1 && hangs()[0] === coverAt("#30a060", big640() ? "82c1" : "b273") && /^4[0-9]|^1[0-9][0-9]/.test(getComputedStyle(document.querySelector(".nateay-stage")).getPropertyValue("--nateay-light")), "...until the sharp one is there, and the words take on its light (" + getComputedStyle(document.querySelector(".nateay-stage")).getPropertyValue("--nateay-light") + ")");
  close();
  askedFor = [];
  close = pictureServer(player, function () { return 350; });
  var forget = queue(["#208040", "#7030c0"]);
  await wait(1200);
  ok(askedFor.join() === (big640() ? "b273 208040,82c1 208040" : "b273 208040"), "the next song's cover is fetched while this one plays (" + askedFor.join(", ") + ")");
  song("Paper Boats", "#208040");
  await stir(15);
  ok(hangs().pop() === coverAt("#208040", big640() ? "82c1" : "b273") && label.textContent === "Paper Boats", "...so when it starts, its name and its sharp cover are there at once (" + hangs().length + ", " + label.textContent + ")");
  queue.next = ["#7030c0"];
  await wait(1700);
  ok(askedFor.filter(function (one) { return one === "b273 208040"; }).length === 1 && askedFor.indexOf("b273 7030c0") > 0, "...without asking for it again, and then the one after it is on its way (" + askedFor.join(", ") + ")");
  queue.next = ["#a08020"];
  await wait(700);
  askedFor = [];
  queue.next = ["#7030c0"];
  await wait(700);
  ok(askedFor[0] === "b273 7030c0", "only the next song's covers are kept: with 2000 px each of them is 16 MB (" + askedFor.join(", ") + ")");
  close();
  close = pictureServer(player, function () { return -1; }); /* no connection for a moment */
  queue.next = ["#a02080"];
  await wait(1200);
  close();
  askedFor = [];
  close = pictureServer(player, function (size) { return size === "4851" ? 10 : 60; });
  song("Two Harbours", "#a02080");
  await stir(150);
  ok(askedFor[0] === "b273 a02080" && hangs().pop() === coverAt("#a02080", big640() ? "82c1" : "b273"), "a cover that couldn't be fetched ahead of time is asked for again when it's needed (" + askedFor.join(", ") + ")");
  queue.next = [];

  /* The network is gone, just as a song comes that nobody expected. */
  for (const own of [true, false]) { /* the player's own little picture is there, or not even that */
    close();
    var gone = true, late = ["#3060a0", "#a06030"][+own];
    close = pictureServer(player, function (size, plain) { return gone ? (plain && own ? 5 : -1) : 60; });
    song("Half a Mile", late);
    await stir(700);
    var stand = document.querySelector(".nateay-stage .nateay-picture:last-child img"), light = getComputedStyle(document.querySelector(".nateay-stage")).getPropertyValue("--nateay-light");
    askedFor = [];
    for (var second = 0; second < 7; second++) await stir(1000);
    ok(own ? stand && hangs().join() === coverAt(late) && document.querySelector(".nateay-stage .nateay-picture:last-child img") === stand : !hangs().length, "without a network the " + (own ? "little cover stands in, and stays put" : "frame stays empty") + " (" + hangs().length + ")");
    ok(askedFor.length > 0 && askedFor.length < 4, "...while every few seconds the sharp one is asked for again (" + askedFor.length + " times in 7 seconds)");
    if (!own) ok(light === "255, 255, 255", "...and no cover means white light, not the last song's (" + light + ")");
    gone = false;
    for (second = 0; second < 4; second++) await stir(1000);
    ok(hangs().join() === coverAt(late, big640() ? "82c1" : "b273"), "...and once there's a network again the sharp cover is there (" + hangs().join() + ")");
  }
  /* Everything takes long, the player's own little picture too. */
  close();
  close = pictureServer(player, function (size, plain) { return plain ? 0 : 60; });
  song("A red one", "#ff2010");
  await stir(900);
  await wait(900);
  var glows = [], label2 = document.querySelector(".nateay-stage .nateay-song"), lightNow = function () { return getComputedStyle(document.querySelector(".nateay-stage")).getPropertyValue("--nateay-light"); }, redLight = lightNow();
  close();
  close = pictureServer(player, function () { return 1600; }, true);
  song("A blue one", "#2040ff");
  document.body.appendChild(document.createElement("b"));
  for (var look = 0; look < 60; look++) {
    await wait(50);
    var pair = label2.textContent + " in " + lightNow();
    if (glows[glows.length - 1] !== pair) glows.push(pair);
  }
  ok(glows.length === 3 && glows[0] === "A red one in " + redLight && glows[1] === "A blue one in 255, 255, 255" && /^A blue one in 1\d\d, 1\d\d, 255$/.test(glows[2]), "a name that has to wait for its cover glows in white, and then in its own colour, never in the last song's (" + glows.join("; ") + ")");
  song("From my own files", "#2060c0");
  player.img.removeAttribute("src");
  await stir(1500);
  var plainLight = getComputedStyle(document.querySelector(".nateay-stage")).getPropertyValue("--nateay-light");
  ok(!hangs().length && plainLight === "255, 255, 255", "a song that has no cover glows in white (" + plainLight + ")");
  close();
  close = pictureServer(player, function (size) { return size === "4851" ? 10 : 60; });
  view.end();
  await stir();
  askedFor = [];
  song("Home", "#2060c0");
  await stir(600);
  var closed = askedFor.length, opener = document.querySelector('[data-testid="now-playing-widget-v2"]').parentElement.appendChild(document.createElement("button"));
  opener.setAttribute("data-testid", "fullscreen-mode-button");
  opener.innerHTML = "<svg></svg>";
  opener.firstChild.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  await wait(20);
  opener.remove();
  ok(closed === 0 && /^b273 2060c0/.test(askedFor.join()), "while the big view is closed nothing is fetched, until the mouse goes to the button that opens it (" + [closed].concat(askedFor).join(", ") + ")");
  view = stageView(1800, resized);
  close();

  /* --- Slow covers. --- */
  close = pictureServer(player, function (size) { return size === "4851" ? 40 : 2600; });
  song("Night drive", "#18a3a8");
  view.show("cover");
  await stir(400);
  song("Paper Boats", "#7030c0");
  await stir(900);
  song("Night drive", "#18a3a8"); /* its large cover from before is still on its way, and comes to a frame that has moved on */
  await stir(300);
  await wait(3600);
  ok(hangs().join() === coverAt("#18a3a8", big640() ? "82c1" : "b273"), "to the next song and back again while the covers are slow: the cover is there, and stays (" + hangs().length + ")");
  var name = get(".nateay-song"), artist = get(".nateay-artist"), stage = document.querySelector(".nateay-stage");
  if (!reduced) {
    close();
    close = pictureServer(player, function () { return 1500; });
    await rest();
    await until(function () { return skyOf(stage).colour() > 3000; });
    var full = skyOf(stage).colour();
    song("Slow Neon", "#c03020");
    await stir(620);
    var going = get(".nateay-picture[data-nateay-old]");
    if (going) going.style.cssText = "transition: none; opacity: .4"; /* somewhere on its way */
    await wait(200);
    var part = skyOf(stage).colour() / full;
    ok(going && going.isConnected && part > 0.1 && part < 0.6, "a cover that takes long: the old one's reflection fades along with it (" + part.toFixed(2) + " of its colour when there's 0.4 of the cover)");
    await wait(900);
    var coming = get(".nateay-picture");
    if (coming) coming.style.cssText = "animation: none; opacity: .3";
    if (coming) coming.lastChild.style.animation = "none"; /* the sharp one, which fades in over the one that stood in */
    await wait(200);
    part = skyOf(stage).colour() / full;
    ok(coming && !coming.hasAttribute("data-nateay-old") && part > 0.05 && part < 0.55, "...and the new one's comes with it (" + part.toFixed(2) + " when there's 0.3)");
    if (coming) coming.style.cssText = "";
    finished();
  }
  close();
  close = pictureServer(player, function (size, plain) { return plain ? -1 : 3000; });
  song("One More Harbour", "#a08020");
  await stir(1400);
  finished();
  var bare = !hangs().length;
  song("Two More Harbours", "#a02080");
  await stir(70);
  ok(bare && name.textContent === "Two More Harbours", "with no cover on show there's nothing a new name would have to wait for (" + name.textContent + ")");
  close();
  close = pictureServer(player, function (size) { return size === "4851" ? 120 : 260; });
  song("Night drive", "#18a3a8");
  await rest(700);
  named.textContent = ""; /* between two songs the player can be empty for a moment */
  player.img.removeAttribute("src");
  await stir(200);
  var held = hangs().length === 1 && name.textContent === "Night drive", when = {};
  song("Paper Boats", "#7030c0");
  document.body.appendChild(document.createElement("b"));
  for (var ms = 0; ms < 900; ms += 10) {
    if (!when.name && name.textContent === "Paper Boats") when.name = ms;
    if (!when.cover && hangs().some(function (src) { return /7030c0$/.test(src); })) when.cover = ms;
    await wait(10);
  }
  ok(held && Math.abs(when.name - when.cover) <= 20, "when the player is empty between two songs the last cover stays like its name, and both change together (" + [held, when.name, when.cover].join(", ") + ")");
  named.textContent = "";
  player.img.removeAttribute("src");
  await stir(1500);
  ok(!hangs().length, "...but not for ever");
  song("Night drive", "#18a3a8");
  await rest();
  close();
  close = pictureServer(player, function () { return 30; });

  /* Skipping quickly: a name that has hardly appeared doesn't light up to go. */
  if (!reduced) {
    var thaw = frozen();
    song("One", "#208040");
    await stir(110);
    var faint = strength(name);
    song("Two", "#7030c0");
    await stir(110);
    thaw();
    var leaves = [].filter.call(stage.querySelectorAll(".nateay-gone > .nateay-song"), function (copy) { return copy.textContent === "One"; })[0];
    ok(name.textContent === "Two" && faint < 0.3 && leaves && strength(leaves) < faint + 0.1, "a name that was only just coming goes as faint as it was (" + faint.toFixed(2) + ", " + (leaves ? strength(leaves).toFixed(2) : "no copy of it") + ")");
  }

  /* --- The artist's picture, where the words stand in another place. --- */
  var long = "Everything I Wanted But Louder", spot = function () { return boxes([name, artist]) + " " + px(name) + " " + px(artist); };
  song(long, "#208040");
  await rest();
  var right = spot(), wet = skyOf(stage).water(letters(name));
  song("Night drive", "#18a3a8");
  await rest();
  view.show("photo");
  await stir();
  song(long, "#208040");
  await rest();
  view.show("cover");
  await rest();
  await until(function () { return skyOf(stage).water(letters(name)) > wet * 0.8; });
  var wet2 = skyOf(stage).water(letters(name));
  ok(spot() === right && wet2 > wet * 0.8, "a song that changes while the artist's picture is up: back at the artwork its name has the right size and place, and is in the lake (" + [px(name), wet.toFixed(0), wet2.toFixed(0)].join(", ") + ")");
  view.show("photo");
  await rest();
  var wide = px(name), byWide = px(artist);
  view.made.style.width = "900px";
  await resized(view.made);
  var narrow = px(name), byNarrow = px(artist);
  view.made.style.width = "1800px";
  await resized(view.made);
  ok(narrow < wide * 0.7 && byNarrow < byWide && px(name) === wide && px(artist) === byWide, "in a smaller window the words on the artist's picture are smaller, and big again in a big one (" + [wide, narrow, px(name)].join(", ") + ")");
  view.show("cover");
  await rest();
  ok(spot() === right, "...and the artwork's are still right after that");
  view.end();
  await stir();
  view = stageView(1800, resized);
  view.show("photo");
  await stir();
  name = get(".nateay-song");
  artist = get(".nateay-artist");
  var gap = letters(name).top - letters(artist).bottom;
  ok(gap > innerHeight * 0.02 && gap < innerHeight * 0.06, "a view that opens with the artist's picture has the artist's name clear of the song's (" + gap.toFixed(1) + " px)");
  var clips = [artist, artist.firstElementChild].filter(function (e) { return e && getComputedStyle(e).overflowX === "clip"; })[0];
  ok(clips && letters(artist).left - box(clips).left > 0.5 * px(artist) && getComputedStyle(clips).textOverflow === "ellipsis", "...and room for its shadow, which used to end in a straight line at the first letter");
  view.show("cover");
  await rest();
  stage = document.querySelector(".nateay-stage");
  ok(spot() === right, "...and from there to the artwork all is as it should be");

  /* --- The artist's picture on a slow connection: a black screen, or strips of it, for as long as it takes? No, the scene. --- */
  var arrives = 1500, away = pictureServer(player, function () { return arrives; }), holder = null;
  var artists = function (colour) { view.photo = coverAt(colour, "1016"); holder = view.show("photo").querySelector('[style*="--cinema-mode-bg-image"]'); };
  var up = function () { return document.querySelector(".nateay-watch").getAttribute("data-nateay-picture") + (seen(get(".nateay-sky")) ? " with the sky" : " without it") + ", its opacity " + getComputedStyle(holder).opacity; };
  artists("#446688");
  await stir(120);
  ok(up() === "cover with the sky, its opacity 1", "while the artist's picture is on its way, the scene stays (" + up() + ")");
  await wait(1700);
  ok(up() === "photo without it, its opacity 1", "...and then it's there, all of it at once (" + up() + ")");
  artists("#884466");
  song("Paper Boats", "#208040");
  await stir(120);
  ok(up() === "photo without it, its opacity 0" && get(".nateay-song").textContent === "Paper Boats", "between two songs' artists there's a moment of black (" + up() + ")");
  await wait(800);
  ok(up() === "cover with the sky, its opacity 1", "...but no longer than that: then the scene stands in (" + up() + ")");
  await wait(900);
  ok(up() === "photo without it, its opacity 1", "...until this one is there too (" + up() + ")");
  arrives = 300;
  artists("#668844");
  song(long, "#208040");
  await stir(120);
  var before = up();
  await wait(400);
  finished();
  ok(before === "photo without it, its opacity 0" && up() === "photo without it, its opacity 1", "one that comes quickly fades in from that black (" + before + "; " + up() + ")");
  arrives = -1;
  artists("#112233");
  await stir(1000);
  ok(up() === "cover with the sky, its opacity 1", "one that never comes leaves the scene up (" + up() + ")");
  away();
  view.photo = null;
  view.show("cover");
  await rest();

  /* --- Canvas, from song to song: the last song's video goes with its name, and the next one's takes a second or three. --- */
  var clips = function () { /* Spotify's next slide with a video in it, which has nothing to show yet */
    var made = view.show("video").querySelector(".spotify-canvas"), one = made.querySelector("video"), state = 0;
    Object.defineProperties(one, { readyState: { get: function () { return state; } }, videoWidth: { value: 90 }, videoHeight: { value: 160 }, currentSrc: { value: "blob:" + Math.random() } });
    return { box: made, video: one, play: async function () { state = 4; one.dispatchEvent(new Event("loadeddata")); await wait(150); finished(); } };
  };
  song("Night drive", "#18a3a8");
  await stir(80);
  var one = clips();
  await one.play();
  await rest();
  var shown = strength(one.box), stood = boxes([name, artist, get(".nateay-cover")]);
  song("Home", "#7030c0");
  await stir(80);
  finished();
  var art = hangs().pop();
  ok(shown === 1 && name.textContent === "Home" && art === coverAt("#7030c0", big640() ? "82c1" : "b273") && strength(one.box) < 0.05 && getComputedStyle(get(".nateay-picture:last-child")).animationName === "none", "in Canvas mode a new song has its own cover at once, never the last one's video (" + [shown, name.textContent, strength(one.box).toFixed(2)].join(", ") + ")");
  var two = clips();
  await stir();
  ok(strength(two.box) < 0.05 && seen(get(".nateay-cover img")) && boxes([name, artist, get(".nateay-cover")]).split(" | ")[2] === stood.split(" | ")[2] && Math.abs(letters(name).left - parseFloat(stood) - (letters(name).left - box(name).left)) < 1, "...which stands in the video's place, so nothing moves, for as long as the video isn't there");
  await two.play();
  ok(strength(two.box) === 1, "...then that's there");
  if (!reduced) thaw = frozen();
  var leftBefore = letters(name).left;
  view.show("cover"); /* a song without a video: Spotify shows its cover, which is wider */
  await Promise.resolve();
  if (!reduced) {
    ok(name.getAnimations().length === 1 && Math.abs(letters(name).left - leftBefore) < 1.5, "a song without a video: the picture gets its square shape back, and the words glide aside for it (" + (letters(name).left - leftBefore).toFixed(1) + " px off at the start)");
    thaw();
  }
  finished();
  await rest();
  ok(letters(name).left > leftBefore + 40 && same(box(get(".nateay-cover")).width, box(get(".nateay-cover")).height), "...to where they always stand");

  /* The player's data says whether a song has a video. Spotify shows its cover until that's loaded, but the picture doesn't change its
     shape back and forth for it. */
  var canvasMode = function (song) { queue.item = { uri: "spotify:track:" + song, metadata: { "canvas.url": /^with /.test(song) ? "https://canvaz.example/x.mp4" : undefined } }; };
  var upright = function () { var b = box(get(".nateay-cover")); return b.height > b.width * 1.6; };
  canvasMode("with one");
  song("With one", "#18a3a8");
  one = clips();
  await one.play();
  await rest();
  var place = letters(name).left, was1 = upright();
  canvasMode("with two");
  song("With two", "#7030c0");
  view.show("cover");
  view.made.querySelector('[aria-label="Show Canvas"]').setAttribute("aria-checked", "true");
  await stir(500);
  finished();
  ok(was1 && upright() && Math.abs(letters(name).left - place) < 1 && name.textContent === "With two" && hangs().pop() === coverAt("#7030c0", big640() ? "82c1" : "b273"), "while the next song's video is loading, the picture keeps its shape and the words their place");
  two = clips();
  await two.play();
  ok(upright() && strength(two.box) === 1 && Math.abs(letters(name).left - place) < 1, "...and when it's there, nothing has moved");
  canvasMode("without");
  song("Without", "#208040");
  await stir(60);
  finished();
  ok(!upright() && name.textContent === "Without" && !seen(two.box), "a song without one has its square cover at once, with its name");
  canvasMode("with none in the end");
  song("With none in the end", "#7030c0");
  view.show("cover");
  view.made.querySelector('[aria-label="Show Canvas"]').setAttribute("aria-checked", "true");
  await stir(1500);
  finished();
  var hoped = upright();
  await stir(11000);
  finished();
  ok(hoped && !upright(), "...and so has one whose video never comes, after a while");
  if (!reduced) { /* two songs of one album: the cover is the same, so nothing new is hung when the first one's video goes */
    var pen = OffscreenCanvasRenderingContext2D.prototype, draw = pen.drawImage, hue = function () {
      var canvas = stage.querySelector("canvas"), c = pixelsOf(canvas).getImageData(0, 0, canvas.width, canvas.height).data, red = 0, blue = 0;
      for (var i = 0; i < c.length; i += 4) { red += Math.max(0, c[i] - c[i + 2]); blue += Math.max(0, c[i + 2] - c[i]); }
      return red > 3 * blue ? "red" : blue > 3 * red ? "blue" : "neither";
    };
    pen.drawImage = function (what) { if (what.tagName !== "VIDEO") return draw.apply(this, arguments); this.fillStyle = "#ff2010"; this.fillRect(0, 0, 999, 999); };
    canvasMode("with one more");
    song("Side A", "#2040ff");
    await stir(80);
    var sideA = clips();
    await sideA.play();
    await until(function () { return hue() === "red"; });
    var seenVideo = hue();
    canvasMode("with another one");
    song("Side B", "#2040ff");
    await stir(80);
    clips(); /* its video takes a while */
    await stir(500);
    finished();
    await wait(200);
    ok(seenVideo === "red" && hue() === "blue" && seen(get(".nateay-cover img")), "two songs of one album: when the first one's video goes, the lake shows the cover that stands there, not the video (" + seenVideo + ", then " + hue() + ")");
    document.documentElement.style.setProperty("--nateay-motion", "0");
    window.nateayRedraw();
    canvasMode("with nothing moving");
    song("Side C", "#2040ff");
    await stir(80);
    var sideC = clips();
    await stir(300);
    var end = finished;
    finished = function () {}; /* it takes its time to fade in */
    await sideC.play();
    await wait(900);
    finished = end;
    ok(hue() === "red", "with the sky at rest too the lake shows the next video once that has come up (" + hue() + ")");
    document.documentElement.style.removeProperty("--nateay-motion");
    window.nateayRedraw();
    pen.drawImage = draw;
  }
  queue.item = undefined;
  view.show("cover");
  await rest();

  /* --- From one mode to the lyrics. --- */
  for (const kind of ["video", "photo"]) {
    view.show(kind);
    await stir();
    view.show("lyrics", []); /* Spotify's column is there, its lines are still loading */
    await Promise.resolve();
    ok(seen(get(".nateay-sky")) && get(".nateay-cover img") && seen(get(".nateay-cover img")), "from the " + (kind === "video" ? "song's video" : "artist's picture") + " to the lyrics: the sky and the cover are there while they load");
    view.show("cover");
    await stir();
  }
  view.end();
  await stir();
  await far(1500);
  view = stageView(1800, resized);
  view.show("lyrics");
  await stir(60);
  var board = view.column.closest("[data-overlayscrollbars-viewport]");
  ok(get(".nateay-line") && getComputedStyle(board).opacity === "0", "a view that opens in the middle of the lyrics shows the scene, not Spotify's board under it first");
  stage = document.querySelector(".nateay-stage");
  name = get(".nateay-song");
  artist = get(".nateay-artist");
  var line = get(".nateay-line"), next = get(".nateay-next"), known = function () { /* where the lake takes the words to be, against where they are */
    var s = box(stage);
    return Math.max.apply(null, [name, artist, line, next].map(function (part) { var b = box(part), at = part.nateayStands; return Math.max(Math.abs(at.x - b.left + s.left), Math.abs(at.y - b.top + s.top)); }));
  };
  finished();
  ok(known() < 0.6, "the lake knows where each of the words stands, from the first line on (" + known().toFixed(1) + " px off)");

  /* --- Lines a little over a second apart. What keeps the lake up with the words is done just as the next line is due. --- */
  if (!reduced) {
    var show = ImageBitmapRenderingContext.prototype.transferFromImageBitmap, paints = 0, beat = [], lake = get("canvas");
    for (var n = 0; n < 16; n++) beat.push([1000 + 1060 * n, "Line number " + n]);
    ImageBitmapRenderingContext.prototype.transferFromImageBitmap = function () { if (this.canvas === lake) paints++; return show.apply(this, arguments); };
    view.show("lyrics", beat);
    await far(900);
    await play(1000, 9000);
    paints = 0;
    await play(10000, 4000);
    ok(paints > 40 && paints < 88, "with a line every 1.06 seconds the lake is painted as often as with any other (" + paints / 4 + " times a second)");
    ImageBitmapRenderingContext.prototype.transferFromImageBitmap = show;
    view.show("lyrics");
    await far(1500);
    await stir(60);
    finished();
  }

  /* --- Long names and long lines on the move. --- */
  for (const title of ["Everything I Wanted But Louder", "Everything I Wanted But Much Louder"]) { /* one row when it's big, two when it's small: which of them that is depends on the window */
    song(title, "#18a3a8");
    view.show("lyrics");
    await far(200, true);
    await rest(700);
    var big = letters(name), bigSize = px(name), run = frozen();
    await far(1000);
    var small = px(name), moves = name.getAnimations();
    if (big.rows === 1 && letters(name).rows === 2) break;
    run();
  }
  if (reduced) ok(!moves.length && small < bigSize, "with reduced motion a name is simply small once it's sung");
  else {
    var at0 = box(name), size0 = small * at0.width / name.offsetWidth;
    ok(big.rows === 1 && letters(name).rows === 2 && moves.length === 1 && Math.abs(size0 - bigSize) < 1 && Math.abs(at0.left + (letters(name).left - at0.left) - big.left) < 3 && Math.abs(at0.top + 0.25 * size0 - big.top) < 3, "a name that takes two rows when it's small glides there too, from just where it stood (" + [big.rows, letters(name).rows, bigSize, size0.toFixed(1), (at0.top + 0.25 * size0 - big.top).toFixed(1)].join(", ") + ")");
    var follows = stage.querySelector(".nateay-gone > .nateay-song"), way = follows && follows.parentElement.getAnimations()[0];
    ok(follows && follows.textContent === name.textContent && strength(follows) > 0.95 && strength(name) < 0.05, "...as it was at first, turning into its other shape on the way");
  }
  run();
  finished();
  await wait(1000);
  view.show("lyrics", [[1000, "Counting every little light along the water until the very last of them goes out and it is morning again"], [5000, "Holding every little breath above the water until the very last of us goes home and it is evening again"], [9000, "Home"]]);
  await far(2000);
  finished();
  await wait(900);
  var tall = letters(line).rows;
  run = frozen();
  await play(4700, 260);
  if (!reduced) {
    var over = stage.querySelector(".nateay-gone > .nateay-line"), drift = over && over.parentElement.getAnimations()[0], worst = 0, foot = letters(artist).bottom;
    if (drift) for (var step = 0; step <= drift.effect.getTiming().duration; step += 20) {
      drift.currentTime = step;
      if (strength(over) > 0.05) worst = Math.max(worst, foot - letters(over).top);
    }
    ok(tall === 3 && drift && worst < 1, "a long line that drifts off doesn't run through the names above it (" + [tall, worst.toFixed(1)].join(" rows, ") + " px into them)");
  }
  run();

  /* --- The end of the words. --- */
  song("Night drive", "#18a3a8");
  view.show("lyrics", [[1000, "Paper boats"], [9000, "Home again tonight"], [13000, "\u266a"]]);
  await far(12000);
  await wait(300);
  var glows = marked("nateay-lit", stage);
  await play(12800, 200); /* 12900: the closing note comes up */
  var still = marked("nateay-lit", stage), up = seen(line);
  await wait(1200);
  ok(up && glows === "Home again tonight" && still === glows, "the last words glow for as long as they're there (" + JSON.stringify(still) + ")");
  ok(!seen(line) && marked("nateay-lit", stage) === "" && marked("nateay-unsung", stage) === "", "...and leave no marks behind");

  /* --- Reading while the song changes: the new song's lines come into the same column. --- */
  view.show("lyrics");
  await far(9000);
  board = view.column.closest("[data-overlayscrollbars-viewport]");
  board.dispatchEvent(new WheelEvent("wheel", { deltaY: 300, bubbles: true }));
  await wait(700);
  var reads = !document.querySelector(".nateay-stage"), lines = view.column.querySelector(".spotify-song"), other = SONG.map(function (one) { return [one[0], "Again " + one[1].toLowerCase()]; });
  song("Paper Boats", "#7030c0");
  [].slice.call(lines.children, 0, -1).forEach(function (old) { old.remove(); });
  singer(lines, other);
  clock(100);
  for (var waits = 0; waits < 60 && !document.querySelector(".nateay-stage"); waits++) { clock(1100 + waits * 100); await wait(100); }
  await wait(300);
  ok(reads && document.querySelector(".nateay-stage") && seen(line) && /^Again /.test(line.textContent), "whoever read on into the next song has that song's words on the picture as soon as it's back (" + line.textContent + ")");

  /* --- An instrumental part, and scripts that run the other way. --- */
  view.show("lyrics");
  await far(5600);
  finished();
  ok(/rgb\(168, 168, 168\)/.test(getComputedStyle(line.firstElementChild).backgroundImage), "the dots still to be filled are as bright as letters still to be sung");
  var arabic = "\u0642\u0648\u0627\u0631\u0628 \u0645\u0646 \u0648\u0631\u0642 \u0639\u0644\u0649 \u0645\u0637\u0631 \u0641\u0636\u064a";
  view.show("lyrics", [[1000, arabic + " (" + arabic.slice(0, 5) + ")!"], [6000, [arabic, arabic, arabic, arabic, arabic, arabic].join(" ")], [11000, "Home"]]);
  await far(1100);
  finished();
  var beside = letters(line), first = document.createRange(), words = document.createTreeWalker(next, NodeFilter.SHOW_TEXT).nextNode();
  first.setStart(words, 0);
  first.setEnd(words, 1);
  first = first.getBoundingClientRect();
  ok(getComputedStyle(line).direction === "rtl" && Math.abs(beside.left - letters(name).left) < 2, "a line in Arabic runs from right to left, beside the cover like any other");
  ok(first.left >= box(next).left - 1 && first.right <= box(next).right + 1 && letters(next).width > box(next).width, "...and one that's too long to wait whole shows its beginning");
  ok(getComputedStyle(line, "::highlight(nateay-backing)").color === "rgb(196, 196, 196)", "...with its backing vocals as bright as in any other");
  if (!reduced) {
    var halves = async function () { /* how bright the water is under the left half and the right, over six pictures: it glitters */
      var l = letters(line), middle = (l.left + l.right) / 2, sum = [0, 0];
      for (var n = 0; n < 6; n++) {
        await wait(170);
        [[l.left, middle], [middle, l.right]].forEach(function (x, i) { sum[i] += skyOf(stage).water({ left: x[0], right: x[1], top: l.top, bottom: l.bottom }) / 6; });
      }
      return sum;
    };
    await wait(900);
    await far(1010, true);
    await wait(200);
    var dark = await halves(), lit = "";
    for (var sing = 1100; sing < 5000 && lit.length < 14; sing += 50) {
      await far(sing, true);
      await wait(100);
      lit = marked("nateay-lit", stage);
    }
    await wait(100);
    var bright = await halves();
    ok(lit.length < 22 && bright[1] - dark[1] > bright[0] - dark[0] + 2, "...and lights up from the right, in the lake too (" + [letters(line).rows, lit.length].concat([dark[0], bright[0], dark[1], bright[1]].map(Math.round)).join(", ") + ")");
  }

  /* --- The lake follows the singer, and the picture is quiet behind the words. --- */
  if (!reduced) {
    view.show("lyrics", [[1000, "Counting every little light"], [9000, "Home"]]);
    await far(1050);
    finished();
    await wait(900);
    await far(1050, true);
    await wait(200);
    var early = skyOf(stage).water(letters(line));
    await far(7000, true);
    await wait(200);
    var late = skyOf(stage).water(letters(line));
    ok(late > early * 1.15, "in the lake too a line lights up as it's sung (" + [early, late].map(Math.round).join(", then ") + ")");
  }
  window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 16, 24).getTime(); /* sunset */
  window.nateayRedraw();
  view.show("cover");
  song("New Person, Same Old Mistakes", "#18a3a8");
  await rest();
  await wait(600);
  var there = letters(name), quiet = skyOf(stage).mean(there);
  named.textContent = "";
  await stir(16000);
  var loud = skyOf(stage).mean(there);
  ok(loud > 50 && quiet < loud * 0.8, "at sunset the sky is quieter behind the song's name than without it (" + [quiet, loud].map(Math.round).join(", ") + ")");

  /* --- To a screen with other pixels: the LEDs are whole there too, right away. --- */
  song("Night drive", "#18a3a8");
  await rest();
  var density = window.devicePixelRatio, cell = skyOf(stage).cell, itself = Object.getOwnPropertyDescriptor(window, "devicePixelRatio");
  /* one where the sky's own cells stay as they are, so nothing else tells the words, and their dots would be broken */
  var others = [0.5, 0.4, 0.6, 0.75, 1.25, 1.5].map(function (times) { return density * times; }).filter(function (d) {
    var like = Math.max(1, Math.round(Math.max(2, box(stage).height * 0.8 / 300) * d)) / d;
    return Math.abs(like - cell) < 0.001 && [name, artist].some(function (e) { return !whole(px(e) / 10 * d); });
  });
  Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: others[0] || density });
  window.nateayRedraw();
  ok(others.length && Math.abs(skyOf(stage).cell - cell) < 0.01 && [name, artist].every(function (e) { return whole(px(e) / 10 / pixel()); }), "on a screen with other pixels the words' LEDs are whole ones at once (" + [name, artist].map(function (e) { return (px(e) / 10 / pixel()).toFixed(2); }).join(", ") + ")");
  if (itself) Object.defineProperty(window, "devicePixelRatio", itself); else delete window.devicePixelRatio;
  window.nateayRedraw();
  ok(window.devicePixelRatio === density && whole(px(name) / 10 / pixel()), "...and back again");

  close();
  forget();
  view.end();
  named.textContent = was;
  player.undress();
  back();
  await stir();
}
