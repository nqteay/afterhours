/* The sky engine (src/js/sky.js), checked against New York's real sky. Expected times come from NOAA's equations,
   worked out separately, not from sky.js. */
var NYC = [40.71, -74.01];
function at(y, m, d, h, min) { return new Date(y, m - 1, d, h, min || 0); }
function state(h, min) { return skyState(at(2026, 12, 16, h, min), NYC[0], NYC[1]); }

assert(at(2026, 12, 16, 12).getTimezoneOffset() === 300, "the runner pins New York time");

/* Sunrise and sunset, winter and summer, and across the March clock change. */
var dec = sunTimes(at(2026, 12, 16, 12), NYC[0], NYC[1]);
near(minutes(dec.sunrise), 7 * 60 + 13, 3, "Dec 16 sunrise");
near(minutes(dec.sunset), 16 * 60 + 30, 3, "Dec 16 sunset");
near(minutes(dec.dawn), 6 * 60 + 42, 3, "Dec 16 civil dawn");
near(minutes(dec.dusk), 17 * 60 + 1, 3, "Dec 16 civil dusk");
var jun = sunTimes(at(2026, 6, 21, 12), NYC[0], NYC[1]);
near(minutes(jun.sunrise), 5 * 60 + 25, 3, "Jun 21 sunrise (EDT)");
near(minutes(jun.sunset), 20 * 60 + 30, 3, "Jun 21 sunset (EDT)");
near(minutes(sunTimes(at(2027, 3, 15, 12), NYC[0], NYC[1]).sunrise), 7 * 60 + 10, 3, "Mar 15 2027 sunrise (EDT)");

/* Where the sun is: low in the south-east after sunrise, high in the south at noon. */
var noonSun = sunPosition(at(2026, 12, 16, 11, 55), NYC[0], NYC[1]);
near(noonSun.altitude, 25.9, 1, "noon altitude (90 - 40.71 - 23.35)");
near(noonSun.azimuth, 180, 3, "noon azimuth");
assert(sunPosition(at(2026, 12, 16, 7, 30), NYC[0], NYC[1]).azimuth < 130, "morning sun is in the south-east");

/* The moon: a waxing half moon tonight, full on Christmas Eve; up in the evening, down before dawn. */
near(moonPhase(at(2026, 12, 16, 12)), 0.239, 0.02, "Dec 16 moon phase");
near(moonPhase(at(2026, 12, 24, 12)), 0.51, 0.03, "Dec 24 moon phase");
/* Eight cities on both sides of the equator, against the US Naval Observatory's published times (aa.usno.navy.mil, looked up
   2026-12-21): [name, latitude, longitude, hours from UTC, date, sunrise, sunset, moonrise, moonset, how much of the moon is
   lit at noon]. At a published rise or set, the sun or moon should sit right on the horizon: its middle 0.83 degrees down. */
[["New York", 40.71, -74.01, -5, [2026, 12, 21], 717, 1632, 1400, 435, 0.92],
  ["London", 51.51, -0.13, 1, [2026, 6, 21], 443, 2122, 1241, 35, 0.45],
  ["Quito", -0.18, -78.47, -5, [2026, 3, 20], 618, 1825, 728, 1952, 0.04],
  ["Tokyo", 35.68, 139.69, 9, [2026, 10, 3], 537, 1723, 2213, 1242, 0.55],
  ["Sydney", -33.87, 151.21, 11, [2026, 12, 21], 541, 2005, 1706, 229, 0.87],
  ["Cape Town", -33.92, 18.42, 2, [2026, 7, 14], 750, 1755, 800, 1800, 0],
  ["Denver", 39.74, -104.99, -7, [2027, 2, 6], 703, 1726, 707, 1741, 0],
  ["Auckland", -36.85, 174.76, 13, [2026, 4, 2], 735, 1914, 1902, 723, 1]].forEach(function (c) {
  function moment(clock) { return new Date(Date.UTC(c[4][0], c[4][1] - 1, c[4][2], Math.floor(clock / 100) - c[3], clock % 100)); }
  near(sunPosition(moment(c[5]), c[1], c[2]).altitude, -0.83, 0.15, c[0] + ": the sun is on the horizon at the official sunrise");
  near(sunPosition(moment(c[6]), c[1], c[2]).altitude, -0.83, 0.15, c[0] + ": the sun is on the horizon at the official sunset");
  near(moonPosition(moment(c[7]), c[1], c[2]).altitude, -0.83, 0.25, c[0] + ": the moon is on the horizon at the official moonrise");
  near(moonPosition(moment(c[8]), c[1], c[2]).altitude, -0.83, 0.25, c[0] + ": the moon is on the horizon at the official moonset");
  near(0.5 - 0.5 * Math.cos(2 * Math.PI * moonPhase(moment(1200))), c[9], 0.015, c[0] + ": the lit part of the moon");
});
assert(moonPosition(at(2026, 12, 16, 20), NYC[0], NYC[1]).altitude > 20, "the moon is high at 8 pm");

/* Which way the moon leans: its lit side always faces the sun, wherever the two are. `lean` turns the upright moon clockwise
   on the banner (east left, west right). Checked against plain geometry: the sun's direction seen from the moon, as
   arrows in space, split into up and sideways. */
function arrow(p) { var a = p.altitude * SKY_RAD, z = p.azimuth * SKY_RAD; return [Math.cos(a) * Math.sin(z), Math.cos(a) * Math.cos(z), Math.sin(a)]; }
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
[[40.71, -74.01], [51.51, -0.13], [-16.5, -68.15], [-33.87, 151.21], [64.1, -21.9]].forEach(function (place) {
  for (var hour = 0; hour < 24 * 29; hour += 7) {
    var date = new Date(Date.UTC(2026, 11, 1, hour)), moon = moonPosition(date, place[0], place[1]), sun = sunPosition(date, place[0], place[1]);
    if (moon.altitude < 1 || moon.altitude > 88) continue;
    var m = arrow(moon), s = arrow(sun), up = [-m[2] * m[0], -m[2] * m[1], 1 - m[2] * m[2]], size = Math.sqrt(dot3(up, up));
    var rise = dot3(s, up) / size, across = Math.sqrt(Math.max(0, 1 - Math.pow(dot3(s, m), 2) - rise * rise));
    var waxing = moonPhase(date) < 0.5, lean = moonLean(moon, sun, waxing), side = waxing ? 1 : -1;
    var x = side * Math.cos(lean), y = side * Math.sin(lean), length = Math.hypot(rise, across);
    if (length < 0.05) continue; /* new or full: no side to face */
    if (Math.hypot(x - side * across / length, y + rise / length) > 0.02)
      assert(false, "the lit side faces the sun at " + place + " " + date.toISOString() + ": " + [x, y].map(function (v) { return v.toFixed(2); }) + ", want " +
        [side * across / length, -rise / length].map(function (v) { return v.toFixed(2); }));
  }
  assert(true, "the lit side faces the sun all month at " + place);
});
var smile = new Date(Date.UTC(2026, 11, 11, 11, 20)), boat = skyState(smile, 1.35, 103.82).moon; /* Singapore, dusk, two days after new */
assert(boat && boat.phase < 0.12 && boat.lean > 50 * SKY_RAD, "near the equator a young moon lies on its back, like a smile (" + (boat ? (boat.lean / SKY_RAD).toFixed() : "no moon") + " degrees)");
var london = skyState(new Date(Date.UTC(2026, 11, 13, 17, 30)), 51.51, -0.13).moon;
assert(london && london.lean > 5 * SKY_RAD && london.lean < 50 * SKY_RAD, "from London the same young moon only leans (" + (london ? (london.lean / SKY_RAD).toFixed() : "no moon") + " degrees)");
assert(state(20).moon !== null, "the moon shows at 8 pm");
assert(state(2).moon === null, "the moon has set by 2 am");

