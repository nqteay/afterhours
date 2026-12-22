/* The theme's page script: the song glow around the cover, and Home's live sky. Plain DOM only: it never uses
   Spicetify's own JavaScript, so it runs even when Spicetify's loader stalls on Spotify 1.3.13. Spicetify loads it as a
   plain deferred <script>, after Spotify's own. */

var NATEAY_CELL = 3;            /* px per sky pixel */
var NATEAY_REDRAW_MS = 300000;  /* the sun and moon move every 5 minutes */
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

/* --- The sky: Home's banner (and later the night watch screen). --- */

function nateayMakeSky(extraClass) {
  var sky = document.createElement("div");
  sky.className = "nateay-sky" + (extraClass ? " " + extraClass : "");
  sky.innerHTML = '<canvas aria-hidden="true"></canvas><div class="nateay-sky-greeting"></div>';
  nateaySkies.push(sky);
  if (window.ResizeObserver) nateayResizer.observe(sky);
  if (nateayWatcher) nateayWatcher.observe(sky);
  return sky;
}

/* One picture of the sky as it is right now (or at rest, if it isn't moving). */
function nateayPaint(sky) {
  var scene = sky.nateayScene, grid = sceneFrame(scene, nateayMoves ? performance.now() / 1000 : 0);
  for (var i = 0; i < grid.length; i++) scene.pixels[i] = scene.colours[grid[i]];
  /* The finished picture goes to the graphics chip as it is. Drawing on the canvas itself made Spotify repaint the whole
     banner in software for every frame, which cost four times as much. */
  scene.easel.getContext("2d").putImageData(scene.image, 0, 0);
  sky.querySelector("canvas").getContext("bitmaprenderer").transferFromImageBitmap(scene.easel.transferToImageBitmap());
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
    if (!sky.nateayScene || !sky.isConnected || sky.nateayAway) return;
    if (!skip || sceneShootingStars(sky.nateayScene, performance.now() / 1000).length) nateayPaint(sky);
  });
}
var nateayWatcher = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
  entries.forEach(function (entry) { entry.target.nateayAway = !entry.isIntersecting; });
}) : null;

