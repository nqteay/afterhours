/* The picture: turns skyState (sky.js) into pixels. A dithered night landscape in Tab's black and white: a clean, minimal
   moon, a faint Milky Way, thin clouds, misty mountain ranges, pines along the shore and a lake that mirrors it all.
   It moves gently: stars breathe, clouds drift, the water glitters and now and then a star falls. sceneMake works out
   everything that holds still once; sceneFrame redraws only what moves. Pure functions, no DOM. Lengths are in banner heights (a banner is 1 tall and cols/rows wide), so the picture is the
   same at any pixel size. */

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
var SCENE_CLOUD_SPEED = 0.0055;  /* banner heights a second */

var _sceneTable = (function () {
  var t = new Float32Array(512), seed = 20261;
  for (var i = 0; i < 256; i++) { seed = (seed * 16807) % 2147483647; t[i] = t[i + 256] = seed / 2147483647; }
  return t;
})();
function _sceneHash(x, y) { return _sceneTable[(Math.floor(_sceneTable[x & 255] * 256) + y) & 255]; }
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

/* Everything about the picture that holds still, worked out once for a size and a moment. */
function sceneMake(cols, rows, state) {
  var width = cols / rows, lake = Math.round(rows * SCENE_LAKE), px = 1 / rows, x, y, i;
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
  var L = new Float32Array(cols * rows), shine = new Float32Array(cols * lake), room = new Float32Array(cols * lake);
  var open = new Uint8Array(cols * lake), twinklers = []; /* open: sky, not mountain or moon */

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
        room[y * cols + x] = _sceneStep(0.10, 0.34, Y) * (1 - 0.5 * _sceneStep(0.5, 0.75, Y)) * (1 - edge);
        shine[y * cols + x] = (0.035 + 0.16 * lift + 0.30 * warm + spill * 1.1) * 0.62;
        open[y * cols + x] = edge > 0 ? 0 : 1;
      }
      L[y * cols + x] = v;
    }
  }

  /* A few bright stars with a small cross, placed by hand-picked luck, never over the greeting. */
  if (stars > 0) for (i = 0; i < Math.round(width * 7); i++) {
    var bx = Math.floor(_sceneHash(i, 200) * cols), by = Math.floor(_sceneHash(i, 201) * rows * 0.42), bright = stars * (0.5 + 0.5 * _sceneHash(i, 202));
    if (moon && Math.hypot(bx * px - moon.x, by * px - moon.y) < 0.2) continue;
    if (by < 2 || bx < 2 || bx > cols - 3 || (bx * px < 0.62 && by * px < 0.24)) continue;
    if (by * px > outline[0][bx] - 0.03) continue;
    [[0, 0, 0], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]].forEach(function (s) {
      twinklers.push({ at: (by + s[1]) * cols + bx + s[0], light: bright * (s[2] ? 0.46 : 1), pace: 0.55 + 0.7 * _sceneHash(i, 203),
        start: 6.283 * _sceneHash(i, 204), arm: s[2] });
    });
  }

  /* Thin clouds, stretched along the horizon, on a strip longer than the picture whose ends meet, so they can drift by
     forever. */
  var strip = Math.round((width + 0.9) * rows), join = Math.round(rows * 0.5), clouds = new Float32Array(strip * lake);
  for (y = Math.floor(rows * 0.10); y < lake; y++) for (x = 0; x < strip; x++) {
    var puff = _sceneFbm(x * px * 1.5 + 12, y * px * 8.5 + 3, 5);
    if (x > strip - join) puff += (_sceneFbm((x - strip) * px * 1.5 + 12, y * px * 8.5 + 3, 5) - puff) * _sceneStep(strip - join, strip, x);
    clouds[y * strip + x] = _sceneStep(0.54, 0.80, puff);
  }

  return {
    cols: cols, rows: rows, lake: lake, width: width, base: L, now: new Float32Array(L), sky: new Float32Array(L), cloudsAt: -1, room: room, shine: shine, open: open,
    twinklers: twinklers, clouds: clouds, strip: strip, stars: stars, ridge: outline[0], trail: [], grid: null,
    mist: 0.05 + 0.06 * lift + 0.06 * warm,
    glint: light && { x: light.x, strong: light === sun ? 0.75 + 0.25 * warm : 0.16 + 0.84 * full }
  };
}