/* Phases and greetings through Dec 16. */
var rows = [
  [2, 0, "night", "GOOD EVENING"],
  [6, 30, "night", "GOOD EVENING"],
  [6, 50, "dawn", "GOOD MORNING"],
  [7, 20, "sunrise", "GOOD MORNING"],
  [12, 0, "day", "GOOD AFTERNOON"],
  [16, 22, "sunset", "GOOD AFTERNOON"],
  [16, 35, "dusk", "GOOD EVENING"],
  [16, 50, "dusk", "GOOD EVENING"],
  [17, 40, "night", "GOOD EVENING"]
];
rows.forEach(function (r) {
  var s = state(r[0], r[1]), label = r[0] + ":" + (r[1] < 10 ? "0" : "") + r[1];
  assert(s.phase === r[2], label + " phase: got " + s.phase + ", want " + r[2]);
  assert(s.greeting === r[3], label + " greeting: got " + s.greeting + ", want " + r[3]);
});
/* Far north the sun keeps odd hours; the greeting keeps ours. Pangnirtung, on the Arctic Circle, has New York's time. */
[[2026, 11, 16, 8, 5, "GOOD MORNING", "before a late dawn"], [2026, 11, 16, 7, 0, "GOOD EVENING", "in the dark before eight"], [2026, 5, 21, 21, 30, "GOOD EVENING", "with the sun still up"],
  [2026, 5, 21, 20, 30, "GOOD AFTERNOON", "in a long afternoon"]].forEach(function (c) {
  var got = skyState(new Date(c[0], c[1], c[2], c[3], c[4]), 66.15, -65.71).greeting;
  assert(got === c[5], "far north, " + c[6] + ": got " + got + ", want " + c[5]);
});
assert(state(7, 20).warmth > 0.8, "warm just after sunrise");
assert(state(12).warmth === 0 && state(12).stars === 0, "noon: no warmth, no stars");
assert(state(16, 50).warmth > 0 && state(16, 50).warmth < 1, "dusk: warmth fading");
assert(state(2).stars === 1 && state(2).sun === null, "2 am: full stars, no sun");
assert(state(16, 50).sun.y > 0.74, "dusk: 20 minutes after sunset the sun is well behind the mountains (" + state(16, 50).sun.y.toFixed(2) + ")");
assert(state(12).sun !== null && state(12).sun.y < 0.55, "noon: the sun is up in the banner");

/* Banner positions, warmth, location, colours. */
near(toBanner({ along: -1, altitude: 0 }).x, 0.36, 1e-9, "a rise is left of the middle, clear of the greeting");
near(toBanner({ along: 0, altitude: 30 }).x, 0.61, 1e-9, "the highest point is in the middle");
near(toBanner({ along: 1, altitude: 0 }).x, 0.86, 1e-9, "a set is on the right");
near(toBanner({ along: -1.4, altitude: 0 }).x, 0.36, 1e-9, "never further left than that");
near(toBanner({ along: 0, altitude: 0 }).y, 0.58, 1e-9, "the horizon line");
near(toBanner({ along: 0, altitude: 60 }).y, 0.24, 1e-9, "high in the sky");
near(warmthFor(1), 1, 1e-9, "warmest at 1 degree");
near(warmthFor(8), 0, 1e-9, "no warmth at 8 degrees");
near(warmthFor(-6), 0, 1e-9, "no warmth at -6 degrees");
assert(JSON.stringify(locationFor("America/New_York", 300)) === "[40.71,-74.01]", "New York's time zone");
near(locationFor("America/Lima", 300)[0], -12.05, 0.1, "Lima: 12 degrees south");
near(locationFor("America/Lima", 300)[1], -77.05, 0.1, "Lima: 77 degrees west");
near(locationFor("Asia/Kolkata", -330)[0], 22.5, 0.1, "India's time zone");
near(locationFor("Asia/Calcutta", -330)[0], 22.5, 0.1, "...and its old name, which Chrome still uses");
assert(["Europe/Madrid", "America/Puerto_Rico", "America/Argentina/Buenos_Aires", "America/Buenos_Aires", "Australia/Sydney", "Africa/Lagos", "Pacific/Auckland"].every(function (z) { return SKY_PLACES[z]; }), "every zone in the world is known");
/* Everywhere the sun glides evenly from left to right, from its rise to its set. By compass direction alone it would hug the left
   edge all morning in the tropics, jump across at noon, and start a northern summer's day by going backwards. */
