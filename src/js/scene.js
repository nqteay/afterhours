/* The picture: turns skyState (sky.js) into pixels. A dithered night landscape in Tab's black and white: a clean, minimal
   moon, a faint Milky Way, thin clouds, misty mountain ranges, pines along the shore and a lake that mirrors it all.
   It moves gently: stars breathe, clouds drift, the water glitters and now and then a star falls. In the big view the lake goes on to
   the bottom of the screen, and mirrors what stands over it: the song's cover and its words. sceneMake works out everything that holds
   still once; sceneFrame redraws only what moves. Pure functions, no DOM. Lengths are in banner heights (a banner is 1 tall and cols/rows wide), so the picture
   is the same at any pixel size. */

var SCENE_LAKE = 0.77;        /* where the water starts */
var SCENE_MOON_R = 0.092;
var SCENE_SUN_R = 0.062;
var SCENE_SHADES = 14;        /* how many greys the dither mixes */
var SCENE_WARM = [[0, 0, 0, 0], [0.07, 18, 9, 14], [0.2, 58, 24, 24], [0.4, 142, 62, 34], [0.62, 226, 132, 70],
  [0.82, 255, 198, 134], [1, 255, 240, 210]];

/* An 8x8 ordered dither, and the greys on a slightly lifted curve. */
var SCENE_BAYER = (function () {
  var t = new Float32Array(64);
  for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
    var a = x ^ y;
    t[y * 8 + x] = ((((a & 1) << 5) | ((y & 1) << 4) | ((a & 2) << 2) | ((y & 2) << 1) | ((a & 4) >> 1) | ((y & 4) >> 2)) + 0.5) / 64;
  }
  return t;
})();
var SCENE_CURVE = (function () {
  var t = new Float32Array(4097);
  for (var i = 0; i <= 4096; i++) t[i] = Math.pow(i / 4096, 0.92) * (SCENE_SHADES - 1);
  return t;
})();
var SCENE_GREYS = (function () { /* the shades as greys, 0-255 */
  var t = new Uint8Array(SCENE_SHADES + 1);
  for (var i = 0; i <= SCENE_SHADES; i++) t[i] = Math.round(Math.min(SCENE_SHADES - 1, i) * 255 / (SCENE_SHADES - 1));
  return t;
})();
var SCENE_DOTS = (function () { /* light (0-4096) to one of those greys, for each of the 64 places in the dither: SCENE_DOTS[place << 13 | light] */
  var t = new Uint8Array(64 << 13);
  for (var place = 0; place < 64; place++) for (var i = 0; i <= 4096; i++) t[place << 13 | i] = SCENE_GREYS[SCENE_CURVE[i] + SCENE_BAYER[place] | 0];
  return t;
})();
var SCENE_BELL = (function () { /* e to the power of -i / 256, for the light's glitter path */
  var t = new Float32Array(1400);
  for (var i = 0; i < 1400; i++) t[i] = Math.exp(-(i + 0.5) / 256);
  return t;
})();
var SCENE_CLOUD_SPEED = 0.0055;  /* banner heights a second */
var SCENE_SQUASH = 1.75;         /* the lake shows things this much flatter than they are */

