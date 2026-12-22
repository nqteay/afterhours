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
assert(moonPosition(at(2026, 12, 16, 20), NYC[0], NYC[1]).altitude > 20, "the moon is high at 8 pm");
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
assert(state(7, 20).warmth > 0.8, "warm just after sunrise");
assert(state(12).warmth === 0 && state(12).stars === 0, "noon: no warmth, no stars");
assert(state(16, 50).warmth > 0 && state(16, 50).warmth < 1, "dusk: warmth fading");
assert(state(2).stars === 1 && state(2).sun === null, "2 am: full stars, no sun");
assert(state(16, 50).sun.y > 0.74, "dusk: 20 minutes after sunset the sun is well behind the mountains (" + state(16, 50).sun.y.toFixed(2) + ")");
assert(state(12).sun !== null && state(12).sun.y < 0.55, "noon: the sun is up in the banner");

/* Banner positions, warmth, location, colours. */
near(toBanner(90, 0).x, 0.36, 1e-9, "east is left of the middle, clear of the greeting");
near(toBanner(180, 30).x, 0.61, 1e-9, "south is in the middle");
near(toBanner(270, 0).x, 0.86, 1e-9, "west is on the right");
near(toBanner(180, 0).y, 0.58, 1e-9, "the horizon line");
near(toBanner(180, 60).y, 0.24, 1e-9, "high in the sky");
near(warmthFor(1), 1, 1e-9, "warmest at 1 degree");
near(warmthFor(8), 0, 1e-9, "no warmth at 8 degrees");
near(warmthFor(-6), 0, 1e-9, "no warmth at -6 degrees");
assert(JSON.stringify(locationFor("America/New_York", 300)) === "[40.71,-74.01]", "New York's time zone");
near(locationFor("America/Lima", 300)[0], -12.05, 0.1, "Lima: 12 degrees south");
near(locationFor("America/Lima", 300)[1], -77.05, 0.1, "Lima: 77 degrees west");
near(locationFor("Asia/Kolkata", -330)[0], 22.5, 0.1, "India's time zone");
near(locationFor("Asia/Calcutta", -330)[0], 22.5, 0.1, "...and its old name, which Chrome still uses");
assert(["Europe/Madrid", "America/Puerto_Rico", "America/Argentina/Buenos_Aires", "America/Buenos_Aires", "Australia/Sydney", "Africa/Lagos", "Pacific/Auckland"].every(function (z) { return SKY_PLACES[z]; }), "every zone in the world is known");
/* South of the tropics the sun crosses the north; it still rises on the left and sets on the right. */
near(toBanner(60, 10).x, toBanner(120, 10).x, 1e-9, "a sunrise north of east is as far along as one south of it");
near(toBanner(300, 10).x, toBanner(240, 10).x, 1e-9, "a sunset north of west too");
near(toBanner(0, 50).x, 0.61, 1e-9, "noon in the north is the middle");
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

/* The LED rows, like Tab's PixelFont.rows. */
assert(JSON.stringify(ledRows("GO", NATEAY_GLYPHS)) === JSON.stringify(
  ["01110001110", "10001010001", "10000010001", "10111010001", "10001010001", "10001010001", "01111001110"]), "GO");
assert(JSON.stringify(ledRows("go", NATEAY_GLYPHS)) === JSON.stringify(ledRows("GO", NATEAY_GLYPHS)), "lowercase");