function crossing(zone, month, day) {
  var place = locationFor(zone, 300), t = sunTimes(new Date(2026, month, day, 12), place[0], place[1]), at = [];
  for (var k = 0; k <= 12; k++) at.push(skyState(new Date(+t.sunrise + k / 12 * (t.sunset - t.sunrise)), place[0], place[1]).sun.x);
  return at;
}
[["America/Lima", 11, 16], ["America/Lima", 5, 16], ["America/Lima", 2, 1], ["America/New_York", 5, 21], ["America/New_York", 11, 16], ["Australia/Sydney", 11, 21], ["Australia/Sydney", 5, 21]].forEach(function (c) {
  var at = crossing(c[0], c[1], c[2]), steps = at.slice(1).map(function (x, i) { return x - at[i]; }), least = Math.min.apply(null, steps), most = Math.max.apply(null, steps);
  assert(least > 0.02 && most - least < 0.006, c[0] + " in month " + (c[1] + 1) + ": the sun moves evenly to the right (steps " + least.toFixed(3) + " to " + most.toFixed(3) + ")");
  near(at[6], 0.61, 0.01, "...and is highest in the middle");
});
[["America/New_York", 5, 11], ["Australia/Sydney", 11, 5]].forEach(function (c) {
  var summer = crossing(c[0], c[1], 21), winter = crossing(c[0], c[2], 21);
  assert(summer[0] < winter[0] - 0.05 && summer[12] > winter[12] + 0.05, c[0] + ": a summer day's arc is wider than a winter day's (" + [summer[0], winter[0]].map(function (x) { return x.toFixed(2); }) + ")");
});
var white = [0, 4, 8, 12, 16, 20].map(function (hour) { return skyState(new Date(Date.UTC(2026, 5, 21, hour)), 78.22, 15.65).sun.x; }); /* Svalbard's midnight sun goes round and round */
assert(white.every(function (x, i) { return x >= 0.36 && x <= 0.86 && Math.abs(x - white[(i + 1) % 6]) < 0.3; }), "a sun that never sets has no jump in its way round (" + white.map(function (x) { return x.toFixed(2); }) + ")");
var lima = locationFor("America/Lima", 300), noonThere = skyState(new Date(Date.UTC(2026, 11, 21, 17, 5)), lima[0], lima[1]);
assert(noonThere.phase === "day" && noonThere.sun.y < 0.26, "Lima at noon in December: the sun is nearly overhead (" + noonThere.sun.y.toFixed(2) + ")");
assert(JSON.stringify(locationFor("Etc/GMT+3", 180)) === "[40,-45]", "unknown zones fall back by UTC offset");
assert(skyColor(0, 0.5).join() === "0,0,0", "black stays black at any warmth");
assert(skyColor(255, 0).join() === "244,244,244", "white, no warmth: Tab's white");
assert(skyColor(255, 1).join() === "255,240,210", "white, full warmth: warm cream");

/* The picture (scene.js), 0-255 greys. */
var C = 460, R = 180;
function put(base, changes) { var s = {}, k; for (k in base) s[k] = base[k]; for (k in changes) s[k] = changes[k]; return s; }
function disc(grid, at, r, test) {
  var sum = 0, n = 0, low = 255, high = 0;
  for (var y = 0; y < R; y++) for (var x = 0; x < C; x++) {
    var dx = x - at.x * C, dy = y - at.y * R;
    if (Math.hypot(dx, dy) < r * R && test(dx, dy)) { var v = grid[y * C + x]; sum += v; n++; low = Math.min(low, v); high = Math.max(high, v); }
  }
  return { mean: sum / n, low: low, high: high };
}
/* Stars: single pixels in the open sky far brighter than everything two pixels away. */
function starCount(grid, body) {
  var n = 0;
  for (var y = 2; y < R * 0.4; y++) for (var x = 2; x < C - 2; x++) {
    if (body && Math.hypot(x - body.x * C, y - body.y * R) < R * 0.25) continue;
    var v = grid[y * C + x], round = Math.max(grid[y * C + x - 2], grid[y * C + x + 2], grid[(y - 2) * C + x], grid[(y + 2) * C + x]);
    if (v > 70 && v > round + 40) n++;
  }
  return n;
}
var spot = { x: 0.62, y: 0.3 }, night = put(state(20), { moon: { x: spot.x, y: spot.y, phase: 0.25 } }), half = skyGrid(C, R, night);
var right = disc(half, spot, SCENE_MOON_R * 0.9, function (dx) { return dx > 4; }), left = disc(half, spot, SCENE_MOON_R * 0.9, function (dx) { return dx < -4; });
assert(right.mean > 150 && left.mean < 75, "first quarter: the moon's right half is lit, its left dark (" + right.mean.toFixed() + ", " + left.mean.toFixed() + ")");
var waning = skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: 0.75 } }));
assert(disc(waning, spot, SCENE_MOON_R * 0.9, function (dx) { return dx < -4; }).mean > 150, "last quarter: the left half is lit");
/* A leaning moon is the same moon, turned: with a quarter turn clockwise the light that was on the right is underneath. */
var tipped = skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: 0.25, lean: Math.PI / 2 } }));
var under = disc(tipped, spot, SCENE_MOON_R * 0.9, function (dx, dy) { return dy > 4; }).mean, over = disc(tipped, spot, SCENE_MOON_R * 0.9, function (dx, dy) { return dy < -4; }).mean;
assert(under > 150 && over < 75, "a first-quarter moon on its back is lit underneath (" + under.toFixed() + " below, " + over.toFixed() + " above)");
var thin = skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: 0.12, lean: Math.PI / 2 } }));
assert(disc(thin, spot, SCENE_MOON_R * 0.97, function (dx, dy) { return dy > SCENE_MOON_R * R * 0.82; }).high > 215, "a crescent on its back still shines");
/* The moon is minimal: one smooth shape fading softly downward, with no patches or craters. */
var fullGrid = skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: 0.5 } }));
function band(from, to) { return disc(fullGrid, spot, SCENE_MOON_R * 0.8, function (dx, dy) { var v = dy / (SCENE_MOON_R * R); return v > from && v < to; }).mean; }
var tones = [band(-0.8, -0.4), band(-0.4, 0), band(0, 0.4), band(0.4, 0.8)];
assert(tones[0] > 215 && tones[0] >= tones[1] && tones[1] > tones[2] && tones[2] > tones[3] && tones[3] > 110,
  "full moon: bright at the top, fading softly down (" + tones.map(function (t) { return t.toFixed(); }).join(", ") + ")");
