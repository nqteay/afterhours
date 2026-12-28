/* The page tests. ?nojs=1 leaves theme.js out; ?reduced=1 runs with reduced motion; ?zoom=1 runs at Spotify's 70% zoom on a
   Retina screen (run.sh adds Chrome's flags). ?rough=1 runs only roughTests(), in a page of its own, so they can all run side by side. */
function cover(colour) {
  return "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'>" +
    "<rect width='64' height='64' fill='" + colour + "'/></svg>");
}
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function load(src) {
  return new Promise(function (resolve, reject) {
    var s = document.createElement("script"); s.src = src; s.onload = resolve; s.onerror = reject; document.body.appendChild(s);
  });
}
/* An icon is centred when its middle is within half a pixel of its button's middle. */
function centred(button, icon) {
  var b = button.getBoundingClientRect(), i = icon.getBoundingClientRect();
  return Math.abs(i.x + i.width / 2 - (b.x + b.width / 2)) < 0.6 && Math.abs(i.y + i.height / 2 - (b.y + b.height / 2)) < 0.6;
}
function px(el, pseudo) { return parseFloat(getComputedStyle(el, pseudo || null).fontSize); }
/* LED sizes: a dot is a tenth of the size and always a whole number of screen pixels. led(20) is the size nearest 20 px that
   manages it: 20 px at 100% zoom, 21.6 px at 70% on a Retina screen. */
function pixel() { return 1 / window.devicePixelRatio; }
function led(size) { return 10 * Math.max(1, Math.round(size / 10 / pixel())) * pixel(); }
function same(a, b) { return Math.abs(a - b) < 0.03; }
function whole(n) { return n > 0.5 && Math.abs(n - Math.round(n)) < 0.02; }
/* LED accents reach 0.078 of the size above the letters' own box: is there room for them in the line? */
function roomy(el) { var s = getComputedStyle(el), size = parseFloat(s.fontSize); return (parseFloat(s.lineHeight) - size) / 2 >= 0.078 * size - 0.05; }
/* Ends every running fade: headless Chrome draws no frames, so fades don't move on by themselves. */
function settle() { document.getAnimations().forEach(function (a) { if (a instanceof CSSTransition) a.finish(); }); }
/* A glow hung on el shows only if neither el nor a box around it (up to stop) crops what spills outside it. */
function uncropped(el, stop) {
  for (var e = el; e && e !== stop; e = e.parentElement) if (getComputedStyle(e).overflow !== "visible") return false;
  return true;
}
/* A copy of a canvas that can be read (the sky's own can only be shown). */
function pixelsOf(canvas) {
  var copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  var ctx = copy.getContext("2d");
  ctx.drawImage(canvas, 0, 0);
  return ctx;
}
/* A stylesheet in a file of its own, like Spotify's (it loads more of them as pages open). */
function sheet(css, page) {
  return new Promise(function (resolve) {
    var link = (page || document).createElement("link");
    link.rel = "stylesheet";
    link.href = URL.createObjectURL(new Blob([css], { type: "text/css" }));
    link.onload = resolve;
    (page || document).head.appendChild(link);
  });
}
/* What headless Chrome doesn't do by itself, the tests can: resized(element) reports a size change, inView(element, true or false) what's
   in view, onBattery(true or false) what the Mac runs on (plugged in at first, whatever this Mac really does). headphones.late is how many
   ms the sound takes to be heard: 30 at first, as long as a picture takes to be seen, so the tests can count from the song itself. `wrong`
   collects whatever goes wrong in the theme's script, in a timer or an observer too. */
