/* The theme's page script: the song glow around the cover, and Home's live sky. Plain DOM only: it never uses
   Spicetify's own JavaScript, so it runs even when Spicetify's loader stalls on Spotify 1.3.13. Spicetify loads it as a
   plain deferred <script>, after Spotify's own. */

var NATEAY_CELL = 3;            /* px per sky pixel, before rounding to whole screen pixels */
var NATEAY_ROWS = 300;          /* ...except in the big view: there the picture has about this many rows whatever its size, */
var NATEAY_PART = 0.8;          /* and takes this much of the height. Below it the lake goes on. */
var NATEAY_REDRAW_MS = 60000;   /* the sun and moon move every minute, so dawn and dusk change without a jump */
var nateayRoot = document.documentElement;
var nateaySkies = [];
var nateayScenes = {};           /* worked-out pictures by size and moment, so coming back to Home is instant */
var NATEAY_FRAME_MS = 83;        /* 12 pictures a second: calm, and light on the Mac */
var nateayMoves = false;
var nateayShownCover = null;

function nateayNow() { return new Date(window.NATEAY_DEBUG_TIME || Date.now()); }

function nateayPlace() {
  var zone = "";
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { zone = ""; }
  return locationFor(zone, new Date().getTimezoneOffset());
}

/* One screen pixel in CSS px: it depends on Spotify's zoom (Cmd + and -) and on the screen. The stylesheet builds its LED
   sizes from it (--nateay-px) and the sky its cells, so every dot is a whole number of screen pixels and the grids stay
   even. */
var nateayPixel = 0;
function nateayMeasure() {
  var pixel = 1 / (window.devicePixelRatio || 1);
  if (pixel === nateayPixel) return;
  nateayPixel = pixel;
  nateayRoot.style.setProperty("--nateay-px", pixel + "px");
  if (window.matchMedia) matchMedia("(resolution: " + window.devicePixelRatio + "dppx)").addEventListener("change", nateayMeasure, { once: true });
  if (window.nateayState) nateaySkies.forEach(function (sky) { nateayDraw(sky, window.nateayState); });
}

/* --- The song glow: the playing cover, blurred, around the cover itself, not the whole window. The
   stylesheet draws it from --nateay-cover; html[data-nateay-cover] says whether there's a cover at all. --- */

function nateayCoverUrl() {
  var img = document.querySelector('[data-testid="now-playing-widget-v2"] img');
  return img && img.getAttribute("src") ? img.src : null;
}

function nateayUpdateCover() {
  var url = nateayCoverUrl();
  if (!url) {
    nateayRoot.setAttribute("data-nateay-cover", "none");
    nateayRoot.style.removeProperty("--nateay-cover");
    nateayShownCover = null;
    return;
  }
  nateayRoot.setAttribute("data-nateay-cover", "on");
  if (url === nateayShownCover) return;
  nateayRoot.style.setProperty("--nateay-cover", "url(" + JSON.stringify(url) + ")");
  nateayShownCover = url;
}

/* --- The sky: on Home, in page headers and in the big view. --- */

function nateayMakeSky(extraClass) {
  var sky = document.createElement("div");
  sky.className = "nateay-sky" + (extraClass ? " " + extraClass : "");
  sky.innerHTML = '<canvas aria-hidden="true"></canvas><div class="nateay-sky-greeting"></div>';
  nateayKeepSky(sky);
  return sky;
}
/* From now on this sky is moved and kept up to date, until it's found to have left the page. */
function nateayKeepSky(sky) {
  if (nateaySkies.indexOf(sky) >= 0) return;
  nateaySkies.push(sky);
  if (window.ResizeObserver) nateayResizer.observe(sky);
  if (nateayWatcher) nateayWatcher.observe(sky);
}

/* One picture of the sky as it is right now (or at rest, if it isn't moving). */
function nateayPaint(sky) {
  var scene = sky.nateayScene;
  if (sky.nateayPicture) { nateayReflect(sky); nateaySpell(sky); }
  scene.things = sky.nateayPicture ? [sky.nateayPicture, sky.nateayLetters] : null;
  sceneFrame(scene, nateayMoves ? performance.now() / 1000 : 0);
  /* The finished picture goes to the graphics chip as it is. Drawing on the canvas itself made Spotify repaint the whole
     banner in software for every frame, which cost four times as much. */
  scene.easel.getContext("2d").putImageData(scene.image, 0, 0);
  sky.querySelector("canvas").getContext("bitmaprenderer").transferFromImageBitmap(scene.easel.transferToImageBitmap());
}

/* A pad to paint on that's never seen, wiped clean. It's kept: a new one for every letter that lights up is a lot to clear away. */
function nateayPad(pad, wide, high) {
  if (!pad) return new OffscreenCanvas(wide, high).getContext("2d", { willReadFrequently: true });
  if (pad.canvas.width === wide && pad.canvas.height === high) pad.clearRect(0, 0, wide, high);
  else { pad.canvas.width = wide; pad.canvas.height = high; }
  return pad;
}

/* Moves every sky that can be seen. Nothing runs while Spotify is hidden, or with the motion dial at 0, or when the Mac
   asks for less motion. On battery it moves half as often, except while a shooting star falls. */
var nateayOnBattery = false, nateayTurn = 0;
if (navigator.getBattery) navigator.getBattery().then(function (battery) {
  function check() { nateayOnBattery = !battery.charging; }
  check();
  battery.addEventListener("chargingchange", check);
}).catch(function () {});
function nateayMove() {
  if (!nateayMoves || document.hidden) return;
  var skip = nateayOnBattery && ++nateayTurn % 2;
  nateaySkies.forEach(function (sky) {
    if (!sky.nateayScene || !sky.isConnected || sky.nateayAway || performance.now() < sky.parentElement.nateayBusy) return; /* (busy: see nateayHurry) */
    if (!skip || sceneShootingStars(sky.nateayScene, performance.now() / 1000).length) nateayPaint(sky);
  });
}
var nateayWatcher = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
  entries.forEach(function (entry) { entry.target.nateayAway = !entry.isIntersecting; });
}) : null;

function nateayBox(sky) { return sky.clientWidth + "x" + sky.clientHeight; }

function nateayDraw(sky, state) {
  var canvas = sky.querySelector("canvas"), stage = sky.closest(".nateay-stage"), room = stage || sky, width = room.clientWidth, height = room.clientHeight;
  if (!canvas || !width || !height) return;
  /* A cell is a whole number of screen pixels, and the canvas exactly as big as its cells: a touch bigger than its box,
     which crops it. The half pixel makes up for clientWidth being rounded. */
  var cell = stage ? Math.max(2, height * NATEAY_PART / NATEAY_ROWS) : NATEAY_CELL;
  cell = Math.max(1, Math.round(cell / nateayPixel)) * nateayPixel;
  var cols = Math.ceil((width + 0.5) / cell), rows = Math.ceil((height + 0.5) / cell), unit = stage ? Math.round(rows * NATEAY_PART) : rows;
  if (stage) nateayStand(sky, cols, unit, cell);
  if (!sky.clientWidth) return; /* the artist's picture has the sky's place, and there are only the words */
  sky.nateayBox = nateayBox(sky);
  sky.nateayShows = state;
  canvas.style.width = cols * cell + "px";
  canvas.style.height = rows * cell + "px";
  var key = [cols, rows, unit, state.stars, state.lift, state.warmth, state.sun && state.sun.x, state.sun && state.sun.y,
    state.moon && state.moon.x, state.moon && state.moon.y, state.moon && state.moon.phase, state.moon && state.moon.lean / 5].map(function (n) {
    return typeof n === "number" ? n.toFixed(3) : "-";
  }).join();
  if (sky.nateayKey !== key) {
    var scene = nateayScenes[key];
    if (!scene) {
      Object.keys(nateayScenes).forEach(function (old) { if (performance.now() - nateayScenes[old].made > 1.5 * NATEAY_REDRAW_MS) delete nateayScenes[old]; }); /* that moment won't come back, and each takes 8 MB */
      if (Object.keys(nateayScenes).length > 3) nateayScenes = {};
      scene = nateayScenes[key] = sceneMake(cols, rows, state, unit);
      scene.made = performance.now();
      scene.image = new ImageData(cols, rows);
      scene.easel = new OffscreenCanvas(cols, rows);
      scene.pixels = new Int32Array(scene.image.data.buffer);
      scene.colours = new Int32Array(256); /* each grey as one 32-bit pixel */
      for (var grey = 0; grey < 256; grey++) {
        var c = skyColor(grey, state.warmth);
        scene.colours[grey] = 255 << 24 | c[2] << 16 | c[1] << 8 | c[0];
      }
    }
    canvas.width = cols;
    canvas.height = rows;
    var last = sky.nateayScene;
    sky.nateayKey = key;
    sky.nateayScene = scene;
    if (stage && last && last !== scene && last.hush && last.hush.length === cols * scene.lake) { /* the next minute's sky is as quiet behind the words as this one's */
      scene.hush = last.hush;
      scene.grid = null;
      nateayQuiet(stage);
    } else if (stage) nateayQuiet(stage, true);
    nateayPaint(sky);
  } else if (!nateayMoves) nateayPaint(sky);
  /* The greeting lines up with Home's content, which Spotify insets, and centres on wide windows. */
  var content = sky.parentElement && sky.parentElement.querySelector(":scope > .main-home-content");
  if (content) {
    var start = content.getBoundingClientRect().left + parseFloat(getComputedStyle(content).paddingLeft) - sky.getBoundingClientRect().left;
    sky.style.setProperty("--nateay-inset", Math.max(16, Math.round(start)) + "px");
  }
  var greeting = sky.querySelector(".nateay-sky-greeting");
  if (greeting && greeting.textContent !== state.greeting) greeting.textContent = state.greeting;
}

/* The sky is always this very moment's, for the place the Mac's time zone says it's in (the Mac sets that by itself when it travels).
   It moves on every minute. The clock is looked at far more often, because a minute can last much longer: while the Mac sleeps, or
   while Spotify is hidden and its timers with it. */
var nateayAsOf = 0, nateayWhere = "";
function nateayCatchUp() {
  var passed = nateayNow() - nateayAsOf;
  if (passed < 0 || passed >= NATEAY_REDRAW_MS || nateayPlace().join() !== nateayWhere) nateayRedraw();
}
document.addEventListener("visibilitychange", nateayCatchUp);
["focus", "timezonechange"].forEach(function (kind) { window.addEventListener(kind, nateayCatchUp); });

/* Works out the sky for now, marks the page with its phase, and redraws every sky that's on screen. */
function nateayRedraw() {
  nateayMeasure();
  var now = nateayNow(), place = nateayPlace(), state = skyState(now, place[0], place[1]);
  nateayAsOf = now.getTime();
  nateayWhere = place.join();
  window.nateayState = state;
  var dials = getComputedStyle(nateayRoot), still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  nateayMoves = parseFloat(dials.getPropertyValue("--nateay-motion")) > 0 && !still;
  nateaySweeps = parseFloat(dials.getPropertyValue("--nateay-words")) > 0 && !still;
  nateayLead = parseFloat(dials.getPropertyValue("--nateay-lead")) || 0;
  nateayStill = still;
  nateayRoot.setAttribute("data-nateay-phase", state.phase);
  nateaySkies = nateaySkies.filter(function (sky) {
    if (sky.isConnected) return true;
    if (window.ResizeObserver) nateayResizer.unobserve(sky);
    if (nateayWatcher) nateayWatcher.unobserve(sky);
    return false;
  });
  nateaySkies.forEach(function (sky) { nateayDraw(sky, state); });
}

/* "Show all" pages call themselves home while they load. Only the real one has Home's content, and has it from the start. */
function nateayEnsureHomeSky() {
  var home = document.querySelector('[data-testid="home-page"]'), sky = home && home.querySelector(":scope > .nateay-sky");
  if (!home || !home.querySelector(":scope > .main-home-content")) { if (sky) sky.remove(); return; }
  if (sky) return;
  home.insertBefore(nateayMakeSky(), home.firstChild);
  nateayRedraw();
}

/* --- Watching the page: Spotify re-renders all the time, so check again after any change. --- */

var nateayResizing = null;
/* While a panel or the window is being dragged the picture just stretches; it's redrawn once the size settles. A sky that's
   hidden (Home's, behind the big view) has no size at all and keeps its last picture, so when it gets one again it's brought up to
   date first: this runs before the browser draws the page. */
var nateayResizer = window.ResizeObserver ? new ResizeObserver(function (entries) {
  var skies = entries.filter(function (entry) { return nateaySkies.indexOf(entry.target) >= 0 && entry.target.clientWidth; });
  if (skies.some(function (entry) { return entry.target.nateayShows; })) nateayCatchUp();
  skies.forEach(function (entry) { if (entry.target.nateayShows && entry.target.nateayShows !== window.nateayState) nateayDraw(entry.target, window.nateayState); });
  var resized = skies.filter(function (entry) { return entry.target.nateayBox !== nateayBox(entry.target); });
  if (!resized.length) return;
  resized.forEach(function (entry) {
    var canvas = entry.target.querySelector("canvas");
    canvas.style.width = canvas.style.height = "";
  });
  clearTimeout(nateayResizing);
  nateayResizing = setTimeout(function () {
    if (window.nateayState) nateaySkies.forEach(function (sky) { nateayDraw(sky, window.nateayState); });
  }, 120);
}) : null;
var nateayQueued = false, nateayTicked = -1000;

/* Page headers with nothing of their own to show get the sky: Liked Songs, an empty picture slot, or a page with neither a
   slot nor a photo behind it (podcast and genre hubs). If a real picture turns up later (it loads after the header), the
   sky steps aside. A header with a picture shows it whole, over a soft blur of itself: --nateay-header-cover on the header
   is that picture. */