var sides = [disc(fullGrid, spot, SCENE_MOON_R * 0.8, function (dx) { return dx < -3; }).mean, disc(fullGrid, spot, SCENE_MOON_R * 0.8, function (dx) { return dx > 3; }).mean];
assert(Math.abs(sides[0] - sides[1]) < 6, "full moon: no patches, both sides alike (" + sides[0].toFixed() + ", " + sides[1].toFixed() + ")");
function moonAt(phase) { return skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: phase } })).join(); }
assert(moonAt(0.42) === moonAt(0.5) && moonAt(0.58) === moonAt(0.5), "a nearly full moon is drawn as a full circle, not an egg");
assert(moonAt(0.38) !== moonAt(0.5) && moonAt(0.62) !== moonAt(0.5), "a moon a few days from full still shows its real shape");
var gib = skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: 0.36 } }));
var grey = disc(gib, spot, SCENE_MOON_R * 0.93, function (dx, dy) { return dx < -SCENE_MOON_R * R * 0.82 && Math.abs(dy) < 5; }).mean;
var sky = disc(gib, { x: spot.x - SCENE_MOON_R * 1.3 * R / C, y: spot.y }, 0.02, function () { return true; }).mean;
assert(grey > sky + 25 && grey < 150, "between half and full, the shadowed part is solid grey, so the moon stays a circle (" + grey.toFixed() + ", sky " + sky.toFixed() + ")");
var shadow = disc(half, spot, SCENE_MOON_R * 0.8, function (dx) { return dx < -4; }).mean, beside = disc(half, { x: spot.x - (SCENE_MOON_R * 1.35) * R / C, y: spot.y }, 0.025, function () { return true; }).mean;
assert(shadow >= beside - 6, "night: the moon's dark side is sky, not a black hole (" + shadow.toFixed() + " next to " + beside.toFixed() + ")");
assert(starCount(half, spot) > 15, "night: stars are out (" + starCount(half, spot) + ")");
var eve = put(state(16, 20), { sun: { x: 0.8, y: 0.55 }, moon: { x: 0.45, y: 0.3, phase: 0.25 } }), evening = skyGrid(C, R, eve);
var shade = disc(evening, eve.moon, SCENE_MOON_R * 0.8, function (dx) { return dx < -4; }).mean;
var pale = disc(evening, eve.moon, SCENE_MOON_R * 0.8, function (dx) { return dx > 4; }).mean;
var around = disc(evening, { x: 0.45 - 0.09, y: 0.3 }, 0.05, function () { return true; }).mean;
assert(Math.abs(shade - around) < 20, "sunset: the moon's dark side is just sky (" + shade.toFixed() + " next to " + around.toFixed() + ")");
assert(pale > around + 20 && pale < 175, "sunset: the moon is a pale ghost beside the sun (" + pale.toFixed() + ")");
var noon = state(12), day = skyGrid(C, R, noon);
assert(disc(day, noon.sun, SCENE_SUN_R * 0.8, function () { return true; }).low > 220, "noon: the sun's disc is white");
assert(starCount(day, noon.sun) === 0, "noon: no stars (" + starCount(day, noon.sun) + ")");
/* The Milky Way: a bright band from behind the mountains to the top right. It rules a moonless night, fades as the moon
   fills, and leaves the corner with the greeting dark. */
function glowIn(grid, x0, x1, y0, y1) { /* the brightest tenth of a region, small stars averaged away */
  var blocks = [];
  for (var y = Math.floor(y0 * R); y + 6 < y1 * R; y += 6) for (var x = Math.floor(x0 * C); x + 6 < x1 * C; x += 6) {
    var sum = 0;
    for (var j = 0; j < 6; j++) for (var i = 0; i < 6; i++) sum += grid[(y + j) * C + x + i];
    blocks.push(sum / 36);
  }
  blocks.sort(function (a, b) { return b - a; });
  var few = blocks.slice(0, Math.max(1, Math.round(blocks.length / 10)));
  return few.reduce(function (a, b) { return a + b; }, 0) / few.length;
}
var moonless = skyGrid(C, R, put(night, { moon: null })), bandBright = glowIn(moonless, 0.55, 0.95, 0, 0.45), corner = glowIn(moonless, 0, 0.3, 0, 0.35);
var early = skyGrid(C, R, put(night, { moon: { x: 0.38, y: 0.5, phase: 0.5 } })), bandWashed = glowIn(early, 0.75, 0.95, 0, 0.35), bandSame = glowIn(moonless, 0.75, 0.95, 0, 0.35);
assert(bandBright > 70 && corner < 30, "a moonless night: the Milky Way is bright, the greeting's corner stays dark (" + bandBright.toFixed() + ", " + corner.toFixed() + ")");
assert(bandWashed < bandSame - 12, "a full moon washes the Milky Way out (" + bandWashed.toFixed() + " against " + bandSame.toFixed() + ")");
assert(starCount(moonless) > starCount(early, { x: 0.38, y: 0.5 }) + 15, "a moonless night has many more stars (" + starCount(moonless) + " against " + starCount(early, { x: 0.38, y: 0.5 }) + ")");
/* New moon: there's nothing to see, so nothing is drawn: no glint on the lake, no hole in the stars. */
assert(skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: 0.01, lean: 0.4 } })).join() === moonless.join(), "a new moon leaves no trace");
/* A thin crescent is one clean curve, not a row of dashes. */
var sliver = skyGrid(C, R, put(night, { moon: { x: spot.x, y: spot.y, phase: 0.06 } })), gaps = 0;
for (var row = Math.round((spot.y - SCENE_MOON_R * 0.6) * R); row <= (spot.y + SCENE_MOON_R * 0.6) * R; row++) {
  var most = 0;
  for (var col = Math.round(spot.x * C); col < spot.x * C + SCENE_MOON_R * R + 1; col++) most = Math.max(most, sliver[row * C + col]);
  if (most < 150) gaps++;
}
assert(gaps === 0, "a thin crescent has no gaps (" + gaps + " rows)");
assert(half.join() === skyGrid(C, R, night).join(), "the same moment always draws the same picture");
var foot = 0; for (var q = 0; q < C; q++) foot = Math.max(foot, half[(R - 1) * C + q]);
assert(foot <= 20, "the water fades to black at the bottom edge");