/* One pixel: its light, dithered down to a handful of greys. */
function _sceneDot(scene, x, y) {
  var at = y * scene.cols + x, v = scene.now[at], want = SCENE_CURVE[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0] + SCENE_BAYER[(y & 7) * 8 + (x & 7)];
  scene.grid[at] = Math.round(Math.min(SCENE_SHADES - 1, want | 0) * 255 / (SCENE_SHADES - 1));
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
   from frame to frame. */
function sceneFrame(scene, t) {
  var cols = scene.cols, rows = scene.rows, lake = scene.lake, px = 1 / rows, L = scene.now, base = scene.base, sky = scene.sky, x, y, i, at;
  var first = !scene.grid;
  if (first) {
    scene.grid = new Uint8Array(cols * rows);
    for (y = 0; y < lake; y++) for (x = 0; x < cols; x++) _sceneDot(scene, x, y);
  }

  /* Wipe the last falling star's tail before anything is drawn over it. */
  for (i = 0; i < scene.trail.length; i++) { at = scene.trail[i]; L[at] = sky[at]; _sceneDot(scene, at % cols, (at / cols) | 0); }
  scene.trail = [];

  /* Clouds slide along their strip, between pixels too, so they glide instead of stepping. They're so slow that 4 times a
     second is plenty; in between, `sky` remembers how they left it. */
  var beat = Math.floor(t * 4), slide = (beat / 4 * SCENE_CLOUD_SPEED * rows) % scene.strip, whole = Math.floor(slide), part = slide - whole;
  if (beat !== scene.cloudsAt) for (y = Math.floor(rows * 0.10); y < lake; y++) for (x = 0; x < cols; x++) {
    at = y * cols + x;
    if (!scene.room[at]) continue;
    var c0 = (x + whole) % scene.strip, c1 = c0 + 1 === scene.strip ? 0 : c0 + 1, line = y * scene.strip;
    var cloud = (scene.clouds[line + c0] * (1 - part) + scene.clouds[line + c1] * part) * scene.room[at];
    L[at] = sky[at] = base[at] * (1 - cloud * 0.30) + cloud * scene.shine[at];
    _sceneDot(scene, x, y);
  }
  scene.cloudsAt = beat;

  /* Stars breathe slowly, each at its own pace; the arms of the bright ones come and go more than their hearts. */
  for (i = 0; i < scene.twinklers.length; i++) {
    var star = scene.twinklers[i], dim = 0.5 - 0.5 * Math.cos(t * star.pace + star.start);
    L[star.at] = Math.max(sky[star.at] + star.light * (star.arm ? 1 - 0.95 * dim : 1 - 0.72 * dim) * (star.arm ? 0.9 : 1), 0);
    _sceneDot(scene, star.at % cols, (star.at / cols) | 0);
  }

  /* Shooting stars: a bright head and a long tail that thins out behind it. */
  sceneShootingStars(scene, t).forEach(function (fall) {
    var speed = Math.hypot(fall[2], fall[3]), steps = Math.round(0.30 * rows);
    for (var i = 0; i < steps; i++) {
      var fx = Math.round((fall[0] - fall[2] / speed * i * px) * rows), fy = Math.round((fall[1] - fall[3] / speed * i * px) * rows);
      var on = fy * cols + fx;
      if (fx < 0 || fx >= cols || fy < 0 || fy >= lake || !scene.open[on]) continue;
      L[on] = Math.max(L[on], fall[4] * Math.pow(1 - i / steps, 1.5));
      _sceneDot(scene, fx, fy);
      scene.trail.push(on);
    }
  });

  /* The lake: the scene mirrored, squashed, darker and rippled, with the light's glitter path and mist on the far shore. */
  for (y = lake; y < rows; y++) {
    var d = (y - lake) * px, depth = d / (1 - SCENE_LAKE), glint = scene.glint;
    var sway = (_sceneNoise(d * 90 - t * 0.35, 8) - 0.5) * 0.03, shoreMist = scene.mist * Math.exp(-d / 0.012), sink = 1 - _sceneStep(0.55, 1, depth);
    for (x = 0; x < cols; x++) {
      var X = x * px;
      var ripple = (_sceneNoise(X * 5, d * 150 - t * 0.45) - 0.5) * (0.004 + 0.030 * depth) + (_sceneNoise(X * 22, d * 260 - t * 0.9) - 0.5) * 0.008 * depth;
      var from = Math.round(lake - 1 - (d * 1.75 + 0.5 * ripple) * rows), at2 = Math.round(x + ripple * rows);
      from = Math.min(lake - 1, Math.max(0, from));
      at2 = Math.min(cols - 1, Math.max(0, at2));
      var v = Math.min(0.55, L[from * cols + at2]) * (0.62 - 0.28 * depth) + 0.006;
      if (glint) {
        var off = Math.abs(X - glint.x + sway) / (0.026 + 0.13 * depth);
        if (off < 4) v += glint.strong * 0.10 * Math.exp(-off * off * 0.25);
        if (off < 1.9) {
          var wave = _sceneNoise(X * (30 - 12 * depth), d * 210 + 5 - t * 1.15);
          v += glint.strong * 0.95 * Math.exp(-off * off * 1.5) * _sceneStep(0.50, 0.72, wave) * (1 - 0.35 * depth);
        }
      }
      L[y * cols + x] = (v + shoreMist) * sink; /* the near water sinks into the page's black */
      _sceneDot(scene, x, y);
    }
  }
  return scene.grid;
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