var onBattery = null, headphones = { late: 30, asked: 0, open: 0 };
function reporters() {
  var watchers = [], viewers = [], wrong = [], RealObserver = window.ResizeObserver, battery = new EventTarget();
  battery.charging = true;
  navigator.getBattery = function () { return Promise.resolve(battery); };
  onBattery = function (is) { battery.charging = !is; battery.dispatchEvent(new Event("chargingchange")); };
  window.AudioContext = function () {
    var opened = performance.now();
    headphones.asked++;
    headphones.open++;
    Object.defineProperty(this, "outputLatency", { get: function () { return performance.now() - opened < 150 ? 0 : headphones.late / 1000; } }); /* it takes a moment until that's known */
    this.resume = function () { return Promise.resolve(); };
    this.close = function () { headphones.open--; return Promise.resolve(); };
  };
  window.ResizeObserver = function (callback) { watchers.push(callback); return new RealObserver(callback); };
  window.IntersectionObserver = function (callback) { viewers.push(callback); return { observe: function () {}, unobserve: function () {}, disconnect: function () {} }; };
  window.addEventListener("error", function (event) { if (/theme\.js/.test(event.filename || "")) wrong.push(event.message + " (line " + event.lineno + ")"); });
  return {
    watchers: watchers, wrong: wrong,
    resized: function (el) { watchers.forEach(function (tell) { tell([{ target: el }]); }); return wait(200); },
    inView: function (el, is) { viewers.forEach(function (tell) { tell([{ target: el, isIntersecting: is }]); }); }
  };
}
/* A page header as Spotify 1.3.14 builds it. `pic` is the picture's address, "" for an empty slot, null for no slot at all. */
function header(options) {
  var pic = options.pic === undefined ? cover("#ff7a3d") : options.pic, holder = document.createElement("div");
  holder.innerHTML = '<div data-testid="entity-header" class="main-entityHeader-container ' + (pic === null ? "spotify-photo" : "main-entityHeader-containerNormal") + '">' +
    '<div class="main-entityHeader-backgroundColor"></div><div class="spotify-wash" style="--background-base: #053A41FF; --background-base-min-contrast: #70A0A8FF; inset: 0"></div>' +
    '<div class="main-entityHeader-contentWrapper contentSpacing"><div class="spotify-spacer"></div>' +
    (pic === null ? "" : '<div class="main-entityHeader-imageContainer"><div class="main-entityHeader-image">' + (pic ? '<img class="main-image-image main-entityHeader-image" src="' + pic.replace(/"/g, "&quot;") + '">' : "") + "</div></div>") +
    '<div class="main-entityHeader-headerText"><span class="main-entityHeader-pretitle">Playlist</span>' +
    (options.artist ? '<span data-testid="adaptiveEntityTitle" class="main-entityHeader-title"><span class="encore-text-headline-large" style="font-family: serif"></span></span>'
      : '<span><span data-testid="entityTitle" class="main-entityHeader-title"><h1></h1></span></span>') +
    (options.author ? '<span data-testid="entityAuthor" class="e-101111-text encore-text-title-small" style="line-height: 19px">Lex</span>' : options.artist ? '<button class="spotify-verified">Verified</button><span>93.4M monthly listeners</span>' :
    '<div class="main-entityHeader-metaData"><span>Oda</span><span>1 save, 1,094 items, 61 hr 30 min</span></div>') + "</div></div></div>";
  var made = holder.firstChild;
  made.querySelector(".main-entityHeader-title > *").textContent = options.title;
  if (options.id) made.id = options.id;
  document.getElementById(options.into || "headers").appendChild(made);
  return made;
}
/* Spotify's page for "this part didn't load", as in 1.3.14. Its button does nothing but reload Spotify's page. */
var TROUBLE = '<div class="throwaway"><svg class="e-101111-icon" viewBox="0 0 24 24" style="--encore-icon-height: 46px; --encore-icon-width: 46px;"></svg>' +
  '<h1>Something went wrong</h1><p>Try reloading the page.</p><button data-encore-id="buttonPrimary"><span>Reload page</span></button></div>';
/* How often a little Spotify with this in its main view starts up, with the theme in it, within `ms`. `late` puts it there
   later. It counts itself, because a page that reloads at once never gets as far as its load event. And like the real one it
   keeps changing, and Spicetify's Marketplace wipes its session storage. */
async function visits(inside, ms, late) {
  var frame = document.createElement("iframe"), count = "visits" + Math.random();
  window[count] = 0;
  frame.srcdoc = '<!DOCTYPE html><body><script>parent["' + count + '"]++; setInterval(function () { sessionStorage.clear(); document.body.appendChild(document.createElement("i")); }, 200)<\/script><div class="Root__main-view"><main>' + (late ? "" : inside) + "</main></div>" +
    (late ? "<script>setTimeout(function () { document.querySelector('main').innerHTML = " + JSON.stringify(inside).replace(/<\//g, "<\\/") + "; }, " + late + ")<\/script>" : "") +
    '<script src="../../theme/theme.js"><\/script>';
  document.body.appendChild(frame);
  await wait(ms);
  frame.remove();
  return window[count];
}
var TITLES = ["LATE SESSION", "Beyoncé — Renaissance", "東京 Night ☾", "A very long playlist name that goes on and on past sixty-four chars", "🎧 focus"];
(async function () {
  TITLES.forEach(function (t) { header({ title: t }).classList.add("nateay-test-header"); });
  header({ title: "A podcast", id: "show", author: true });
  header({ title: "Liked Songs", id: "liked", pic: "liked-songs-300.png" });
  header({ title: "No picture", id: "nopic", pic: "" });
  header({ title: "Late session", id: "narrowheader", into: "narrow" });
  header({ title: "Late session", id: "wideheader", into: "wide" });
  var flare = document.createElement("img"); /* what Spotify adds to a mixed playlist's cover */
  flare.className = "spotify-flare";
  flare.id = "flare";
  flare.src = "/images/lens-flare.webp";
  document.querySelector("#wideheader .main-entityHeader-imageContainer").appendChild(flare);
  header({ title: "Baby Smoove", id: "artist", pic: null, artist: true, into: "artistslot" });
  header({ title: "Baby Smoove", id: "narrowartist", pic: null, artist: true, into: "narrowartistslot" });
  header({ title: "Podcasts", id: "hub", pic: null, into: "hubslot" });
  header({ title: "Podcasts", id: "narrowhub", pic: null, into: "narrow" });
  var params = new URLSearchParams(location.search), out = [], html = document.documentElement;
  function ok(cond, name) { out.push((cond ? "PASS " : "FAIL ") + name); }
  function report() { document.getElementById("results").textContent = out.join("\n"); document.title = "DONE"; }
  var img = document.querySelector('[data-testid="now-playing-widget-v2"] img');
  img.src = cover("#18a3a8");
  document.getElementById("npvimg").src = cover("#18a3a8");
  try {
    if (params.get("rough")) {
      var tells = reporters();
      await load("../../theme/theme.js");
      html.style.setProperty("--nateay-lead", "0");
      window.nateayRedraw();
      await wait(400);
      await roughTests(ok, !!params.get("reduced"), tells.resized);
      ok(tells.wrong.length === 0, "nothing went wrong in the theme's script all this time (" + tells.wrong.slice(0, 3).join("; ") + ")");
      return report();
    }

    var ring = getComputedStyle(document.querySelector("#glow circle")), dot = getComputedStyle(document.querySelector("#glow path"));
    ok(ring.stroke === "rgb(244, 244, 244)" && dot.fill === "rgb(244, 244, 244)", "Spotify green written into SVGs turns white");
    ok(["eq", "eqgif"].every(function (id) { return getComputedStyle(document.getElementById(id)).content.indexOf("f4f4f4") >= 0; }),
      "Spotify's green 'now playing' bars (its own picture files) become still white bars");

    ok(getComputedStyle(document.getElementById("tick")).fill === "rgb(244, 244, 244)", "an artist's verified tick is white everywhere, not pale green");

    /* Rows of the library as Spotify 1.3.14 builds them, one of them playing, and a tile of the search page. */
    var shelf = document.createElement("div");
    shelf.innerHTML = ["base", "bright-accent"].map(function (tone) { return '<div role="row"><div class="e-101111-legacy-box e-101111-legacy-box--interactive"><p class="e-101111-text encore-text-body-medium encore-internal-color-text-' + tone + ' e-101111-legacy-list-row-title" data-encore-id="listRowTitle">Night shift</p></div></div>'; }).join("");
    document.querySelector(".Root__nav-bar").appendChild(shelf);
    var tile2 = document.createElement("a");
    tile2.innerHTML = '<div style="background-color: rgb(220, 20, 140)"><span class="e-101111-text encore-text-title-small" data-encore-id="text">Podcasts</span></div>';
    document.querySelector(".Root__main-view").appendChild(tile2);
    var washes = [].map.call(shelf.querySelectorAll('[class*="legacy-box--interactive"]'), function (b) { return getComputedStyle(b).backgroundColor + " " + Math.round(parseFloat(getComputedStyle(b, "::before").width)); });
    ok(washes[1] === "rgba(255, 255, 255, 0.06) 2" && washes[0].indexOf("rgba(255, 255, 255, 0.06)") < 0 && getComputedStyle(shelf.querySelectorAll("p")[1]).fontWeight === "600", "the library marks the playlist that's playing with a white bar and a light wash, and only that one (" + washes.join(" / ") + ")");
    ok(getComputedStyle(tile2.firstChild).backgroundColor === "rgb(0, 0, 0)" && getComputedStyle(tile2.querySelector("span")).color === "rgb(244, 244, 244)", "the search page's coloured tiles are black");
    shelf.remove();
    tile2.remove();

    /* Centring (the stylesheet alone). */
    var homeButton = document.querySelector('.Root__globalNav button[aria-label="Home"]');
    var pill = document.querySelector(".Root__globalNav form input").getBoundingClientRect(), tile = homeButton.getBoundingClientRect();
    ok(Math.abs(tile.height - pill.height) < 0.6 && Math.abs(tile.top - pill.top) < 0.6 && centred(homeButton, homeButton.querySelector("svg")),
      "the Home tile is as tall as the search pill, level with it, its icon centred");
    var playPause = document.querySelector('[data-testid="control-button-playpause"]');
    ok(centred(playPause, playPause.querySelector("svg")), "the play/pause icon sits in the middle of its tile");

    /* Spotify's blur can't hide what scrolls behind these bars (it shows up sharp, tangled with the title), so they're solid. */
    var bars = ["filterbar", "stickybar", "stickyhead"].map(function (id) { return getComputedStyle(document.getElementById(id)).backgroundColor; });
    ok(bars.every(function (c) { return c === "rgb(0, 0, 0)"; }), "the bars that stick to the top when a page scrolls are solid black, never a playlist's colour (" + bars.join(" ") + ")");
    var market = getComputedStyle(document.getElementById("market"));
    ok(market.backgroundColor === "rgba(0, 0, 0, 0)" && market.color === "rgb(154, 154, 154)", "the Marketplace button is a quiet grey icon like back and forward");
    ok(getComputedStyle(document.getElementById("filters")).borderStyle === "none", "no outline around Home's filters: on the sky its edge was a stray line");

    /* A square-cornered fill inside a panel paints over the outline where it goes round the corner. */
    var squarish = [].filter.call(document.querySelectorAll(".Root__nav-bar *, .Root__right-sidebar-peek *"), function (e) {
      var panel = e.closest(".Root__nav-bar, .Root__right-sidebar-peek"), a = e.getBoundingClientRect(), b = panel.getBoundingClientRect();
      if (getComputedStyle(e).backgroundColor === "rgba(0, 0, 0, 0)" || Math.abs(a.left - b.left) > 2 || Math.abs(a.top - b.top) > 2) return false;
      for (var box = e; box !== panel; box = box.parentElement) {
        var s = getComputedStyle(box);
        if (parseFloat(s.borderTopLeftRadius) >= 11 && (box === e || s.overflow !== "visible")) return false;
      }
      return true;
    });
    ok(squarish.length === 0 && document.querySelectorAll(".main-yourLibraryX-entryPoints, [data-npv-root]").length === 2,
      "the library's and side panel's thin outlines run unbroken around their corners (" + squarish.map(function (e) { return e.className; }).join(", ") + ")");
    ok(/inset/.test(getComputedStyle(document.querySelector(".main-yourLibraryX-entryPoints")).boxShadow), "...with the same faint light along the library's top edge as the main panel's");

    /* Spotify keeps its text sizes in a cascade layer, so any rule of ours wins over them, even the weakest. */
    await sheet("@layer encore { .encore-text-title-small { font-size: 24px } .encore-text-body-small { font-size: 12px } }");
    var side = document.querySelector(".main-nowPlayingView-container"), mainView = document.querySelector(".Root__main-view main");
    side.insertAdjacentHTML("beforeend", '<h4 id="h-plain">Plain</h4><h3 id="h-title" class="encore-text-title-small">Title</h3><h4 id="h-small" class="encore-text-body-small">Small</h4>');
    mainView.insertAdjacentHTML("beforeend", '<h1 id="h-page" class="encore-text-title-small">Page</h1>');
    ok(px(document.getElementById("h-plain")) === 13, "a heading Spotify leaves to the browser is 13 px");
    ok(px(document.getElementById("h-title")) === 16, "a title Spotify sizes itself is 16 px, not shrunk to the text's size (" + px(document.getElementById("h-title")) + ")");
    ok(px(document.getElementById("h-small")) === 12, "small print that happens to be a heading stays small (" + px(document.getElementById("h-small")) + ")");
    ok(getComputedStyle(document.getElementById("h-page")).fontFamily.indexOf('"Nateay LED"') === 0, "a page's own h1 title is LED, like the h2 ones");
    ["h-plain", "h-title", "h-small", "h-page"].forEach(function (id) { document.getElementById(id).remove(); });
    var nudge = getComputedStyle(document.getElementById("nudge")), shade = function (c) { return Math.max.apply(null, c.match(/[\d.]+/g).slice(0, 3).map(Number)); };
    ok(shade(nudge.backgroundColor) < 40 && shade(getComputedStyle(document.getElementById("nudgetext")).color) > 190 && getComputedStyle(document.getElementById("nudgearrow")).backgroundColor === nudge.backgroundColor && nudge.boxShadow !== "none",
      "Spotify's little hints with an arrow are black bubbles, not white ones (" + nudge.backgroundColor + ")");
    ok(getComputedStyle(document.getElementById("badge")).backgroundColor === "rgb(244, 244, 244)", "...and other announcements stay white");
    ok(getComputedStyle(document.querySelector('[data-testid="home-page"]')).paddingTop === "0px", "no gap above Home's sky for a strip of colour to show through");
    ok(getComputedStyle(document.getElementById("wash")).display === "none", "Spotify's colour wash behind the top of Home is off");

    /* One type scale (the stylesheet alone). */
    var rootStyle = getComputedStyle(html);
    var scale = ["smaller-3", "smaller-2", "smaller", "base", "larger"].map(function (n) {
      return rootStyle.getPropertyValue("--encore-text-size-" + n).trim();
    }).join(" ");
    ok(scale === "11px 12px 13px 13px 16px", "one type scale: Spotify's text sizes become 11, 12, 13 and 16 px (got " + scale + ")");
    ok(getComputedStyle(document.getElementById("boldtext")).fontWeight === "600", "bold text has one weight, 600");
    var meta = document.querySelector(".main-entityHeader-metaData span");
    ok(px(document.getElementById("chip")) === 11 && px(document.querySelector(".main-entityHeader-pretitle")) === 11 && px(meta) === 12,
      "small text keeps to the scale: labels 11 px, details 12 px");

    /* The same treatment everywhere (the stylesheet alone, told the size of a screen pixel as theme.js would). */
    html.style.setProperty("--nateay-px", pixel() + "px");
    var el = function (id) { return document.getElementById(id); }, look = function (e) { return getComputedStyle(typeof e === "string" ? el(e) : e); };
    var isLed = function (e, size) { return look(e).fontFamily.indexOf('"Nateay LED"') === 0 && look(e).fontWeight === "400" && look(e).textTransform === "uppercase" && whole(px(typeof e === "string" ? el(e) : e) / 10 / pixel()) && (!size || same(px(typeof e === "string" ? el(e) : e), led(size))); };
    var grey = function (colour) { var n = (colour.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number); return Math.max.apply(null, n) - Math.min.apply(null, n) < 3; };
    ok(isLed("section", 20) && isLed(el("section").firstChild, 20), "section titles are LED on every page, like Home's");
    ok(isLed("bigtitle", 20), "so are the titles on Home's big cards");
    ok(isLed("lost", 30), "and the title when a page can't be found");
    ok(isLed(document.querySelector("#trouble h1"), 30) && px(document.querySelector("#trouble p")) === 13, "and on the page that says something went wrong");
    ok(px(el("settingstitle")) === 11 && look("settingstitle").fontFamily.indexOf('"Nateay Mono"') === 0, "Settings' section titles stay small capitals");
    ok(isLed(el("dialog").querySelector("h1"), 20), "a dialog's title is LED");
    ok(!el("episodestill").getClientRects().length && document.getElementById("photo").getClientRects().length, "no strip of the video behind an episode's cover and title (an artist's photo stays)");
    ok(look("episodeblock").backgroundColor === "rgba(0, 0, 0, 0)", "nothing cuts off the cover's glow under an episode's header");
    ok(isLed("comments", 20) && !isLed("episodeauthor"), "the title over an episode's comments is LED, the podcast's name isn't");
    /* Black and white with their alpha: how bright something is on black, 0 to 255. */
    var glow = function (colour) { var n = colour.match(/[\d.]+/g).map(Number); return Math.max(n[0], n[1], n[2]) * (n[3] === undefined ? 1 : n[3]); };
    var bars = ["track", "preview", "position", "knob"].map(function (id) { return Math.round(glow(look(id).backgroundColor)); });
    ok(bars[2] === 244 && bars[3] === 244 && bars[0] < 60 && bars[1] > bars[0] && bars[1] < 130, "while you point at the progress bar, the position stays white and the way to the mouse is only grey (track, preview, position, knob: " + bars.join(", ") + ")");
    var boxed = { confirm: ["confirmtitle", "confirmtext", "confirmalert", "confirmcancel"], error: ["errortitle", "errortext"], restricted: ["restrictedtitle", "restrictedtext"], toast: ["toasttext"], locked: ["lockedtext", "lockedprint", "lockedclose"] };
    var unlike = [];
    Object.keys(boxed).forEach(function (id) {
      if (glow(look(id).backgroundColor) > 30 || !grey(look(id).backgroundColor) || look(id).backgroundColor === "rgba(0, 0, 0, 0)") unlike.push(id + " " + look(id).backgroundColor);
      boxed[id].forEach(function (part) { if (glow(look(part).color) < 140 || !grey(look(part).color)) unlike.push(part + " " + look(part).color); });
    });
    ok(unlike.length === 0, "Spotify's white pop-ups (delete a playlist, errors, toasts, locked episodes) are black with light words (" + unlike.join(", ") + ")");
    ok(["confirmtitle", "errortitle", "restrictedtitle"].every(function (id) { return isLed(id, 20); }) && look("confirm").colorScheme === "dark", "...their titles in LED like every pop-up's");
    ok(glow(look("lockedbutton").backgroundColor) > 230 && glow(look("lockedbutton").color) < 20, "...and their main button stays white with black words");
    ok(isLed("popuptitle", 20) && isLed("popupsection", 20) && isLed("followers", 30) && parseFloat(look("popupfield").borderTopLeftRadius) === 8, "pop-ups built as a <dialog> (credits, an artist's page of facts) get the same: LED titles, and their big numbers like a scoreboard");
    var knobs = ["switch", "switchoff"].map(function (id) { var track = el(id).querySelector(".spotify-switch"); return look(track).backgroundColor + " " + look(track.firstChild).backgroundColor; });
    ok(knobs[0] === "rgb(244, 244, 244) rgb(0, 0, 0)" && knobs[1] === "rgb(42, 42, 42) rgb(154, 154, 154)", "Settings' switches: a white track with a black knob when on, dark with a grey knob when off (" + knobs.join(" / ") + ")");
    ok(px(el("select")) === 13 && px(el("odd")) === 13 && look("odd").fontWeight === "600" && px(el("hertz")) === 11 && look("hertz").fontWeight === "400" && px(el("field")) === 13 && px(el("area")) === 13,
      "fields, menus and labels keep to the type scale");
    ok(grey(look("field").backgroundColor) && parseFloat(look("field").borderTopWidth) > 0 && parseFloat(look("field").borderTopLeftRadius) === 8, "text fields are black glass with a hairline");
    ok(look("ring").display === "none", "no green ring around a mixed playlist's play button");
    var play = el("cardplay").querySelector('[class*="button-primary__inner"]');
    ok(parseFloat(look(play).borderTopLeftRadius) === 12 && look(play).backgroundColor === "rgb(244, 244, 244)" && parseFloat(look("cardplay").borderTopLeftRadius) === 12, "play buttons are rounded squares everywhere, shadow and all");
    ok(["cardholder", "rowholder", "bigbox", "videobox"].every(function (id) { return look(id).backgroundColor === "rgb(11, 11, 11)"; }), "while a picture loads its place is near-black, not a bright square of its colour");
    var strong = ["bright-accent", "negative", "warning", "positive", "announcement", "inverted-light", "inverted"], tinted = [], muddled = [];
    ["base", "negative-subdued", "warning-subdued", "positive-subdued", "announcement-subdued", "inverted-dark", "muted-accent", "app-frame", "over-media"].concat(strong).forEach(function (name) {
      var box = document.createElement("div");
      box.className = "encore-" + name + "-set";
      el("bits").appendChild(box);
      var tone = function (part) { box.style.color = "var(--" + part + ")"; return look(box).color; }, sum = function (part) { return tone(part).match(/[\d.]+/g).slice(0, 3).map(Number).reduce(function (a, b) { return a + b; }, 0); };
      ["background-base", "background-elevated-base", "text-base", "text-subdued", "text-bright-accent", "text-negative", "text-positive", "essential-base", "essential-bright-accent"].forEach(function (part) { if (!grey(tone(part))) tinted.push(name + " " + part + " " + tone(part)); });
      if (strong.indexOf(name) >= 0 ? !(sum("background-base") > 600 && sum("text-base") < 60 && sum("text-bright-accent") < 60) : !(sum("background-base") < 120 && sum("text-base") > 550 && sum("text-bright-accent") > 550)) muddled.push(name);
      box.remove();
    });
    ok(tinted.length === 0, "none of Spotify's sixteen colour sets shows a colour: no green, red, orange or blue (" + tinted.length + (tinted.length ? ", first " + tinted[0] : "") + ")");
    ok(muddled.length === 0, "each set stays readable: white with black on it, or black with white (" + muddled.join(", ") + ")");
    var checked = document.createElement("div");
    checked.className = "spotify-checked";
    el("bits").appendChild(checked);
    ok(grey(look(checked).color), "shuffle and repeat in the full-screen view and mini player light up white, not green (" + look(checked).color + ")");
    checked.style.setProperty("--extracted-text-bright-accent", "#A5D6D6");
    ok(grey(look(checked).color), "...also when Spotify picks a colour from the cover for them");
    ok(["offline", "promo", "ambient"].every(function (id) { return grey(look(id).backgroundColor) && grey(look(id).color); }) && look("promo").backgroundImage === "none",
      "the offline bar, promotions and the mini player's ambient mode are grey, not blue, purple or tinted");
    ok(roomy(el("sticky")) && roomy(el("panelname")), "É keeps its accent in the sticky bar and the side panel's heading");
    var given = { "--higher-contrast-text-base-color": ["color", "#ffbeb3"], "--background-base-high-contrast": ["backgroundColor", "#9f0000", "--higher-contrast-text-base-color: #ffbeb3"], "--bg-color-from": ["backgroundColor", "#782820"],
      "--bg-color-to": ["backgroundColor", "#782820", "--bg-color-from: #782820"], "--background-base-70": ["backgroundColor", "rgba(120, 40, 32, .7)"], "--background-base-20": ["backgroundColor", "rgba(120, 40, 32, .2)"],
      "--dynamic-background-base": ["backgroundColor", "#403020"], "--transcript-color-background": ["backgroundColor", "#1e3264"], "--transcript-color-text": ["color", "#90a8e0", "--transcript-color-background: #1e3264"], "--home-chip-highlight-color": ["backgroundColor", "#f573a0"],
      "--image-placeholder-bg-color": ["backgroundColor", "#503750"], "--encore-image-background-color": ["backgroundColor", "#503750"], "--encore-image-color": ["color", "#ff90f0", "--encore-image-background-color: #503750"],
      "--dj-narration-background": ["backgroundColor", "#0a59b8"], "--share-dialog-destination-color": ["backgroundColor", "#25d366"], "--theme-color": ["backgroundColor", "#b00d6e"], "--blur-glow-color": ["color", "#1ed760"],
      "--edge-glow-color": ["color", "rgb(55, 132, 214)", "--blur-glow-color: #2e77d0"], "--onboarding-card-color-dark": ["backgroundColor", "#1a2867"], "--onboarding-card-color-light": ["backgroundColor", "#334fcd"], "--playlist-session-option-background": ["backgroundColor", "#933429"],
      "--playlist-session-selected-background": ["backgroundColor", "#ffbeb3", "--playlist-session-option-background: #933429"], "--episode-transcript-selection-background": ["backgroundColor", "#933429"] };
    var still = Object.keys(given).filter(function (name) {
      var box = document.createElement("div"), g = given[name];
      box.setAttribute("style", (g[2] ? g[2] + "; " : "") + name + ": " + g[1] + ";");
      box.innerHTML = '<i style="' + (g[0] === "color" ? "color" : "background-color") + ": var(" + name + ')">x</i>';
      el("bits").appendChild(box);
      var shown = look(box.firstChild)[g[0]], plain = grey(shown) && shown !== "rgba(0, 0, 0, 0)";
      box.remove();
      return !plain;
    });
    ok(still.length === 0, "none of the colours Spotify picks from a cover gets through, whatever part it colours (" + still.join(", ") + ")");
    ok(look("quickpick").backgroundColor === "rgba(0, 0, 0, 0)", "Home's quick picks stay clear");
    ok(/grayscale\(1\)/.test(look("equalizer").filter) && look(el("bighome").querySelector(".nateay-sky canvas")).filter === "none", "what Spotify draws itself (the green equalizer) is grey, the theme's own sky isn't touched");
    var fadeIn = /^linear-gradient\(rgba\(0, 0, 0, 0\) [\d.]+px, rgb\(0, 0, 0\) ([\d.]+)px/.exec(look(document.querySelector("#lyricscard .spotify-lines")).maskImage);
    ok(fadeIn && parseFloat(fadeIn[1]) <= 16, "the lyrics card's first line isn't sliced at the top (solid from " + (fadeIn && fadeIn[1]) + " px, the line starts at 16)");
    ok(/rgb\(0, 0, 0\) \d+%, rgba\(0, 0, 0, 0\) \d+%\)$/.test(look("videoholder").maskImage) && look("npvcover").maskImage === "none", "a looping video in the side panel fades out instead of ending in a hard edge");
    ok(["description", "avatar", "bigtext"].every(function (id) { return grey(look(id).color); }) && look(el("description").querySelector("a")).color === "rgb(244, 244, 244)" && grey(look("avatar").backgroundColor),
      "descriptions, big cards and commenters' letters are grey, not tinted");
    ok(look("episodes").content.indexOf("svg") >= 0 && look("episodes").content.indexOf("%23000") >= 0 && look("localfiles").backgroundColor === "rgb(0, 0, 0)", "Your Episodes and Local Files are black tiles like Liked Songs");
    ok(parseFloat(look("listchips").marginBottom) >= 12 && look("listchips").marginLeft === "0px", "a playlist's filters stand clear of its songs, lined up with them");
    ok(look("toolbar").marginLeft === "-24px" && look("toolbar").marginBottom === "0px", "...and the row with Add and Mix stays where Spotify puts it, level with the play button");
    ok(getComputedStyle(document.body, "::selection").backgroundColor === "rgb(244, 244, 244)" && getComputedStyle(document.body, "::selection").color === "rgb(0, 0, 0)", "selected text is black on white");
    el("switch").querySelector("input").focus({ preventScroll: true });
    ok(look("switch").outlineColor === "rgb(244, 244, 244)", "the keyboard's focus ring is white, not blue (" + look("switch").outlineColor + ")");
    el("switch").querySelector("input").blur();
    var badge = look("mixedtag"), drawing = look(el("mixedtag").querySelector("svg"));
    ok(badge.backgroundColor !== drawing.fill && grey(badge.backgroundColor) && look("owner").color === "rgb(154, 154, 154)", "the icon in front of a mixed playlist's owner shows, not just a grey square (" + drawing.fill + " on " + badge.backgroundColor + ")");
    var clear = function (id) { var a = look(id).color.match(/[\d.]+/g).map(Number), b = look(id).backgroundColor.match(/[\d.]+/g).map(Number); return Math.abs(a[0] - b[0]) > 120 && grey(look(id).color) && grey(look(id).backgroundColor); };
    ok(clear("betatag") && look("betatag").backgroundColor === look("keytag").backgroundColor && look("rowname").color === "rgb(196, 196, 196)", "a tag in a menu (Beta) is readable, and as quiet as the other tags (" + look("betatag").color + " on " + look("betatag").backgroundColor + ")");
    ok(clear("headertag"), "so is one in a page's header (" + look("headertag").color + " on " + look("headertag").backgroundColor + ")");
    ok(grey(look("concertpromo").backgroundColor) && look("concertpromo").backgroundColor === "rgb(11, 11, 11)" && /grayscale\(1\)/.test(look("concertpicture").filter), "the box that promotes concerts is black with its picture in grey, not purple");
    ok(isLed("day", 20) && look("month").textTransform === "uppercase", "a concert's date is a little LED calendar (" + px(el("day")) + " px)");
    ok(grey(look("keytag").backgroundColor) && grey(look("keytag").color) && look("keytag").backgroundColor !== look("keytag").color, "the musical keys in a mixed playlist are grey tags, not purple, blue and green (" + look("keytag").color + " on " + look("keytag").backgroundColor + ")");
    var below = el("recommended").getBoundingClientRect().top - el("mixedlist").getBoundingClientRect().bottom;
    ok(below >= 24, "...and stands clear of the outline around the list above it (" + Math.round(below) + " px)");
    ok(isLed("recommended", 20), "the title over the songs Spotify recommends for a playlist is LED too");
    ok(look("bighome").display !== "none", "(the extra Home for these checks is in place)");
    el("bits").remove();
    document.querySelector('[data-testid="home-page-cards"]').remove();

    html.style.removeProperty("--nateay-px");
    if (params.get("nojs")) {
      var stars = getComputedStyle(document.body, "::before");
      ok(stars.position === "fixed" && stars.backgroundImage.indexOf("data:image/svg") >= 0 && stars.opacity === "1",
        "no script: the stars still show");
      var banner = getComputedStyle(document.querySelector('[data-testid="home-page"]'), "::before");
      ok(banner.content.indexOf("HOME") >= 0 && banner.backgroundImage.indexOf("data:image/png") >= 0 && parseFloat(banner.height) >= 319.5,
        "no script: Home shows the still night and HOME, as big as the live sky");
    } else {
      window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 12, 0).getTime();
      /* Spotify's mini player is a separate little window; a frame stands in for it. */
      var pip = new EventTarget();
      pip.window = null;
      Object.defineProperty(window, "documentPictureInPicture", { value: pip, configurable: true });
      /* Colours written straight into Spotify's stylesheets, as in 1.3.14: a purple box, the Blend icon under the mouse, a blue
         focus ring, an orange warning, a gradient, a green tick, dark words on a light tag; and somebody's own snippet. */
      await sheet(".s-promo{background-color:#7358ff;background-image:linear-gradient(rgba(180,20,120,.5),#000)}.s-blend path{fill:#65d46e}.s-ring{outline:2px solid #3673d4}.s-warn{color:#ffa42b}" +
        "@media (min-width:1px){.s-on{color:#1ed760}}.s-tag{background:#f79bd2;color:#8400e7}.s-mixed{--x:#000;background:linear-gradient(#084791,var(--x)),#b00d6e;box-shadow:0 0 9px rgba(0,150,191,.67)}.s-var{--tint:#0d72ea;background:var(--tint);caret-color:#e61e32}.s-plain{color:rgb(179,179,179);background:#121212}");
      var mine = document.createElement("style");
      mine.textContent = ".s-snippet{color:#ff0066}";
      document.body.appendChild(mine);
      var painted = document.createElement("div");
      painted.innerHTML = ["promo", "ring", "warn", "on", "tag", "mixed", "var", "plain", "snippet", "late"].map(function (n) { return '<i class="s-' + n + '" id="s-' + n + '">x</i>'; }).join("") + '<svg class="s-blend" width="9" height="9"><path id="s-blend" d="M0 0h9v9H0z"/></svg>';
      document.body.appendChild(painted);
      /* Spotify's lyrics card: "Show more" makes it live (with two more buttons on top), "Show less" a still preview again. */
      var panel = document.getElementById("lyricscard"), pressed = 0, toggle = panel.querySelector("button[label]");
      toggle.addEventListener("click", function () {
        pressed++;
        panel.querySelectorAll(".spotify-top").forEach(function (b) { b.remove(); });
        if (toggle.getAttribute("label") === "Show more") panel.insertAdjacentHTML("afterbegin", '<div class="spotify-top"><button aria-label="Enter full screen"></button><button aria-label="Open in cinema mode"></button></div>');
        toggle.setAttribute("label", toggle.getAttribute("label") === "Show more" ? "Show less" : "Show more");
      });
      document.querySelector(".main-nowPlayingView-container").insertAdjacentHTML("beforeend", '<div data-testid="lyrics-npv-section" id="cappedcard"><div dir="auto">Drift</div><div><button>Learn more</button></div></div>');
      var led_astray = 0;
      document.querySelector("#cappedcard button").addEventListener("click", function () { led_astray++; });
      var told = reporters(), watchers = told.watchers, resized = told.resized, inView = told.inView, wrong = told.wrong;
      await load("../../theme/theme.js");
      await wait(400);
      ok(parseFloat(getComputedStyle(html).getPropertyValue("--nateay-lead")) === 0, "the lyrics go by the song as it's heard: they're no further ahead of it unless somebody asks for that");
      var tones = function (id, part) { return (getComputedStyle(document.getElementById("s-" + id))[part].match(/rgba?\([^)]*\)/g) || []).map(function (c) { return c.match(/[\d.]+/g).map(Number); }); };
      var colourless = function (id, part) { var t = tones(id, part); return t.length > 0 && t.every(function (n) { return n[0] === n[1] && n[1] === n[2]; }); };
      ok(colourless("promo", "backgroundColor") && colourless("promo", "backgroundImage") && colourless("blend", "fill") && colourless("mixed", "boxShadow") && colourless("mixed", "backgroundImage") && colourless("mixed", "backgroundColor"),
        "colours written into Spotify's own stylesheets turn into greys (" + [["promo", "backgroundColor"], ["blend", "fill"], ["mixed", "backgroundColor"]].map(function (x) { return tones(x[0], x[1])[0]; }).join(" / ") + ")");
      ok(colourless("var", "backgroundColor") && colourless("var", "caretColor"), "...also when they come through a variable, or colour something rare (" + tones("var", "backgroundColor")[0] + ")");
      ok(tones("ring", "outlineColor")[0][0] === 244 && tones("on", "color")[0][0] === 244 && colourless("on", "color") && tones("warn", "color")[0][0] >= 196 && colourless("warn", "color"), "...focus rings and what was green are white, warnings easy to read");
      ok(colourless("tag", "color") && tones("tag", "backgroundColor")[0][0] - tones("tag", "color")[0][0] > 90, "...and dark words on a light tag stay dark (" + tones("tag", "color")[0][0] + " on " + tones("tag", "backgroundColor")[0][0] + ")");
      ok(getComputedStyle(document.getElementById("s-plain")).color === "rgb(179, 179, 179)", "...while Spotify's own greys stay as they are");
      ok(getComputedStyle(document.getElementById("s-snippet")).color === "rgb(255, 0, 102)", "a snippet somebody added through the Marketplace keeps its colours");
      await sheet(".s-late{color:#1ed760;border:1px solid #5b90ec}");
      await wait(2300);
      ok(colourless("late", "color") && colourless("late", "borderTopColor"), "a stylesheet Spotify loads later is done too, even when nothing on the page changes with it");
      /* A rule that makes the reading fail: the file is left alone after that, not tried again and again. */
      var reads = 0, real = CSSStyleDeclaration.prototype.getPropertyValue;
      CSSStyleDeclaration.prototype.getPropertyValue = function (name) {
        if (this.parentRule && this.parentRule.selectorText === ".s-bad") { reads++; throw new TypeError("no"); }
        return real.call(this, name);
      };
      await sheet(".s-bad{color:#1ed760}");
      await wait(7000);
      CSSStyleDeclaration.prototype.getPropertyValue = real;
      ok(reads === 1, "a stylesheet that can't be read is tried once, not over and over (" + reads + " times in 7 seconds)");

      /* The song glow: around the cover, not over the whole window. */
      ok(!document.getElementById("nateay-backdrop"), "no glow over the whole window");
      var npvHolder = document.querySelector('[data-testid="cover-art-slot"]').parentElement;
      var bar = document.querySelector('[data-testid="now-playing-widget-v2"]'), barCover = bar.querySelector('[data-testid="cover-art-container"]');
      var glowOf = function (el) { return getComputedStyle(el, "::before").backgroundImage; };
      ok(glowOf(npvHolder).indexOf("18a3a8") >= 0 && getComputedStyle(npvHolder, "::before").filter.indexOf("blur") >= 0 &&
        getComputedStyle(document.querySelector('[data-testid="cover-art-slot"]')).overflow === "hidden",
        "the Now Playing cover glows around it (and keeps its rounded corners)");
      var halo = getComputedStyle(bar, "::before"), b = bar.getBoundingClientRect(), cc = barCover.getBoundingClientRect();
      var whole2 = getComputedStyle(bar), above = document.getElementById("jam").getBoundingClientRect();
      window.scrollTo(0, 0);
      document.getElementById("jam").scrollIntoView({ block: "center" });
      above = document.getElementById("jam").getBoundingClientRect();
      ok(document.elementFromPoint(above.left + 9, above.top + 9) === document.getElementById("jam"), "a pop-up that opens from the player bar isn't cut off at the bar's edge");
      window.scrollTo(0, 0);
      ok(whole2.overflowX === "clip" && whole2.overflowY === "clip" && Math.abs(parseFloat(whole2.overflowClipMargin) - 8) < 0.1, "the little cover's glow stays inside the bar (8 px around the song)");
      b = bar.getBoundingClientRect(); cc = barCover.getBoundingClientRect();
      ok(glowOf(bar).indexOf("18a3a8") >= 0 &&
        Math.abs(b.left + parseFloat(halo.left) - cc.left) < 0.6 && Math.abs(b.top + parseFloat(halo.top) - cc.top) < 0.6 &&
        Math.abs(parseFloat(halo.width) - cc.width) < 0.6, "the player's little cover glows around it too, uncropped");
      var fade = getComputedStyle(npvHolder, "::before");
      ok(params.get("reduced") ? parseFloat(fade.transitionDuration) === 0 : /background/.test(fade.transitionProperty) && parseFloat(fade.transitionDuration) >= 0.5, "the glow fades from one song's cover to the next (at once with reduced motion)");
      img.src = cover("#7b2cbf");
      await wait(2500);
      settle();
      ok(glowOf(npvHolder).indexOf("7b2cbf") >= 0 && glowOf(bar).indexOf("7b2cbf") >= 0, "a new song brings its own glow");
      img.remove();
      await wait(2500);
      ok(html.getAttribute("data-nateay-cover") === "none" && getComputedStyle(npvHolder, "::before").content === "none" &&
        getComputedStyle(bar, "::before").content === "none", "no cover: no glow");

      ok(document.querySelector(".Root__globalNav form input").placeholder === "search", "the search box reads $ search");
      ok(document.querySelectorAll('[data-testid="home-page"] > .nateay-sky').length === 1, "Home has one sky");
      ok(html.getAttribute("data-nateay-phase") === "day", "the phase is set (noon: day)");
      var home = document.querySelector('[data-testid="home-page"]');
      ok(getComputedStyle(home, "::before").content.indexOf("HOME") < 0, "with the script, the still banner is gone");
      var homeSky = document.querySelector('[data-testid="home-page"] > .nateay-sky');
      ok(homeSky.getBoundingClientRect().height >= 319.5, "Home's sky takes more of the screen (at least 320 px tall)");
      ok(same(px(homeSky.querySelector(".nateay-sky-greeting")), led(40)), "the greeting is bigger LED (40 px)");
      var skyBox = homeSky.getBoundingClientRect(), inset = function () { return homeSky.querySelector(".nateay-sky-greeting").getBoundingClientRect().left - skyBox.left; };
      var content = home.querySelector(".main-home-content");
      content.style.cssText = "margin-left: 76px; padding-left: 40px";
      window.nateayRedraw();
      ok(Math.abs(inset() - 116) < 1, "the greeting starts where Home's content does, also when Spotify centres it (" + Math.round(inset()) + ")");
      content.style.cssText = "";
      var st = window.nateayState, canvas = document.querySelector(".nateay-sky canvas");
      var cells = function (sky) {
        var c = sky.querySelector("canvas"), r = c.getBoundingClientRect(), box = sky.getBoundingClientRect();
        return { x: r.width / c.width / pixel(), y: r.height / c.height / pixel(), covers: r.width >= box.width - 1.1 && r.height >= box.height - 1.1 };
      };
      var grid = cells(homeSky);
      ok(whole(grid.x) && same(grid.x, grid.y) && grid.covers, "every sky cell is a whole number of screen pixels, and the picture fills its box (" + grid.x.toFixed(3) + " by " + grid.y.toFixed(3) + ")");
      ok(getComputedStyle(homeSky.querySelector("canvas")).position === "absolute", "the picture is out of the layout, so it can't push its box wider");
      ok(same(parseFloat(getComputedStyle(html).getPropertyValue("--nateay-px")), pixel()), "the stylesheet knows how big a screen pixel is");
      var stars = getComputedStyle(document.body, "::before"), field = /viewBox='0 0 (\d+) (\d+)'/.exec(stars.backgroundImage);
      ok(field && whole(parseFloat(stars.backgroundSize) / field[1] / pixel()), "the stars behind the top bar are whole screen pixels too");
      ok(stars.position === "fixed" && stars.top === "0px" && parseFloat(stars.height) <= 64 && parseFloat(stars.height) > 40, "stars only behind the top bar: in the gaps between panels a lone one looks like a dead pixel (" + stars.height + ")");
      var sun = pixelsOf(canvas).getImageData(Math.floor(st.sun.x * canvas.width), Math.floor(st.sun.y * canvas.height), 1, 1).data;
      ok(sun[0] === 244 && sun[1] === 244 && sun[2] === 244, "noon: the sun is drawn in Tab's white");
      ok(/GOOD AFTERNOON/.test(document.querySelector(".nateay-sky").textContent), "noon: GOOD AFTERNOON");

      /* Page headers: the whole picture, the title beside it with no box around it, over a dark blur of the same picture that
         melts into the page's black. */
      document.querySelectorAll(".nateay-test-header").forEach(function (h) {
        var title = h.querySelector("h1"), text = h.querySelector(".main-entityHeader-headerText");
        var lines = title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight);
        ok(getComputedStyle(title).fontFamily.indexOf('"Nateay LED"') === 0 && title.scrollWidth <= text.clientWidth && lines <= 2.05,
          "title " + JSON.stringify(title.textContent.slice(0, 16)) + ": LED, inside the header, at most 2 lines");
      });
      var room = function (el) { var g = getComputedStyle(el); return parseFloat(g.lineHeight) / parseFloat(g.fontSize); };
      for (const [name, tongue] of [["\u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35\u0e15\u0e2d\u0e19\u0e40\u0e0a\u0e49\u0e32", "Thai"], ["\u0939\u093f\u0928\u094d\u0926\u0940 \u0917\u0940\u0924", "Hindi"], ["\u0645\u064f\u062d\u064e\u0645\u0651\u064e\u062f", "vowelled Arabic"], ["\u0110\u01b0\u1eddng \u0111\u1ebfn b\u1ebfn", "Vietnamese"]]) {
        var high = header({ title: name });
        document.querySelector(".Root__main-view main").appendChild(high);
        await wait(150);
        ok(room(high.querySelector("h1")) >= 1.5, "a title in " + tongue + " has room above and below its letters (" + room(high.querySelector("h1")).toFixed(2) + ")");
        high.remove();
      }
      var plain = header({ title: "\u00c9t\u00e9 \u0439 \u03ac" });
      document.querySelector(".Root__main-view main").appendChild(plain);
      await wait(150);
      ok(room(plain.querySelector("h1")) < 1.2, "accents the LED font has don't spread the lines (" + room(plain.querySelector("h1")).toFixed(2) + ")");
      plain.remove();
      ok(roomy(document.querySelector(".nateay-test-header h1")) && roomy(document.querySelector("#artist .main-entityHeader-title > span")) && roomy(document.querySelector("#npvx .nateay-song")),
        "É keeps its accent in page titles, artists' names and in the big view");
      var first = document.querySelector(".nateay-test-header"), pic = first.querySelector(".main-entityHeader-imageContainer img");
      /* The title grows with the page. 57.6 px is its size on a page as wide as the one the layout was chosen on. */
      var wide = px(document.querySelector("#wideheader h1")), medium = px(first.querySelector("h1"));
      ok(same(wide, params.get("zoom") ? 57.6 : 50) && medium >= 35, "a playlist's title stands up to its cover in a medium window too (" + medium + " px beside a " + Math.round(pic.getBoundingClientRect().width) + " px cover; " + wide + " px on a wide page)");
      ok(getComputedStyle(document.getElementById("flare")).display === "none", "no lens flare over a mixed playlist's cover");
      /* The cover in an even frame on the left, the label, title and details in one block centred against it. */
      var p = pic.getBoundingClientRect(), text = first.querySelector(".main-entityHeader-headerText"), f = first.getBoundingClientRect();
      var inked = function (e) { var range = document.createRange(); range.selectNodeContents(e); return range.getBoundingClientRect(); };
      var label = inked(first.querySelector(".main-entityHeader-pretitle")), title = inked(first.querySelector("h1")), details = inked(first.querySelector(".main-entityHeader-metaData")), size = px(first.querySelector("h1"));
      ok(Math.abs(p.width - p.height) < 1 && p.width >= 135 && p.width <= 265 && p.right < label.left, "a playlist's picture shows whole: square, beside its title");
      ok(Math.abs(p.left - f.left - 24) < 1 && Math.abs(p.top - f.top - 24) < 1 && Math.abs(f.bottom - p.bottom) < 1,
        "the cover is framed evenly: 24 px above it and beside it, and Spotify's own 24 px below (" + [p.top - f.top, p.left - f.left, f.bottom - p.bottom].map(Math.round).join(", ") + ")");
      ok(Math.abs((label.top + details.bottom) / 2 - (p.top + p.bottom) / 2) < 4, "the words beside it are centred against it (" + ((label.top + details.bottom - p.top - p.bottom) / 2).toFixed(1) + " px off)");
      ok(Math.abs(label.left - title.left) < 1 && Math.abs(details.left - title.left) < 1 && title.left - p.right >= 28 && title.left - p.right <= 44, "...and share one left edge");
      var over = title.top + 0.122 * size - label.bottom, under = details.top - (title.top + 0.8 * size); /* from the letters themselves, not their line */
      ok(Math.abs(over - under) < 6 && over > 8, "the title sits halfway between the label and the details (" + over.toFixed(1) + " px above, " + under.toFixed(1) + " below)");
      var gaps = function (id, above, below) {
        var h = document.getElementById(id), t = inked(h.querySelector(".main-entityHeader-title > *")), z = px(h.querySelector(".main-entityHeader-title > *"));
        return [above ? t.top + 0.122 * z - inked(h.querySelector(above)).bottom : 0, h.querySelector(below).getBoundingClientRect().top - (t.top + 0.8 * z)];
      };
      var show = gaps("show", ".main-entityHeader-pretitle", '[data-testid="entityAuthor"]'), verified = gaps("artist", "", ".spotify-verified");
      ok(Math.abs(show[0] - show[1]) < 6 && verified[1] >= 18, "a podcast's author and an artist's Verified line keep the same distance (" + show.map(Math.round).join(", ") + "; " + Math.round(verified[1]) + ")");
      var box = getComputedStyle(text), frame = getComputedStyle(first);
      ok(box.backgroundColor === "rgba(0, 0, 0, 0)" && box.borderTopWidth === "0px" && box.backdropFilter === "none" && frame.borderTopWidth === "0px" && frame.borderTopLeftRadius === "0px" &&
        frame.marginLeft === "0px" && f.left === first.parentElement.getBoundingClientRect().left, "no box around the title, and none around the header");
      var halo = getComputedStyle(first.querySelector(".main-entityHeader-imageContainer"), "::before");
      ok(first.style.getPropertyValue("--nateay-header-cover").indexOf("ff7a3d") >= 0 && halo.backgroundImage.indexOf("ff7a3d") >= 0 && halo.filter.indexOf("blur") >= 0 &&
        [halo.left, halo.top, halo.right, halo.bottom].every(function (v) { return v === "0px"; }), "the cover glows evenly around itself, like the playing song's");
      ok(getComputedStyle(first, "::before").content === "none", "and nothing else behind the header: no lopsided wash across the page");
      ok(getComputedStyle(document.getElementById("under")).backgroundColor === "rgba(0, 0, 0, 0)", "the songs' own black block is clear, so nothing cuts the fade short");
      ok(getComputedStyle(first.querySelector(".main-entityHeader-metaData span")).color === "rgb(196, 196, 196)", "the details under the title are light enough to read on a picture");
      var nh = document.getElementById("narrowheader"), np = nh.querySelector(".main-entityHeader-imageContainer").getBoundingClientRect();
      var nc = nh.querySelector(".main-entityHeader-headerText"), ncr = nc.getBoundingClientRect(), nhr = nh.getBoundingClientRect();
      ok(ncr.top >= np.bottom - 0.5 && Math.abs(np.left - nhr.left - 24) < 1 && ncr.width >= nhr.width - 60 && nc.scrollWidth <= nc.clientWidth + 1 &&
        ncr.bottom <= nhr.bottom + 0.5, "in a narrow window the picture sits above a full-width title, nothing cut off");

      /* Artist pages: the photo is the header. The name sits low on the left over a fade to black, never over the face. */
      var artist = document.getElementById("artist"), ar = artist.getBoundingClientRect(), name = artist.querySelector(".main-entityHeader-title > span").getBoundingClientRect();
      var hold = document.getElementById("photoholder").getBoundingClientRect(), fade = getComputedStyle(artist, "::before");
      ok(getComputedStyle(artist.querySelector(".main-entityHeader-title > span")).fontFamily.indexOf('"Nateay LED"') === 0, "an artist name (a span, not an h1) is LED too");
      ok(!artist.querySelector(".nateay-sky") && getComputedStyle(artist).backgroundColor === "rgba(0, 0, 0, 0)" && ar.height >= 319.5 && Math.abs(hold.height - ar.height) < 1,
        "an artist's photo fills a tall header (" + Math.round(ar.height) + " px, the photo " + Math.round(hold.height) + ")");
      ok(name.top > ar.top + ar.height * 0.5 && Math.abs(name.left - ar.left - 24) < 1.1, "the artist's name sits low on the left, clear of the face");
      ok(/linear-gradient/.test(fade.backgroundImage) && /rgb\(0, 0, 0\)( 100%)?\)$/.test(fade.backgroundImage) && fade.filter === "none", "the photo fades to black at the bottom");
      ok(parseFloat((/brightness\(([\d.]+)\)/.exec(getComputedStyle(document.getElementById("photo")).filter) || [0, 1])[1]) >= 0.85, "the photo keeps its light");

      var small = document.getElementById("narrowartist"), sr = small.getBoundingClientRect(), last = small.querySelector(".main-entityHeader-title ~ span").getBoundingClientRect();
      ok(!small.querySelector(".nateay-sky") && sr.bottom - last.bottom > 20 && sr.bottom - last.bottom < 40 && Math.abs(last.left - sr.left - 24) < 1.1,
        "...also in a narrow window, where the name stays at the bottom of the photo (" + Math.round(sr.bottom - last.bottom) + " px from its edge)");

      /* Spotify's colour washes: anything it hands a set of colours to paints black instead. */
      var washed = ["photowash", "overscroll"].map(function (id) { return document.getElementById(id); }).concat([].slice.call(document.querySelectorAll(".spotify-wash"))).filter(function (e) {
        var w = getComputedStyle(e), colours = (w.backgroundColor + w.backgroundImage).match(/rgba?\([^)]*\)/g) || [];
        return colours.some(function (v) { var n = v.match(/[\d.]+/g).map(Number); return (n[3] === undefined || n[3] > 0) && Math.max(n[0], n[1], n[2]) > 0; });
      });
      ok(washed.length === 0, "no page is washed in a cover's colour (" + washed.length + " still are)");

      /* Pages with nothing to show get the sky, with the title up in it, over the mountains and not on them. */
      ok(document.querySelectorAll("#liked .nateay-sky").length === 1, "Liked Songs' header gets the sky");
      ok(document.querySelectorAll("#nopic .nateay-sky").length === 1, "a header with no picture gets the sky");
      ok(document.querySelectorAll("#hub .nateay-sky").length === 1, "a header with no picture slot and no photo (a podcast hub) gets the sky");
      ["liked", "nopic", "hub", "narrowhub"].forEach(function (id) {
        var h = document.getElementById(id), r = h.getBoundingClientRect(), t = h.querySelector(".main-entityHeader-headerText"), m = h.querySelector(".main-entityHeader-metaData").getBoundingClientRect();
        ok(m.bottom < r.top + r.height * 0.62 && getComputedStyle(h.querySelector(".main-entityHeader-title")).textShadow !== "none" && Math.abs(t.getBoundingClientRect().left - r.left - 24) < 1,
          id + ": the title is up in the sky, outlined, clear of the mountains (" + ((m.bottom - r.top) / r.height).toFixed(2) + ")");
      });
      ok(document.querySelectorAll(".nateay-test-header .nateay-sky").length === 0, "headers with pictures keep them");
      html.style.setProperty("--nateay-grey-covers", "1");
      ok(getComputedStyle(document.querySelector("#card img")).filter === "grayscale(1)" &&
        getComputedStyle(document.querySelector('[data-testid="now-playing-widget-v2"] img') || document.body).filter === "none",
        "grey covers dial: cards go grey, the playing cover doesn't");
      html.style.removeProperty("--nateay-grey-covers");

      /* The player shows the song and the artist, nothing added before or after. */
      var link = document.querySelector('[data-testid="context-item-link"]');
      var byline = document.querySelector('[data-testid="now-playing-widget-v2-byline"]');
      ok(getComputedStyle(link, "::before").content === "none" && getComputedStyle(byline, "::after").content === "none" &&
        !link.hasAttribute("data-nateay-symbol") && !byline.hasAttribute("data-nateay-change"),
        "the player: just the song and the artist, nothing added");
      ok(getComputedStyle(document.querySelector('[data-testid="context-item-info-quality"] button')).color === "rgb(154, 154, 154)",
        "the sound quality line (Lossless) is grey like the artist, so only the song is white");

      ok(document.querySelectorAll("#npvx canvas.nateay-watch-sky").length === 1, "the expanded Now Playing view becomes the night watch");
      var chosen = document.querySelector('#npvx button[aria-checked="true"]');
      ok(getComputedStyle(chosen).backgroundColor === "rgb(244, 244, 244)" && getComputedStyle(chosen.querySelector("svg")).fill === "rgb(0, 0, 0)",
        "the chosen view mode is Tab's white with a black icon, not the song's colour");
      ok(parseFloat(getComputedStyle(chosen).borderTopLeftRadius) === 8, "...and a rounded square, like every other chosen thing");
      var from = document.getElementById("fromplaylist");
      ok(getComputedStyle(from).fontFamily.indexOf('"Nateay LED"') === 0 && same(px(from), led(20)) && roomy(from), "the full-screen view names the playlist in LED, like the side panel");
      var other = getComputedStyle(document.querySelector('#npvx button[aria-label="Show lyrics"]'));
      ok(other.color === "rgb(196, 196, 196)" && other.backgroundColor === "rgb(0, 0, 0)" && other.borderTopColor === "rgb(244, 244, 244)",
        "the view's other buttons are grey, not tinted by the song");
      ok(document.querySelectorAll("#lyricsview .nateay-watch-sky").length === 0, "lyrics mode stays the lyrics board, no sky");

      /* Sharp at any zoom: LED dots and sky cells are whole screen pixels. */
      var sizes = [px(document.getElementById("shelf")), px(homeSky.querySelector(".nateay-sky-greeting")),
        px(document.querySelector(".main-yourLibraryX-header h1"), "::before"), px(document.querySelector("#npvx .nateay-song"))];
      document.querySelectorAll('[data-testid="entityTitle"] h1').forEach(function (h) { sizes.push(px(h)); });
      ok(sizes.every(function (s) { return whole(s / 10 / pixel()); }), "every LED dot is a whole number of screen pixels (sizes " + sizes.join(", ") + ")");
      ok(same(sizes[0], led(20)) && same(sizes[2], led(20)), "LED headings are 20 px");

      window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 20, 0).getTime();
      window.nateayRedraw();
      var watch = document.querySelector("#npvx canvas.nateay-watch-sky"), ws = window.nateayState;
      var lit = pixelsOf(watch).getImageData(Math.floor(ws.moon.x * watch.width), Math.floor((ws.moon.y - 0.08) * watch.height),
        Math.floor(0.09 * watch.height), Math.floor(0.16 * watch.height)).data, top = 0;
      for (var k = 0; k < lit.length; k += 4) top = Math.max(top, lit[k]);
      ok(top >= 214, "night watch at 8 pm: the moon's lit side is drawn white (" + [top, watch.width, watch.height, ws.moon.x.toFixed(2), ws.moon.y.toFixed(2)].join(", ") + ")");

      /* The LED lyrics board. */
      var now = getComputedStyle(document.getElementById("lyric-now")), next = getComputedStyle(document.getElementById("lyric-next"));
      ok(now.fontFamily.indexOf('"Nateay LED"') === 0 && now.color === "rgb(244, 244, 244)", "LED lyrics board: the sung line is LED and Tab's white");
      ok(/\d+px/.test(getComputedStyle(document.getElementById("lyric-now"), "::highlight(nateay-lit)").textShadow), "LED lyrics board: the sung line glows like a lit LED");
      ok(next.color === "rgb(110, 110, 110)", "LED lyrics board: lines to come are dim but easy to read ahead (" + next.color + ")");
      var line = px(document.getElementById("lyric-now"));
      ok(line <= 32 && line > 32 - 10 * pixel() - 0.03 && whole(line / 10 / pixel()), "LED lyrics board: Spotify's size rounded down to whole dots (32 px becomes " + line + " px)");
      /* The sign's unlit dots: one grid behind the song, every letter's own dots on it. `box` draws the grid (or its ::before
         does); returns how far (px) each line is off the grid, at worst. */
      var offGrid = function (box, pseudo, lines) {
        var g = getComputedStyle(box, pseudo || null), r = box.getBoundingClientRect(), dot = parseFloat(g.backgroundSize.split(",").pop());
        if (g.backgroundImage.indexOf("svg") < 0 || !(dot > 0)) return 999;
        var x = r.left + parseFloat(pseudo ? g.left : g.paddingLeft), y = r.top + parseFloat(pseudo ? g.top : g.paddingTop) - (pseudo ? 0 : box.scrollTop);
        if (!pseudo && g.backgroundAttachment.split(", ").pop() !== "local") return 998; /* the dots have to scroll with the words */
        return Math.max.apply(null, lines.map(function (id) {
          var line = document.getElementById(id), at = line.getBoundingClientRect(), off = function (d) { return Math.abs(d / dot - Math.round(d / dot)) * dot; };
          return Math.max(off(at.left - x), off(at.top - y), Math.abs(dot - px(line) / 10) * 10);
        }));
      };
      var credits = getComputedStyle(document.getElementById("credits"));
      ok(credits.fontSize === "12px" && credits.fontFamily.indexOf('"Nateay Mono"') === 0 && credits.textTransform === "none" && credits.color === "rgb(154, 154, 154)" && credits.textShadow === "none",
        "who the lyrics come from stays small print under the song, not one more giant line (" + credits.fontSize + ")");
      var holder = document.getElementById("lyricholder"), sign = getComputedStyle(holder, "::before");
      var strays = [offGrid(holder, "::before", ["lyric-past", "lyric-now", "lyric-next"]), offGrid(document.querySelector("#lyricscard .spotify-lines"), "", ["cardline", "cardline2", "cardline3"]),
        offGrid(document.querySelector("#livecard .spotify-lines"), "", ["live-past", "live-now", "live-next"])];
      ["#lyricscard .spotify-lines", "#livecard .spotify-lines"].forEach(function (id) {
        var g = getComputedStyle(document.querySelector(id)), shade = g.backgroundImage.split("url(")[0], stops = (shade.match(/rgba?\([^)]*\)/g) || []).map(function (c) { var n = c.match(/[\d.]+/g).map(Number); return n[3] === undefined ? 1 : n[3]; });
        var tall = parseFloat(g.backgroundSize.split(", ")[0].split(" ")[1]);
        ok(/^linear-gradient/.test(shade) && stops[0] === 1 && stops[stops.length - 1] === 0 && stops.every(function (a, i) { return !i || a < stops[i - 1] && stops[i - 1] - a < 0.35; }) && tall >= 56 && g.backgroundAttachment.indexOf("scroll") === 0,
          id.slice(1, 10) + ": the unlit dots come up slowly out of the black strip above them, no hard edge (over " + tall + " px)");
      });
      ok(strays.every(function (v) { return v < 0.1; }), "the lyrics are a real LED sign: every letter's dots land on the grid of unlit ones (at most " + strays.map(function (v) { return v.toFixed(2); }).join(", ") + " px off)");
      ok(whole(parseFloat(sign.backgroundSize.split(",").pop()) / pixel()) && getComputedStyle(holder).isolation === "isolate" && sign.zIndex === "-1" && /linear-gradient/.test(sign.backgroundImage),
        "the big sign's grid lies over Spotify's black layer, under the words, and melts into the black at the sides");
      ok((sign.backgroundImage.match(/linear-gradient/g) || []).length === 2 && /linear-gradient\((?!90deg)/.test(sign.backgroundImage), "...and above the first line and below the last one");
      ok(["lyricholder", "lyric-now"].every(function (id) { return document.getElementById(id).offsetParent === document.getElementById(id === "lyricholder" ? "lyricsview" : "lyricholder"); }) &&
        document.getElementById("live-now").offsetParent.contains(document.getElementById("livecard")), "the grid doesn't move what Spotify measures to scroll to the sung line");
      var cardLine = document.getElementById("cardline"), cardLabel = document.getElementById("cardlabel"), cardButton = document.getElementById("cardbutton");
      ok(same(px(cardLine), led(20)) && getComputedStyle(cardLine).fontFamily.indexOf('"Nateay LED"') === 0 &&
        [cardLabel, cardButton].every(function (e) { return px(e) === 11 && getComputedStyle(e).fontFamily.indexOf('"Nateay Mono"') === 0; }),
        "the Now Playing lyrics card: lines in LED at 20 px, its label and button in mono capitals at 11 px");
      /* Spotify gives every button a layer of its own. */
      document.head.appendChild(document.createElement("style")).textContent = ".spotify-lift { will-change: transform; }";
      var lifted = ["buttonTertiary", "buttonPrimary", "buttonSecondary"].map(function (kind) {
        var button = document.querySelector(".Root__main-view").appendChild(document.createElement("button"));
        button.className = "spotify-lift e-101111-legacy-button";
        button.setAttribute("data-encore-id", kind);
        var will = getComputedStyle(button).willChange;
        button.remove();
        return will;
      });
      ok(lifted.join() === "auto,auto,auto", "buttons don't lie on layers of their own, which the browser goes through for every picture it draws (" + lifted.join(", ") + ")");
      var tone = function (id) { return getComputedStyle(document.querySelector("#" + id + " > div")).color; };
      ok(tone("live-now") === "rgb(244, 244, 244)" && tone("live-next") === "rgb(110, 110, 110)" && tone("live-past") === "rgb(84, 84, 84)",
        "the Now Playing lyrics card, expanded: the line being sung is white, the others dim (" + ["live-past", "live-now", "live-next"].map(tone).join(", ") + ")");
      ok(["lyricscard", "livecard"].every(function (id) { return getComputedStyle(document.getElementById(id)).backgroundColor === "rgb(0, 0, 0)"; }),
        "the lyrics card is solid, so a Canvas video's edge can't show through it");
      ok(document.getElementById("lyrics").getAttribute("data-nateay-lyrics") === "synced", "timed lyrics are marked as a board that follows the song");
      ok(document.getElementById("lyrics-static").getAttribute("data-nateay-lyrics") === "static" &&
        getComputedStyle(document.getElementById("lyric-static")).color === "rgb(196, 196, 196)",
        "lyrics with no timings show every line lit, not a dark board");

      /* The side panel's lyrics follow the song without pressing "Show more" at every start. */
      var ripple = function () { document.body.appendChild(document.createElement("b")); return wait(200); };
      ok(pressed === 1 && toggle.getAttribute("label") === "Show less", "the side panel's lyrics are opened up by themselves, once (" + pressed + ")");
      panel.querySelectorAll(".spotify-top").forEach(function (b) { b.remove(); });
      toggle.setAttribute("label", "Show more");
      await ripple();
      ok(pressed === 2, "...and again if Spotify itself puts the preview back (" + pressed + ")");
      toggle.click();
      await ripple();
      await ripple();
      ok(pressed === 3 && toggle.getAttribute("label") === "Show more", "...but whoever presses \"Show less\" keeps it that way (" + pressed + ")");
      ok(led_astray === 0, "a card that only offers to upgrade is never pressed");
      document.getElementById("cappedcard").remove();

      await menuTests(ok);
      await viewTests(ok, !!params.get("reduced"), resized);
      await changeTests(ok, !!params.get("reduced"));
      await timeTests(ok, !!params.get("reduced"));
      await lyricTests(ok, !!params.get("reduced"));
      await besideTests(ok, !!params.get("reduced"), resized);
      await verseTests(ok, !!params.get("reduced"), resized);

      /* The mini player: a page of its own, so the theme has to go in there by itself. */
      var frame = document.createElement("iframe");
      frame.width = frame.height = 300;
      document.body.appendChild(frame);
      var mini = frame.contentWindow, md = mini.document;
      md.body.innerHTML = '<div class="encore-dark-theme encore-small-devices-theme"><div><button id="dot" style="background: rgb(249, 96, 87); border-radius: 50%; width: 12px; height: 12px"><svg width="6" height="6"><path d="M0 0h6v6H0z"/></svg></button><button aria-label="Settings"></button></div>' +
        '<div style="--background-image-url: url(&quot;' + cover("#724841") + '&quot;)"><div data-testid="pip-hover-element" id="stage" style="--background-base: #724841FF; --background-base-min-contrast: #BD8D86FF; position: relative; overflow: hidden; background-color: var(--background-base); height: 200px"></div>' +
        '<div data-testid="context-item-info-title" class="e-101111-text encore-text-title-small" id="song" style="font: 700 20px serif"><a style="font: inherit">Not Again</a></div><div data-testid="context-item-info-subtitles" class="encore-text-body-small encore-internal-color-text-subdued" id="who" style="color: var(--text-subdued)">Adichu</div>' +
        '<button aria-label="Disable shuffle" id="shuffle" style="--text-bright-accent: var(--extracted-text-bright-accent, #1db954); color: var(--text-bright-accent)"></button><button data-testid="control-button-playpause" id="tile"><span class="e-101111-button-primary__inner"><svg width="24" height="24"></svg></span></button></div></div>';
      var enter = new Event("enter");
      enter.window = mini;
      pip.window = mini;
      pip.dispatchEvent(enter);
      await wait(900);
      var of = function (id, pseudo) { return mini.getComputedStyle(md.getElementById(id), pseudo || null); };
      ok(of("stage").backgroundColor === "rgb(0, 0, 0)" && of("stage", "::before").backgroundImage.indexOf("724841") >= 0 && of("stage", "::before").filter.indexOf("blur") >= 0,
        "mini player: black, with the cover glowing behind itself, not a block of its colour");
      ok(of("song").fontFamily.indexOf('"Nateay LED"') === 0 && whole(parseFloat(of("song").fontSize) / 10 / pixel()) && mini.getComputedStyle(md.querySelector("#song a")).fontFamily.indexOf('"Nateay LED"') === 0,
        "mini player: the song is a little LED sign (" + of("song").fontSize + ")");
      ok(of("who").color === "rgb(154, 154, 154)" && of("shuffle").color === "rgb(244, 244, 244)" && of("tile").backgroundColor === "rgb(244, 244, 244)" && of("dot").backgroundColor === "rgb(77, 77, 77)",
        "mini player: greys and white only, no green and no red dot (" + [of("who").color, of("shuffle").color, of("dot").backgroundColor].join(" ") + ")");
      ok(mini.getComputedStyle(md.body, "::before").content === "none", "mini player: no stars painted over it");
      md.getElementById("who").insertAdjacentHTML("afterend", '<i class="s-gear" id="gear">x</i>');
      await sheet(".s-gear{color:#1ed760}", md);
      document.body.appendChild(document.createElement("b"));
      await wait(200);
      ok(of("gear").color === "rgb(244, 244, 244)", "mini player: colours in its own stylesheets go too (" + of("gear").color + ")");
      frame.remove();

      /* Home sometimes fails to load (Spicetify's loader trips one of its parts) and only a reload brings it back: the theme does
         that by itself. The little Spotify here stays broken, so exactly two loads also means it doesn't go round in circles. */
      var broken = await visits(TROUBLE, 3000), healthy = await visits('<section data-testid="home-page"><h1>Home</h1></section>', 1500);
      var empty = await visits('<section data-testid="playlist-page"><div><svg style="--encore-icon-height: 64px"></svg><h1 class="e-101111-text">Songs you like will appear here</h1><p>Save songs.</p><button>Find songs</button></div></section>', 1500);
      ok(broken === 2, "when Home fails to load the page reloads by itself, once (" + broken + " loads)");
      ok(healthy === 1 && empty === 1, "a page that works, or an empty playlist, is never reloaded (" + healthy + ", " + empty + ")");

      /* Motion: the picture moves by itself, unless the Mac asks for less motion or the dial is 0. */
      var snap = function () { var v = document.querySelector('[data-testid="home-page"] > .nateay-sky canvas'); return Array.from(pixelsOf(v).getImageData(0, 0, v.width, v.height).data).join(); };
      var still = snap();
      await wait(1500);
      ok(params.get("reduced") ? snap() === still : snap() !== still, "the sky moves, or stays still with reduced motion");
      if (!params.get("reduced")) {
        window.scrollTo(0, 5000);
        inView(homeSky, false);
        still = snap();
        await wait(1500);
        ok(snap() === still, "scrolled out of view, the sky rests");
        window.scrollTo(0, 0);
        inView(homeSky, true);
        await wait(500);
        ok(snap() !== still, "...and moves again when it's back in sight");
      }
      html.style.setProperty("--nateay-motion", "0");
      window.nateayRedraw();
      still = snap();
      await wait(1500);
      ok(snap() === still, "motion dial at 0: the sky is still");
      html.style.removeProperty("--nateay-motion");
      window.nateayRedraw();

      /* Zooming (Cmd + and -) changes the size of a screen pixel: everything re-snaps by itself. */
      var before = window.devicePixelRatio;
      Object.defineProperty(window, "devicePixelRatio", { value: 1.6, configurable: true });
      window.dispatchEvent(new Event("resize"));
      await wait(400);
      var zoomed = document.querySelector('[data-testid="home-page"] > .nateay-sky'), after = cells(zoomed);
      ok(whole(after.x) && whole(after.y) && whole(px(zoomed.querySelector(".nateay-sky-greeting")) / 10 / pixel()), "after zooming, sky cells and LED dots are whole screen pixels again");
      Object.defineProperty(window, "devicePixelRatio", { value: before, configurable: true });
      window.dispatchEvent(new Event("resize"));
      await wait(400);

      if (params.get("reduced")) {
        window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 16, 40).getTime();
        var later = visits(TROUBLE, 45000, 40000);
        await wait(61000);
        ok(await later === 1, "a page that fails later on, while Spotify is in use, isn't reloaded behind the listener's back (" + (await later) + ")");
        ok(window.nateayState.phase === "dusk", "the sky redraws by itself every minute (" + window.nateayState.phase + ")");
      }

      /* What Spotify does to that view while music plays (read in its scripts): after a few seconds without the mouse it takes the
         screen's lasting class away; in real full screen it has no "Minimize" button; a music video takes the screen itself. */
      var viewed = document.getElementById("npvx"), stage = viewed.querySelector("._globalTranslateSubtitlesForBelowFoldCards"), stir = function () { document.body.appendChild(document.createElement("b")); return wait(200); };
      var watching = function () { var w = stage.querySelector(".nateay-watch"); return !!w && w.getBoundingClientRect().height > 50 && Math.abs(w.getBoundingClientRect().top - stage.getBoundingClientRect().top) < 1; };
      stage.classList.remove("_globalTranslateSubtitlesForBelowFoldCards");
      await stir();
      ok(watching(), "the night watch stays when the mouse rests and Spotify's buttons fade");
      viewed.querySelectorAll('button[aria-label="Minimize Now Playing view"]').forEach(function (b) { b.remove(); });
      await stir();
      ok(watching(), "...and in real full screen, where there's no button to minimize");
      stage.classList.add("_globalTranslateSubtitlesForBelowFoldCards");
      await stir();
      ok(watching() && stage.querySelectorAll(".nateay-watch").length === 1, "...and there's still just one when the mouse moves again");
      stage.insertAdjacentHTML("afterbegin", '<div class="VideoPlayer__container"><video></video></div>');
      await stir();
      ok(!stage.querySelector(".nateay-watch"), "a music video or a video podcast is never covered by the sky");
      stage.querySelector(".VideoPlayer__container").remove();
      await stir();
      ok(watching(), "...and the sky is back for the next song");

      ["npvx", "lyricsview"].forEach(function (id) { document.getElementById(id).remove(); }); /* Spotify only ever has one */
      await wait(400);
      window.nateayRedraw();
      ok(document.querySelectorAll(".nateay-watch-sky").length === 0, "closing the view takes the night watch with it");
      window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 12, 0).getTime();
      window.nateayRedraw();
      var fresh = document.createElement("section");
      fresh.setAttribute("data-testid", "home-page");
      fresh.innerHTML = '<div class="main-home-content contentSpacing">home again</div>';
      home.replaceWith(fresh);
      await Promise.resolve();
      ok(fresh.querySelector(".nateay-sky canvas").width > 1, "a fresh Home has its sky before it's ever drawn, no blink");
      await wait(600);
      ok(document.querySelectorAll('[data-testid="home-page"] > .nateay-sky').length === 1 && fresh.querySelector(".nateay-sky"),
        "a re-rendered Home gets its sky back, once");
      var sized = fresh.querySelector(".nateay-sky canvas"), wide = sized.style.width;
      fresh.style.display = "none";
      await resized(fresh.querySelector(".nateay-sky"));
      fresh.style.display = "";
      await resized(fresh.querySelector(".nateay-sky"));
      ok(wide && sized.style.width === wide, "hiding Home and showing it again leaves the sky's cells as they were (" + wide + ", then " + (sized.style.width || "nothing") + ")");
      /* The sky is always this very moment's, whatever it was doing when the day went on without it. */
      var hidden = fresh.querySelector(".nateay-sky"), hello2 = hidden.querySelector(".nateay-sky-greeting"), shade = function () { /* how bright and how warm the picture is */
        var c = hidden.querySelector("canvas"), d = pixelsOf(c).getImageData(0, 0, c.width, Math.round(c.height * 0.5)).data, r = 0, b = 0;
        for (var i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; }
        return [Math.round(r / d.length * 4), Math.round((r - b) / d.length * 4)];
      };
      var clockTo = function (h, m) { window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, h, m || 0).getTime(); };
      var noonShade = shade();
      fresh.style.display = "none";
      await resized(hidden);
      clockTo(16, 25);
      window.nateayRedraw();
      fresh.style.display = "";
      watchers.forEach(function (tell) { tell([{ target: hidden }]); });
      ok(shade()[1] > 20 && noonShade[1] === 0 && hello2.textContent === "GOOD AFTERNOON", "a sky that was hidden at noon shows the sunset the moment it's back, not a minute later (warmth " + noonShade[1] + ", then " + shade()[1] + ")");
      var phase = function () { return html.getAttribute("data-nateay-phase"); };
      clockTo(21);
      document.dispatchEvent(new Event("visibilitychange"));
      ok(phase() === "night" && shade()[1] === 0 && hello2.textContent === "GOOD EVENING", "coming back to Spotify's window brings the sky up to date at once (" + phase() + ")");
      clockTo(12);
      window.dispatchEvent(new Event("focus"));
      ok(phase() === "day", "...so does clicking into it (" + phase() + ")");
      clockTo(7, 20);
      await wait(1500);
      ok(phase() === "sunrise" && shade()[1] > 20, "when the clock jumps, as after the Mac has slept, the sky follows within a second or so (" + phase() + ")");
      /* Another time zone: the Mac sets its own when it travels, and the page is told. */
      var here = window.nateayState.sun, realZone = Intl.DateTimeFormat.prototype.resolvedOptions;
      Intl.DateTimeFormat.prototype.resolvedOptions = function () { return Object.assign(realZone.call(this), { timeZone: "Asia/Tokyo" }); };
      window.dispatchEvent(new Event("timezonechange"));
      ok(phase() === "night" && !window.nateayState.sun && here, "in another time zone the sky is that place's at once (" + phase() + ")");
      Intl.DateTimeFormat.prototype.resolvedOptions = realZone;
      window.dispatchEvent(new Event("timezonechange"));
      ok(phase() === "sunrise", "...and back home, home's (" + phase() + ")");
      clockTo(12);
      window.nateayRedraw();
      var hall = document.createElement("section");
      hall.setAttribute("data-testid", "home-page");
      hall.innerHTML = '<div class="spotify-loading"></div>';
      fresh.replaceWith(hall);
      await wait(200);
      ok(!hall.querySelector(".nateay-sky"), "a \"Show all\" page calls itself home while it loads, and doesn't flash the sky");
      hall.innerHTML = '<div class="main-home-content contentSpacing">home</div>';
      await wait(200);
      ok(hall.querySelectorAll(":scope > .nateay-sky").length === 1, "...and Home, with its content, does have it");
      hall.replaceWith(fresh);
      await wait(200);
      /* Headless Chrome draws no frames here, so this checks the rule; the fade itself was measured in Spotify. */
      var hello = getComputedStyle(fresh.querySelector(".nateay-sky-greeting"));
      var sinking = getComputedStyle(fresh.querySelector(".nateay-sky canvas"));
      ok(params.get("reduced") ? sinking.animationName === "none" : /scroll/.test(sinking.animationTimeline) && sinking.animationName !== "none", "the sky sinks behind the page as Home scrolls (not with reduced motion)");
      ok(/scroll/.test(hello.animationTimeline) && hello.animationRangeEnd === "45px" && getComputedStyle(fresh.querySelector(".nateay-sky")).overflowY === "clip",
        "the greeting fades with Home's scrolling, before it slides under the filters");
      ok(wrong.length === 0, "nothing went wrong in the theme's script all this time (" + wrong.slice(0, 3).join("; ") + ")");
    }
  } catch (e) {
    ok(false, "the harness threw: " + e);
  }
  report();
})();