/* The picture in motion: sceneMake works it out once, sceneFrame(scene, seconds) moves the parts that move. */
var live = sceneMake(C, R, night), lakeRow = Math.round(R * SCENE_LAKE);
function frame(t) { return Array.from(sceneFrame(live, t)); }
function changed(a, b, y0, y1, test) {
  var n = 0, most = 0;
  for (var y = y0; y < y1; y++) for (var x = 0; x < C; x++) if (!test || test(x, y)) {
    var diff = Math.abs(a[y * C + x] - b[y * C + x]);
    if (diff) n++;
    most = Math.max(most, diff);
  }
  return { n: n, most: most };
}
var f0 = frame(0), f3 = frame(3), top = Math.floor(R * 0.09);
assert(f0.join() === half.join(), "at rest the moving picture is the still one");
var twinkle = changed(f0, f3, 0, top);
assert(twinkle.n > 5 && twinkle.n < C * top * 0.06, "night: some stars, and only stars, change in the clear top of the sky (" + twinkle.n + " pixels)");
var jump = 0, last = frame(5);
for (var k = 1; k <= 36; k++) { var nextFrame = frame(5 + k / 12); jump = Math.max(jump, changed(last, nextFrame, 0, top).most); last = nextFrame; }
assert(jump <= 40, "stars breathe, they don't blink: at most 2 shades a frame (" + jump + ")");
assert(changed(f0, f3, lakeRow, R).n > 300, "the lake's light ripples");
assert(changed(f0, f3, lakeRow - 2, lakeRow).n === 0, "the shore and pines hold still");
assert(changed(f0, frame(40), 0, lakeRow, function (x, y) { return Math.hypot(x - spot.x * C, y - spot.y * R) < SCENE_MOON_R * R * 0.9 && x > spot.x * C + 4; }).n === 0, "the moon holds still, and no cloud crosses it");
assert(frame(3).join() === f3.join(), "a moment can be drawn again exactly");
var fell = 0;
for (var q2 = 0; q2 < 180 && !fell; q2 += 0.1) if (sceneShootingStars(live, q2).length) fell = q2;
frame(fell + 0.4); /* mid-fall */
assert(frame(fell + 3).join() === Array.from(sceneFrame(sceneMake(C, R, night), fell + 3)).join(), "a falling star leaves nothing behind");
var sunny = sceneMake(C, R, noon), n0 = Array.from(sceneFrame(sunny, 0)), n9 = Array.from(sceneFrame(sunny, 9));
assert(changed(n0, n9, 0, top).n === 0, "day: nothing twinkles");
assert(changed(n0, n9, Math.round(R * 0.2), Math.round(R * 0.4)).n > 100, "clouds drift");
/* Shooting stars: a few every minute, now and then two together. */
var times = [], pairs = 0, up = false;
for (var sec = 0; sec < 600; sec += 0.05) {
  var falling = sceneShootingStars(live, sec).length;
  if (falling > 1) pairs++;
  if (falling && !up) times.push(sec);
  up = falling > 0;
}
assert(times.length >= 20 && times.length <= 40, "2 to 4 shooting stars a minute (" + times.length + " in 10)");
assert(times.slice(1).every(function (v, k) { return v - times[k] > 4; }), "never in a rush: over 4 seconds apart");
assert(pairs > 0, "sometimes two fall together");
var gone = true;
for (sec = 0; sec < 180; sec += 0.25) if (sceneShootingStars(sunny, sec).length) gone = false;
assert(gone, "no shooting stars by day");
var bright = 0, quiet = frame(times[0] - 0.05).slice(), falls = frame(times[0] + 0.6);
for (k = 0; k < C * lakeRow; k++) if (falls[k] > quiet[k] + 60) bright++;
assert(bright > 8, "a shooting star is a clear bright streak (" + bright + " pixels)");

/* The big view: the song's cover stands over the lake on the left, and the water mirrors it. Everything in cells of the sky. */
[[597, 301, "a big screen"], [480, 300, "a laptop's window"], [300, 300, "a square window"], [210, 300, "a tall window"]].forEach(function (size) {
  var cols = size[0], rows = size[1], water = Math.round(rows * SCENE_LAKE);
  [[1, "the cover"], [9 / 16, "a Canvas video"]].forEach(function (shape) {
    var at = sceneStand(cols, rows, shape[0]), name = shape[1] + " in " + size[2];
    assert([at.x, at.y, at.wide, at.high].every(function (n) { return n === Math.round(n) && n > 0; }), name + " stands on whole cells");
    near(at.wide / at.high, shape[0], 0.02, name + " keeps its shape");
    assert(at.y >= rows * 0.06 && at.y + at.high < water && at.y + at.high > water - rows * 0.08, name + " floats just over the water, clear of the top (" + [at.y, at.y + at.high, water].join(", ") + ")");
    assert(at.x >= cols * 0.04 && at.x + at.wide <= cols * 0.45, name + " stays on the left, so the sun and the moon have the right (" + (at.x + at.wide) + " of " + cols + ")");
  });
});
assert(sceneStand(597, 301, 1).high > 301 * 0.5, "on a big screen the cover is more than half as tall as the sky");
var wideC = 300, shore = Math.round(R * SCENE_LAKE), stand = sceneStand(wideC, R, 1), dark = { stars: 1, lift: 0, warmth: 0 };
/* Its upper half is red, its lower half blue. */
var paint = new Uint8ClampedArray(stand.wide * stand.high * 4);
for (k = 0; k < stand.wide * stand.high; k++) paint.set(k < stand.wide * stand.high / 2 ? [250, 0, 0, 255] : [0, 0, 250, 255], k * 4);
function pond(t, data) {
  var scene = sceneMake(wideC, R, dark);
  if (data) { scene.things = [sceneStand(wideC, R, 1)]; sceneSee(scene.things[0], data); }
  var grid = Array.from(sceneFrame(scene, t)), colours = grid.map(function (grey, i) { var c = sceneTint(scene, i, grey); return c && [c & 255, c >> 8 & 255, c >> 16 & 255]; });
  return { grid: grid, colours: colours };
}
var bare = pond(2, null), wet = pond(2, paint), outside = 0, tinted = [], strayed = 0;
wet.grid.forEach(function (grey, i) {
  var x = i % wideC, y = Math.floor(i / wideC), c = wet.colours[i], near1 = x >= stand.x - 4 && x < stand.x + stand.wide + 4;
  if ((y < shore || !near1) && grey !== bare.grid[i]) outside++;
  if (c) { if (y < shore || !near1) strayed++; if (grey > 0) tinted.push([y, c]); }
});
assert(bare.colours.every(function (c) { return !c; }), "without a cover the water has no colours");
assert(outside === 0 && strayed === 0, "the cover only changes the water under it (" + outside + ", " + strayed + ")");
assert(tinted.length > 60 && tinted.every(function (p) { return p[1][1] === 0 && (p[1][0] === 0) !== (p[1][2] === 0); }), "its reflection is in its own colours (" + tinted.length + " cells)");
var blues = tinted.filter(function (p) { return p[1][2] > 0; }).map(function (p) { return p[0]; });
assert(blues.length > 60 && Math.min.apply(null, blues) === Math.min.apply(null, tinted.map(function (p) { return p[0]; })), "upside down, like in any lake: its lower edge is nearest the shore");
assert(tinted.every(function (p) { return Math.max.apply(null, p[1]) <= 170; }), "darker than the cover itself, so it never competes with it (" + Math.max.apply(null, tinted.map(function (p) { return Math.max.apply(null, p[1]); })) + ")");
assert(pond(3.5, paint).grid.join() !== wet.grid.join() && pond(2, paint).grid.join() === wet.grid.join(), "it ripples with the water");
var white = new Uint8ClampedArray(paint.length).fill(255), black = new Uint8ClampedArray(paint.length);
assert(Math.max.apply(null, pond(2, white).grid.slice(shore * wideC)) <= 200 && pond(2, black).grid.length === wet.grid.length, "a white cover doesn't glare in the water, and a black one can be drawn too");