var _sceneTable = (function () {
  var t = new Float32Array(512), seed = 20261;
  for (var i = 0; i < 256; i++) { seed = (seed * 16807) % 2147483647; t[i] = t[i + 256] = seed / 2147483647; }
  return t;
})();
var _scenePlaces = Uint8Array.from(_sceneTable.subarray(0, 256), function (v) { return Math.floor(v * 256); });
function _sceneHash(x, y) { return _sceneTable[(_scenePlaces[x & 255] + y) & 255]; }
function _sceneNoise(x, y) {
  var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  var a = _sceneHash(ix, iy), b = _sceneHash(ix + 1, iy), c = _sceneHash(ix, iy + 1), d = _sceneHash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
function _sceneFbm(x, y, octaves) {
  var sum = 0, amp = 0.5, total = 0;
  for (var i = 0; i < octaves; i++) { sum += amp * _sceneNoise(x, y); total += amp; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; amp *= 0.5; }
  return sum / total;
}
function _sceneStep(a, b, v) { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }

/* A mountain range at x: [height, how far x is right of its summit, how clearly that summit stands above the next]. Pointed summits at uneven spots, with
   crooked ridgelines and small foothills between them. */
function _sceneRange(x, seed, gap, tall) {
  var slot = Math.floor(x / gap), best = 0, next = 0, side = 0;
  for (var s = slot - 2; s <= slot + 2; s++) {
    var h = _sceneHash(s + seed * 50, seed), top = (s + 0.5 + (_sceneHash(s + 7, seed + 20) - 0.5) * 0.7) * gap;
    var peak = tall * (0.42 + 0.58 * h), off = x - top, wide = gap * (0.62 + 0.5 * _sceneHash(s + 3, seed + 40));
    /* steep near the summit, easing out below */
    var t = Math.max(0, 1 - Math.abs(off) / wide), rise = peak * (0.55 * t + 0.45 * t * t * t);
    if (rise > best) { next = best; best = rise; side = off; } else next = Math.max(next, rise);
  }
  var rough = (_sceneFbm(x * 9 / gap * 0.5, seed * 9, 5) - 0.5) * tall * 0.34 + (_sceneNoise(x * 60, seed * 3) - 0.5) * tall * 0.045;
  return [Math.max(tall * 0.10, best + rough * (0.35 + best / tall)), side, _sceneStep(0, 0.045, best - next)];
}

/* The shore's pines at x: how high the black silhouette reaches. Taller toward the sides, low in the middle, so they
   frame the lake. */
function _scenePines(x, width) {
  var side = Math.abs(x / width - 0.56) * 2, rise = 0.012 + 0.085 * Math.pow(Math.min(1, side * 0.95), 2.2), top = 0;
  for (var layer = 0; layer < 2; layer++) {
    var gap = layer ? 0.021 : 0.034, slot = Math.floor(x / gap);
    for (var s = slot - 2; s <= slot + 2; s++) {
      var r = _sceneHash(s + 900 * (layer + 1), 40 + layer), middle = (s + 0.5 + (_sceneHash(s, 90 + layer) - 0.5) * 0.8) * gap;
      var tall = rise * (0.45 + 0.95 * r) + 0.012, off = Math.abs(x - middle);
      /* branches: the edge steps in and out as it widens downward */
      var down = off / 0.21, step = 0.0085;
      var ragged = (Math.floor(down / step) + Math.pow((down / step) % 1, 0.6)) * step;
      top = Math.max(top, tall - ragged);
    }
  }
  return top + 0.006 + 0.006 * _sceneNoise(x * 14, 3);
}

/* The moon at (u, v) moon radii from its middle: a clean pearl, lit from the side its phase says, turned by `lean` so that
   side faces the sun, and fading softly downward (a crescent hardly at all, so it shines on its back too). No seas or
   craters: it's minimal on purpose. Up to half lit, the rest is 0 (just sky); between half and full it's a solid grey, so
   the moon stays a circle. */
function _sceneMoon(u, v, phase, lean) {
  var z = Math.sqrt(Math.max(0, 1 - u * u - v * v)), a = 2 * Math.PI * phase, lit = 0.5 - 0.5 * Math.cos(a);
  var facing = (u * Math.cos(lean) + v * Math.sin(lean)) * Math.sin(a) - z * Math.cos(a), rest = 0.50 * _sceneStep(0.52, 0.72, lit);
  return (rest + (1 - rest) * _sceneStep(-0.02, 0.10, facing)) * (1.04 - (0.22 + 0.28 * lit) * _sceneStep(-0.75, 1.15, v) * (1 - 0.25 * Math.max(0, facing)));
}

/* Everything about the picture that holds still, worked out once for a size and a moment. The banner is `unit` rows tall; what there
   is more than that is more lake. */
function sceneMake(cols, rows, state, unit) {
  unit = unit || rows;
  var width = cols / unit, lake = Math.round(unit * SCENE_LAKE), px = 1 / unit, x, y, i;
  var stars = state.stars || 0, lift = state.lift || 0, warm = state.warmth || 0;
  var sun = state.sun && { x: state.sun.x * width, y: state.sun.y, r: SCENE_SUN_R };
  var moon = state.moon && { x: state.moon.x * width, y: state.moon.y, r: SCENE_MOON_R, p: state.moon.phase, lean: state.moon.lean || 0 };
  var full = moon ? 0.5 - 0.5 * Math.cos(2 * Math.PI * moon.p) : 0; /* how much of the moon is lit */
  if (full < 0.015) { moon = null; full = 0; } /* a new moon can't be seen */
  if (moon) {
    if (Math.abs(moon.p - 0.5) < 0.09) { moon.p = 0.5; full = 1; } /* nearly full reads as an egg, so it's drawn full */
    moon.p = Math.min(0.915, Math.max(0.085, moon.p)); /* a thinner crescent would break up into dashes */
  }
  var dark = stars * (1 - full); /* 1 on a moonless night: the Milky Way at its best */
  var light = sun && sun.y < 0.62 ? sun : moon;
  var L = new Float32Array(cols * lake), shine = new Float32Array(cols * lake), room = new Float32Array(cols * lake);
  var open = new Uint8Array(cols * lake), twinklers = []; /* open: sky, not mountain or moon */
  var discs = [sun, moon].filter(Boolean).map(function (body) { return { x: body.x * unit, y: body.y * unit, r: body.r * unit, cells: [] }; }); /* for sceneHush */

  /* Outlines, one height per column: three ranges, then the pines. */
  var outline = [[], [], [], []], summit = [[], [], []], clear = [[], [], []];
  for (x = 0; x < cols; x++) {
    var X = x * px;
    for (i = 0; i < 3; i++) {
      var range = _sceneRange(X + 0.31 * i, 3 + i * 4, [0.52, 0.40, 0.31][i], [0.285, 0.165, 0.085][i]);
      outline[i].push(SCENE_LAKE - [0.055, 0.03, 0.012][i] - range[0]);
      summit[i].push(range[1]);
      clear[i].push(range[2]);
    }
    outline[3].push(SCENE_LAKE - _scenePines(X, width));
  }
  var haze = [0.155 + 0.21 * lift + 0.13 * warm, 0.10 + 0.14 * lift + 0.08 * warm, 0.055 + 0.07 * lift + 0.045 * warm];

  for (y = 0; y < lake; y++) {
    var Y = y * px, deep = Y / SCENE_LAKE;
    for (x = 0; x < cols; x++) {
      X = x * px;
      var v, near = -1;
      for (i = 3; i >= 0; i--) if (Y >= outline[i][x]) { near = i; break; }
      if (near === 3) { L[y * cols + x] = 0.004; continue; }

      /* How much light the sun and moon spill here. */
      var spill = 0, sd = 9, md = 9;
      if (sun) { sd = Math.hypot(X - sun.x, Y - sun.y); spill += (0.34 + 0.22 * warm) * Math.exp(-sd / (0.13 + 0.10 * warm)) + 0.15 * warm * Math.exp(-sd / 0.6); }
      if (moon) { md = Math.hypot(X - moon.x, Y - moon.y); spill += (0.15 + 0.85 * stars) * ((0.06 + 0.24 * full) * Math.exp(-md / 0.085) + (0.03 + 0.09 * full) * Math.exp(-md / 0.32)); }

      if (near >= 0) {
        /* A mountain: one side of its crooked spine lit with snow, the other in shadow, its foot lost in mist. */
        var into = Y - outline[near][x], foot = _sceneStep(0.015, 0.20 - near * 0.045, into);
        var spine = summit[near][x] + (_sceneNoise(into * 26, near * 9 + 2) - 0.5) * (0.02 + into * 0.75) + (_sceneFbm(X * 30, Y * 30, 3) - 0.5) * 0.035;
        var toLight = light ? (light.x > X - summit[near][x] ? 1 : -1) : -1, valley = clear[near][x], lit = valley * _sceneStep(-0.012, 0.012, spine * toLight);
        var gully = _sceneFbm(X * 34 + into * 20 * toLight, Y * 16, 3), snow = lit * _sceneStep(0.34, 0.60, gully + 0.16 * (1 - into / 0.12));
        v = haze[near] * (0.30 + 1.05 * foot) + spill * (0.36 - near * 0.10) * (0.25 + foot);
        v += (1 - foot) * snow * [0.34, 0.15, 0.05][near] * (0.42 + 0.9 * lift + 0.58 * full + 0.3 * warm);
      } else {
        v = 0.010 + (0.17 + 0.22 * lift + 0.12 * warm) * Math.pow(deep, 2.3) + 0.11 * lift + spill;
        /* The Milky Way: a winding band from behind the mountains to the top right, a dark rift along its middle. A
           bright moon washes it out. */
        if (stars > 0) {
          var along = X * 0.906 - Y * 0.423, across = X * 0.423 + Y * 0.906 - (0.423 * width * 0.74 + 0.16);
          across += (_sceneFbm(along * 1.6 + 40, 7.3, 3) - 0.5) * 0.22;
          var river = Math.exp(-across * across / 0.024), heart = Math.exp(-across * across / 0.0045);
          if (river > 0.02) {
            var grain = _sceneStep(0.25, 0.80, _sceneFbm(X * 6 + 5, Y * 6, 4));
            var rift = across + 0.012 + (_sceneFbm(along * 3.2 + 9, across * 5 + 2, 4) - 0.5) * 0.16;
            v += stars * (0.25 + 0.75 * dark) * (0.20 * river + 0.18 * heart) * (0.35 + 1.1 * grain) * (1 - 0.8 * Math.exp(-rift * rift / 0.0011));
          }
          /* Stars: many faint, few bright, thicker in the river; the brightest get a small cross. */
          var seed = _sceneHash(x * 7 + 13 * y, y * 5 + (x >> 6)), many = 0.0032 + 0.006 * river + 0.009 * dark * (river + heart), calm = md > 0.16 ? 1 : 0;
          if (seed > 1 - many * 3 && _sceneHash(x + 3 * y, y + 101) < 0.42) if (calm) {
            twinklers.push({ at: y * cols + x, light: stars * (0.14 + 0.62 * Math.pow(_sceneHash(y, x + 60), 2.4)) * (1 - 0.7 * deep),
              pace: 0.7 + 1.1 * _sceneHash(x + 9, y + 31), start: 6.283 * _sceneHash(y + 5, x + 77), arm: 0 });
          }
        }
        var edge = 0;
        if (moon && md < moon.r + px) {
          edge = _sceneStep(moon.r + px * 0.6, moon.r - px * 0.6, md);
          /* Only the lit part shows; the rest is sky. By day it's a pale ghost. */
          v = Math.max(v, edge * _sceneMoon((X - moon.x) / moon.r, (Y - moon.y) / moon.r, moon.p, moon.lean) * (0.52 + 0.48 * stars));
        }
        if (sun && sd < sun.r + px) v = Math.max(v, _sceneStep(sun.r + px * 0.6, sun.r - px * 0.6, sd));
        /* Room for clouds: none at the top or over the moon; they're lit by whatever is up. */
        for (i = 0; i < discs.length; i++) if (Math.hypot(x - discs[i].x, y - discs[i].y) < discs[i].r + 1) discs[i].cells.push(y * cols + x);
        room[y * cols + x] = _sceneStep(0.10, 0.34, Y) * (1 - 0.5 * _sceneStep(0.5, 0.75, Y)) * (1 - edge);
        shine[y * cols + x] = (0.035 + 0.16 * lift + 0.30 * warm + spill * 1.1) * 0.62;
        open[y * cols + x] = edge > 0 ? 0 : 1;
      }
      L[y * cols + x] = v;
    }
  }

  /* A few bright stars with a small cross, placed by hand-picked luck, never over the greeting. */
  if (stars > 0) for (i = 0; i < Math.round(width * 7); i++) {
    var bx = Math.floor(_sceneHash(i, 200) * cols), by = Math.floor(_sceneHash(i, 201) * unit * 0.42), bright = stars * (0.5 + 0.5 * _sceneHash(i, 202));
    if (moon && Math.hypot(bx * px - moon.x, by * px - moon.y) < 0.2) continue;
    if (by < 2 || bx < 2 || bx > cols - 3 || (bx * px < 0.62 && by * px < 0.24)) continue;
    if (by * px > outline[0][bx] - 0.03) continue;
    [[0, 0, 0], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]].forEach(function (s) {
      twinklers.push({ at: (by + s[1]) * cols + bx + s[0], light: bright * (s[2] ? 0.46 : 1), pace: 0.55 + 0.7 * _sceneHash(i, 203),
        start: 6.283 * _sceneHash(i, 204), arm: s[2] });
    });
  }

  var weather = _sceneWeather(cols, unit, lake);
  return {
    cols: cols, rows: rows, unit: unit, lake: lake, width: width, base: L, now: new Float32Array(L), sky: new Float32Array(L), mirror: new Float64Array(cols * lake), front: new Uint8Array(cols * lake), paint: null, boxes: [], cloudsAt: -1, room: room, shine: shine, open: open,
    twinklers: twinklers, clouds: weather.clouds, strip: weather.strip, runs: weather.runs, stars: stars, ridge: outline[0], discs: discs, trail: [], grid: null,
    mist: 0.05 + 0.06 * lift + 0.06 * warm,
    glint: light && { x: light.x, strong: light === sun ? 0.75 + 0.25 * warm : 0.16 + 0.84 * full }
  };
}