function nateayEnsureHeaderSkies() {
  var changed = false;
  document.querySelectorAll('[data-testid="entity-header"]').forEach(function (header) {
    var slot = header.querySelector(".main-entityHeader-imageContainer");
    var img = slot && slot.querySelector("img");
    var src = img ? img.currentSrc || img.getAttribute("src") || "" : "";
    var view = header.closest(".Root__main-view"), photo = view && view.querySelector('.before-scroll-node [data-testid="background-image"]');
    var wantsSky = slot ? !img || /liked-songs/.test(src) : !photo;
    var sky = header.querySelector(":scope > .nateay-sky");
    if (wantsSky && !sky) {
      header.insertBefore(nateayMakeSky("nateay-header-sky"), header.firstChild);
      changed = true;
    } else if (!wantsSky && sky) {
      sky.remove();
    }
    var picture = !wantsSky && src ? "url(" + JSON.stringify(src) + ")" : "";
    if (header.style.getPropertyValue("--nateay-header-cover") !== picture) {
      if (picture) header.style.setProperty("--nateay-header-cover", picture);
      else header.style.removeProperty("--nateay-header-cover");
    }
  });
  if (changed) nateayRedraw();
}

/* The song and the artists, as the player shows them, but without "(feat. ...)" after the song: the guests are among the artists
   already. "(with ...)" can be part of a song's name, so it only goes when it names one of them. */
function nateayPlaying() {
  var shown = ['[data-testid="context-item-link"]', '[data-testid="now-playing-widget-v2-byline"]'].map(function (part) {
    var text = document.querySelector('[data-testid="now-playing-widget-v2"] ' + part);
    return text ? text.textContent.trim() : "";
  });
  var artists = shown[1].toLowerCase().split(/,\s*/);
  var song = shown[0].replace(/\s*[(\[](feat\.?|ft\.?|featuring|with)\s([^)\]]*)[)\]]/gi, function (all, word, guests) {
    return /^f/i.test(word) || artists.some(function (name) { return name.length > 1 && guests.toLowerCase().indexOf(name) >= 0; }) ? "" : all;
  }).trim();
  return [song || shown[0], shown[1]];
}
function nateayWrite(element, text) { if (element.textContent !== text) element.textContent = text; }

/* --- The big view: Spotify's expanded Now Playing view, in its window or in real full screen. The theme makes one scene of it: the live
   sky over a long lake, the song's cover over the water, and beside it the song's name, or while it's sung the line that's up. The water
   mirrors all of it. In artwork, Canvas and artist mode the scene lies on Spotify's first screen, in lyrics mode over the lyrics. It's
   one and the same, so going from one to the other changes nothing but the words. --- */

var nateayStage = null; /* the scene, wherever it is */

function nateayMakeStage() {
  var stage = document.createElement("div"), sky = nateayMakeSky();
  stage.className = "nateay-stage";
  stage.setAttribute("aria-hidden", "true");
  sky.querySelector("canvas").classList.add("nateay-watch-sky");
  stage.appendChild(sky);
  stage.insertAdjacentHTML("beforeend", '<div class="nateay-cover"></div><div class="nateay-words"><div class="nateay-name"><div class="nateay-artist" dir="auto"><div></div></div><div class="nateay-song" dir="auto"></div></div>' +
    '<div class="nateay-verse"><div class="nateay-line" dir="auto"><div></div></div><div class="nateay-next" dir="auto"><div></div></div></div></div>');
  return stage;
}
/* Spotify's screen around the scene, or null while it lies over the lyrics. */
function nateayScreenOf(stage) {
  var watch = stage.closest(".nateay-watch");
  return watch && watch.parentElement;
}
/* Is the scene over the lyrics right now, and staying there? */
function nateayOver() { return !!nateayStage && nateayStage.isConnected && !nateayScreenOf(nateayStage) && !nateayStage.hasAttribute("data-nateay-leaving"); }

/* Writes a number about the scene for the stylesheet: on the scene, and on Spotify's screen around it, whose Canvas video needs it too. */
function nateayNote(stage, name, value) {
  [stage, nateayScreenOf(stage)].forEach(function (place) {
    if (place && place.style.getPropertyValue("--nateay-" + name) !== value) place.style.setProperty("--nateay-" + name, value);
  });
}

/* Spotify's bars come and go with the mouse, and each time the view makes room for them, over a third of a second. The scene, and the
   cover beside the lyrics, keep their place in the window, 8 px from its edges, as Spotify's own artwork does: what's behind a bar
   is just not seen. */
var NATEAY_EDGE = 8, NATEAY_BAR = 56;
var nateayAnchorer = window.ResizeObserver ? new ResizeObserver(nateayAnchor) : null;
function nateayAnchor() {
  document.querySelectorAll(".nateay-stage, .nateay-beside").forEach(function (stage) {
    var screen = nateayScreenOf(stage), view = screen ? screen.closest("[data-overlayscrollbars-viewport]") || screen : stage.parentElement;
    /* a sky that's hidden behind the artist's picture isn't told when the window changes, and the words go by it */
    if (screen && screen.getAttribute("data-nateay-scene") === "photo" && window.nateayState) nateayDraw(stage.querySelector(".nateay-sky"), window.nateayState);
    nateayNote(stage, "up", Math.max(0, Math.min(NATEAY_BAR, view.getBoundingClientRect().top - NATEAY_EDGE)) + "px");
    if (stage.nateayView === view || !nateayAnchorer) return;
    if (stage.nateayView) nateayAnchorer.unobserve(stage.nateayView);
    nateayAnchorer.observe(view);
    stage.nateayView = view;
  });
}

/* Where the song's picture and the words stand, for the stylesheet and for the lake. On the artist's picture (the sky has no size then)
   the words have another place, so they're measured again on the way there and on the way back. */
function nateayStand(sky, cols, unit, cell) {
  var stage = sky.parentElement, upright = sky.closest('.nateay-watch[data-nateay-picture="video"]'), picture = sceneStand(cols, unit, upright ? 9 / 16 : 1), words = sceneWords(cols, picture), roof = Math.max(0, words.roof - 6);
  var room = [cols, unit, cell, nateayPixel, !sky.clientWidth].join(), stands = room + "," + picture.wide, frame = stage.querySelector(".nateay-cover"), told = stage.nateayTold;
  /* From the square cover to the upright video and back, in the same window: all of it glides to its new place. */
  var glides = sky.nateayRoom === room && sky.nateayStands !== stands && told && sky.clientWidth && !nateayStill && stage.isConnected && !document.hidden;
  var old = glides ? nateayParts(stage).map(nateaySnap) : null, was = glides ? getComputedStyle(frame) : null, from = glides && { left: was.left, top: was.top, width: was.width, height: was.height };
  var places = { "cover-x": picture.x, "cover-y": picture.y, "cover-wide": picture.wide, "cover-high": picture.high, "words-x": words.x, "words-wide": words.wide, unit: unit };
  Object.keys(places).forEach(function (name) { nateayNote(stage, name, places[name] * cell + "px"); });
  if (sky.nateayStands === stands) return;
  sky.nateayRoom = room;
  sky.nateayStands = stands;
  sky.nateayCell = cell;
  sky.nateayPicture = picture;
  sky.nateayLetters = { x: words.x, y: roof, wide: words.wide, high: Math.round(unit * SCENE_LAKE) - roof, light: null, hue: null };
  sky.nateayStale = true;
  nateayGlow(frame);
  nateaySettle(stage);
  if (!glides) return;
  var to = getComputedStyle(frame);
  frame.animate([from, { left: to.left, top: to.top, width: to.width, height: to.height }], { duration: NATEAY_STEP_MS, easing: NATEAY_EASE });
  nateayCarry(stage, nateayParts(stage), old, told, told, false);
}
/* The Canvas video over this sky's lake, if Spotify has one there that's this song's and has something to show. As a song changes, the
   last one's slides off for a moment, and the next one's takes a second or three to come: until then the cover stands in its place. */
function nateayFilm(sky) {
  var watch = sky.closest('.nateay-watch[data-nateay-picture="video"]'), film = null;
  if (!watch) return null;
  var left = sky.getBoundingClientRect().left + parseFloat(sky.parentElement.style.getPropertyValue("--nateay-cover-x"));
  watch.parentElement.querySelectorAll("video").forEach(function (one) {
    var box = one.parentElement, over = one.nateayOver !== undefined && one.nateayOver === one.currentSrc;
    var fits = !over && (box.hasAttribute("data-nateay-film") || one.readyState > 1) && Math.abs(box.getBoundingClientRect().left - left) < 3;
    if (fits !== box.hasAttribute("data-nateay-film")) box.toggleAttribute("data-nateay-film", fits);
    if (fits) film = one;
  });
  return film;
}
/* When the song changes, the videos that are there at that moment are the last one's. */
function nateayFilmsOver(stage, films) {
  var playing = nateayPlaying(), song = playing.join();
  if (!playing[0] || stage.nateayPlays === song) return;
  if (stage.nateayPlays) films.forEach(function (one) {
    one.nateayOver = one.currentSrc;
    if (one.parentElement.hasAttribute("data-nateay-film")) stage.querySelector(".nateay-cover").nateayUnseen = true;
  });
  stage.nateayPlays = song;
}
/* Is there a video to come in Canvas mode? Until it's loaded Spotify shows the song's cover, and if there's none it goes on showing that.
   The player's data says at once which of the two it is, so the picture has the right shape from the start. A video that still isn't
   there after a while won't come any more. (undefined: not in Canvas mode, or there's nothing to go by) */
var NATEAY_FILM_WAIT_MS = 10000;
function nateayAwaitsFilm(stage, view) {
  var item = view && view.querySelector('button[aria-label="Show Canvas"][aria-checked="true"]') && nateayPlayer().item;
  if (!item || !item.metadata) { stage.nateayAwaited = null; return undefined; }
  if (!item.metadata["canvas.url"]) return false;
  if (stage.nateayAwaited !== item.uri) { stage.nateayAwaited = item.uri; stage.nateayAwaitedAt = performance.now(); }
  return performance.now() - stage.nateayAwaitedAt < NATEAY_FILM_WAIT_MS;
}
/* Shows the lake what stands over it: the frames of a video, or the cover (two of them, while one fades into the next, until
   sky.nateayFading). A cover holds still, so it's only looked at again when it has changed, however long that has to wait: nothing is
   painted while Spotify is hidden. */
var nateayPond = null, NATEAY_FILM_MS = 150; /* a video is looked at six times a second: in rippling water that's plenty */
function nateayReflect(sky) {
  var picture = sky.nateayPicture, film = nateayFilm(sky), now = performance.now(), fading = !film && now < sky.nateayFading;
  if (sky.nateayFilmed && !film) sky.nateayStale = true; /* the video has gone, and the cover under it may be the same as before */
  sky.nateayFilmed = !!film;
  if (!sky.nateayStale && !fading && !(film && now - sky.nateaySaw > NATEAY_FILM_MS)) return;
  if (film && film.readyState < 2) return; /* at the start, and for a moment every time it starts over: the lake keeps what it saw */
  sky.nateayStale = false;
  sky.nateaySaw = now;
  var shown = [].slice.call(sky.parentElement.querySelectorAll(".nateay-cover img")).concat(film || []), wide = picture.wide, high = picture.high; /* a video fades in over the cover */
  nateayPond = nateayPad(nateayPond, wide, high);
  var bare = 1; /* how much of the sky behind still shows through: a cover that comes or goes alone does so in the lake too */
  shown = shown.filter(function (one) {
    if (one.nateayPlain) return false; /* not allowed to look: until it is, the water shows what else is there */
    var look = one === film ? one : nateayLittle(one), w = look.videoWidth || look.width, h = look.videoHeight || look.height, part = Math.min(w / wide, h / high);
    if (!w) return false;
    /* (a sky at rest isn't painted again once a video has faded in, so there it's all there at once) */
    nateayPond.globalAlpha = fading || (one === film && nateayMoves) ? getComputedStyle(one.parentElement).opacity * getComputedStyle(one).opacity : 1;
    bare *= 1 - nateayPond.globalAlpha;
    nateayPond.drawImage(look, (w - wide * part) / 2, (h - high * part) / 2, wide * part, high * part, 0, 0, wide, high);
    return true;
  });
  picture.shown = 1 - bare;
  try {
    if (shown.length) sceneSee(picture, nateayPond.getImageData(0, 0, wide, high).data); else picture.light = null;
  } catch (e) { /* a picture from somewhere that doesn't let pages look at it */
    picture.light = nateayPond = null;
  }
}

/* A cover's glow: the cover itself, blurred, reaching out around it. It's painted once, and small, which nobody can tell with a blur. In
   the stylesheet that was a filter, and it was worked out anew with every picture of the sky under it: more work for the graphics chip
   than all the rest of the scene. */
var NATEAY_HAZE = 56, NATEAY_HAZE_CELL = 8; /* how far it's blurred, and how wide its pixels are (CSS px) */
function nateayGlow(frame) {
  var wide = frame.clientWidth, high = frame.clientHeight, haze = frame.className === "nateay-cover" ? NATEAY_HAZE : 0.6 * NATEAY_HAZE, edge = 3 * haze, shape = wide + "x" + high;
  if (wide) frame.querySelectorAll(".nateay-picture").forEach(function (picture) {
    var glow = picture.querySelector(".nateay-glow"), image = picture.querySelector("img");
    if (!image || glow.nateayShape === shape) return;
    var look = nateayLittle(image), part = Math.min(look.width / wide, look.height / high), pen = glow.getContext("2d");
    glow.nateayShape = shape;
    glow.width = Math.ceil((wide + 2 * edge) / NATEAY_HAZE_CELL);
    glow.height = Math.ceil((high + 2 * edge) / NATEAY_HAZE_CELL);
    glow.style.left = glow.style.top = -edge + "px";
    glow.style.width = glow.style.height = "calc(100% + " + 2 * edge + "px)";
    pen.filter = "blur(" + haze / NATEAY_HAZE_CELL + "px) saturate(1.2)";
    pen.scale(1 / NATEAY_HAZE_CELL, 1 / NATEAY_HAZE_CELL);
    pen.drawImage(look, (look.width - wide * part) / 2, (look.height - high * part) / 2, wide * part, high * part, edge, edge, wide, high);
  });
}