/* The big view's picture is a banner with a longer lake under it, down to the bottom of the screen. */
var tall = R + 46, classic = sceneFrame(sceneMake(wideC, R, night), 2), long = sceneMake(wideC, tall, night, R), deepest = sceneFrame(long, 2), above = 0, below = 0;
for (k = 0; k < shore * wideC; k++) if (classic[k] !== deepest[k]) above++;
assert(deepest.length === wideC * tall && above === 0, "a longer lake changes nothing above the water (" + above + " cells)");
for (k = (tall - 1) * wideC; k < tall * wideC; k++) below = Math.max(below, deepest[k]);
var middle = 0;
for (k = (R + 4) * wideC; k < (R + 5) * wideC; k++) middle = Math.max(middle, deepest[k]);
assert(below <= 20 && middle > 60, "it goes on glittering, and fades to black at the bottom of the screen (" + middle + ", " + below + ")");
var early = Array.from(sceneFrame(long, 2)).slice(R * wideC), later = Array.from(sceneFrame(long, 5)).slice(R * wideC), moved = 0;
early.forEach(function (grey, i) { if (grey !== later[i]) moved++; });
assert(moved > 100, "...and ripples down there too (" + moved + " cells)");

/* Words over the water: letters with the picture showing between them. Here two of them, one lit and one still to come. */
var sign = { x: 120, y: shore - 30, wide: 60, high: 20 }, ink = new Uint8ClampedArray(sign.wide * sign.high * 4);
for (k = 0; k < sign.wide * sign.high; k++) { var col = k % sign.wide; if (col >= 5 && col < 20) ink.set([255, 255, 255, 255], k * 4); else if (col >= 35 && col < 50) ink.set([255, 255, 255, 110], k * 4); }
function wordsAt(t, warm) {
  var scene = sceneMake(wideC, R, warm ? put(state(16.4), {}) : dark);
  var plain = Array.from(sceneFrame(scene, t));
  scene.things = [{ x: sign.x, y: sign.y, wide: sign.wide, high: sign.high }];
  sceneSpell(scene.things[0], ink);
  var grid = Array.from(sceneFrame(scene, t)), sums = { lit: 0, later: 0, hole: 0, strayed: 0, tinted: 0 };
  for (var i = 0; i < grid.length; i++) {
    var x = i % wideC - sign.x, y = Math.floor(i / wideC);
    if (sceneTint(scene, i, grid[i])) sums.tinted++;
    if (grid[i] === plain[i]) continue;
    if (y < shore || x < -4 || x > sign.wide + 4) sums.strayed++;
    else if (x >= 9 && x < 16) sums.lit += grid[i] - plain[i];
    else if (x >= 39 && x < 46) sums.later += grid[i] - plain[i];
    else if (x >= 24 && x < 31) sums.hole++;
  }
  return sums;
}
var spelled = wordsAt(2);
assert(spelled.lit > 2000 && spelled.later > 300 && spelled.later < spelled.lit * 0.6, "the lake mirrors words, lit letters brighter than those to come (" + spelled.lit + ", " + spelled.later + ")");
assert(spelled.hole === 0 && spelled.strayed === 0, "between the letters and around them it's the picture it always was (" + spelled.hole + ", " + spelled.strayed + ")");
var both = sceneMake(wideC, R, dark);
both.things = [{ x: 0, y: 0, wide: 1, high: 1, light: null, hue: null }, sceneStand(wideC, R, 1)];
sceneSee(both.things[1], paint);
var bothGrid = sceneFrame(both, 2), wrong = 0, reds = 0;
for (k = shore * wideC; k < R * wideC; k++) { var colour = sceneTint(both, k, bothGrid[k]); if (colour) { reds++; if (colour !== 0 && (colour >> 8 & 255) > 0) wrong++; } }
assert(reds > 300 && wrong === 0, "a cover that isn't there yet doesn't mix up the colours of the next (" + reds + ")");
assert(spelled.tinted === 0 && wordsAt(2, true).tinted === 0, "words have no colour of their own: at sunset they burn orange in the water like everything else");

/* Only a patch of the words has changed, a letter that has lit up: the rest stays, and it's the same as if all of it had been shown again. */
function patched(clears) {
  var a = sceneMake(wideC, R, dark), b = sceneMake(wideC, R, dark), next = new Uint8ClampedArray(ink), spot = { x: 30, y: 4, wide: 25, high: 9 }, part = new Uint8ClampedArray(spot.wide * spot.high * 4), differs = 0;
  for (var y = 0; y < sign.high; y++) for (var x = 0; x < sign.wide; x++) {
    var i = (y * sign.wide + x) * 4, inside = x >= spot.x && x < spot.x + spot.wide && y >= spot.y && y < spot.y + spot.high;
    if (inside) next[i + 3] = clears ? 0 : (x + y) % 3 ? 255 : 0;
    if (inside) part.set(next.subarray(i, i + 4), ((y - spot.y) * spot.wide + x - spot.x) * 4);
  }
  a.things = [{ x: sign.x, y: sign.y, wide: sign.wide, high: sign.high }];
  b.things = [{ x: sign.x, y: sign.y, wide: sign.wide, high: sign.high }];
  sceneSpell(a.things[0], ink);
  sceneFrame(a, 2);
  sceneSpell(a.things[0], part, spot);
  sceneSpell(b.things[0], next);
  var one = sceneFrame(a, 3), two = sceneFrame(b, 3);
  for (var k = 0; k < one.length; k++) if (one[k] !== two[k]) differs++;
  sceneSpell(a.things[0], part, spot); /* twice before the next picture */
  sceneSpell(a.things[0], part, spot);
  one = sceneFrame(a, 4);
  two = sceneFrame(b, 4);
  for (k = 0; k < one.length; k++) if (one[k] !== two[k]) differs++;
  return differs;
}
assert(patched(false) === 0 && patched(true) === 0, "a patch of new letters is the same as all of them shown again (" + [patched(false), patched(true)].join(", ") + " cells differ)");
var blank = { x: sign.x, y: sign.y, wide: sign.wide, high: sign.high };
sceneSpell(blank, new Uint8ClampedArray(5 * 4 * 4).fill(255), { x: 10, y: 2, wide: 5, high: 4 });
assert(blank.light.filter(function (v) { return v >= 0; }).length === 20, "...and where there was nothing before, there's only the patch");

/* Where words go: right of the cover, from its top edge to its bottom edge. */
[[597, 298, 1], [597, 298, 9 / 16], [300, 300, 1], [210, 300, 1]].forEach(function (size) {
  var cover = sceneStand(size[0], size[1], size[2]), words = sceneWords(size[0], cover);
  assert(words.x > cover.x + cover.wide && words.x - cover.x - cover.wide < size[0] * 0.05 && words.x + words.wide <= size[0] * 0.95 && words.wide > size[0] * 0.4, "words stand beside the picture (" + [words.x, words.wide, size[0]].join(", ") + ")");
  assert(words.roof === cover.y && words.floor === cover.y + cover.high, "...between its top and its bottom edge");
});