/* Thin clouds, stretched along the horizon, on a strip longer than the picture whose ends meet, so they can drift by forever. `runs` says
   where there are any on each of its rows, as [from, to, from, to, ...]. The same at every hour, so it's kept for the last few sizes. */
var _sceneWeathers = {};
function _sceneWeather(cols, unit, lake) {
  var key = cols + "x" + unit, px = 1 / unit, strip = Math.round((cols / unit + 0.9) * unit), join = Math.round(unit * 0.5), clouds, runs = [], x, y;
  if (_sceneWeathers[key]) return _sceneWeathers[key];
  if (Object.keys(_sceneWeathers).length > 3) _sceneWeathers = {};
  clouds = new Float32Array(strip * lake);
  for (y = 0; y < lake; y++) {
    runs.push([]);
    if (y >= Math.floor(unit * 0.10)) for (x = 0; x < strip; x++) {
      var puff = _sceneFbm(x * px * 1.5 + 12, y * px * 8.5 + 3, 5), before = x && clouds[y * strip + x - 1];
      if (x > strip - join) puff += (_sceneFbm((x - strip) * px * 1.5 + 12, y * px * 8.5 + 3, 5) - puff) * _sceneStep(strip - join, strip, x);
      clouds[y * strip + x] = _sceneStep(0.54, 0.80, puff);
      if (!clouds[y * strip + x] !== !before) runs[y].push(x);
    }
    if (runs[y].length % 2) runs[y].push(strip);
  }
  return _sceneWeathers[key] = { clouds: clouds, strip: strip, runs: runs };
}