/* A cover as small as the lake needs it. The original can have 2000 px, and is looked at again and again while it fades in. */
function nateayLittle(image) {
  if (!image.nateayLittle) {
    var little = image.nateayLittle = document.createElement("canvas");
    little.width = image.naturalWidth ? 360 : 1;
    little.height = image.naturalWidth ? Math.round(360 * image.naturalHeight / image.naturalWidth) : 1;
    if (image.naturalWidth) little.getContext("2d", { willReadFrequently: true }).drawImage(image, 0, 0, little.width, little.height);
  }
  return image.nateayLittle;
}

/* The same picture is there in every size, which is written in its address: the player's own is 64 px, b273 is 640 px, 82c1 the original,
   up to 2000. (A podcast's largest is 640 px, and has another number.) */
function nateaySized(address, whole) {
  return address.replace(/(ab67616d0000)[0-9a-f]{4}(?=[0-9a-f]{24})/, "$1" + (whole ? "82c1" : "b273")).replace(/(ab6765630000)[0-9a-f]{4}(?=[0-9a-f]{24})/, "$1ba8a");
}
/* Those that are of use for something this wide (CSS px), from the player's own to the sharpest. */
function nateaySizes(small, wide) {
  var sizes = [small, nateaySized(small)].concat(wide * window.devicePixelRatio > 640 ? nateaySized(small, true) : []);
  return sizes.filter(function (one, i) { return sizes.indexOf(one) === i; });
}
/* Hangs a cover in a frame. Every size takes about as long to come, because it's the way that's long, so the sharp ones are asked for at
   once, all of them, and the next song's while this one still plays (nateayExpect). The tiny one only stands in, in crisp pixels, if they
   take really long or can't be had: at first the very one the player shows, which is there at once, but which the lake isn't allowed to
   look at (that's size -1), and then the same asked for openly (size 0). The next cover fades in over the last one. `changed` is told when what's in the frame changes: with
   how long that takes, and the image if it's a new song's. Words that go with the cover wait for it until frame.nateayUntil, so everything
   changes together. Covers still on their way when the song changes come too late, also if it changes back to theirs: every hanging has a
   mark of its own. */
var NATEAY_FADE_MS = 600, NATEAY_WAIT_MS = 500;
function nateayHang(frame, small, changed) {
  if (frame.nateayCover === small) return frame.nateayLost ? nateayAskAgain(frame, small) : nateaySharpen(frame);
  frame.nateayUntil = frame.firstChild && small ? performance.now() + NATEAY_WAIT_MS : 0;
  frame.nateayCover = small;
  frame.nateayLost = 0;
  var mark = frame.nateayMark = {}, sizes = small ? nateaySizes(small, frame.clientWidth) : [], coming = 0, asked = false, picture = null, best = -2;
  function ask(size) {
    coming++;
    nateayLoad(sizes[Math.max(0, size)], function (image) { arrived(image, size); }, size < 0);
  }
  function askTiny() {
    asked = true;
    coming++; /* both, whichever fails first */
    ask(0);
    ask(-1);
    coming--;
  }
  function tidy(after) { /* once the new one is all there, what's under it can go */
    setTimeout(function () {
      if (frame.nateayMark !== mark) return;
      while (frame.firstChild && frame.firstChild !== picture) frame.firstChild.remove();
      if (picture) [].slice.call(picture.querySelectorAll("img"), 0, -1).forEach(function (soft) { soft.remove(); });
      if (changed) changed(0);
    }, after);
  }
  function arrived(image, size) {
    coming--;
    if (frame.nateayMark === mark && asked && !coming && sizes.length > 1 && Math.max(best, image ? size : best) < 1) frame.nateayLost = performance.now();
    if (frame.nateayMark !== mark || (image ? size <= best : picture || coming)) return; /* another song by now, or nothing better */
    if (!image && !asked) return askTiny();
    frame.nateayUntil = 0;
    var first = !picture, shy = best < 0, same = best > 0; /* from sharp to sharper there's nothing to see */
    best = image ? size : best;
    if (image && first) {
      picture = document.createElement("div");
      picture.className = "nateay-picture";
      picture.innerHTML = '<canvas class="nateay-glow"></canvas>';
      if (frame.nateayUnseen) picture.style.animation = "none"; /* the last song's video was over the last cover, and nobody should see that now */
      frame.nateayUnseen = false;
      frame.appendChild(picture);
    }
    if (image) {
      image.classList.toggle("nateay-tiny", size < 1 && sizes.length > 1);
      image.style.animation = same ? "none" : "";
      if (same) picture.lastChild.replaceWith(image); else picture.appendChild(image);
      nateayGlow(frame);
    }
    tidy(image ? NATEAY_FADE_MS + 100 : 0);
    if (changed) changed(image ? NATEAY_FADE_MS : 0, shy ? image : null);
  }
  if (!small) { /* a song with no cover */
    asked = true;
    coming = 1;
    return arrived(null, 0);
  }
  setTimeout(function () { /* it takes long: the last one goes with its name, rather than stand there beside the new one */
    if (frame.nateayMark !== mark || picture || !coming) return;
    var old = [].slice.call(frame.children);
    if (!asked) askTiny();
    if (!old.length) return;
    old.forEach(function (last) { last.setAttribute("data-nateay-old", ""); });
    frame.nateayUntil = 0;
    if (changed) changed(NATEAY_FADE_MS);
    setTimeout(function () {
      old.forEach(function (last) { last.remove(); });
      if (changed) changed(0);
    }, NATEAY_FADE_MS);
  }, NATEAY_WAIT_MS);
  for (var size = Math.min(1, sizes.length - 1); size < sizes.length; size++) ask(size);
}
/* None of the sharp ones could be had: there was no network just then. From time to time one is asked for again, out of sight, and once
   it's there the cover is hung anew. */
var NATEAY_AGAIN_MS = 3000;
function nateayAskAgain(frame, small) {
  var address = nateaySizes(small, frame.clientWidth)[1];
  if (performance.now() - frame.nateayLost < NATEAY_AGAIN_MS) return;
  frame.nateayLost = Infinity; /* it's on its way */
  nateayLoad(address, function (image) {
    if (frame.nateayCover !== small || frame.nateayLost !== Infinity) return;
    frame.nateayLost = performance.now();
    if (!image) return;
    nateayStore[address] = image;
    frame.nateayCover = null;
    nateaySchedule();
  });
}
/* A frame that has grown since (another window, another screen) may need the original after all. */
function nateaySharpen(frame) {
  var image = frame.querySelector(".nateay-picture:last-child img:last-child"), sharpest = image && nateaySized(image.src, true);
  if (!image || image.nateaySharp || image.naturalWidth < 500 || sharpest === image.src || image.clientWidth * window.devicePixelRatio <= image.naturalWidth) return;
  image.nateaySharp = true;
  nateayLoad(sharpest, function (sharp) {
    if (sharp) { sharp.style.animation = "none"; if (image.isConnected) image.replaceWith(sharp); }
  });
}
/* That picture, ready to be drawn, or null. One that was fetched ahead of time is there at once. The lake may only look at pictures that were
   asked for openly ("anonymous"), so all are but the `plain` ones. */
var nateayStore = {};
function nateayLoad(address, done, plain) {
  var stored = plain ? null : nateayStore[address];
  if (stored) delete nateayStore[address];
  if (stored && stored.complete && !stored.naturalWidth) stored = null; /* it couldn't be fetched then */
  if (stored && stored.complete) return done(stored);
  var image = stored || new Image();
  image.alt = "";
  image.onload = function () { if (image.naturalWidth > 640) image.decode().then(function () { done(image); }, function () { done(image); }); else done(image); };
  image.onerror = function () { done(null); };
  if (stored) return; /* it's on its way */
  if (plain) image.nateayPlain = true; else image.crossOrigin = "anonymous";
  image.src = address;
}
/* Fetches a cover's sharp sizes ahead of time. No others are kept: one with 2000 px takes 16 MB. */
function nateayFetch(small, wide) {
  var addresses = small ? nateaySizes(small, wide).slice(1) : [];
  Object.keys(nateayStore).forEach(function (address) { if (small && addresses.indexOf(address) < 0) delete nateayStore[address]; });
  addresses.forEach(function (address) {
    if (nateayStore[address]) return;
    var image = nateayStore[address] = new Image();
    image.alt = "";
    image.crossOrigin = "anonymous";
    image.onload = function () { image.decode().catch(function () {}); };
    image.src = address;
  });
}
/* While the big view is open the next song's cover is fetched as soon as this one's is there, so it can change the moment the song does.
   What comes next isn't on the page in every mode, but the player's own data has it, and hangs on the components around the song's name
   (as the lyrics' times hang on their lines). If Spotify ever keeps it somewhere else, covers just come when they come. */
function nateayExpect() {
  var frame = nateayStage && nateayStage.isConnected && nateayStage.querySelector(".nateay-cover"), now = nateayCoverUrl();
  if (!frame || !now || document.hidden || !frame.querySelector("img:not(.nateay-tiny)")) return;
  var next = (nateayPlayer().nextItems || [])[0], found = next && /ab67[0-9a-f]{36}/.exec(JSON.stringify([next.metadata && next.metadata.image_url, next.images]));
  if (found && found[0].slice(-24) !== now.slice(-24)) nateayFetch(now.replace(/[^/]*$/, found[0]), frame.clientWidth);
}
/* What the player's own data says at this moment: `item` is what's playing, `nextItems` what comes after it. Nothing, if it can't be found. */
var nateayDesk = null;
function nateayPlayer() {
  try {
    if (!nateayDesk) nateayDesk = nateayFindPlayer(document.querySelector('[data-testid="now-playing-widget-v2"]'));
    return nateayDesk && nateayDesk.getState() || {};
  } catch (e) { return {}; }
}
function nateayFindPlayer(widget) {
  var player = null;
  for (var part = nateayNotes(widget), up = 0; part && up < 60 && !player; part = part.return, up++) {
    for (var hook = part.memoizedState, n = 0; hook && n < 60 && !player; hook = hook.next, n++) {
      var needs = hook.memoizedState && hook.memoizedState.deps;
      player = Array.isArray(needs) && needs.filter(function (one) { return one && typeof one.getState === "function" && typeof one.getQueue === "function"; })[0] || null;
    }
  }
  return player;
}
/* Closed, it's fetched for the song that's playing once the mouse goes to one of the buttons that open it. */
document.addEventListener("mouseover", function (event) {
  if (event.target.closest && event.target.closest('[data-testid="fullscreen-mode-button"], [data-testid="lyrics-button"]') && !(nateayStage && nateayStage.isConnected)) nateayFetch(nateayCoverUrl(), window.innerHeight * 0.43);
}, { passive: true, capture: true });

/* The playing cover, in the scene. The words beside it glow in its light. Between two songs the player can be empty for a moment: then
   the last cover stays, like its name (see nateayTell). */
function nateayHangCover(stage) {
  var sky = stage.querySelector(".nateay-sky");
  if (!nateayCoverUrl() && !nateayPlaying()[0] && performance.now() - stage.nateayNamed < 1000) return;
  nateayHang(stage.querySelector(".nateay-cover"), nateayCoverUrl(), function (fade, image) {
    sky.nateayStale = true;
    sky.nateayFading = performance.now() + fade;
    if (image) nateayNote(stage, "light", nateayLightOf(image));
    else if (!stage.querySelector(".nateay-picture:not([data-nateay-old]) img")) nateayNote(stage, "light", "255, 255, 255"); /* no cover, no colour */
    nateaySign();
    nateayRepaint(sky);
  });
}
/* A cover's own light: its strongest colour as bright as it goes, with a good part of white in it, as "r, g, b". */
function nateayLightOf(image) {
  var pen = new OffscreenCanvas(24, 24).getContext("2d", { willReadFrequently: true }), sum = [0, 0, 0], d;
  try {
    pen.drawImage(nateayLittle(image), 0, 0, 24, 24);
    d = pen.getImageData(0, 0, 24, 24).data;
  } catch (e) { return "255, 255, 255"; }
  for (var i = 0; i < d.length; i += 4) {
    var most = Math.max(d[i], d[i + 1], d[i + 2]), strong = (most - Math.min(d[i], d[i + 1], d[i + 2])) * most + 1;
    for (var c = 0; c < 3; c++) sum[c] += d[i + c] * strong;
  }
  most = Math.max(sum[0], sum[1], sum[2]);
  return sum.map(function (v) { return most ? Math.round(255 - 150 * (1 - v / most)) : 255; }).join(", ");
}

/* The words: the song's name with the artist over it, big, at the cover's feet; or while it's sung the line that's up and the next one
   there, and the name in small letters at the cover's head. Each takes the first of its sizes that fits: [rows, biggest, smallest] LED
   dot, in hundredths of the scene's width (or of 1.7 times its height, if that's less). */