/* Along rows of words the picture keeps quiet, so they're easy to read under any sky: the brighter it is there the more, while the dark
   stays as it is. Nothing turns round: what's brighter stays brighter. */
function meanOf(grid, x0, y0, x1, y1) { var n = 0; for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) n += grid[y * wideC + x]; return n / (x1 - x0) / (y1 - y0); }
function hushed(state, rows) {
  var scene = sceneMake(wideC, R, state), before = Array.from(sceneFrame(scene, 2));
  sceneHush(scene, rows, true);
  return { scene: scene, before: before, after: Array.from(sceneFrame(scene, 2)) };
}
var moonX = Math.round(night.moon.x * wideC), moonY = Math.round(night.moon.y * R), overMoon = hushed(night, [[moonX - 60, moonY - 4, moonX + 60, moonY + 4]]);
var moonPart = [moonX - 6, moonY - 4, moonX + 6, moonY + 4], besideMoon = [moonX - 58, moonY - 4, moonX - 40, moonY + 4];
var whiteMoon = meanOf(overMoon.before, moonPart[0], moonPart[1], moonPart[2], moonPart[3]), dimMoon = meanOf(overMoon.after, moonPart[0], moonPart[1], moonPart[2], moonPart[3]), night1 = meanOf(overMoon.before, besideMoon[0], besideMoon[1], besideMoon[2], besideMoon[3]), night2 = meanOf(overMoon.after, besideMoon[0], besideMoon[1], besideMoon[2], besideMoon[3]);
assert(whiteMoon > 120 && dimMoon < whiteMoon * 0.5, "the moon behind a word doesn't outshine it (" + whiteMoon.toFixed(0) + ", then " + dimMoon.toFixed(0) + ")");
assert(night1 > 4 && night2 > night1 * 0.7 && dimMoon > night2 * 1.5, "...the dark sky beside it hardly changes, and the moon is still a moon (" + [night1, night2].map(function (v) { return v.toFixed(0); }).join(", then ") + ")");
/* The moon and the sun step back as a whole. Rows of small letters across them used to leave stripes, and a word that only stood near
   made them pale. And however many words there are before them, they're still the brightest thing around. */