/* Where a picture of this shape (its width by its height) stands in a banner of cols by unit cells: just over the water, on the left,
   which leaves the sun and the moon the rest of the sky. */
function sceneStand(cols, unit, shape) {
  var high = Math.round(Math.min(unit * (shape < 1 ? 0.64 : 0.54), cols * 0.36 / shape)), water = Math.round(unit * SCENE_LAKE);
  return { x: Math.round(cols * 0.06), y: water - Math.round(unit * 0.045) - high, wide: Math.round(high * shape), high: high, light: null, hue: null };
}
/* Where the words go: beside that picture, from its top edge (the roof) to its bottom edge (the floor). */
function sceneWords(cols, picture) {
  var x = picture.x + picture.wide + Math.round(cols * 0.026);
  return { x: x, wide: Math.round(cols * 0.94) - x, roof: picture.y, floor: picture.y + picture.high };
}
/* Shows the lake that picture: one pixel for each of its cells, as red, green, blue and alpha. It keeps how light each one is and,
   apart from that, its colour, so the reflection is dithered like the rest of the water. */
var SCENE_SEEN = Float32Array.from({ length: 256 }, function (none, most) { return 0.9 * Math.pow(most / 255, 1.4); });
function sceneSee(picture, pixels) {
  var cells = picture.wide * picture.high;
  if (!picture.light) { picture.light = new Float32Array(cells); picture.hue = new Uint8Array(cells * 3); }
  for (var i = 0; i < cells; i++) {
    var r = pixels[i * 4], g = pixels[i * 4 + 1], b = pixels[i * 4 + 2], most = Math.max(r, g, b, 1);
    picture.light[i] = SCENE_SEEN[most];
    picture.hue[i * 3] = 255 * r / most;
    picture.hue[i * 3 + 1] = 255 * g / most;
    picture.hue[i * 3 + 2] = 255 * b / most;
  }
  picture.turn = ++_sceneTurns;
}
var _sceneTurns = 0; /* counts every look, so a scene can tell that there's something new */
/* Shows the lake words, painted on nothing: the more solid a pixel the brighter, and where there's nothing the picture shows between
   the letters. They have no colour of their own, so at sunset they burn in the water like everything else. Every letter that lights up
   comes through here, so the list is kept and used again, and `pixels` can be just a patch of them that has changed: { x, y, wide, high }. */
var SCENE_INK = Float32Array.from({ length: 256 }, function (none, solid) { return solid < 20 ? -1 : Math.min(0.95, solid / 255 * 1.3); });
function sceneSpell(words, pixels, patch) {
  var cells = words.wide * words.high, part = patch || { x: 0, y: 0, wide: words.wide, high: words.high }, i = 3;
  if (!words.kept || words.kept.length !== cells) { words.kept = new Float32Array(cells); words.light = null; }
  if (!words.light) words.kept.fill(-1);
  words.patch = patch && words.light ? { from: words.turn, x: part.x, y: part.y, wide: part.wide, high: part.high } : null;
  words.light = words.kept;
  words.hue = null;
  for (var y = part.y; y < part.y + part.high; y++) for (var x = part.x, at = y * words.wide + x; x < part.x + part.wide; x++, at++, i += 4) words.light[at] = SCENE_INK[pixels[i]];
  words.turn = ++_sceneTurns;
}
/* The colour of a cell whose grey is `grey`, if what's there is the reflection of a picture with colours (0 if not): one 32-bit pixel,
   the way a canvas keeps them (alpha, blue, green, red; as a signed number, which processors like better). scene.tint says which of the things it is, and which of its cells. A picture
   that's only partly there (thing.shown) lets the water's own colour, `plain`, through. */
function sceneTint(scene, at, grey, plain) {
  var what = scene.tint ? scene.tint[at] : 0;
  return what ? _sceneColour(scene.things[what >> 24], (what & 0xffffff) * 3, grey, plain) : 0;
}
function _sceneColour(thing, cell, grey, plain) {
  var hue = thing.hue, share = SCENE_SHARE, row = grey << 8;
  if (thing.shown < 1) {
    var r = plain & 255, g = plain >> 8 & 255, b = plain >> 16 & 255;
    r += (grey * hue[cell - 3] / 255 - r) * thing.shown;
    g += (grey * hue[cell - 2] / 255 - g) * thing.shown;
    b += (grey * hue[cell - 1] / 255 - b) * thing.shown;
    return 255 << 24 | b << 16 | g << 8 | r;
  }
  return 255 << 24 | share[row | hue[cell - 1]] << 16 | share[row | hue[cell - 2]] << 8 | share[row | hue[cell - 3]];
}
var SCENE_SHARE = (function () { /* SCENE_SHARE[a << 8 | b] is a * b / 255, for a and b from 0 to 255 */
  var t = new Uint8Array(65536);
  for (var i = 0; i < 65536; i++) t[i] = (i >> 8) * (i & 255) / 255;
  return t;
})();

/* Keeps the picture above the water quiet along rows of words, [left, top, right, bottom, how much, how far around, how much of it the
   sun and the moon take part in] each (the last three can be left out), so they're easy to read under any sky: the brighter it is there the more, so a burning cloud steps back and the dark stays as it is. It fades out
   softly around them. It comes quickly and goes slowly (four times a second, with the clouds), or `atOnce`: with long lines and short ones
   in turns, the sun would flicker otherwise. scene.hush is how much there is of it at each cell, 0 to 1. */