var NATEAY_WORDS = ["song", "artist", "line", "next"], NATEAY_STOP_MS = 500;
var NATEAY_BIG = [[[1, 0.42, 0.26], [2, 0.36, 0.24], [3, 0.28, 0.14]], [[1, 0.19, 0.19]]];
var NATEAY_SUNG = [[[2, 0.21, 0.16], [3, 0.16, 0.10]], [[1, 0.15, 0.15]], [[3, 0.31, 0.20], [4, 0.20, 0.12]], [[1, 0.195, 0.195]]];
function nateayParts(stage) { return NATEAY_WORDS.map(function (name) { return stage.querySelector(".nateay-" + name); }); }
function nateayCount(part) { /* how many rows it takes */
  var words = nateayWords(part), range = document.createRange();
  if (!words) return 0;
  range.selectNodeContents(words);
  return new Set([].map.call(range.getClientRects(), function (row) { return Math.round(row.top); })).size;
}
function nateaySettle(stage) {
  var sky = stage.querySelector(".nateay-sky"), words = stage.querySelector(".nateay-words"), wide = Math.min(stage.clientWidth, stage.clientHeight * 1.7), home = stage.getBoundingClientRect();
  if (!wide) return;
  var sizes = words.hasAttribute("data-nateay-verse") ? NATEAY_SUNG : NATEAY_BIG;
  nateayParts(stage).forEach(function (part, i) {
    part.getAnimations().forEach(function (moving) { moving.cancel(); });
    if (sizes[i]) sizes[i].some(function (size) {
      var dot = Math.max(2, Math.round(size[1] * wide / 100 / nateayPixel)), least = Math.max(2, size[2] * wide / 100 / nateayPixel);
      do part.style.fontSize = 10 * dot-- * nateayPixel + "px"; while (nateayCount(part) > size[0] && dot >= least);
      return nateayCount(part) <= size[0];
    });
    for (var words2 = nateayWords(part), full = words2 && words2.data; i === 0 && full && nateayCount(part) > 3 && full.length > 9; words2 = nateayWords(part)) { /* no name is that long */
      full = full.replace(/\s*\S{1,12}\s*$/, "") || full.slice(0, -9);
      words2.data = full + "\u2026";
    }
  });
  nateayParts(stage).forEach(function (part) { nateayMeasureRows(part, home); }); /* once all of them have their size: they stand on each other */
  sky.nateayUnspelled = true;
  nateayQuiet(stage);
}
/* Remembers how a text stands, for the lake: its size, and where each of its rows starts and ends, from its own corner. (Rows are looked
   for letter by letter, but only when a text is new.) */
function nateayMeasureRows(part, home) {
  var words = nateayWords(part), rows = [], box = part.getBoundingClientRect(), style = getComputedStyle(part), size = parseFloat(style.fontSize), rtl = style.direction === "rtl", range = document.createRange(), room = Infinity;
  if (words) {
    range.selectNodeContents(words);
    var all = range.getBoundingClientRect();
    if (rtl ? all.left < box.left - 1 : all.right > box.right + 1) room = box.width - 0.6 * size; /* too long for its row: it ends in "..." */
  }
  for (var i = 0, end; words && box.width && i < words.length; i = end) {
    end = lyricStep(words.data, i);
    range.setStart(words, i);
    range.setEnd(words, end);
    var b = range.getBoundingClientRect(), row = rows[rows.length - 1];
    if (!b.width) continue;
    if ((rtl ? box.right - b.left : b.right - box.left) > room + 0.5 && row) { row.cut = true; break; }
    if (!row || Math.abs(b.top - box.top - row.top) > size / 2) rows.push(row = { from: i, left: b.left - box.left, right: 0, top: b.top - box.top });
    row.to = end;
    row.left = Math.min(row.left, b.left - box.left);
    row.right = Math.max(row.right, b.right - box.left);
  }
  part.nateayStands = { rows: rows, size: size, wide: box.width, x: box.left - home.left, y: box.top - home.top, rtl: rtl };
}
/* The picture keeps quiet along those rows, half as much along the small name: that's white, and up there it would leave a dark patch in a
   bright sky. The names have a shade of their own, so for them the sun and the moon only have to step back half-way; behind letters that
   wait to be sung they'd be too bright. */
function nateayQuiet(stage, atOnce) {
  var sky = stage.querySelector(".nateay-sky"), cell = sky.nateayCell, rows = [];
  if (!sky.nateayScene || !cell) return;
  nateayParts(stage).forEach(function (part, i) {
    var stands = part.nateayStands, small = i < 2 && stage.nateayTold && stage.nateayTold.sings;
    if (stands) stands.rows.forEach(function (row) {
      rows.push([stands.x + row.left, stands.y + row.top + 0.1 * stands.size, stands.x + row.right, stands.y + row.top + 0.8 * stands.size].map(function (v) { return v / cell; }).concat(small ? [0.4, 0.05] : [0, 0], i < 2 ? 0.45 : 1));
    });
  });
  sceneHush(sky.nateayScene, rows, atOnce || !nateayMoves);
}

/* What the scene says. When that changes, what's new rises out of the water, what's over drifts off into the sky, and the next line grows
   from where it waited into the one that's up. */
