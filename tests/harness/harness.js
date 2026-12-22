/* The page tests. ?nojs=1 leaves theme.js out; ?reduced=1 runs with reduced motion (run.sh adds Chrome's flag). */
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
(async function () {
  var params = new URLSearchParams(location.search), out = [], html = document.documentElement;
  function ok(cond, name) { out.push((cond ? "PASS " : "FAIL ") + name); }
  var img = document.querySelector('[data-testid="now-playing-widget-v2"] img');
  img.src = cover("#18a3a8");
  document.getElementById("npvimg").src = cover("#18a3a8");
  try {
    var ring = getComputedStyle(document.querySelector("#glow circle")), dot = getComputedStyle(document.querySelector("#glow path"));
    ok(ring.stroke === "rgb(244, 244, 244)" && dot.fill === "rgb(244, 244, 244)", "Spotify green written into SVGs turns white");
    ok(["eq", "eqgif"].every(function (id) { return getComputedStyle(document.getElementById(id)).content.indexOf("f4f4f4") >= 0; }),
      "Spotify's green 'now playing' bars (its own picture files) become still white bars");

    ok(getComputedStyle(document.getElementById("tick")).fill === "rgb(244, 244, 244)", "an artist's verified tick is white everywhere, not pale green");

    /* Centring (the stylesheet alone). */
    var homeButton = document.querySelector('.Root__globalNav button[aria-label="Home"]');
    var pill = document.querySelector(".Root__globalNav form input").getBoundingClientRect(), tile = homeButton.getBoundingClientRect();
    ok(Math.abs(tile.height - pill.height) < 0.6 && Math.abs(tile.top - pill.top) < 0.6 && centred(homeButton, homeButton.querySelector("svg")),
      "the Home tile is as tall as the search pill, level with it, its icon centred");
    var playPause = document.querySelector('[data-testid="control-button-playpause"]');
    ok(centred(playPause, playPause.querySelector("svg")), "the play/pause icon sits in the middle of its tile");

    var strip = getComputedStyle(document.getElementById("filterbar"));
    ok(/^rgba\(0, 0, 0, 0\.\d+\)$/.test(strip.backgroundColor) && strip.backdropFilter.indexOf("blur") >= 0,
      "Home's filter bar is dark glass when scrolled, never a playlist's colour (got " + strip.backgroundColor + ")");
    ok(getComputedStyle(document.getElementById("filters")).borderStyle === "none", "no outline around Home's filters: on the sky its edge was a stray line");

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

    if (params.get("nojs")) {
      var stars = getComputedStyle(document.body, "::before");
      ok(stars.position === "fixed" && stars.backgroundImage.indexOf("data:image/svg") >= 0 && stars.opacity === "1",
        "no script: the stars still show");
      var banner = getComputedStyle(document.querySelector('[data-testid="home-page"]'), "::before");
      ok(banner.content.indexOf("HOME") >= 0 && banner.backgroundImage.indexOf("data:image/png") >= 0 && parseFloat(banner.height) >= 320,
        "no script: Home shows the still night and HOME, as big as the live sky");
    } else {
      window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 12, 0).getTime();
      await load("../../theme/theme.js");
      await wait(400);

      /* The song glow: around the cover, not over the whole window. */
      ok(!document.getElementById("nateay-backdrop"), "no glow over the whole window");
      var npvHolder = document.querySelector('[data-testid="cover-art-slot"]').parentElement;
      var bar = document.querySelector('[data-testid="now-playing-widget-v2"]'), barCover = bar.querySelector('[data-testid="cover-art-container"]');
      var glowOf = function (el) { return getComputedStyle(el, "::before").backgroundImage; };
      ok(glowOf(npvHolder).indexOf("18a3a8") >= 0 && getComputedStyle(npvHolder, "::before").filter.indexOf("blur") >= 0 &&
        getComputedStyle(document.querySelector('[data-testid="cover-art-slot"]')).overflow === "hidden",
        "the Now Playing cover glows around it (and keeps its rounded corners)");
      var halo = getComputedStyle(bar, "::before"), b = bar.getBoundingClientRect(), cc = barCover.getBoundingClientRect();
      ok(glowOf(bar).indexOf("18a3a8") >= 0 && uncropped(bar, document.querySelector('[data-testid="now-playing-bar"]')) &&
        Math.abs(b.left + parseFloat(halo.left) - cc.left) < 0.6 && Math.abs(b.top + parseFloat(halo.top) - cc.top) < 0.6 &&
        Math.abs(parseFloat(halo.width) - cc.width) < 0.6, "the player's little cover glows around it too, uncropped");
      img.src = cover("#7b2cbf");
      await wait(2500);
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
      ok(homeSky.getBoundingClientRect().height >= 320, "Home's sky takes more of the screen (at least 320 px tall)");
      ok(px(homeSky.querySelector(".nateay-sky-greeting")) === 40, "the greeting is bigger LED (40 px)");
      var skyBox = homeSky.getBoundingClientRect(), inset = function () { return homeSky.querySelector(".nateay-sky-greeting").getBoundingClientRect().left - skyBox.left; };
      var content = home.querySelector(".main-home-content");
      content.style.cssText = "margin-left: 76px; padding-left: 40px";
      window.nateayRedraw();
      ok(Math.abs(inset() - 116) < 1, "the greeting starts where Home's content does, also when Spotify centres it (" + Math.round(inset()) + ")");
      content.style.cssText = "";
      var st = window.nateayState, canvas = document.querySelector(".nateay-sky canvas");
      var sun = pixelsOf(canvas).getImageData(Math.floor(st.sun.x * canvas.width), Math.floor(st.sun.y * canvas.height), 1, 1).data;
      ok(sun[0] === 244 && sun[1] === 244 && sun[2] === 244, "noon: the sun is drawn in Tab's white");
      ok(/GOOD AFTERNOON/.test(document.querySelector(".nateay-sky").textContent), "noon: GOOD AFTERNOON");

      /* Page headers: the whole picture, beside the title card, over a soft blur of itself. */
      document.querySelectorAll(".nateay-test-header:not(#liked):not(#nopic):not(#artist)").forEach(function (h) {
        var title = h.querySelector("h1"), card = h.querySelector(".main-entityHeader-headerText");
        var lines = title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight);
        ok(getComputedStyle(title).fontFamily.indexOf('"Nateay LED"') === 0 && title.scrollWidth <= card.clientWidth && lines <= 2.05,
          "title " + JSON.stringify(title.textContent.slice(0, 16)) + ": LED, inside its card, at most 2 lines");
      });
      var first = document.querySelector(".nateay-test-header"), pic = first.querySelector(".main-entityHeader-imageContainer img");
      var p = pic.getBoundingClientRect(), c = first.querySelector(".main-entityHeader-headerText").getBoundingClientRect();
      ok(Math.abs(p.width - p.height) < 1 && p.width >= 120 && p.width <= 240 && p.right <= c.left && p.bottom <= first.getBoundingClientRect().bottom,
        "a playlist's picture shows whole: square, beside its title card");
      ok(first.style.getPropertyValue("--nateay-header-cover").indexOf("ff7a3d") >= 0 && glowOf(first).indexOf("ff7a3d") >= 0 &&
        getComputedStyle(first, "::before").filter.indexOf("blur") >= 0, "behind it, the header is a soft blur of the same picture");
      var nh = document.getElementById("narrowheader"), np = nh.querySelector(".main-entityHeader-imageContainer").getBoundingClientRect();
      var nc = nh.querySelector(".main-entityHeader-headerText"), ncr = nc.getBoundingClientRect(), nhr = nh.getBoundingClientRect();
      ok(ncr.top >= np.bottom - 0.5 && np.left - nhr.left < 40 && ncr.width >= nhr.width - 60 && nc.scrollWidth <= nc.clientWidth &&
        ncr.bottom <= nhr.bottom, "in a narrow window the picture sits above a full-width title card, nothing cut off");
      ok(getComputedStyle(document.querySelector("#artist .main-entityHeader-title > span")).fontFamily.indexOf('"Nateay LED"') === 0,
        "an artist name (a span, not an h1) is LED too");
      ok(document.querySelectorAll("#liked .nateay-sky").length === 1, "Liked Songs' header gets the sky");
      ok(document.querySelectorAll("#nopic .nateay-sky").length === 1, "a header with no picture gets the sky");
      ok(document.querySelectorAll(".nateay-test-header:not(#liked):not(#nopic):not(#artist) .nateay-sky").length === 0, "headers with pictures keep them");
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
      ok(document.querySelector("#npvx .nateay-watch-title") && document.querySelector("#npvx .nateay-watch-title").textContent === "Night drive" &&
        getComputedStyle(document.querySelector("#npvx .nateay-watch-title")).fontFamily.indexOf('"Nateay LED"') === 0 &&
        document.querySelector("#npvx .nateay-watch-artist").textContent === "Halcyon", "night watch: the song in LED, the artist under it");
      var chosen = document.querySelector('#npvx button[aria-checked="true"]');
      ok(getComputedStyle(chosen).backgroundColor === "rgb(244, 244, 244)" && getComputedStyle(chosen.querySelector("svg")).fill === "rgb(0, 0, 0)",
        "the chosen view mode is Tab's white with a black icon, not the song's colour");
      var other = getComputedStyle(document.querySelector('#npvx button[aria-label="Show lyrics"]'));
      ok(other.color === "rgb(196, 196, 196)" && other.backgroundColor === "rgb(0, 0, 0)" && other.borderTopColor === "rgb(244, 244, 244)",
        "the view's other buttons are grey, not tinted by the song");
      ok(document.querySelectorAll("#lyricsview .nateay-watch-sky").length === 0, "lyrics mode stays the lyrics board, no sky");

      /* LED text only at multiples of 10 px: its dots are a tenth of the size, so they land on whole pixels. */
      var led = [px(document.getElementById("shelf")), px(homeSky.querySelector(".nateay-sky-greeting")),
        px(document.querySelector(".main-yourLibraryX-header h1"), "::before"), px(document.querySelector("#npvx .nateay-watch-title"))];
      document.querySelectorAll(".nateay-test-header:not(#artist) h1").forEach(function (h) { led.push(px(h)); });
      ok(led.every(function (s) { return s % 10 === 0; }), "LED text only at multiples of 10 px (got " + led.join(", ") + ")");

      window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 20, 0).getTime();
      window.nateayRedraw();
      var watch = document.querySelector("#npvx canvas.nateay-watch-sky"), ws = window.nateayState;
      var lit = pixelsOf(watch).getImageData(Math.floor(ws.moon.x * watch.width), Math.floor((ws.moon.y - 0.08) * watch.height),
        Math.floor(0.09 * watch.height), Math.floor(0.16 * watch.height)).data, top = 0;
      for (var k = 0; k < lit.length; k += 4) top = Math.max(top, lit[k]);
      ok(top >= 214, "night watch at 8 pm: the moon's lit side is drawn white");

      /* The LED lyrics board. */
      var now = getComputedStyle(document.getElementById("lyric-now")), next = getComputedStyle(document.getElementById("lyric-next"));
      ok(now.fontFamily.indexOf('"Nateay LED"') === 0 && now.color === "rgb(244, 244, 244)", "LED lyrics board: the sung line is LED and Tab's white");
      ok(now.textShadow !== "none" && /\d+px/.test(now.textShadow), "LED lyrics board: the sung line glows like a lit LED");
      ok(next.color === "rgb(77, 77, 77)", "LED lyrics board: lines to come are dim but readable");
      ok(px(document.getElementById("lyric-now")) === 30, "LED lyrics board: Spotify's size rounded down to whole dots (32 px becomes 30 px)");
      var cardLine = document.getElementById("cardline"), cardLabel = document.getElementById("cardlabel"), cardButton = document.getElementById("cardbutton");
      ok(px(cardLine) === 20 && getComputedStyle(cardLine).fontFamily.indexOf('"Nateay LED"') === 0 &&
        [cardLabel, cardButton].every(function (e) { return px(e) === 11 && getComputedStyle(e).fontFamily.indexOf('"Nateay Mono"') === 0; }),
        "the Now Playing lyrics card: lines in LED at 20 px, its label and button in mono capitals at 11 px");
      var tone = function (id) { return getComputedStyle(document.querySelector("#" + id + " > div")).color; };
      ok(tone("live-now") === "rgb(244, 244, 244)" && tone("live-next") === "rgb(77, 77, 77)" && tone("live-past") === "rgb(77, 77, 77)",
        "the Now Playing lyrics card, expanded: the line being sung is white, the others dim");
      ok(["lyricscard", "livecard"].every(function (id) { return getComputedStyle(document.getElementById(id)).backgroundColor === "rgb(0, 0, 0)"; }),
        "the lyrics card is solid, so a Canvas video's edge can't show through it");
      ok(document.getElementById("lyrics").getAttribute("data-nateay-lyrics") === "synced", "timed lyrics are marked as a board that follows the song");
      ok(document.getElementById("lyrics-static").getAttribute("data-nateay-lyrics") === "static" &&
        getComputedStyle(document.getElementById("lyric-static")).color === "rgb(196, 196, 196)",
        "lyrics with no timings show every line lit, not a dark board");

      /* Motion: the picture moves by itself, unless the Mac asks for less motion or the dial is 0. */
      var snap = function () { var v = document.querySelector('[data-testid="home-page"] > .nateay-sky canvas'); return Array.from(pixelsOf(v).getImageData(0, 0, v.width, v.height).data).join(); };
      var still = snap();
      await wait(1500);
      ok(params.get("reduced") ? snap() === still : snap() !== still, "the sky moves, or stays still with reduced motion");
      html.style.setProperty("--nateay-motion", "0");
      window.nateayRedraw();
      still = snap();
      await wait(1500);
      ok(snap() === still, "motion dial at 0: the sky is still");
      html.style.removeProperty("--nateay-motion");
      window.nateayRedraw();

      document.getElementById("npvx").remove();
      await wait(400);
      window.nateayRedraw();
      ok(document.querySelectorAll(".nateay-watch-sky").length === 0, "closing the view takes the night watch with it");
      window.NATEAY_DEBUG_TIME = new Date(2026, 11, 16, 12, 0).getTime();
      window.nateayRedraw();
      var fresh = document.createElement("section");
      fresh.setAttribute("data-testid", "home-page");
      fresh.innerHTML = '<div class="main-home-content contentSpacing">home again</div>';
      home.replaceWith(fresh);
      await wait(600);
      ok(document.querySelectorAll('[data-testid="home-page"] > .nateay-sky').length === 1 && fresh.querySelector(".nateay-sky"),
        "a re-rendered Home gets its sky back, once");
      /* Headless Chrome draws no frames here, so this checks the rule; the fade itself was measured in Spotify. */
      var hello = getComputedStyle(fresh.querySelector(".nateay-sky-greeting"));
      ok(/scroll/.test(hello.animationTimeline) && hello.animationRangeEnd === "45px" && getComputedStyle(fresh.querySelector(".nateay-sky")).overflowY === "clip",
        "the greeting fades with Home's scrolling, before it slides under the filters");
    }
  } catch (e) {
    ok(false, "the harness threw: " + e);
  }
  document.getElementById("results").textContent = out.join("\n");
  document.title = "DONE";
})();