var SCENE_SOFT = 0.16, SCENE_HUSH = 2.3, SCENE_COMES = 0.2, SCENE_GOES = 5; /* the last two in seconds */
var SCENE_APART = 0.1; /* the sun and the moon stay at least this much lighter than the sky around them */
function sceneHush(scene, rows, atOnce) {
  var cols = scene.cols, lake = scene.lake, to = scene.quiet = scene.quiet || new Float32Array(cols * lake); /* the lists are kept: this happens at every line that's sung */
  to.fill(0);
  rows.forEach(function (row) {
    var soft = (row[5] || SCENE_SOFT) * scene.unit;
    for (var y = Math.max(0, Math.floor(row[1] - soft)); y < Math.min(lake, row[3] + soft); y++) for (var x = Math.max(0, Math.floor(row[0] - soft * 1.5)); x < Math.min(cols, row[2] + soft * 1.5); x++) {
      var dx = Math.max(row[0] - x, 0, x - row[2]) / 1.5, dy = Math.max(row[1] - y, 0, y + 1 - row[3]), near = 1 - Math.hypot(dx, dy) / soft;
      if (near <= 0) continue;
      var at = y * cols + x, much = row[4] || 1;
      much += (1 - much) * _sceneStep(0.3, 0.6, scene.sky[at]); /* a burning sky always steps back */
      to[at] = Math.max(to[at], near * near * (3 - 2 * near) * much);
    }
  });
  scene.discs.forEach(function (disc) { _sceneStepBack(scene, disc, rows, to); });
  if (!scene.hush) scene.hush = new Float32Array(cols * lake);
  scene.hushTo = to;
  if (!scene.hushing) scene.hushing = new Int32Array(cols * lake); /* the cells where it isn't what it's going to be yet, */
  scene.hushes = 0; /* and how many that are */
  for (var i = 0; i < to.length; i++) if (scene.hush[i] !== to[i]) scene.hushing[scene.hushes++] = i;
  scene.went = scene.at; /* since when there's something to go */
  if (atOnce) _sceneEase(scene, Infinity, Infinity);
}
/* The sun or the moon behind words steps back as a whole and takes its light with it: rows of letters would leave stripes on it. Only if
   words really stand before it, not when they end beside it; and it stays the lightest thing in its sky. */
function _sceneStepBack(scene, disc, rows, to) {
  var much = 0, soft = SCENE_SOFT * scene.unit, reach = disc.r + soft, around = 0, n = 0, top = 0, light = 0, lit = 0;
  rows.forEach(function (row) {
    var deep = 1 - Math.hypot(Math.max(row[0] - disc.x, 0, disc.x - row[2]), Math.max(row[1] - disc.y, 0, disc.y - row[3])) / disc.r; /* 1: they cover its middle */
    much = Math.max(much, _sceneStep(0, 0.4, deep) * (row[6] || 1));
  });
  if (much) for (var y = Math.max(0, Math.floor(disc.y - reach)); y < Math.min(scene.lake, disc.y + reach); y++) for (var x = Math.max(0, Math.floor(disc.x - reach)); x < Math.min(scene.cols, disc.x + reach); x++) {
    var at = y * scene.cols + x, far = Math.hypot(x - disc.x, y - disc.y) - disc.r, near = 1 - far / soft;
    if (far < 1 || near <= 0) continue;
    to[at] = Math.max(to[at], near * near * (3 - 2 * near) * much);
    if (far > 0.15 * disc.r && far < 0.6 * disc.r && scene.open[at]) { around += scene.sky[at] / (1 + SCENE_HUSH * to[at] * scene.sky[at]); n++; }
  }
  disc.cells.forEach(function (at) { top = Math.max(top, scene.sky[at]); });
  disc.cells.forEach(function (at) { if (scene.sky[at] > 0.6 * top) { light += scene.sky[at]; lit++; } }); /* a crescent is mostly sky */
  if (much && n && lit) {
    light /= lit;
    much = Math.max(0, Math.min(much, (light / (around / n + SCENE_APART) - 1) / (SCENE_HUSH * light)));
  }
  disc.cells.forEach(function (at) { to[at] = much; });
}
function _sceneEase(scene, passed, slowly) { /* seconds, for what comes and for what goes */
  var now = scene.hush, to = scene.hushTo, cells = scene.hushing, left = 0, comes = 1 - Math.exp(-passed / SCENE_COMES), goes = 1 - Math.exp(-slowly / SCENE_GOES);
  for (var n = 0; n < scene.hushes; n++) {
    var i = cells[n];
    if (!slowly && to[i] < now[i]) { cells[left++] = i; continue; }
    now[i] = Math.abs(to[i] - now[i]) < 0.01 ? to[i] : now[i] + (to[i] - now[i]) * (to[i] > now[i] ? comes : goes);
    if (now[i] !== to[i]) cells[left++] = i;
    if (scene.grid) _sceneDot(scene, i % scene.cols, (i / scene.cols) | 0);
  }
  scene.hushes = left;
  if (!left) scene.hushTo = null;
}

/* One pixel above the water: its light, dithered down to a handful of greys. If somebody wants the finished picture too (scene.pixels,
   with scene.colours for every grey), it's written there at once, and only if it has changed: going through all of it for every picture
   took as long as half the lake. */
function _sceneDot(scene, x, y) {
  var at = y * scene.cols + x, v = scene.now[at];
  if (!scene.front[at]) scene.mirror[at] = v > 0.55 ? 0.55 : v; /* what the lake sees there: see _sceneFront */
  if (scene.hush && v > 0) v /= 1 + SCENE_HUSH * scene.hush[at] * v;
  var grey = SCENE_DOTS[((y & 7) << 3 | x & 7) << 13 | (v <= 0 ? 0 : v >= 1 ? 4096 : v * 4096)];
  if (grey === scene.grid[at]) return;
  scene.grid[at] = grey;
  if (scene.pixels) scene.pixels[at] = scene.colours[grey];
}