function discOf(grid, x, y, r, ring) { /* its mean brightness, in ten slices from top to bottom, or that of the sky close around it */
  var slices = [], sum = 0, n = 0;
  for (var yy = Math.ceil(-r * 1.6); yy <= r * 1.6; yy++) for (var xx = Math.ceil(-r * 1.6); xx <= r * 1.6; xx++) {
    var far = Math.hypot(xx, yy) / r, v = grid[(y + yy) * wideC + x + xx], slice = Math.floor((yy / r + 0.9) / 1.8 * 10);
    if (ring) { if (far > 1.15 && far < 1.5) { sum += v; n++; } continue; }
    if (far > 0.9 || slice < 0 || slice > 9) continue;
    (slices[slice] = slices[slice] || []).push(v);
  }
  return ring ? sum / n : slices.map(function (s) { return s.reduce(function (a, b) { return a + b; }, 0) / s.length; });
}
function averageOf(list) { return list.reduce(function (a, b) { return a + b; }, 0) / list.length; }
var moonR = SCENE_MOON_R * R, smallRows = [[moonX - 90, moonY - 26, moonX + 20, moonY - 14, 0.4, 0.05], [moonX - 90, moonY - 8, moonX + 60, moonY - 2, 0.4, 0.05]], bigRows = [[moonX - 90, moonY + 14, moonX + 90, moonY + 30]];
[["two rows of small letters", smallRows], ["small letters above and big ones below", smallRows.concat(bigRows)]].forEach(function (one) {
  var both = hushed(night, one[1]), from = discOf(both.before, moonX, moonY, moonR), to = discOf(both.after, moonX, moonY, moonR), ringed = discOf(both.after, moonX, moonY, moonR, true);
  assert(to.every(function (v, i) { return !i || v <= to[i - 1] * 1.08; }) && averageOf(to) < averageOf(from) * 0.75, one[0] + " across the moon: it's paler all over, without stripes (" + to.map(Math.round).join(" ") + ")");
  assert(averageOf(to) > ringed + 18, "...and still brighter than the sky around it (" + [averageOf(to), ringed].map(Math.round).join(", ") + ")");
});
var nearby = hushed(night, [[moonX - 120, moonY - 6, moonX - moonR - 3, moonY + 6, 0.4, 0.05]]), alongside = hushed(night, [[moonX - 160, moonY - 10, moonX - moonR - 3, moonY + 10]]);
[["small", nearby], ["big", alongside]].forEach(function (one) {
  var from = averageOf(discOf(one[1].before, moonX, moonY, moonR)), to = averageOf(discOf(one[1].after, moonX, moonY, moonR));
  assert(to > from * 0.97, one[0] + " words that end just before the moon leave it as it is (" + [from, to].map(Math.round).join(", ") + ")");
});
[["at noon", state(11.5)], ["at sunrise", put(state(7.4), { sun: { x: 0.42, y: 0.3 } })], ["at sunset", put(state(16.2), { sun: { x: 0.7, y: 0.33 } })]].forEach(function (when) { /* near the equator the sun is that high while the sky still burns */
  var by = when[1], sunX = Math.round(by.sun.x * wideC), sunY = Math.round(by.sun.y * R), sunR = SCENE_SUN_R * R;
  var behind = hushed(by, [[sunX - 120, sunY - 12, sunX + 60, sunY - 2], [sunX - 120, sunY + 4, sunX + 40, sunY + 10, 0.4, 0.05]]), sunNow = averageOf(discOf(behind.after, sunX, sunY, sunR)), skyNow = discOf(behind.after, sunX, sunY, sunR, true);
  assert(sunNow > skyNow + 18 && sunNow < averageOf(discOf(behind.before, sunX, sunY, sunR)) * 0.8, when[0] + " the sun behind words is quieter, and still the brightest thing in its sky (" + [sunNow, skyNow].map(Math.round).join(", ") + ")");
});
var little = hushed(night, [[moonX - 60, moonY - 4, moonX + 60, moonY + 4, 0.4, 0.05]]), half = hushed(night, [[moonX - 60, moonY - 4, moonX + 60, moonY + 4, 0.4, 0.05, 0.45]]), halfMoon = meanOf(half.after, moonPart[0], moonPart[1], moonPart[2], moonPart[3]);
assert(meanOf(little.after, moonPart[0], moonPart[1], moonPart[2], moonPart[3]) < dimMoon * 1.15 && meanOf(little.after, besideMoon[0], besideMoon[1], besideMoon[2], besideMoon[3]) > night2, "a small name is quiet enough with less of it, but not on the moon itself (" + meanOf(little.after, moonPart[0], moonPart[1], moonPart[2], moonPart[3]).toFixed(0) + ")");
assert(halfMoon > dimMoon * 1.4 && halfMoon < whiteMoon * 0.75, "...unless it says that half as much will do there (" + halfMoon.toFixed(0) + ")");
var dusk16 = state(16.4), wordRow = [150, shore - 60, 260, shore - 48], duskHush = hushed(dusk16, [wordRow]), dusk1 = meanOf(duskHush.before, wordRow[0], wordRow[1], wordRow[2], wordRow[3]), dusk2 = meanOf(duskHush.after, wordRow[0], wordRow[1], wordRow[2], wordRow[3]);
assert(dusk1 > 60 && dusk2 < dusk1 * 0.75 && dusk2 < 90, "a burning evening sky steps back behind the words (" + dusk1.toFixed(0) + ", then " + dusk2.toFixed(0) + ")");
assert(meanOf(duskHush.after, 0, 0, wideC, 25) === meanOf(duskHush.before, 0, 0, wideC, 25) && meanOf(duskHush.after, 0, 60, 90, shore) === meanOf(duskHush.before, 0, 60, 90, shore), "...and away from them it doesn't change");
assert(meanOf(duskHush.after, 0, shore, wideC, R) === meanOf(duskHush.before, 0, shore, wideC, R), "...nor does the lake, which shows the sky as it really is");
var fadeOut = [], aside = Math.abs(dusk16.sun.x * wideC - wordRow[0]) > Math.abs(dusk16.sun.x * wideC - wordRow[2]) ? wordRow[0] + 5 : wordRow[2] - 5; /* the end that's further from the sun, which steps back in its own way */
for (k = 0; k < 30; k++) fadeOut.push(duskHush.scene.hush[(wordRow[3] + k) * wideC + aside]);
assert(fadeOut[0] > 0.8 && fadeOut[29] === 0 && fadeOut.every(function (v, i) { return !i || (v <= fadeOut[i - 1] && fadeOut[i - 1] - v < 0.16); }), "...with no edge anywhere: it fades out softly (" + fadeOut.slice(0, 20).map(function (v) { return v.toFixed(2); }).join(" ") + ")");
/* It comes quickly, before a line is sung, and goes slowly: with long lines and short ones in turns the sun mustn't flicker. */
var turn = sceneMake(wideC, R, dusk16), at0 = meanOf(sceneFrame(turn, 10), wordRow[0], wordRow[1], wordRow[2], wordRow[3]), seen = [], quietest;
sceneHush(turn, [wordRow]);
for (k = 1; k <= 24; k++) { seen.push(meanOf(sceneFrame(turn, 10 + k / 12), wordRow[0], wordRow[1], wordRow[2], wordRow[3])); }
quietest = seen[23];
assert(seen[0] < at0 && seen[8] < quietest + (at0 - quietest) * 0.15 && Math.abs(quietest - dusk2) < 3, "the quiet comes within about half a second (" + [at0, seen[2], seen[8], quietest].map(function (v) { return v.toFixed(0); }).join(", ") + ")");
sceneHush(turn, []);
sceneFrame(turn, 12.1);
var still1 = Array.from(turn.hush).join();
sceneFrame(turn, 12.2);
var still2 = Array.from(turn.hush).join();
sceneFrame(turn, 12.26);
assert(still1 === still2 && Array.from(turn.hush).join() !== still2, "it goes in quarter seconds, with the clouds: nobody can tell, and it's a third of the work");
seen = [];
for (k = 4; k <= 12 * 30; k++) seen.push(meanOf(sceneFrame(turn, 12 + k / 12), wordRow[0], wordRow[1], wordRow[2], wordRow[3]));
assert(seen[23] < quietest + (at0 - quietest) * 0.6 && seen[23] > quietest && seen[12 * 20] > quietest + (at0 - quietest) * 0.9, "...and goes slowly, over ten seconds or so (" + [seen[0], seen[23], seen[59], seen[239]].map(function (v) { return v.toFixed(0); }).join(", ") + ")");
sceneFrame(turn, 100);
assert(turn.hushTo === null && Array.from(turn.hush).every(function (v) { return v === 0; }), "...all of it, and then it's done");
var paused = sceneMake(wideC, R, dusk16), stand0 = Array.from(sceneFrame(paused, 5)).join();
sceneHush(paused, [wordRow]);
assert(Array.from(sceneFrame(paused, 5)).join() === stand0 && Array.from(sceneFrame(paused, 9)).join() !== stand0, "it goes by the time that passes, not by how often the picture is painted");

/* The finished pixels, which the page shows as they are, are kept up along with the greys: only where something changes. */
var live = sceneMake(wideC, tall, put(dusk16, { stars: 1 }), R), twin = sceneMake(wideC, tall, put(dusk16, { stars: 1 }), R), rightAt = [], painted = 0; /* the twin only works out greys */
live.pixels = new Int32Array(wideC * tall);
live.colours = new Int32Array(256);
for (k = 0; k < 256; k++) live.colours[k] = 255 << 24 | k << 16 | (255 - k) << 8 | k >> 1;
function rightPixels(t) {
  var bad = 0;
  sceneFrame(live, t);
  var grid = sceneFrame(twin, t);
  for (var i = 0; i < grid.length; i++) if (live.pixels[i] !== (sceneTint(twin, i, grid[i], live.colours[grid[i]]) || live.colours[grid[i]])) bad++;
  if (bad) rightAt.push(t.toFixed(2) + " s: " + bad);
  painted++;
}
rightPixels(20);
live.things = twin.things = [sceneStand(wideC, R, 1), { x: sign.x, y: sign.y, wide: sign.wide, high: sign.high }];
sceneSee(live.things[0], paint);
sceneSpell(live.things[1], ink);
[live, twin].forEach(function (one) { sceneHush(one, [wordRow]); });
for (k = 1; k <= 60; k++) rightPixels(20 + k / 6);
live.things[0].shown = 0.4;
[live, twin].forEach(function (one) { sceneHush(one, []); });
for (k = 1; k <= 30; k++) rightPixels(30 + k / 3);
live.things = twin.things = null;
rightPixels(41);
live.grid = twin.grid = null; /* another sky has taken its quiet over */
rightPixels(41.1);
assert(!rightAt.length && painted === 93, "every pixel on the screen is what the picture says, whatever has just changed (" + (rightAt.slice(0, 4).join(", ") || painted + " pictures") + ")");