function nateayDraw(sky, state) {
  var canvas = sky.querySelector("canvas"), width = sky.clientWidth, height = sky.clientHeight;
  if (!canvas || !width || !height) return;
  var cell = parseInt(sky.getAttribute("data-cell"), 10) || NATEAY_CELL;
  var cols = Math.max(1, Math.ceil(width / cell)), rows = Math.max(1, Math.round(height / cell));
  var key = [cols, rows, state.stars, state.lift, state.warmth, state.sun && state.sun.x, state.sun && state.sun.y,
    state.moon && state.moon.x, state.moon && state.moon.y, state.moon && state.moon.phase].map(function (n) {
    return typeof n === "number" ? n.toFixed(3) : "-";
  }).join();
  if (sky.nateayKey !== key) {
    var scene = nateayScenes[key];
    if (!scene) {
      if (Object.keys(nateayScenes).length > 3) nateayScenes = {};
      scene = nateayScenes[key] = sceneMake(cols, rows, state);
      scene.image = new ImageData(cols, rows);
      scene.easel = new OffscreenCanvas(cols, rows);
      scene.pixels = new Uint32Array(scene.image.data.buffer);
      scene.colours = new Uint32Array(256); /* each grey as one 32-bit pixel */
      for (var grey = 0; grey < 256; grey++) {
        var c = skyColor(grey, state.warmth);
        scene.colours[grey] = (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
      }
    }
    canvas.width = cols;
    canvas.height = rows;
    sky.nateayKey = key;
    sky.nateayScene = scene;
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

/* Works out the sky for now, marks the page with its phase, and redraws every sky that's on screen. */
function nateayRedraw() {
  var place = nateayPlace(), state = skyState(nateayNow(), place[0], place[1]);
  window.nateayState = state;
  nateayMoves = parseFloat(getComputedStyle(nateayRoot).getPropertyValue("--nateay-motion")) > 0 &&
    !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  nateayRoot.setAttribute("data-nateay-phase", state.phase);
  nateaySkies = nateaySkies.filter(function (sky) {
    if (sky.isConnected) return true;
    if (window.ResizeObserver) nateayResizer.unobserve(sky);
    if (nateayWatcher) nateayWatcher.unobserve(sky);
    return false;
  });
  nateaySkies.forEach(function (sky) { nateayDraw(sky, state); });
}

function nateayEnsureHomeSky() {
  var home = document.querySelector('[data-testid="home-page"]');
  if (!home || home.querySelector(":scope > .nateay-sky")) return;
  home.insertBefore(nateayMakeSky(), home.firstChild);
  nateayRedraw();
}

/* --- Watching the page: Spotify re-renders all the time, so check again shortly after any change. --- */

var nateayResizing = null;
/* While a panel or the window is being dragged the picture just stretches; it's redrawn once the size settles. */
var nateayResizer = window.ResizeObserver ? new ResizeObserver(function () {
  clearTimeout(nateayResizing);
  nateayResizing = setTimeout(function () {
    if (window.nateayState) nateaySkies.forEach(function (sky) { nateayDraw(sky, window.nateayState); });
  }, 120);
}) : null;
var nateayQueued = false;

/* Page headers with no picture of their own (Liked Songs, or an empty image slot) get the sky as their picture.
   If a real picture turns up later (it loads after the header), the sky steps aside. A header with a picture shows it
   whole, over a soft blur of itself: --nateay-header-cover on the header is that picture. */
function nateayEnsureHeaderSkies() {
  var changed = false;
  document.querySelectorAll('[data-testid="entity-header"]').forEach(function (header) {
    var slot = header.querySelector(".main-entityHeader-imageContainer");
    var img = slot && slot.querySelector("img");
    var src = img ? img.currentSrc || img.getAttribute("src") || "" : "";
    var wantsSky = !!slot && (!img || /liked-songs/.test(src));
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

/* The night watch: Spotify 1.3's expanded Now Playing view (its artwork, Canvas or artist-image modes) shows the sky
   on its first screen, with the song in LED and the artist under it. In lyrics mode it stays the LED lyrics board. The
   view is found from its "Minimize Now Playing view" button; its first screen is ._globalTranslateSubtitlesForBelowFoldCards. */
function nateayExpandedView() {
  var view = document.querySelector('button[aria-label="Minimize Now Playing view"]');
  while (view && view.parentElement && !view.parentElement.classList.contains("Root__top-container")) view = view.parentElement;
  return view && view.parentElement ? view : null;
}

function nateayEnsureWatch() {
  var view = nateayExpandedView(), added = false;
  var screen = view && view.querySelector("._globalTranslateSubtitlesForBelowFoldCards");
  var lyrics = view && view.querySelector('[style*="--lyrics-color-active"]');
  document.querySelectorAll(".nateay-watch").forEach(function (w) {
    if (!screen || lyrics || w.parentElement !== screen) w.remove();
  });
  if (screen && !lyrics && !screen.querySelector(":scope > .nateay-watch")) {
    var made = nateayMakeSky("nateay-watch");
    made.setAttribute("data-cell", "4");
    made.querySelector("canvas").classList.add("nateay-watch-sky");
    made.insertAdjacentHTML("beforeend", '<div class="nateay-watch-song"><div class="nateay-watch-title"></div>' +
      '<div class="nateay-watch-artist"></div></div>');
    screen.appendChild(made);
    added = true;
  }
  var watch = screen && screen.querySelector(":scope > .nateay-watch");
  if (watch) {
    var widget = document.querySelector('[data-testid="now-playing-widget-v2"]');
    var title = widget && widget.querySelector('[data-testid="context-item-link"]');
    var artist = widget && widget.querySelector('[data-testid="now-playing-widget-v2-byline"]');
    var t = title ? title.textContent.trim() : "", a = artist ? artist.textContent.trim() : "";
    var tEl = watch.querySelector(".nateay-watch-title"), aEl = watch.querySelector(".nateay-watch-artist");
    if (tEl.textContent !== t) tEl.textContent = t;
    if (aEl.textContent !== a) aEl.textContent = a;
  }
  if (added) nateayRedraw();
}

/* The top bar's search box reads "$ search", like Tab's (the $ comes from the stylesheet). */
function nateaySearchPlaceholder() {
  var input = document.querySelector(".Root__globalNav form input");
  if (input && input.placeholder !== "search") input.placeholder = "search";
}

/* The LED lyrics board. Spotify only lets you click a line to jump to it when the lyrics have timings, so a column where
   no line is clickable is lyrics with no timings: nothing will ever light up there. It's marked "static" and the
   stylesheet shows every line lit; timed lyrics are marked "synced" and stay a dark board with the sung line lit. */
function nateayMarkLyrics() {
  document.querySelectorAll('[style*="--lyrics-color-active"]').forEach(function (column) {
    var lines = column.querySelectorAll('[dir="auto"]');
    if (!lines.length) return;
    var synced = false;
    for (var i = 0; i < lines.length && !synced; i++) synced = getComputedStyle(lines[i]).cursor === "pointer";
    var kind = synced ? "synced" : "static";
    if (column.getAttribute("data-nateay-lyrics") !== kind) column.setAttribute("data-nateay-lyrics", kind);
  });
}

function nateayTick() {
  nateayUpdateCover();
  nateayEnsureHomeSky();
  nateayEnsureHeaderSkies();
  nateayEnsureWatch();
  nateayMarkLyrics();
  nateaySearchPlaceholder();
}

function nateaySchedule() {
  if (nateayQueued) return;
  nateayQueued = true;
  setTimeout(function () { nateayQueued = false; nateayTick(); }, 60);
}

window.nateayRedraw = nateayRedraw;
nateayRedraw();
nateayTick();
new MutationObserver(nateaySchedule).observe(document.body, {
  childList: true, subtree: true, attributes: true, attributeFilter: ["src"]
});
setInterval(nateayUpdateCover, 2000);
setInterval(nateayRedraw, NATEAY_REDRAW_MS);
setInterval(nateayMove, NATEAY_FRAME_MS);