/* The shooting stars falling at `t` seconds (night only), each as [x, y, dx, dy, brightness] in banner heights. One
   falls about every 20 seconds, at no regular moment, and one time in four a second follows close behind. */
function sceneShootingStars(scene, t) {
  var falling = [], turn = Math.floor(t / 20), start = turn * 20 + 1.5 + 12 * _sceneHash(turn, 301);
  if (scene.stars < 0.6) return falling;
  for (var n = 0; n < (_sceneHash(turn, 307) < 0.27 ? 2 : 1); n++) {
    var long = 1.15 + 0.3 * _sceneHash(turn, 308 + n), p = (t - start - n * 0.38) / long;
    if (p < 0 || p > 1) continue;
    var way = _sceneHash(turn, 302) < 0.5 ? -1 : 1, dx = way * (0.62 + 0.4 * _sceneHash(turn, 303)), dy = 0.17 + 0.12 * _sceneHash(turn, 304);
    var x0 = scene.width * (way > 0 ? 0.26 + 0.4 * _sceneHash(turn, 305) : 0.55 + 0.4 * _sceneHash(turn, 305)) + n * 0.13;
    var y0 = 0.03 + 0.13 * _sceneHash(turn, 306) + n * 0.055, go = 1 - Math.pow(1 - p, 1.7);
    falling.push([x0 + dx * go, y0 + dy * go, dx, dy, Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + p * 0.94)), 0.6) * (n ? 0.75 : 1)]);
  }
  return falling;
}

/* The picture at `t` seconds, as greys 0-255, row by row (skyColor turns them into colours). The same array is reused
   from frame to frame. If the finished picture is wanted too (scene.pixels, with scene.colours for every grey), the water is only drawn
   there, and the greys are the sky's alone: most of the work of a picture is putting things away and looking them up. */
function sceneFrame(scene, t) {
  var cols = scene.cols, rows = scene.rows, unit = scene.unit, lake = scene.lake, px = 1 / unit, L = scene.now, sky = scene.sky, x, y, i, at;
  if (!scene.grid) {
    scene.grid = new Uint8Array(cols * rows);
    if (scene.pixels) scene.pixels.fill(scene.colours[0]);
    for (y = 0; y < lake; y++) for (x = 0; x < cols; x++) _sceneDot(scene, x, y);
  }

  var beat = Math.floor(t * 4), slide = (beat / 4 * SCENE_CLOUD_SPEED * unit) % scene.strip;
  if (scene.hushTo && t > scene.at) {
    if (scene.went === undefined) scene.went = scene.at;
    _sceneEase(scene, t - scene.at, beat === scene.cloudsAt ? 0 : t - scene.went);
    if (beat !== scene.cloudsAt) scene.went = t;
  }
  scene.at = t;

  /* Wipe the last falling star's tail before anything is drawn over it. */
  for (i = 0; i < scene.trail.length; i++) { at = scene.trail[i]; L[at] = sky[at]; _sceneDot(scene, at % cols, (at / cols) | 0); }
  scene.trail = [];

  /* Clouds slide along their strip, between pixels too, so they glide instead of stepping. They're so slow that 4 times a
     second is plenty; in between, `sky` remembers how they left it. */
  if (beat !== scene.cloudsAt) _sceneClouds(scene, slide, beat === scene.cloudsAt + 1 && slide >= scene.slid && slide - scene.slid < 1);
  scene.cloudsAt = beat;
  scene.slid = slide;

  /* Stars breathe slowly, each at its own pace; the arms of the bright ones come and go more than their hearts. */
  for (i = 0; i < scene.twinklers.length; i++) {
    var star = scene.twinklers[i], dim = 0.5 - 0.5 * Math.cos(t * star.pace + star.start);
    L[star.at] = Math.max(sky[star.at] + star.light * (star.arm ? 1 - 0.95 * dim : 1 - 0.72 * dim) * (star.arm ? 0.9 : 1), 0);
    _sceneDot(scene, star.at % cols, (star.at / cols) | 0);
  }

  /* Shooting stars: a bright head and a long tail that thins out behind it. */
  sceneShootingStars(scene, t).forEach(function (fall) {
    var speed = Math.hypot(fall[2], fall[3]), steps = Math.round(0.30 * unit);
    for (var i = 0; i < steps; i++) {
      var fx = Math.round((fall[0] - fall[2] / speed * i * px) * unit), fy = Math.round((fall[1] - fall[3] / speed * i * px) * unit);
      var on = fy * cols + fx;
      if (fx < 0 || fx >= cols || fy < 0 || fy >= lake || !scene.open[on]) continue;
      L[on] = Math.max(L[on], fall[4] * Math.pow(1 - i / steps, 1.5));
      _sceneDot(scene, fx, fy);
      scene.trail.push(on);
    }
  });

  _sceneFront(scene);
  _sceneLake(scene, t);
  return scene.grid;
}
/* All of them, or if they've moved on by less than a pixel since the last time (`soon`), only where there are any, and where they've just
   left. Most of the sky is clear. */
