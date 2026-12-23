/* The theme's page script: the song glow around the cover, and Home's live sky. Plain DOM only: it never uses
   Spicetify's own JavaScript, so it runs even when Spicetify's loader stalls on Spotify 1.3.13. Spicetify loads it as a
   plain deferred <script>, after Spotify's own. */

var NATEAY_CELL = 3;            /* px per sky pixel, before rounding to whole screen pixels */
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

function nateayBox(sky) { return sky.clientWidth + "x" + sky.clientHeight; }

function nateayDraw(sky, state) {
  var canvas = sky.querySelector("canvas"), width = sky.clientWidth, height = sky.clientHeight;
  if (!canvas || !width || !height) return;
  /* A cell is a whole number of screen pixels, and the canvas exactly as big as its cells: a touch bigger than its box,
     which crops it. The half pixel makes up for clientWidth being rounded. */
  var cell = Math.max(1, Math.round((parseInt(sky.getAttribute("data-cell"), 10) || NATEAY_CELL) / nateayPixel)) * nateayPixel;
  var cols = Math.ceil((width + 0.5) / cell), rows = Math.ceil((height + 0.5) / cell);
  sky.nateayBox = nateayBox(sky);
  canvas.style.width = cols * cell + "px";
  canvas.style.height = rows * cell + "px";
  var key = [cols, rows, state.stars, state.lift, state.warmth, state.sun && state.sun.x, state.sun && state.sun.y,
    state.moon && state.moon.x, state.moon && state.moon.y, state.moon && state.moon.phase, state.moon && state.moon.lean / 5].map(function (n) {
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
  nateayMeasure();
  var place = nateayPlace(), state = skyState(nateayNow(), place[0], place[1]);
  window.nateayState = state;
  var dials = getComputedStyle(nateayRoot), still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  nateayMoves = parseFloat(dials.getPropertyValue("--nateay-motion")) > 0 && !still;
  nateaySweeps = parseFloat(dials.getPropertyValue("--nateay-words")) > 0 && !still;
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
   hidden has no size at all, and keeps its picture for when it's back. */
var nateayResizer = window.ResizeObserver ? new ResizeObserver(function (entries) {
  var resized = entries.filter(function (entry) { return entry.target.clientWidth && entry.target.nateayBox !== nateayBox(entry.target); });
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

/* The night watch: Spotify 1.3's expanded Now Playing view (its artwork, Canvas or artist-image modes) shows the sky
   on its first screen, with the song in LED and the artist under it. In lyrics mode it stays the LED lyrics board, and a music
   video or a video podcast (their player's box is .VideoPlayer__container) is never covered. The first screen is
   ._globalTranslateSubtitlesForBelowFoldCards. Spotify takes that class away while music plays and the mouse rests, so the
   screen is remembered until it leaves the page. */
var nateayScreen = null;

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

function nateayEnsureWatch() {
  if (!nateayScreen || !nateayScreen.isConnected) nateayScreen = document.querySelector("._globalTranslateSubtitlesForBelowFoldCards");
  var screen = nateayScreen, added = false;
  var taken = screen && screen.querySelector('[style*="--lyrics-color-active"], .VideoPlayer__container');
  document.querySelectorAll(".nateay-watch").forEach(function (w) {
    if (!screen || taken || w.parentElement !== screen) w.remove();
  });
  if (screen && !taken && !screen.querySelector(":scope > .nateay-watch")) {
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
    var playing = nateayPlaying();
    nateayWrite(watch.querySelector(".nateay-watch-title"), playing[0]);
    nateayWrite(watch.querySelector(".nateay-watch-artist"), playing[1]);
  }
  if (added) nateayRedraw();
}

/* LED titles stand close together, and their box crops what sticks out of the lines. Scripts that stack marks above and below
   their letters (Thai, Hindi, vowelled Arabic, Vietnamese) aren't in the LED font and need more room: those titles are marked,
   and the stylesheet opens their lines up. Accents the font has (one mark on a Latin, Greek or Cyrillic letter) don't count. */
function nateayMarkTall() {
  document.querySelectorAll(".main-entityHeader-title, .main-entityHeader-topbarTitle, .nateay-watch-title, .nateay-beside-title, .nateay-sign-row").forEach(function (title) {
    var letters = title.textContent.normalize("NFD"), tall = /[\u0300-\u036f]{2}|(?![\u0300-\u036f\ufe00-\ufe0f\u20d0-\u20ff])\p{M}/u.test(letters);
    if (tall !== title.hasAttribute("data-nateay-tall")) title.toggleAttribute("data-nateay-tall", tall);
  });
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

/* --- The lyrics: a sign that follows the singer. Spotify marks the line being sung, up to half a second late, by putting a new
   element in its place. The words in it are lit here, letter by letter, at the pace lyrics.js works out. They're coloured
   through the browser's highlights (like text somebody has selected), so nothing of Spotify's is changed. --- */

var NATEAY_COLUMN = '[style*="--lyrics-color-active"]', NATEAY_LINE = '[dir="auto"]:not([class*="encore-text"])';
var NATEAY_LETTER_MS = 33, NATEAY_READING_MS = 4000, NATEAY_BREAK_STEPS = 21; /* the three dots of a break are 21 LEDs wide */
var nateaySweeps = true;    /* words light up as they're sung: the --nateay-words dial, off with reduced motion */
var nateaySinging = [];     /* the line being sung in each place that shows lyrics */
var nateayLighting = null, nateayBar = null, nateaySong = { shown: 0, glide: 0, at: 0 }, nateayLamps = {};
if (window.Highlight && CSS.highlights) ["nateay-backing", "nateay-lit", "nateay-unsung"].forEach(function (name, order) {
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
  var range = nateayBar.parentElement && nateayBar.parentElement.querySelector("input[type=range]");
  nateaySong = {
    shown: (parseFloat(nateayBar.style.getPropertyValue("--progress-bar-transform")) || 0) / 100 * (range ? Number(range.max) : 0),
    glide: parseFloat(nateayBar.style.getPropertyValue("--progress-bar-duration")) || 0, at: performance.now()
  };
  if (nateaySinging.length) nateayLight();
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

function nateayWords(line) { return document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode(); }

/* When a line starts (ms). Spotify keeps it with the component that drew the line, which hangs on the line's element. If that
   ever changes, a line lights up whole, as Spotify does it. */
function nateayLineStart(line) {
  var key = Object.keys(line).filter(function (name) { return name.indexOf("__reactFiber$") === 0; })[0];
  for (var part = key && line[key], up = 0; part && up < 5; part = part.return, up++) {
    if (part.memoizedProps && typeof part.memoizedProps.start === "number") return part.memoizedProps.start;
  }
  return null;
}

/* Finds the line being sung and works out its timing. Spotify only lets you press a line to jump to it when the lyrics have
   timings, and never the line being sung. A column where no line can be pressed has no timings: nothing will ever light up
   there, so it's marked "static" and the stylesheet shows every line lit; the others are "synced". */
function nateayFollow(column) {
  var lines = [].slice.call(column.querySelectorAll(NATEAY_LINE)), timed = false, now = -1;
  if (!lines.length) return;
  lines.forEach(function (line, i) {
    if (getComputedStyle(line).cursor === "pointer") timed = true;
    else if (now < 0) now = i;
  });
  if (!timed) now = -1;
  var kind = timed ? "synced" : "static", view = column.closest("[data-overlayscrollbars-viewport]");
  if (column.getAttribute("data-nateay-lyrics") !== kind) column.setAttribute("data-nateay-lyrics", kind);
  if (view && !column.hasAttribute("data-testid")) view.setAttribute("data-nateay-board", ""); /* the side panel's card has a test id */
  lines.forEach(function (line, i) {
    line.toggleAttribute("data-nateay-now", i === now);
    line.toggleAttribute("data-nateay-break", lyricBreak(line.textContent));
  });
  var words = now >= 0 ? nateayWords(lines[now]) : null;
  if (!nateaySinging.some(function (sung) { return sung.column === column && sung.words === words && sung.text === words.data; })) {
    nateaySinging = nateaySinging.filter(function (sung) { return sung.column !== column; });
    if (words) {
      var times = lines.map(function (line) { var text = nateayWords(line); return [nateayLineStart(line), text ? text.data : ""]; });
      var start = times[now][0], next = times[now + 1], gap = start !== null && next && next[0] > start ? next[0] - start : Infinity;
      nateaySinging.push({
        column: column, line: lines[now], words: words, text: words.data, after: next && !lyricBreak(next[1]) ? next[1] : "", start: start, gap: gap,
        lit: -1, isBreak: lyricBreak(words.data),
        sung: lyricSung(lyricBeats(words.data), gap, lyricPace(times.filter(function (time) { return time[0] !== null; })))
      });
    }
  }
  nateayWriteSign();
  nateayDrawBacking();
  nateayLight(true);
}

/* Lights what has been sung by now, and comes back for the next letter. It stops when the song does: a paused bar isn't told
   anything any more. */
function nateayLight(changed) {
  clearTimeout(nateayLighting);
  var at = lyricNow(nateaySong.shown, nateaySong.glide, performance.now() - nateaySong.at), more = false;
  nateaySinging.forEach(function (sung) {
    var share = sung.start === null ? 1 : (at - sung.start) / (sung.isBreak ? sung.gap : sung.sung), lit;
    if (sung.isBreak) {
      lit = Math.max(sung.lit, Math.min(NATEAY_BREAK_STEPS, Math.max(0, Math.round(share * NATEAY_BREAK_STEPS))));
      if (lit !== sung.lit || changed) nateayShowing(sung).forEach(function (words) { words.parentElement.parentElement.style.setProperty("--nateay-break", lit / NATEAY_BREAK_STEPS); });
      if (lit < NATEAY_BREAK_STEPS) more = true;
    } else {
      lit = nateaySweeps ? Math.max(sung.lit, lyricLit(sung.text, share)) : sung.text.length;
      if (lit !== sung.lit) changed = true;
      if (lit < sung.text.length) more = true;
    }
    sung.lit = lit;
  });
  if (changed && nateayLamps["nateay-lit"]) {
    nateayLamps["nateay-lit"].clear();
    nateayLamps["nateay-unsung"].clear();
    nateaySinging.forEach(function (sung) {
      if (sung.isBreak) return;
      nateayShowing(sung).forEach(function (words) {
        nateayMark("nateay-lit", words, 0, sung.lit);
        nateayMark("nateay-unsung", words, sung.lit, sung.text.length);
      });
    });
  }
  if (more && !document.hidden && performance.now() - nateaySong.at < 1500) nateayLighting = setTimeout(nateayLight, NATEAY_LETTER_MS);
}

function nateayDrawBacking() {
  if (!nateayLamps["nateay-backing"]) return;
  nateayLamps["nateay-backing"].clear();
  document.querySelectorAll(NATEAY_COLUMN + " " + NATEAY_LINE + ", .nateay-sign-row").forEach(function (line) {
    var words = nateayWords(line);
    if (words) lyricBacking(words.data).forEach(function (part) { nateayMark("nateay-backing", words, part[0], part[1]); });
  });
}

/* Follows every place that shows lyrics from the moment it turns up, and forgets the ones that are gone. */
var nateayLineWatcher = new MutationObserver(function (changes) {
  var columns = new Set();
  changes.forEach(function (change) { columns.add((change.target.closest ? change.target : change.target.parentElement || document.body).closest(NATEAY_COLUMN)); });
  columns.forEach(function (column) { if (column && column.isConnected) nateayFollow(column); });
});
function nateayEnsureLyrics() {
  nateayFindBar();
  var gone = nateaySinging.length;
  nateaySinging = nateaySinging.filter(function (sung) { return sung.line.isConnected; });
  document.querySelectorAll(NATEAY_COLUMN).forEach(function (column) {
    if (!column.nateayWatched) {
      column.nateayWatched = true;
      nateayLineWatcher.observe(column, { childList: true, characterData: true, subtree: true });
    } else if (column.getAttribute("data-nateay-lyrics") === "synced") return; /* its own watcher keeps up with it */
    nateayFollow(column);
  });
  if (gone && !nateaySinging.length) { nateayDrawBacking(); nateayLight(true); }
}

/* The full-screen view that shows lyrics: a layer of its own over the whole page. */
function nateayLyricsView() {
  var view = document.querySelector("[data-nateay-board] " + NATEAY_COLUMN);
  while (view && view.parentElement && !view.parentElement.classList.contains("Root__top-container")) view = view.parentElement;
  return view && view.parentElement ? view : null;
}

/* In that view the cover stands beside the words, with the song under it (the stylesheet shows it where there's room). The player's
   cover is tiny. The same picture is there in every size, which is written in its address: b273 is 640 px. */
function nateayEnsureBeside() {
  var view = nateayLyricsView(), small = view && nateayCoverUrl(), beside = small && view.querySelector(":scope > .nateay-beside");
  document.querySelectorAll(".nateay-beside").forEach(function (old) { if (old !== beside) old.remove(); });
  if (!small) return;
  if (!beside) {
    beside = document.createElement("div");
    beside.className = "nateay-beside";
    beside.setAttribute("aria-hidden", "true");
    beside.innerHTML = '<div class="nateay-beside-song"><div class="nateay-beside-glow"></div><img alt=""><div class="nateay-beside-title"></div><div class="nateay-beside-artist"></div></div>';
    view.appendChild(beside);
  }
  var picture = beside.querySelector("img"), playing = nateayPlaying();
  function show(url) {
    picture.src = url;
    beside.querySelector(".nateay-beside-glow").style.backgroundImage = "url(" + JSON.stringify(url) + ")";
  }
  if (beside.nateayCover !== small) {
    beside.nateayCover = small;
    var big = small.replace(/(ab67616d0000)[0-9a-f]{4}(?=[0-9a-f]{24})/, "$1b273");
    picture.onerror = big === small ? null : function () { picture.onerror = null; show(small); };
    show(big);
  }
  nateayWrite(beside.querySelector(".nateay-beside-title"), playing[0]);
  nateayWrite(beside.querySelector(".nateay-beside-artist"), playing[1]);
}

/* --- The night watch sings. Leave the mouse alone for a few seconds in the full-screen lyrics and the sky comes up over the board,
   with a sign of its own under the lake: the line being sung, lighting up, and the next one. Any movement brings the board
   back. The sky catches the mouse meanwhile, so nobody presses a line they can't see. --- */
var NATEAY_REST_MS = 4000, NATEAY_LEAVE_MS = 400, NATEAY_BETWEEN_MS = 2500;
var nateayTouched = performance.now(), nateayPointer = "", nateayStage = null, nateayMissing = 0;

function nateayStageRows() { return nateayStage ? nateayStage.querySelectorAll(".nateay-sign-row") : []; }
/* The words of a line being sung, wherever they're showing: on the board, and on the sign if that's up. */
function nateayShowing(sung) {
  var row = nateayStageRows()[0], copy = row && !sung.column.hasAttribute("data-testid") && nateayWords(row);
  return copy && copy.data === sung.text ? [sung.words, copy] : [sung.words];
}
function nateayBoardColumn() { return document.querySelector("[data-nateay-board] " + NATEAY_COLUMN + '[data-nateay-lyrics="synced"]'); }

/* What's on the sign: the line being sung and the next one. Before the first line, and between two songs, the song and the artist. */
function nateayWriteSign() {
  var rows = nateayStageRows();
  if (!rows.length) return;
  var column = nateayBoardColumn(), playing = nateayPlaying(), sung = nateaySinging.filter(function (one) { return one.column === column; })[0];
  nateayStage.toggleAttribute("data-nateay-intro", !sung);
  rows[0].toggleAttribute("data-nateay-now", !!sung);
  rows[0].toggleAttribute("data-nateay-break", !!sung && sung.isBreak);
  nateayWrite(rows[0].firstElementChild, sung ? sung.text : playing[0]);
  nateayWrite(rows[1].firstElementChild, sung ? sung.after : playing[1]);
  var names = nateayStage.querySelectorAll(".nateay-sign-song span");
  nateayWrite(names[0], playing[0]);
  nateayWrite(names[1], playing[1]);
}

function nateayRaiseStage(view) {
  var sky = nateayMakeSky(), row = '<div class="nateay-sign-row"><div></div></div>';
  sky.setAttribute("data-cell", "4");
  sky.querySelector("canvas").classList.add("nateay-watch-sky");
  nateayStage = document.createElement("div");
  nateayStage.className = "nateay-stage";
  nateayStage.setAttribute("aria-hidden", "true");
  nateayStage.appendChild(sky);
  nateayStage.insertAdjacentHTML("beforeend", '<div class="nateay-sign"><div class="nateay-sign-lines"><div class="nateay-sign-rows">' + row + row + "</div></div>" +
    '<div class="nateay-sign-song"><span></span><span></span></div></div>');
  view.appendChild(nateayStage);
  nateayWriteSign();
  nateayDrawBacking();
  nateayLight(true);
  nateayRedraw();
}
function nateayLeaveStage() {
  var stage = nateayStage;
  if (!stage || stage.hasAttribute("data-nateay-leaving")) return;
  stage.setAttribute("data-nateay-leaving", "");
  setTimeout(function () {
    stage.remove();
    nateayStage = null;
    nateayDrawBacking();
    nateayLight(true);
  }, NATEAY_LEAVE_MS);
}

/* Between two songs Spotify takes the lyrics away for a moment. The sky stays up through that. */
function nateayEnsureStage() {
  if (nateayStage && !nateayStage.isConnected) nateayStage = null;
  var column = nateayBoardColumn(), now = performance.now();
  if (column) nateayMissing = now;
  if (nateayStage) {
    if (now - nateayMissing > NATEAY_BETWEEN_MS) nateayLeaveStage(); else nateayWriteSign();
  } else if (column && !column.hasAttribute("data-nateay-reading") && now - nateayTouched > NATEAY_REST_MS && !document.hidden) {
    var view = nateayLyricsView();
    if (view) nateayRaiseStage(view);
  }
}
["mousemove", "mousedown", "wheel", "touchstart"].forEach(function (kind) {
  window.addEventListener(kind, function (event) {
    if (kind === "mousemove") { /* the page moving under a resting mouse makes these too */
      var at = event.screenX + "," + event.screenY;
      if (at === nateayPointer) return;
      nateayPointer = at;
    }
    nateayTouched = performance.now();
    nateayLeaveStage();
  }, { passive: true, capture: true });
});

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

/* Scrolling through the words lights them all, to read. The board follows the singer again once the line being sung is back in
   sight and a few seconds have passed. */
function nateayStopReading(column) {
  var line = column.querySelector("[data-nateay-now]"), view = column.closest("[data-overlayscrollbars-viewport]");
  var l = line && line.getBoundingClientRect(), v = view && view.getBoundingClientRect();
  if (column.isConnected && l && v && (l.bottom < v.top || l.top > v.bottom)) column.nateayReading = setTimeout(nateayStopReading, 1000, column);
  else column.removeAttribute("data-nateay-reading");
}
document.addEventListener("wheel", function (event) {
  var column = event.target.closest && event.target.closest(NATEAY_COLUMN + ":not([data-testid])");
  if (!column) return;
  column.setAttribute("data-nateay-reading", "");
  clearTimeout(column.nateayReading);
  column.nateayReading = setTimeout(nateayStopReading, NATEAY_READING_MS, column);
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
  nateayEnsureWatch();
  nateayOpenCard();
  nateayEnsureLyrics();
  nateayEnsureBeside();
  nateayEnsureStage();
  nateayMarkTall();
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
new MutationObserver(nateaySchedule).observe(document.body, {
  childList: true, subtree: true, attributes: true, attributeFilter: ["src"]
});
setInterval(function () { nateayUpdateCover(); nateayGreySheets(); }, 2000);
setInterval(nateayRedraw, NATEAY_REDRAW_MS);
setInterval(nateayMove, NATEAY_FRAME_MS);
setInterval(nateayEnsureStage, 500);