function nateayTell(stage, sung) {
  var frame = stage.querySelector(".nateay-cover"), playing = nateayPlaying(), was = stage.nateayTold, now = performance.now();
  if (playing[0]) stage.nateayNamed = now;
  else if (was && now - stage.nateayNamed < 1000) playing = [was.song, was.artist]; /* between two songs the player has no name for a moment */
  var is = { song: playing[0], artist: playing[1], sings: !!sung, line: sung ? sung.line : -1, text: sung ? sung.text : "", after: sung ? sung.after : "" };
  var other = !was || was.song !== is.song || was.artist !== is.artist;
  if (was && other && now < frame.nateayUntil) return; /* its cover isn't there yet */
  if (!was || other || is.sings || !was.sings || !nateayOver()) stage.nateayStopped = 0;
  else { /* the words stop. Mostly the song is over, and the next one's name comes in a moment: then all of it changes together */
    if (!stage.nateayStopped) { stage.nateayStopped = now; setTimeout(nateayKeepTime, NATEAY_STOP_MS + 10, true); }
    if (now - stage.nateayStopped < NATEAY_STOP_MS) return;
  }
  if (was && Object.keys(is).every(function (what) { return was[what] === is[what]; })) return;
  stage.nateayTold = is;
  var words = stage.querySelector(".nateay-words"), parts = nateayParts(stage), moves = was && !nateayStill && stage.isConnected && !document.hidden, old = moves ? parts.map(nateaySnap) : null;
  words.toggleAttribute("data-nateay-verse", is.sings);
  parts[2].toggleAttribute("data-nateay-break", !!sung && sung.isBreak);
  if (!was || was.line !== is.line || was.text !== is.text) stage.nateayLit = stage.nateayShare = 0;
  [is.song, is.artist, is.text, is.after].forEach(function (text, i) {
    nateayWrite(parts[i].firstElementChild || parts[i], text);
    nateayMarkTall(parts[i]);
  });
  nateaySettle(stage);
  if (moves) nateayCarry(stage, parts, old, is, was, other);
  nateayDrawBacking();
  nateayRepaint(stage.querySelector(".nateay-sky"));
}
/* A part of the words as it looks at this moment, as faint as it is if it was only just coming, with a copy of it for when it goes. */
function nateaySnap(part) {
  var box = part.getBoundingClientRect(), copy = part.cloneNode(true), stands = part.nateayStands;
  if (!box.width || !part.textContent || !stands) return null;
  copy.nateayStands = stands;
  copy.style.fontSize = stands.size * box.width / stands.wide + "px";
  copy.style.opacity = getComputedStyle(part).opacity;
  return { text: part.textContent, box: box, bright: +copy.style.opacity, scale: box.width / stands.wide, size: stands.size, rows: stands.rows.length, copy: copy };
}
var NATEAY_RISE_MS = 700, NATEAY_STEP_MS = 480, NATEAY_DRIFT_MS = 850, NATEAY_EASE = "cubic-bezier(.22, .7, .25, 1)";
function nateayCarry(stage, parts, old, is, was, other) {
  var words = stage.querySelector(".nateay-words"), corner = words.getBoundingClientRect(), unit = parseFloat(stage.style.getPropertyValue("--nateay-unit")) || 0;
  var sang = is.sings && was.sings && !other, step = sang ? is.line - was.line : 0, jump = sang && (step < 1 || step > 2), leaving = [];
  function rise(part, wait) {
    part.animate([{ opacity: 0, transform: "translateY(" + (jump ? 0 : 0.04 * unit) + "px)" }, { opacity: 1, transform: "none" }], { duration: jump ? 250 : NATEAY_RISE_MS, delay: jump ? 0 : wait, easing: NATEAY_EASE, fill: "backwards" });
  }
  /* From where it was to where it is now. If its rows break in other places now, it turns into its new shape on the way: a copy of the
     old one comes along for the first half. */
  function glide(part, from, ms) {
    var box = part.getBoundingClientRect(), size = from.size * from.scale / part.nateayStands.size, x = from.box.left - box.left, y = from.box.top - box.top, turns = from.rows !== part.nateayStands.rows.length;
    if (!turns && Math.abs(x) + Math.abs(y) < 1 && Math.abs(size - 1) < 0.01 && from.bright > 0.99) return;
    var way = [{ opacity: from.bright, transform: "translate(" + x + "px, " + y + "px) scale(" + size + ")" }, { opacity: 1, transform: "none" }];
    if (turns) {
      way[0].opacity = 0;
      way.splice(1, 0, { opacity: 1, offset: 0.5 });
      leave([from], [{ opacity: 1, transform: "none" }, { opacity: 0, offset: 0.5 }, { opacity: 0, transform: "translate(" + -x + "px, " + -y + "px) scale(" + 1 / size + ")" }], ms, NATEAY_EASE);
    }
    part.animate(way, { duration: ms, easing: NATEAY_EASE });
  }
  /* Copies of what's over, which move as they fade. */
  function leave(gone, frames, ms, easing) {
    if (!gone.length) return;
    var layer = document.createElement("div");
    layer.className = "nateay-gone";
    layer.style.transformOrigin = gone[0].box.left - corner.left + "px " + (gone[0].box.top - corner.top) + "px";
    gone.forEach(function (one) {
      one.copy.style.left = one.box.left - corner.left + "px";
      one.copy.style.top = one.box.top - corner.top + "px";
      one.copy.style.width = one.box.width + 1 + "px";
      layer.appendChild(one.copy);
    });
    words.appendChild(layer);
    layer.animate(frames, { duration: ms, fill: "forwards", easing: easing || "linear" });
    setTimeout(function () { layer.remove(); stage.querySelector(".nateay-sky").nateayUnspelled = true; }, ms + 60);
  }
  parts.forEach(function (part, i) {
    var from = old[i], shown = part.textContent && part.getBoundingClientRect().width > 0, same = shown && from && from.text === part.textContent;
    if (i === 2 && shown && !jump && old[3] && old[3].text === is.text) { /* the next line's turn */
      glide(part, old[3], NATEAY_STEP_MS);
      old[3].taken = true;
    } else if (i === 1 && same && !other && is.sings !== was.sings) { /* the artist would run into the name: over it when it's big, under it when it's small */
      leave([from], [{ opacity: 1 }, { opacity: 0 }], 160);
      return rise(part, 260);
    } else if (same && !from.taken && !other && (i < 2 || !step)) return glide(part, from, NATEAY_RISE_MS); /* nothing new, or the name on its way between big and small */
    else if (shown) rise(part, other ? 120 + 70 * i : i === 3 ? 140 : i === 2 ? 0 : 120); /* a line has to be there when the singer is */
    if (from && !from.taken) leaving.push(from);
  });
  var up = 0.1 * unit;
  if (jump) leave(leaving, [{ opacity: 1 }, { opacity: 0 }], 250);
  else if (sang) { /* it makes just the room the new one needs, and drifts on. If that's more than there is under the names, it only goes that far, and quickly */
    up = parts[2].offsetHeight + 0.02 * unit;
    var ceiling = parts[1].getBoundingClientRect().bottom, room = leaving.reduce(function (least, one) { return Math.min(least, one.box.top - ceiling); }, Infinity);
    if (room < up + 0.04 * unit) leave(leaving, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(" + -Math.max(0, Math.min(up, room)) + "px)" }], 320, NATEAY_EASE);
    else leave(leaving, [{ opacity: 1, transform: "none", easing: NATEAY_EASE }, { opacity: 0.5, transform: "translateY(" + -up + "px)", offset: 0.5, easing: "ease-in" }, { opacity: 0, transform: "translateY(" + -(up + 0.04 * unit) + "px)" }], NATEAY_DRIFT_MS);
  } else leave(leaving, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(" + -up + "px)" }], 450);
  nateayHurry(stage, Math.max(NATEAY_DRIFT_MS, NATEAY_RISE_MS + 280) + 60);
}
/* While words move, their reflection has to keep up: at first the scene is painted 20 times a second instead of 12, and then, while
   the last of them drift off, at its usual pace. */
var NATEAY_HURRY_MS = 50, NATEAY_QUICK_MS = 550;
function nateayHurry(stage, ms) {
  var sky = stage.querySelector(".nateay-sky"), hurries = performance.now() < stage.nateayBusy;
  stage.nateayBusy = performance.now() + ms;
  stage.nateayQuick = performance.now() + NATEAY_QUICK_MS;
  if (hurries) return;
  clearTimeout(stage.nateayNext); /* the last turn of the loop before may still be to come, and it would go on beside this one */
  (function again() {
    sky.nateayUnspelled = true;
    if (!stage.isConnected || !sky.nateayScene) return void (stage.nateayBusy = 0);
    var busy = performance.now() < stage.nateayBusy;
    if (!document.hidden) nateayPaint(sky); /* somebody who's back in a moment finds it going on */
    if (busy) stage.nateayNext = setTimeout(again, performance.now() >= stage.nateayQuick ? NATEAY_FRAME_MS : nateayOnBattery ? 66 : NATEAY_HURRY_MS);
  })();
}
/* Something in a scene has changed. A sky that moves will show it with its next picture. */
function nateayRepaint(sky) { if (sky.nateayScene && !nateayMoves) nateayPaint(sky); }

/* Shows the lake the words, wherever they are at this moment: painted with the same letters, one pixel for each of its cells. Letters
   still to be sung are weaker, and so is what waits or goes. Row by row, and only where a row has changed since the last time: while a
   line is sung that's a letter in one of them. (All of it is a lot for the browser to clear away, letter after letter: cleaning up its
   memory took more than the whole picture.) */
var nateayInk = null, NATEAY_LATER = 0.42, NATEAY_STRENGTH = { "nateay-song": 1, "nateay-artist": 0.85, "nateay-line": 1, "nateay-next": 0.55 };
function nateaySpell(sky) {
  var stage = sky.parentElement, letters = sky.nateayLetters, cell = sky.nateayCell;
  if (!sky.nateayUnspelled) return;
  sky.nateayUnspelled = false;
  var busy = performance.now() < stage.nateayBusy, home = busy ? stage.getBoundingClientRect() : null, rows = [];
  function add(x, y, wide, size, look, paint) { /* the box is roomy: other scripts reach further up and down than LED letters */
    rows.push({ left: x - 2 - 0.3 * size, right: x + wide + 2 + 0.3 * size, top: y - 1.4 * size - 1, bottom: y + 0.7 * size + 1, look: look.map(function (v) { return typeof v === "number" ? v.toFixed(2) : v; }).join("|"), paint: paint });
  }
  nateayParts(stage).concat([].slice.call(stage.querySelectorAll(".nateay-gone > *"))).forEach(function (part) {
    var stands = part.nateayStands, words = nateayWords(part), going = part.parentElement.className === "nateay-gone";
    if (!stands || !stands.wide || !words || (going && !busy)) return;
    var box = busy ? part.getBoundingClientRect() : null, scale = busy ? box.width / stands.wide : 1; /* at rest it stands where it was measured */
    var left = (busy ? box.left - home.left : stands.x) / cell - letters.x, top = (busy ? box.top - home.top : stands.y) / cell - letters.y;
    var strong = NATEAY_STRENGTH[part.classList[0]] * (busy ? getComputedStyle(part).opacity : 1) * (going ? getComputedStyle(part.parentElement).opacity : 1), size = stands.size * scale / cell;
    var lit = part.classList[0] === "nateay-line" && !going ? stage.nateayLit || 0 : Infinity;
    if (strong < 0.02) return;
    if (part.hasAttribute("data-nateay-break")) {
      var share = going ? 1 : stage.nateayShare || 0;
      return add(left, top + 0.8 * size, 2.1 * size, size, ["dots", left, top, size, strong, share], function () { nateayInkDots(left, top + 0.25 * size, size / 10, strong, share); });
    }
    stands.rows.forEach(function (row) {
      var x = left + row.left * scale / cell, y = top + row.top * scale / cell + 0.8 * size, middle = Math.max(row.from, Math.min(row.to, lit));
      var sung = words.data.slice(row.from, middle).toUpperCase(), later = words.data.slice(middle, row.to).toUpperCase() + (row.cut ? "\u2026" : "");
      add(x, y, (row.right - row.left) * scale / cell + (row.cut ? size : 0), size, [sung, later, x, y, size, strong, lit === Infinity ? 1 : 0], function () {
        nateayInk.font = "400 " + size + 'px "Nateay LED", "Nateay Mono", Menlo, monospace';
        nateayInk.direction = stands.rtl ? "rtl" : "ltr";
        nateayInk.textAlign = "left";
        nateayInk.globalAlpha = strong;
        if (sung) nateayInk.fillText(sung, x + (stands.rtl && later ? nateayInk.measureText(later).width : 0), y);
        nateayInk.globalAlpha = strong * (lit === Infinity ? 1 : NATEAY_LATER);
        if (later) nateayInk.fillText(later, x + (!stands.rtl && sung ? nateayInk.measureText(sung).width : 0), y);
      });
    });
  });
  /* The box around every row that's new, has changed or is gone. */
  var had = letters.rows, whole = !had || !nateayInk || nateayInk.canvas.width !== letters.wide || nateayInk.canvas.height !== letters.high, box = whole ? [0, 0, letters.wide, letters.high] : [Infinity, Infinity, 0, 0];
  function changed(some, others) {
    some.forEach(function (row) {
      if (others.some(function (other) { return other.look === row.look; })) return;
      box = [Math.min(box[0], Math.floor(row.left)), Math.min(box[1], Math.floor(row.top)), Math.max(box[2], Math.ceil(row.right)), Math.max(box[3], Math.ceil(row.bottom))];
    });
  }
  if (!whole) { changed(rows, had); changed(had, rows); }
  letters.rows = rows;
  if (!rows.length) { letters.light = null; letters.rows = null; return; }
  var x0 = Math.max(0, box[0]), y0 = Math.max(0, box[1]), wide = Math.min(letters.wide, box[2]) - x0, high = Math.min(letters.high, box[3]) - y0;
  if (!(wide > 0 && high > 0)) return;
  if (whole) nateayInk = nateayPad(nateayInk, letters.wide, letters.high);
  nateayInk.save();
  nateayInk.beginPath();
  nateayInk.rect(x0, y0, wide, high);
  nateayInk.clip();
  nateayInk.clearRect(x0, y0, wide, high);
  nateayInk.fillStyle = "#fff";
  rows.forEach(function (row) { if (row.left < x0 + wide && row.right > x0 && row.top < y0 + high && row.bottom > y0) row.paint(); });
  nateayInk.restore();
  sceneSpell(letters, nateayInk.getImageData(x0, y0, wide, high).data, whole ? null : { x: x0, y: y0, wide: wide, high: high });
}
/* The three dots of an instrumental part, as far as they're filled. */
function nateayInkDots(x, y, dot, strong, share) {
  for (var i = 0; i < 3; i++) for (var full = 0; full < 2; full++) {
    var part = full ? Math.min(1, Math.max(0, (share * 21 - i * 8) / 5)) : 1;
    nateayInk.globalAlpha = strong * (full ? 1 : NATEAY_LATER);
    nateayInk.save();
    nateayInk.beginPath();
    nateayInk.rect(x + i * 8 * dot, y, 5 * dot * part, 7 * dot);
    nateayInk.clip();
    nateayInk.beginPath();
    nateayInk.arc(x + (i * 8 + 2.5) * dot, y + 3.5 * dot, 2.5 * dot, 0, 7);
    nateayInk.fill();
    nateayInk.restore();
  }
}

/* Where the scene belongs, looked at after every change in the page: on Spotify's first screen, which it calls
   ._globalTranslateSubtitlesForBelowFoldCards, or in lyrics mode over the lyrics. It takes that name away while music plays and the
   mouse rests, so the screen is remembered until it leaves the page. In "video" mode Spotify's Canvas video stands over the lake
   instead of the cover, and in "photo" mode its picture of the artist takes the sky's place. Films (music videos and video podcasts,
   whose player is a .VideoPlayer__container) are never covered, nor lyrics that have no timings, nor any while somebody reads them. */
var nateayScreen = null, nateayGoing = null;
/* Coming from the lyrics while they glide, a bit of that scrolling stays behind, and everything would hang a few pixels too high. So
   the scene holds the top at first, until somebody scrolls. */
var NATEAY_ARRIVING_MS = 1500, NATEAY_LEAVE_MS = 400, NATEAY_APPEAR_MS = 500, nateayArrived = -NATEAY_ARRIVING_MS;
function nateayHoldTop() {
  if (performance.now() - nateayArrived > NATEAY_ARRIVING_MS) return;
  var view = nateayScreen && nateayScreen.closest("[data-overlayscrollbars-viewport]");
  if (view && view.scrollTop) view.scrollTop = 0;
}
document.addEventListener("scroll", nateayHoldTop, { passive: true, capture: true });
["wheel", "touchstart", "keydown"].forEach(function (kind) {
  document.addEventListener(kind, function () { nateayArrived = -NATEAY_ARRIVING_MS; }, { passive: true, capture: true });
});
function nateayFindIn(screen, what) {
  for (var part = screen.firstElementChild; part; part = part.nextElementSibling) {
    if (part.classList.contains("nateay-watch")) continue;
    var found = part.matches(what) ? part : part.querySelector(what);
    if (found) return found;
  }
  return null;
}
/* Is it time for the artist's picture? Once all of it is there: on a slow connection it would build up in strips, or leave the screen
   black for many seconds, and until then the scene stays. Only between two songs' artists there's a moment of black, as long as it's a
   short one. Spotify asks for the picture itself, this only waits for the same one. */
var NATEAY_PHOTO_WAIT_MS = 700;
function nateayPhotoTime(part, up) {
  var address = (/url\((["']?)(.*?)\1\)/.exec(part.style.getPropertyValue("--cinema-mode-bg-image")) || [])[2];
  if (!address) return true;
  if (part.nateayPhoto !== address) {
    part.nateayPhoto = address;
    part.nateayAsked = performance.now();
    var image = new Image(), there = function () { return image.complete && image.naturalWidth > 0; };
    image.onload = function () {
      if (part.nateayPhoto !== address) return;
      part.setAttribute("data-nateay-photo", "here");
      if (part.isConnected) nateayEnsureScene();
    };
    image.src = address;
    part.setAttribute("data-nateay-photo", there() ? "here" : "waits");
    if (!there()) setTimeout(function () { if (part.isConnected) nateayEnsureScene(); }, NATEAY_PHOTO_WAIT_MS + 20);
  }
  return part.getAttribute("data-nateay-photo") === "here" || (up && performance.now() - part.nateayAsked < NATEAY_PHOTO_WAIT_MS);
}
/* The big view around something in it: a layer of its own over the whole page. */
function nateayViewOf(inside) {
  var view = inside;
  while (view && view.parentElement && !view.parentElement.classList.contains("Root__top-container")) view = view.parentElement;
  return view && view.parentElement ? view : null;
}
/* The lyrics Spotify's first screen shows, if it does. While they load there's a column with no lines yet, and what's there stays. */
function nateayScreenLyrics() {
  var column = nateayScreen && nateayScreen.isConnected && nateayFindIn(nateayScreen, NATEAY_COLUMN);
  return column && column.querySelector(NATEAY_LINE) ? column : null;
}
/* An element that's taken out and put in somewhere else starts its animations over, which would be seen. It goes in front of what's
   there, so that a rule in the stylesheet can say what comes after it (~). */
function nateayMoveTo(parent, element) {
  if (parent.moveBefore && element.isConnected) parent.moveBefore(element, parent.firstChild); else parent.insertBefore(element, parent.firstChild);
}
/* Nobody sees the lyrics under the scene, so they aren't shown there. (The board may have become something else by the time the scene goes.) */
function nateayUnder(under) {
  document.querySelectorAll(under ? "[data-nateay-board]" : "[data-nateay-under]").forEach(function (board) { board.toggleAttribute("data-nateay-under", under); });
}
function nateayTakeOff() {
  clearTimeout(nateayGoing);
  nateayGoing = null;
  nateayUnder(false);
  nateayStage.removeAttribute("data-nateay-leaving");
  nateayStage.remove();
  nateayStage.nateayKept = true;
}
function nateayEnsureScene() {
  if (!nateayScreen || !nateayScreen.isConnected) nateayScreen = document.querySelector("._globalTranslateSubtitlesForBelowFoldCards");
  var screen = nateayScreen, film = screen && nateayFindIn(screen, ".VideoPlayer__container"), lyrics = film ? null : nateayScreenLyrics(), view = lyrics && nateayViewOf(lyrics);
  if (lyrics && !lyrics.hasAttribute("data-nateay-lyrics")) nateayEnsureLyrics();
  var sings = lyrics && view && lyrics.getAttribute("data-nateay-lyrics") === "synced" && !lyrics.hasAttribute("data-nateay-reading") && !view.classList.contains("Root__main-view");
  if (nateayStage && !nateayStage.isConnected && !nateayStage.nateayKept) { /* it went with its view */
    clearTimeout(nateayGoing);
    nateayStage = nateayGoing = null;
  }
  var there = nateayStage && nateayStage.isConnected, watch = null, kind = "", was = "", moved = false;
  if (!screen || film || (lyrics && !sings)) { /* nowhere */
    if (there && nateayOver() && lyrics) nateayFadeOff();
    else if (there && !nateayStage.hasAttribute("data-nateay-leaving")) nateayTakeOff();
  } else {
    if (!nateayStage) nateayStage = nateayMakeStage();
    if (!there) {
      var frame = nateayStage.querySelector(".nateay-cover");
      if (frame.nateayCover !== nateayCoverUrl()) { frame.textContent = ""; frame.nateayCover = undefined; }
      nateayStage.nateayTold = null;
      nateayStage.nateaySince = nateayStage.nateayKept ? performance.now() : -NATEAY_APPEAR_MS;
      nateayStage.nateayKept = false;
    }
    if (nateayGoing) { /* it was just about to go */
      clearTimeout(nateayGoing);
      nateayGoing = null;
      nateayStage.removeAttribute("data-nateay-leaving");
    }
    if (sings) {
      if (nateayStage.parentElement !== view) {
        nateayMoveTo(view, nateayStage);
        nateayArrived = -NATEAY_ARRIVING_MS; /* these scroll along with the singer, unseen */
        moved = true;
      }
      if (performance.now() - nateayStage.nateaySince >= NATEAY_APPEAR_MS) nateayUnder(true); /* over lyrics somebody was reading it fades in. In a view that's just opening there's nothing to see before it */
    } else {
      watch = screen.querySelector(":scope > .nateay-watch");
      if (!watch) {
        watch = document.createElement("div");
        watch.className = "nateay-watch";
        watch.setAttribute("aria-hidden", "true");
        screen.appendChild(watch);
        if (screen.closest("[data-nateay-board]")) screen.closest("[data-nateay-board]").removeAttribute("data-nateay-board");
        nateayUnder(false);
        nateayArrived = performance.now();
        nateayHoldTop();
      }
      was = watch.getAttribute("data-nateay-picture") || "";
      var films = [].slice.call(screen.querySelectorAll("video"));
      nateayFilmsOver(nateayStage, films);
      var awaits = nateayAwaitsFilm(nateayStage, nateayViewOf(screen)), its = films.some(function (one) { return one.nateayOver === undefined || one.nateayOver !== one.currentSrc; });
      var photo = nateayFindIn(screen, '[style*="--cinema-mode-bg-image"]');
      kind = awaits || its || (films.length && awaits === undefined) ? "video" : photo ? (nateayPhotoTime(photo, was === "photo") ? "photo" : "cover") : awaits === false || nateayFindIn(screen, "img, " + NATEAY_COLUMN) ? "cover" : was || "cover"; /* (lyrics that are still loading: a column with no lines) */
      if (kind !== was) watch.setAttribute("data-nateay-picture", kind);
      if (screen.getAttribute("data-nateay-scene") !== kind) screen.setAttribute("data-nateay-scene", kind); /* for the stylesheet: Spotify's own parts around the scene */
      if (nateayStage.parentElement !== watch) {
        nateayMoveTo(watch, nateayStage);
        moved = true;
      }
    }
    if (moved || kind !== was) {
      nateayKeepSky(nateayStage.querySelector(".nateay-sky"));
      nateayAnchor();
      nateayRedraw();
    }
    nateayHangCover(nateayStage);
    nateaySign();
    if (moved) nateayKeepTime(true);
  }
  document.querySelectorAll(".nateay-watch").forEach(function (old) {
    if (old === watch) return;
    old.parentElement.removeAttribute("data-nateay-scene");
    old.remove();
  });
}
function nateayFadeOff() {
  nateayStage.setAttribute("data-nateay-leaving", "");
  nateayUnder(false);
  nateayKeepTime(true);
  nateayGoing = setTimeout(nateayTakeOff, NATEAY_LEAVE_MS);
}

/* What the scene has to say at this moment. Music before the first words, or after the last ones, isn't a break: there it's the song's
   name, big. When the song changes, Spotify's lyrics may still be the last song's for a moment. */
var NATEAY_ENDING_MS = 9000;
function nateaySung() {
  var lyrics = nateayScreenLyrics(), sheet = nateaySheets.filter(function (one) { return one.column === lyrics; })[0], sung = sheet && sheet.sung;
  if (!sung) return null;
  var playing = nateayPlaying(), now = performance.now();
  if (playing[0] && sheet.song !== playing.join()) { /* another song's name: are these its lyrics, or still the last one's? */
    if (sheet.song && now - sheet.read > 2000) { sheet.over = sheet.texts; sheet.overAt = now; }
    sheet.song = playing.join();
  }
  if (sheet.over === sheet.texts && now - sheet.overAt < 4000) return null;
  function words(text) { return text.trim() && !lyricBreak(text); }
  if (sung.isBreak && !(sheet.texts.slice(0, sung.line).some(words) && sheet.texts.slice(sung.line).some(words))) return null;
  if (!sung.isBreak && sung.start !== null && !sheet.texts.slice(sung.line + 1).some(words) && nateayAt() - sung.start - sung.takes > NATEAY_ENDING_MS) return null;
  return sung;
}
function nateaySign() {
  if (nateayStage && nateayStage.isConnected && !nateayStage.hasAttribute("data-nateay-leaving")) nateayTell(nateayStage, nateayOver() ? nateaySung() : null);
}

/* LED titles stand close together, and their box crops what sticks out of the lines. Scripts that stack marks above and below
   their letters (Thai, Hindi, vowelled Arabic, Vietnamese) aren't in the LED font and need more room: those titles are marked,
   and the stylesheet opens their lines up. Accents the font has (one mark on a Latin, Greek or Cyrillic letter) don't count. */
function nateayMarkTall(title) {
  var letters = title.textContent.normalize("NFD"), tall = /[\u0300-\u036f]{2}|(?![\u0300-\u036f\ufe00-\ufe0f\u20d0-\u20ff])\p{M}/u.test(letters);
  if (tall !== title.hasAttribute("data-nateay-tall")) title.toggleAttribute("data-nateay-tall", tall);
}

/* The mini player is a window of its own with a page of its own, so nothing of the theme reaches it. When it opens it gets
   Spicetify's two stylesheets (the colours and this theme) and the size of its own screen pixel. */
function nateayDressMini(mini) {
  var page = mini && mini.document;
  if (!page || page.documentElement.classList.contains("nateay-mini")) return;
  page.documentElement.classList.add("nateay-mini");
  page.documentElement.style.setProperty("--nateay-px", 1 / (mini.devicePixelRatio || 1) + "px");
  document.querySelectorAll('link[href$="colors.css"], link[href$="user.css"]').forEach(function (sheet) {
    var copy = page.createElement("link");
    copy.rel = "stylesheet";
    copy.href = sheet.href;
    page.body.appendChild(copy);
  });
}
if (window.documentPictureInPicture) {
  window.documentPictureInPicture.addEventListener("enter", function (event) { nateayDressMini(event.window); });
  nateayDressMini(window.documentPictureInPicture.window);
}

/* Spotify's menus: an icon for every row that has an empty slot for one (menus.js knows which). Lists of names, and menus where
   nothing has an icon, have slots of no width and stay as they are. */
function nateayDressMenus() {
  document.querySelectorAll('[role="menu"] [role="menuitem"]').forEach(function (row) {
    var slot = row.firstElementChild, words = row.children[1];
    if (!slot || !words || (slot.firstElementChild && !slot.querySelector('img[src*="liked-songs"]'))) return;
    if (!row.hasAttribute("data-nateay-icon") && slot.getBoundingClientRect().width < 8) return;
    var icon = menuIcon(words.textContent.trim(), row.getAttribute("aria-keyshortcuts"), row.getAttribute("href"));
    if (row.getAttribute("data-nateay-icon") !== icon) row.setAttribute("data-nateay-icon", icon);
  });
}

/* The top bar's search box reads "$ search", like Tab's (the $ comes from the stylesheet). */
function nateaySearchPlaceholder() {
  var input = document.querySelector(".Root__globalNav form input");
  if (input && input.placeholder !== "search") input.placeholder = "search";
}

/* --- The lyrics: a sign that keeps time with the singer. Spotify knows when each line starts, but looks at the clock twice a second,
   so its own board runs up to half a second late, and only then scrolls. Here the song's own clock decides: a line comes up just before
   it's sung, the board glides along with it, and its words light up letter by letter, at the pace lyrics.js works out. They're coloured
   through the browser's highlights (like text somebody has selected), so nothing of Spotify's is changed. --- */

var NATEAY_COLUMN = '[style*="--lyrics-color-active"]', NATEAY_LINE = '[dir="auto"]:not([class*="encore-text"])';
var NATEAY_READING_MS = 4000, NATEAY_BREAK_STEPS = 21; /* the three dots of a break are 21 LEDs wide */
var NATEAY_GLIDE_MS = 420, NATEAY_TURN_MS = 500, NATEAY_COOL_MS = 1200, NATEAY_COOL_STEPS = 16, NATEAY_COMPANY_MS = 120;
var nateaySweeps = true;    /* words light up as they're sung: the --nateay-words dial, off with reduced motion */
var nateayStill = false;    /* the Mac asks for less motion */
var nateayLead = 0;         /* all of it this much earlier (ms): the --nateay-lead dial */
var nateayDelay = 0;        /* how much later than Spotify's clock says the sound is heard (ms) */
var NATEAY_SCREEN_MS = 30;  /* and how long it takes until something is seen */
var nateaySheets = [];      /* every place that shows lyrics: its lines, when they come up, which one is up now, and how it's sung */
var nateayTimer = null, nateayBar = null, nateaySong = { shown: 0, glide: 0, at: 0 }, nateayLamps = {};
if (window.Highlight && CSS.highlights) ["nateay-ember", "nateay-backing", "nateay-unsung", "nateay-lit", "nateay-warm", "nateay-warmer"].forEach(function (name, order) {
  nateayLamps[name] = new Highlight();
  nateayLamps[name].priority = order; /* the last one wins where they overlap */
  CSS.highlights.set(name, nateayLamps[name]);
});
function nateayMark(name, node, from, to) {
  if (nateayLamps[name] && from < to) nateayLamps[name].add(new StaticRange({ startContainer: node, startOffset: from, endContainer: node, endOffset: to }));
}

/* Where the song is: from the bar under the player's buttons (see lyricNow), watched all the time, as it's told once a second. */
var nateayBarWatcher = new MutationObserver(nateayReadBar);
function nateayReadBar() {
  var range = nateayBar.parentElement && nateayBar.parentElement.querySelector("input[type=range]"), now = lyricNow(nateaySong.shown, nateaySong.glide, performance.now() - nateaySong.at);
  var shown = (parseFloat(nateayBar.style.getPropertyValue("--progress-bar-transform")) || 0) / 100 * (range ? Number(range.max) : 0);
  var rested = performance.now() - nateaySong.at > 1500, hears = nateayPlaying().join();
  nateaySong = { shown: shown, glide: lyricGlide(shown, parseFloat(nateayBar.style.getPropertyValue("--progress-bar-duration")) || 0, now), at: performance.now() };
  if (nateaySheets.length) {
    if (rested || hears !== nateayHears) { nateayHears = hears; nateayListen(); }
    nateayKeepTime();
    nateaySign();
  }
}
function nateayFindBar() {
  var bar = document.querySelector('[data-testid="playback-progressbar"] [data-testid="progress-bar"]');
  if (bar === nateayBar) return;
  nateayBarWatcher.disconnect();
  nateayBar = bar;
  if (!bar) return;
  nateayBarWatcher.observe(bar, { attributes: true, attributeFilter: ["style"] });
  nateayReadBar();
}
/* What's heard at this moment. As a song pauses, Spotify finds it a fraction of a second behind where it seemed to be, and headphones that
   come in the middle of a line play it later than the speakers did. Nothing goes back for that: the clock waits. */
var nateayHeld = 0;
function nateayAt() {
  var at = lyricNow(nateaySong.shown, nateaySong.glide, performance.now() - nateaySong.at) - nateayDelay;
  if (at < nateayHeld && nateayHeld - at < 700) at = nateayHeld;
  nateayHeld = at;
  return at + NATEAY_SCREEN_MS + nateayLead;
}
/* The sound comes later than Spotify's clock says: hardly at all out of the Mac's speakers, but a sixth of a second out of Bluetooth
   headphones. macOS knows how much, and the browser passes it on once it has opened a way out for sound, for a silent moment. That's done
   while music plays: as it starts, with every song, and when headphones come or go. */
var NATEAY_LISTEN_MS = 5000, nateayListened = -NATEAY_LISTEN_MS, nateayListening = false, nateayHears = "";
function nateayListen() {
  if (nateayListening || !window.AudioContext || performance.now() - nateayListened < NATEAY_LISTEN_MS || performance.now() - nateaySong.at > 1500) return;
  var ear = new AudioContext(), tries = 0;
  nateayListening = true;
  nateayListened = performance.now();
  ear.resume().catch(function () {});
  (function look() {
    var late = Math.round(1000 * ear.outputLatency) || 0;
    if (!late && ++tries < 20) return setTimeout(look, 100);
    ear.close().catch(function () {});
    nateayListening = false;
    if (!late || Math.abs(late - nateayDelay) < 10) return;
    nateayDelay = Math.min(1000, late);
    nateayKeepTime(true);
  })();
}
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener("devicechange", function () { nateayListened = -NATEAY_LISTEN_MS; setTimeout(nateayListen, 1500); });

function nateayWords(line) { return document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode(); }

/* When each of a column's lines starts (ms), or null. Spotify's page is made with React, whose notes say so: they hang on the elements.
   React keeps every part twice, though, the one in use and the one from before, and an element can hang on either. After a change to a
   song whose lyrics Spotify already has, many lines still hang on the last song's, and a line far ahead of the singer came up. Only the
   way down from the page's root leads to what's in use. Without one, a line's own notes have to do. */
function nateayNotes(element) {
  var key = Object.keys(element).filter(function (name) { return name.indexOf("__reactFiber$") === 0; })[0];
  return key ? element[key] : null;
}
function nateayStartOf(part, start) { return part.memoizedProps && typeof part.memoizedProps.start === "number" ? part.memoizedProps.start : start; }
function nateayStarts(column, lines) {
  var way = [], found = new Map(), wanted = new Set(lines), here;
  for (var part = nateayNotes(column); part; part = part.return) way.push(part);
  here = way.length && way[way.length - 1].stateNode && way[way.length - 1].stateNode.current;
  for (var i = way.length - 2; here && i >= 0; i--) {
    here = here.child;
    while (here && here !== way[i] && here.alternate !== way[i]) here = here.sibling;
  }
  (function look(part, start) {
    for (; part; part = part.sibling) {
      if (wanted.has(part.stateNode)) found.set(part.stateNode, nateayStartOf(part, start));
      else look(part.child, nateayStartOf(part, start));
    }
  })(here && here.child, null);
  return lines.map(function (line) {
    if (found.has(line)) return found.get(line);
    for (var part = nateayNotes(line), up = 0, start = null; part && up < 5 && start === null; part = part.return, up++) start = nateayStartOf(part, null);
    return start;
  });
}

/* Reads a board afresh: whenever Spotify changes something in it, and it makes a line anew each time its own mark gets there. Lyrics
   without timings have lines with no start: nothing will ever light up there, so the column is marked "static" and the stylesheet
   shows every line lit; the others are "synced". Should Spotify stop saying when lines start, its own mark is followed instead (the
   one line that can't be pressed, in a column where the others can), and lines light up whole. */
function nateayFollow(column) {
  var lines = [].slice.call(column.querySelectorAll(NATEAY_LINE)), now = -1;
  if (!lines.length) return;
  var sheet = nateaySheets.filter(function (one) { return one.column === column; })[0];
  if (!sheet) nateaySheets.push(sheet = { column: column, card: column.hasAttribute("data-testid"), now: -1, turned: null, sung: null });
  var texts = lines.map(function (line) { var words = nateayWords(line); return words ? words.data : ""; });
  if (!sheet.texts || texts.join("\n") !== sheet.texts.join("\n")) { sheet.texts = texts; sheet.read = performance.now(); sheet.song = undefined; } /* the same words stay the same list: see nateaySung */
  sheet.lines = lines;
  sheet.times = nateayStarts(column, lines);
  sheet.starts = sheet.times.map(function (start, i) { return sheet.texts[i].trim() ? start : null; }); /* an empty line never comes up. It says that the singer is done */
  sheet.pace = lyricPace(sheet.times.map(function (start, i) { return [start, sheet.texts[i]]; }).filter(function (line) { return line[0] !== null; }));
  sheet.ups = sheet.starts.some(function (start) { return start !== null; }) ? lyricUps(sheet.starts) : null;
  if (sheet.ups) now = lyricAt(sheet.ups, nateayAt());
  else {
    var pressable = lines.map(function (line) { return getComputedStyle(line).cursor === "pointer"; });
    if (pressable.indexOf(true) >= 0) now = pressable.indexOf(false);
  }
  var kind = sheet.ups || (pressable && pressable.indexOf(true) >= 0) ? "synced" : "static", view = column.closest("[data-overlayscrollbars-viewport]");
  if (column.getAttribute("data-nateay-lyrics") !== kind) column.setAttribute("data-nateay-lyrics", kind);
  if (view && !sheet.card && view.getAttribute("data-nateay-board") !== kind) view.setAttribute("data-nateay-board", kind);
  lines.forEach(function (line, i) { line.toggleAttribute("data-nateay-break", lyricBreak(sheet.texts[i])); });
  if (now !== sheet.now) nateayPutUp(sheet, now);
  else {
    nateayMarkLine(sheet);
    nateayCool(sheet);
    nateaySing(sheet);
  }
  nateayDrawBacking();
  nateayKeepTime(true);
}

/* The next line, or any other: it's marked, its letters start, and it's brought to the middle. */
function nateayPutUp(sheet, now) {
  var was = sheet.now;
  sheet.turned = null;
  nateayCool(sheet);
  sheet.now = now;
  if (was >= 0 && now === was + 1 && !nateayStill) sheet.turned = performance.now();
  nateayMarkLine(sheet);
  nateayCool(sheet);
  nateaySing(sheet);
  nateayBring(sheet, was < 0 || Math.abs(now - was) > 4);
}
/* Every line is told how far it is from the singer (-4 to 5), for the stylesheet: rules that look for the sung line among its
   neighbours, with :has(), made the browser go through half of Spotify's page at every line. */
function nateayMarkLine(sheet) {
  sheet.lines.forEach(function (line, i) {
    var away = sheet.now < 0 ? null : String(Math.max(-4, Math.min(5, i - sheet.now)));
    if (line.getAttribute("data-nateay-away") !== away) { if (away === null) line.removeAttribute("data-nateay-away"); else line.setAttribute("data-nateay-away", away); }
    line.toggleAttribute("data-nateay-now", i === sheet.now);
  });
}
/* As the next line comes up the light moves on with it: the one just sung cools down (--nateay-warm, from 1 to 0), and the lines around
   the singer grow a bit brighter or dimmer (--nateay-turn, from 0 to 1). That goes in a few steps by the clock, small enough that nobody
   can tell: the browser draws an animation 120 times a second, and with one at every line the side panel took a third of a processor
   core, all through the song. Called after every change on the board, as Spotify makes a line anew in the middle of it. Returns when the
   next step is due (in ms). */
function nateayCool(sheet) {
  var since = sheet.turned === null ? Infinity : performance.now() - sheet.turned, left = Math.max(0, 1 - since / NATEAY_COOL_MS), step = Math.ceil(left * left * NATEAY_COOL_STEPS);
  if (sheet.turned === null || sheet.cold || (!sheet.card && nateayOver())) { /* done, or under the scene, where nobody sees it */
    if (sheet.warm && sheet.turned !== null) getComputedStyle(sheet.warm[0]).opacity; /* the browser has to have seen the last step, or it would glide there */
    if (sheet.warm) sheet.warm.forEach(function (line) { ["--nateay-warm", "--nateay-turn", "transition"].forEach(function (what) { line.style.removeProperty(what); }); });
    sheet.warm = sheet.turned = null;
    sheet.cold = false;
    return Infinity;
  }
  var turn = 1 - Math.pow(Math.max(0, 1 - since / NATEAY_TURN_MS), 2);
  sheet.warm = sheet.lines.slice(Math.max(0, sheet.now - 3), sheet.now + 5);
  sheet.warm.forEach(function (line, i) {
    var last = line === sheet.lines[sheet.now - 1], what = last ? "--nateay-warm" : "--nateay-turn", much = String(last ? step / NATEAY_COOL_STEPS : +turn.toFixed(3));
    if (line === sheet.lines[sheet.now] || line.style.getPropertyValue(what) === much) return;
    line.style.transition = "none"; /* the stylesheet's own is for the mouse, and for after reading */
    line.style.setProperty(what, much);
  });
  sheet.cold = !step; /* what's left is to clear up */
  return step ? Math.max(1, (1 - Math.sqrt((step - 1) / NATEAY_COOL_STEPS)) * NATEAY_COOL_MS - since) : 40;
}
/* How the line that's up is sung: `takes` ms from its start, or for an instrumental part until the next line comes up. */
function nateaySing(sheet) {
  var i = sheet.now, words = i >= 0 ? nateayWords(sheet.lines[i]) : null, was = sheet.sung, text = words ? words.data : "", next = i + 1;
  if (!words) { sheet.sung = null; return; }
  while (sheet.ups && next < sheet.ups.length && sheet.ups[next] === null) next++;
  var start = sheet.ups ? sheet.starts[i] : null, more = next < sheet.lines.length, isBreak = lyricBreak(text);
  var end = start === null ? undefined : sheet.times.slice(i + 1).filter(function (time) { return time !== null; })[0], gap = end > start ? end - start : Infinity;
  sheet.sung = {
    line: i, words: words, text: text, after: more && !lyricBreak(sheet.texts[next]) ? sheet.texts[next] : "", start: start, isBreak: isBreak,
    takes: isBreak ? (more && start !== null ? sheet.ups[next] - start : Infinity) : lyricSung(lyricBeats(text), gap, sheet.pace),
    lit: was && was.line === i && was.text === text ? was.lit : -1
  };
}

/* Keeps every board in time, and looks again when the next letter or the next line is due. When the song stops, so does this: a paused
   bar isn't told anything any more. Only a line that's cooling down does so to the end. */
function nateayKeepTime(changed) {
  clearTimeout(nateayTimer);
  var at = nateayAt(), due = 1000, cools = Infinity;
  /* Spotify may have made its lines anew this very moment, and its board hasn't been read since. */
  var old = nateaySheets.filter(function (sheet) { var now = sheet.ups ? lyricAt(sheet.ups, at) : -1; return now >= 0 && sheet.column.isConnected && !sheet.lines[now].isConnected; });
  if (old.length) return old.forEach(function (sheet) { nateayFollow(sheet.column); });
  nateaySheets.forEach(function (sheet) {
    if (sheet.ups) {
      var now = lyricAt(sheet.ups, at), next = sheet.ups.filter(function (up) { return up !== null && up > at; })[0];
      if (now !== sheet.now) { nateayPutUp(sheet, now); changed = true; }
      if (next !== undefined) due = Math.min(due, next - at);
    }
  });
  if (changed === true) nateaySign();
  due = Math.min(due, nateayLight(at, changed === true));
  nateaySheets.forEach(function (sheet) { cools = Math.min(cools, nateayCool(sheet)); });
  if (document.hidden || performance.now() - nateaySong.at >= 1500) due = Infinity;
  /* Cooling can wait a little for the next letter: a picture of Spotify's page takes its time, however little has changed in it. While the
     board glides there are pictures anyway. */
  if (due - cools > (nateaySheets.some(function (sheet) { return sheet.glide; }) ? 0 : NATEAY_COMPANY_MS)) due = cools;
  if (due < Infinity) nateayTimer = setTimeout(nateayKeepTime, Math.max(4, Math.ceil(due)));
}

/* Lights what has been sung by now. The next two letters are already warming up, and the line before goes on glowing while it cools down.
   Returns when the next letter is due (in ms). */
function nateayLight(at, changed) {
  var due = Infinity, held = nateayOver() && nateayStage.nateayStopped; /* the last words are still up, though the lyrics have gone on: they keep their light */
  nateaySheets.forEach(function (sheet) {
    var sung = sheet.sung, lit;
    if (!sung) return;
    var share = sung.start === null ? 1 : (at - sung.start) / sung.takes, next = Infinity;
    if (sung.isBreak) {
      lit = Math.max(0, Math.min(NATEAY_BREAK_STEPS, Math.round(share * NATEAY_BREAK_STEPS)));
      if (lit !== sung.lit || changed) nateayShowing(sheet).forEach(function (words) { words.parentElement.parentElement.style.setProperty("--nateay-break", lit / NATEAY_BREAK_STEPS); });
      if (lit < NATEAY_BREAK_STEPS) next = (lit + 0.5) / NATEAY_BREAK_STEPS;
    } else {
      lit = nateaySweeps ? lyricLit(sung.text, share) : sung.text.length;
      if (lit !== sung.lit) changed = true;
      if (lit < sung.text.length) next = lyricNext(sung.text, share);
    }
    if (next < Infinity && sung.start !== null) due = Math.min(due, sung.start + next * sung.takes - at);
    sung.lit = lit;
    if (sheet.card || !nateayOver() || held) return;
    var sky = nateayStage.querySelector(".nateay-sky"), share2 = sung.isBreak ? lit / NATEAY_BREAK_STEPS : 1, lit2 = sung.isBreak ? 0 : lit;
    if (nateayStage.nateayLit === lit2 && nateayStage.nateayShare === share2) return;
    nateayStage.nateayLit = lit2;
    nateayStage.nateayShare = share2;
    sky.nateayUnspelled = true;
    nateayRepaint(sky);
  });
  if (!changed || held || !nateayLamps["nateay-lit"]) return due;
  ["nateay-ember", "nateay-lit", "nateay-unsung", "nateay-warm", "nateay-warmer"].forEach(function (name) { nateayLamps[name].clear(); });
  nateaySheets.forEach(function (sheet) {
    var sung = sheet.sung, last = sheet.turned !== null && (sheet.card || !nateayOver()) && nateayWords(sheet.lines[sheet.now - 1]);
    if (last && !lyricBreak(last.data)) nateayMark("nateay-ember", last, 0, last.length);
    if (!sung || sung.isBreak) return;
    var end = sung.text.length, one = sung.lit > 0 ? lyricStep(sung.text, sung.lit) : 0, two = one ? lyricStep(sung.text, one) : 0;
    nateayShowing(sheet).forEach(function (words) {
      nateayMark("nateay-lit", words, 0, sung.lit);
      nateayMark("nateay-unsung", words, sung.lit, end);
      nateayMark("nateay-warmer", words, sung.lit, one);
      nateayMark("nateay-warm", words, one, two);
    });
  });
  return due;
}

function nateayDrawBacking() {
  if (!nateayLamps["nateay-backing"]) return;
  nateayLamps["nateay-backing"].clear();
  document.querySelectorAll(NATEAY_COLUMN + " " + NATEAY_LINE + ", .nateay-verse .nateay-line").forEach(function (line) {
    var words = nateayWords(line);
    if (words) lyricBacking(words.data).forEach(function (part) { nateayMark("nateay-backing", words, part[0], part[1]); });
  });
}

/* Brings the line that's up to the middle of its board, gently. On the big board only if it's about there already: whoever has
   scrolled away wants to read. That's Spotify's own rule, and it does the same itself when its mark gets there; by then the line is
   in its place and nothing moves. A far jump in the song is a jump on the board, and under the scene nobody sees it anyway. */
function nateayBring(sheet, far, anyway) {
  var line = sheet.lines[sheet.now], view = nateayScroller(sheet);
  if (!line || !view || sheet.column.hasAttribute("data-nateay-reading")) return;
  var v = view.getBoundingClientRect(), l = line.getBoundingClientRect(), place = (l.top - v.top) / v.height;
  if (!far && !anyway && !sheet.card && !nateayOver() && !sheet.glide && (place < 0.2 || place > 0.8)) return;
  var from = view.scrollTop, way = l.top + l.height / 2 - v.top - v.height / 2, began = performance.now(), glide = {};
  sheet.glide = null;
  if (far || nateayStill || (nateayOver() && !sheet.card)) { view.scrollTop = from + way; return; }
  sheet.glide = glide;
  function step() {
    if (sheet.glide !== glide) return;
    var part = Math.min(1, (performance.now() - began) / NATEAY_GLIDE_MS);
    view.scrollTop = from + way * (0.5 - 0.5 * Math.cos(Math.PI * part));
    if (part < 1) setTimeout(requestAnimationFrame, 10, step); else sheet.glide = null; /* 60 pictures a second, also on a screen that could show 120: each is a lot of work for so small a movement */
  }
  requestAnimationFrame(step);
  setTimeout(step, NATEAY_GLIDE_MS + 60); /* a window nobody sees draws no frames */
}
/* The box a board's lines scroll in. In the side panel's card that's one nobody can scroll by hand: its overflow is hidden. */
function nateayScroller(sheet) {
  if (!sheet.card) return sheet.column.closest("[data-overlayscrollbars-viewport]");
  for (var box = sheet.lines[0].parentElement; box && box !== sheet.column; box = box.parentElement) {
    if (box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY !== "visible") return box;
  }
  return null;
}

/* Follows every place that shows lyrics from the moment it turns up, and forgets the ones that are gone. */
var nateayLineWatcher = new MutationObserver(function (changes) {
  var columns = new Set();
  changes.forEach(function (change) { columns.add((change.target.closest ? change.target : change.target.parentElement || document.body).closest(NATEAY_COLUMN)); });
  columns.forEach(function (column) { if (column && column.isConnected) nateayFollow(column); });
});
function nateayEnsureLyrics() {
  nateayFindBar();
  var had = nateaySheets.length;
  document.querySelectorAll("[data-nateay-board]").forEach(function (view) { if (!view.querySelector(NATEAY_COLUMN)) view.removeAttribute("data-nateay-board"); });
  nateaySheets = nateaySheets.filter(function (sheet) { return sheet.column.isConnected && sheet.lines[0].isConnected; });
  document.querySelectorAll(NATEAY_COLUMN).forEach(function (column) {
    if (!column.nateayWatched) {
      column.nateayWatched = true;
      nateayLineWatcher.observe(column, { childList: true, characterData: true, subtree: true });
    } else if (column.getAttribute("data-nateay-lyrics") === "synced") return; /* its own watcher keeps up with it */
    nateayFollow(column);
  });
  if (had && nateaySheets.length < had) { nateayDrawBacking(); nateayKeepTime(true); }
}

/* The view that shows the big board. */
function nateayLyricsView() {
  var column = document.querySelector("[data-nateay-board] " + NATEAY_COLUMN);
  return column && nateayViewOf(column);
}

/* In that view the cover stands beside the words, with the song under it (the stylesheet shows it where there's room). */
function nateayEnsureBeside() {
  var view = nateayLyricsView(), small = view && nateayCoverUrl(), beside = small && view.querySelector(":scope > .nateay-beside");
  document.querySelectorAll(".nateay-beside").forEach(function (old) { if (old !== beside) old.remove(); });
  if (!small) return;
  if (!beside) {
    beside = document.createElement("div");
    beside.className = "nateay-beside";
    beside.setAttribute("aria-hidden", "true");
    beside.innerHTML = '<div class="nateay-beside-song"><div class="nateay-beside-cover"></div><div class="nateay-beside-title"></div><div class="nateay-beside-artist"></div></div>';
    view.appendChild(beside);
  }
  var playing = nateayPlaying(), frame = beside.querySelector(".nateay-beside-cover");
  nateayHang(frame, small);
  nateayGlow(frame);
  if (performance.now() < frame.nateayUntil) return setTimeout(nateaySchedule, NATEAY_WAIT_MS);
  nateayWrite(beside.querySelector(".nateay-beside-title"), playing[0]);
  nateayWrite(beside.querySelector(".nateay-beside-artist"), playing[1]);
  nateayAnchor();
}

/* The words of the line that's up, where they can be seen: on the board, or in the scene if that's over it. */
function nateayShowing(sheet) {
  var line = !sheet.card && nateayOver() && nateayStage.querySelector(".nateay-line"), copy = line && nateayWords(line);
  return line ? (copy && copy.data === sheet.sung.text ? [copy] : []) : [sheet.sung.words];
}

/* When somebody last touched the mouse. After a while without it the pointer isn't in the picture any more. */
var NATEAY_REST_MS = 4000, nateayTouched = performance.now(), nateayPointer = "", nateayRested = null;
["mousemove", "mousedown", "wheel", "touchstart"].forEach(function (kind) {
  window.addEventListener(kind, function (event) {
    if (kind === "mousemove") { /* the page moving under a resting mouse makes these too */
      var at = event.screenX + "," + event.screenY;
      if (at === nateayPointer) return;
      nateayPointer = at;
    }
    nateayTouched = performance.now();
    if (nateayRested) nateayRested.removeAttribute("data-nateay-rest");
    nateayRested = null;
  }, { passive: true, capture: true });
});
function nateayRest() {
  if (nateayRested || !nateayStage || !nateayStage.isConnected || performance.now() - nateayTouched < NATEAY_REST_MS) return;
  nateayRested = nateayViewOf(nateayStage);
  if (nateayRested) nateayRested.setAttribute("data-nateay-rest", "");
}

/* At every start the side panel's lyrics are a still preview until somebody presses "Show more", so the theme presses it. The
   first time you press that button yourself, it's yours until the next start. The live card has two more buttons, on top; the
   one that offers an upgrade has no label and is left alone. */
var nateayPresses = 0, nateayPressing = false;
function nateayOpenCard() {
  if (nateayPresses > 5) return;
  var button = document.querySelector('[data-testid="lyrics-npv-section"] > div:last-child > button[label]');
  if (!button || button.closest('[data-testid="lyrics-npv-section"]').querySelectorAll("button").length > 1) return;
  nateayPresses++;
  nateayPressing = true;
  button.click();
  nateayPressing = false;
}
document.addEventListener("click", function (event) {
  if (!nateayPressing && event.target.closest && event.target.closest('[data-testid="lyrics-npv-section"] button[label]')) nateayPresses = Infinity;
}, true);

/* Scrolling through the words lights them all, to read; in the big view it takes the scene off them first. The board follows the singer
   again, and the scene comes back, once the line being sung is in sight and the mouse has been left alone for a few seconds. Whoever has
   scrolled away and does nothing at all has read enough after half a minute. */
var NATEAY_AWAY_MS = 30000, nateayPushed = 0, nateayPushedAt = 0;
function nateayStopReading(column) {
  var line = column.querySelector("[data-nateay-now]"), view = column.closest("[data-overlayscrollbars-viewport]"), rest = performance.now() - nateayTouched;
  var l = line && line.getBoundingClientRect(), v = view && view.getBoundingClientRect(), away = l && v && (l.bottom < v.top || l.top > v.bottom);
  if (column.isConnected && rest < (away ? NATEAY_AWAY_MS : NATEAY_READING_MS)) column.nateayReading = setTimeout(nateayStopReading, 500, column);
  else {
    column.removeAttribute("data-nateay-reading");
    nateayBoards(column, "synced");
    nateaySheets.forEach(function (sheet) { if (sheet.column === column) nateayBring(sheet, false, true); });
    nateayEnsureScene();
  }
}
function nateayBoards(column, state) {
  var view = column.closest("[data-nateay-board]");
  if (view) view.setAttribute("data-nateay-board", state);
}
document.addEventListener("wheel", function (event) {
  var column = event.target.closest && event.target.closest(NATEAY_COLUMN + ":not([data-testid])"), now = performance.now();
  if (nateayOver() && nateayStage.parentElement.contains(event.target)) {
    nateayPushed = (now - nateayPushedAt < 300 ? nateayPushed : 0) + Math.abs(event.deltaY);
    nateayPushedAt = now;
    if (nateayPushed < 12) return; /* a finger that only rests on the trackpad */
    column = nateayScreenLyrics();
  }
  if (!column) return;
  column.setAttribute("data-nateay-reading", "");
  nateayBoards(column, "reading");
  nateaySheets.forEach(function (sheet) { if (sheet.column === column) sheet.glide = null; });
  clearTimeout(column.nateayReading);
  column.nateayReading = setTimeout(nateayStopReading, NATEAY_READING_MS, column);
  nateayEnsureScene();
}, { passive: true, capture: true });

/* Colours written straight into Spotify's own stylesheets (a purple box on concert pages, blue focus rings, an icon that turns
   green under the mouse) become greys of the same lightness, whatever Spotify calls those parts in its next version: the
   stylesheet's own rules only know the parts that have a lasting name. What was green is white, like everywhere else in the
   theme, and so are focus rings. Each file is gone through once, when it turns up: about 30 ms for all of Spotify's together.
   Files only: what somebody adds through the Marketplace sits in the page itself and keeps its colours. */
var NATEAY_SHORT = ["background", "border", "outline"]; /* with a variable in them, only the short form tells its colours */
var nateayRead = new WeakSet();

function nateayGrey(colour, paint) {
  var hex = colour.charAt(0) === "#" ? colour.slice(1) : "", n;
  if (hex) {
    if (hex.length < 5) hex = hex.replace(/./g, "$&$&");
    n = [0, 2, 4, 6].map(function (i) { return parseInt(hex.substr(i, 2) || "ff", 16); });
    n[3] /= 255;
  } else {
    n = (colour.match(/[\d.]+/g) || []).map(Number);
    if (n.length < 3) return colour;
    if (n.length < 4) n[3] = 1;
  }
  var most = Math.max(n[0], n[1], n[2]), least = Math.min(n[0], n[1], n[2]);
  if (most - least < 12) return colour;
  var grey = Math.round(0.3 * n[0] + 0.59 * n[1] + 0.11 * n[2]);
  if (/^outline/.test(paint) || (n[1] === most && most > 150 && n[0] < most * 0.4)) grey = 244;
  else if (paint === "color" && grey > 90) grey = Math.max(grey, 196);
  return "rgba(" + [grey, grey, grey, +n[3].toFixed(3)].join(", ") + ")";
}

function nateayGreyRules(rules) {
  for (var i = 0; i < rules.length; i++) {
    var rule = rules[i], style = rule.style, paints = style ? NATEAY_SHORT.concat([].slice.call(style)) : [];
    for (var p = 0; p < paints.length; p++) {
      var paint = paints[p], value = style.getPropertyValue(paint);
      if (!value || value.indexOf("url(") >= 0 || (value.indexOf("#") < 0 && value.indexOf("rgb") < 0)) continue;
      var plain = value.replace(/#[0-9a-f]{3,8}\b|rgba?\([\d.,%\s\/]+\)/gi, function (colour) { return nateayGrey(colour, paint); });
      if (plain !== value) style.setProperty(paint, plain, style.getPropertyPriority(paint));
    }
    if (rule.cssRules && rule.cssRules.length) nateayGreyRules(rule.cssRules);
  }
}

function nateayGreySheets() {
  var mini = window.documentPictureInPicture && window.documentPictureInPicture.window; /* the mini player has files of its own */
  [document, mini && mini.document].forEach(function (page) {
    for (var i = 0; page && i < page.styleSheets.length; i++) {
      var sheet = page.styleSheets[i];
      if (nateayRead.has(sheet)) continue;
      nateayRead.add(sheet);
      if (!sheet.href || /\/(user|colors)\.css/.test(sheet.href)) continue;
      var rules = null;
      try { rules = sheet.cssRules; } catch (e) {
        if (e.name !== "SecurityError") nateayRead.delete(sheet); /* not ready yet: next time. (Files from elsewhere can't be read at all.) */
      }
      try { if (rules) nateayGreyRules(rules); } catch (e) { /* something in it no browser had before: the rest keeps its colours */ }
    }
  });
}

/* Now and then Home says "Something went wrong" right after Spotify starts: Spicetify's loader has tripped one of Home's
   parts, and only a reload brings it back, which is all the button on that page does. So the page reloads by itself, once:
   never when it was itself loaded by a reload (the browser remembers that; a note in storage wouldn't do, Marketplace wipes
   it), and only in its first half minute, so nothing happens behind anyone's back later. Spotify's page for this is an icon,
   a title, a line and a button, alone in the main view. */
var NATEAY_REPAIR_MS = 30000;
function nateayRepair() {
  var opened = performance.getEntriesByType("navigation")[0];
  if (!opened || opened.type === "reload" || performance.now() > NATEAY_REPAIR_MS) return;
  if (document.querySelector('.Root__main-view main > div:only-child > svg[style*="46px"]:first-child + h1 + p + button:last-child')) location.reload();
}

function nateayTick() {
  nateayTicked = performance.now();
  nateayRepair();
  nateayGreySheets();
  nateayUpdateCover();
  nateayEnsureHomeSky();
  nateayEnsureHeaderSkies();
  nateayEnsureLyrics();
  nateayEnsureScene();
  nateayOpenCard();
  nateayEnsureBeside();
  document.querySelectorAll(".main-entityHeader-title, .main-entityHeader-topbarTitle, .nateay-beside-title").forEach(nateayMarkTall);
  nateaySearchPlaceholder();
  nateayDressMenus();
}

/* At once after a quiet spell, so a new page has its sky before it's ever drawn; after that at most every 60 ms. */
function nateaySchedule() {
  if (nateayQueued) return;
  var rest = 60 - (performance.now() - nateayTicked);
  if (rest <= 0) return nateayTick();
  nateayQueued = true;
  setTimeout(function () { nateayQueued = false; nateayTick(); }, rest);
}

window.nateayRedraw = nateayRedraw;
window.addEventListener("resize", nateayMeasure);
nateayRedraw();
nateayTick();
/* When the big view changes its picture, Spotify's own would flash up before the next look round, so it's seen to at once. */
new MutationObserver(function () {
  if (nateayScreen || document.querySelector("._globalTranslateSubtitlesForBelowFoldCards")) nateayEnsureScene();
  nateaySchedule();
}).observe(document.body, {
  childList: true, subtree: true, attributes: true, attributeFilter: ["src"]
});
setInterval(function () { nateayUpdateCover(); nateayGreySheets(); }, 2000);
setInterval(nateayCatchUp, 1000);
setInterval(nateayMove, NATEAY_FRAME_MS);
setInterval(function () { nateayEnsureScene(); nateayExpect(); nateayRest(); }, 500);
/* A video that has something to show comes up at once, also when nothing is painted meanwhile. */
["loadeddata", "playing"].forEach(function (kind) {
  document.addEventListener(kind, function () {
    var sky = nateayStage && nateayStage.isConnected && nateayStage.querySelector(".nateay-sky");
    if (sky && nateayFilm(sky)) { sky.nateayStale = true; nateayRepaint(sky); }
  }, true);
});
/* Letters can only be measured, and painted for the lake, once their font is there. */
if (document.fonts) document.fonts.addEventListener("loadingdone", function () { if (nateayStage && nateayStage.isConnected) nateaySettle(nateayStage); });