function _sceneClouds(scene, slide, soon) {
  var whole = Math.floor(slide), part = slide - whole, strip = scene.strip;
  for (var y = Math.floor(scene.unit * 0.10); y < scene.lake; y++) {
    if (!soon) { _sceneCloud(scene, y, 0, scene.cols, whole, part); continue; }
    for (var runs = scene.runs[y], i = 0; i < runs.length; i += 2) for (var turn = -whole; turn <= strip - whole; turn += strip) {
      var from = Math.max(0, runs[i] - 1 + turn), to = Math.min(scene.cols, runs[i + 1] + 1 + turn);
      if (from < to) _sceneCloud(scene, y, from, to, whole, part);
    }
  }
}
function _sceneCloud(scene, y, x, to, whole, part) {
  var cols = scene.cols, L = scene.now, base = scene.base, sky = scene.sky, room = scene.room, shine = scene.shine, clouds = scene.clouds, rest = 1 - part;
  var mirror = scene.mirror, front = scene.front, hush = scene.hush, grid = scene.grid, pixels = scene.pixels, colours = scene.colours, dots = SCENE_DOTS;
  var line = y * scene.strip, end = line + scene.strip, here, next = line + (x + whole) % scene.strip;
  for (var at = y * cols + x; x < to; x++, at++) {
    here = next;
    if (++next === end) next = line;
    if (!room[at]) continue;
    var cloud = clouds[here] * rest + clouds[next] * part;
    if (cloud === 0 && sky[at] === base[at]) continue; /* clear, as it was */
    cloud *= room[at];
    L[at] = sky[at] = base[at] * (1 - cloud * 0.30) + cloud * shine[at];
    /* _sceneDot, but quicker: this is most of the sky */
    var v = L[at];
    if (!front[at]) mirror[at] = v > 0.55 ? 0.55 : v;
    if (hush && v > 0) v /= 1 + SCENE_HUSH * hush[at] * v;
    var grey = dots[((y & 7) << 3 | x & 7) << 13 | (v <= 0 ? 0 : v >= 1 ? 4096 : v * 4096)];
    if (grey === grid[at]) continue;
    grid[at] = grey;
    if (pixels) pixels[at] = colours[grey];
  }
}
/* Puts what stands over the lake (scene.things) into its view of the sky: scene.mirror is how light it sees each cell above the water,
   scene.paint which cell of which thing that is, if that has colours, and scene.front whether there's a thing there at all. The first of
   them is in front. So the lake only has to look in one place. Done anew when something about them has changed: all of it, or only
   the patch of the words that's new, if that's all there is and nothing else stands there. */
function _sceneFront(scene) {
  var things = scene.things || [], cols = scene.cols, L = scene.now, mirror = scene.mirror, front = scene.front, fading = false, i, x, y, at;
  var looks = things.map(function (thing) {
    if (thing.light && thing.shown < 1) fading = true;
    return thing.light ? [thing.turn, thing.x, thing.y, thing.wide, thing.high, thing.shown].join(" ") : "";
  });
  var had = scene.looks || [], fresh = looks.filter(function (look, n) { return look !== had[n]; }), one = things[looks.indexOf(fresh[0])];
  if (!fresh.length && !fading && had.length === looks.length) return;
  var patch = !fading && fresh.length === 1 && had.length === looks.length && one.patch, was = patch && had[things.indexOf(one)];
  scene.looks = looks;
  if (patch && was === [patch.from, one.x, one.y, one.wide, one.high, one.shown].join(" ") && one.x >= 0 && one.y >= 0 && one.x + one.wide <= cols && one.y + one.high <= scene.lake && things.every(function (other) {
    return other === one || !other.light || other.x >= one.x + one.wide || other.x + other.wide <= one.x || other.y >= one.y + one.high || other.y + other.high <= one.y;
  })) {
    for (y = patch.y; y < patch.y + patch.high; y++) for (x = patch.x, at = (one.y + y) * cols + one.x + x; x < patch.x + patch.wide; x++, at++) {
      var now = one.light[y * one.wide + x];
      front[at] = now < 0 ? 0 : 1;
      mirror[at] = now < 0 ? L[at] > 0.55 ? 0.55 : L[at] : now;
    }
    return;
  }
  scene.boxes.forEach(function (box) {
    for (y = box[1]; y < box[3]; y++) for (x = box[0], at = y * cols + x; x < box[2]; x++, at++) if (front[at]) { front[at] = 0; scene.paint[at] = 0; mirror[at] = L[at] > 0.55 ? 0.55 : L[at]; }
  });
  scene.boxes = [];
  if (!scene.paint) scene.paint = new Int32Array(cols * scene.lake);
  for (i = things.length - 1; i >= 0; i--) {
    var thing = things[i], light = thing.light, box = [Math.max(0, thing.x), Math.max(0, thing.y), Math.min(cols, thing.x + thing.wide), Math.min(scene.lake, thing.y + thing.high)];
    if (!light) continue;
    scene.boxes.push(box);
    for (y = box[1]; y < box[3]; y++) for (x = box[0], at = y * cols + x; x < box[2]; x++, at++) {
      var cell = (y - thing.y) * thing.wide + x - thing.x, seen = light[cell];
      if (seen < 0) continue;
      if (thing.hue) seen = Math.min(0.62, seen);
      if (thing.shown < 1) seen = seen * thing.shown + (1 - thing.shown) * Math.min(0.55, L[at]);
      front[at] = 1;
      mirror[at] = seen;
      scene.paint[at] = thing.hue ? i << 24 | cell + 1 : 0;
    }
  }
}
/* The lake: the scene mirrored, squashed, darker and rippled, with the light's glitter path and mist on the far shore. What stands
   over it is mirrored too, in its colours if it has any (scene.tint notes where, for sceneTint). A long lake sinks into the black lower down. This is most of the work
   of a picture, so each row goes in stretches along which the ripples' noise lies between the same two points. */
function _sceneLake(scene, t) {
  var cols = scene.cols, rows = scene.rows, unit = scene.unit, lake = scene.lake, px = 1 / unit, mirror = scene.mirror, paint = scene.paint, grid = scene.grid, pixels = scene.pixels, colours = scene.colours, x, y, i;
  var long = rows > unit, glint = scene.glint, lightX = glint ? glint.x : 0, halo = glint ? glint.strong * 0.10 : 0, bell = SCENE_BELL, dots = SCENE_DOTS, share = SCENE_SHARE; /* kept at hand: looking them up at every cell takes time too */
  if (!scene.slow) {
    scene.slow = _sceneColumns(cols, px * 5); scene.fine = _sceneColumns(cols, px * 22); scene.waves = _sceneColumns(cols, px * 30);
    scene.ends = [];
    for (x = 1; x <= cols; x++) if (x === cols || scene.slow.from[x] !== scene.slow.from[x - 1] || scene.fine.from[x] !== scene.fine.from[x - 1]) scene.ends.push(x);
  }
  var slowPart = scene.slow.part, finePart = scene.fine.part, slowFrom = scene.slow.from, fineFrom = scene.fine.from, ends = scene.ends;
  var things = scene.things || [], tint = scene.tint = !pixels && things.some(function (thing) { return thing.light; }) ? scene.tint || new Int32Array(cols * rows) : null;
  var hued = things.filter(function (thing) { return thing.light && thing.hue; }), left = cols, right = 0, roof = lake, floor = 0; /* where there's anything with colours over the water, and how far from it that can show in a ripple */
  hued.forEach(function (thing) { left = Math.min(left, thing.x - 9); right = Math.max(right, thing.x + thing.wide + 9); roof = Math.min(roof, thing.y - 6); floor = Math.max(floor, thing.y + thing.high + 6); });
  for (y = lake; y < rows; y++) {
    var d = (y - lake) * px, depth = Math.min(long ? 1.15 : 1, d / (1 - SCENE_LAKE)), deep = (y - lake) / (long ? rows - lake : unit - lake), start = y * cols;
    var sink = 1 - _sceneStep(long ? 0.5 : 0.55, 1, long ? deep : depth);
    if (sink < 0.004) break; /* nothing but black from here on, as it was from the start */
    var sway = (_sceneNoise(d * 90 - t * 0.35, 8) - 0.5) * 0.03, shoreMist = scene.mist * Math.exp(-d / 0.012), dim = 0.62 - 0.28 * depth, narrow = 1 / (0.026 + 0.13 * depth);
    var up = lake - 1 - d * SCENE_SQUASH * unit, swell = (0.004 + 0.030 * depth) * unit, chop = 0.008 * depth * unit, dither = (y & 7) << 16;
    var slow = _sceneRow(scene.slow, d * 150 - t * 0.45), fine = _sceneRow(scene.fine, d * 260 - t * 0.9);
    var waves = glint && _sceneRow(scene.waves, d * 210 + 5 - t * 1.15), wide = 30 - 12 * depth, sparkle = glint && glint.strong * 0.95 * (1 - 0.35 * depth) * (long ? 1 - 0.5 * deep : 1);
    var glows = glint ? Math.floor((glint.x - sway - 4 / narrow) * unit) - 1 : cols, fades = glint ? Math.ceil((glint.x - sway + 4 / narrow) * unit) + 1 : 0; /* where the light's path is */
    var hues = pixels && up > roof && up < floor;
    for (x = 0, i = 0; i < ends.length; i++) {
      var end = ends[i], coloured = hues && end > left && x < right, one = slowFrom[x], two = fineFrom[x], slow1 = slow[one], slow2 = slow[one + 1] - slow1, fine1 = fine[two], fine2 = fine[two + 1] - fine1, bright = x <= fades && end > glows;
      for (; x < end; x++) {
        var ripple = (slow1 + slow2 * slowPart[x] - 0.5) * swell + (fine1 + fine2 * finePart[x] - 0.5) * chop;
        var from = Math.round(up - 0.5 * ripple) | 0, side = Math.round(x + ripple) | 0;
        var at = (from < 0 ? 0 : from >= lake ? lake - 1 : from) * cols + (side < 0 ? 0 : side >= cols ? cols - 1 : side), v = mirror[at] * dim + 0.006;
        if (bright) {
          var X = x * px, off = Math.abs(X - lightX + sway) * narrow;
          if (off < 4) v += halo * bell[off * off * 64 | 0];
          if (off < 1.9) {
            var wave = X * wide, spot = wave | 0;
            wave -= spot;
            wave = (waves[spot] + (waves[spot + 1] - waves[spot]) * wave * wave * (3 - 2 * wave) - 0.50) / 0.22; /* a step from 0.50 to 0.72 */
            if (wave > 0) v += sparkle * bell[off * off * 384 | 0] * (wave >= 1 ? 1 : wave * wave * (3 - 2 * wave));
          }
        }
        v = (v + shoreMist) * sink; /* the near water sinks into the page's black */
        var grey = dots[dither | (x & 7) << 13 | (v >= 1 ? 4096 : v * 4096)], what = coloured ? paint[at] : 0;
        if (what) { /* _sceneColour, but quicker: calling it takes longer than what it does */
          var thing = things[what >> 24], cell = (what & 0xffffff) * 3, hue = thing.hue, part = grey << 8;
          pixels[start + x] = thing.shown < 1 ? _sceneColour(thing, cell, grey, colours[grey]) : 255 << 24 | share[part | hue[cell - 1]] << 16 | share[part | hue[cell - 2]] << 8 | share[part | hue[cell - 3]];
        } else if (pixels) pixels[start + x] = colours[grey];
        else {
          grid[start + x] = grey;
          if (tint) tint[start + x] = paint[at];
        }
      }
    }
  }
}
/* _sceneNoise(x * step, v) for all the columns of a row: where each column lies between two of the noise's points, which never changes,
   and those points' values at v. */
function _sceneColumns(cols, step) {
  var from = new Uint16Array(cols), part = new Float64Array(cols);
  for (var x = 0; x < cols; x++) {
    var at = x * step, f = at - Math.floor(at);
    from[x] = Math.floor(at);
    part[x] = f * f * (3 - 2 * f);
  }
  return { from: from, part: part, points: new Float64Array(from[cols - 1] + 2) };
}
function _sceneRow(columns, v) {
  var at = Math.floor(v), f = v - at, points = columns.points;
  f = f * f * (3 - 2 * f);
  for (var i = 0; i < points.length; i++) { var place = _scenePlaces[i & 255] + at, a = _sceneTable[place & 255]; points[i] = a + (_sceneTable[place + 1 & 255] - a) * f; }
  return points;
}

/* The picture standing still. */
function skyGrid(cols, rows, state) { return sceneFrame(sceneMake(cols, rows, state), 0); }

/* A grey (0-255) as [red, green, blue]: Tab's black to white, blended toward dusk's plum, amber and cream by `warmth`. */
function skyColor(grey, warmth) {
  var v = grey / 255, i = 1;
  while (i < SCENE_WARM.length - 1 && SCENE_WARM[i][0] < v) i++;
  var lo = SCENE_WARM[i - 1], hi = SCENE_WARM[i], t = Math.min(1, Math.max(0, (v - lo[0]) / (hi[0] - lo[0])));
  return [1, 2, 3].map(function (c) {
    return Math.round(v * 244 * (1 - warmth) + (lo[c] + (hi[c] - lo[c]) * t) * warmth);
  });
}
