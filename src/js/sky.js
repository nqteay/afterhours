/* The sky engine: where the sun and moon are, what Home's banner looks like, and its greeting. Plain functions with
   no DOM, so the tests run them under JavaScriptCore.
   - Sun: SunCalc's formulas (after NOAA), good to about a minute.
   - Moon: the main terms of the lunar position from Meeus chapter 47, good to well under a degree.
   The picture itself is drawn by scene.js from the state this file works out. */

var NATEAY_LOCATION = null; /* dial: set to [latitude, longitude] to use instead of the time zone's city */

var SKY_RAD = Math.PI / 180, SKY_DAY_MS = 864e5, SKY_J1970 = 2440588, SKY_J2000 = 2451545;
var SKY_TILT = SKY_RAD * 23.4397; /* the Earth's axial tilt */

function _skyClamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function _skyDays(date) { return date.valueOf() / SKY_DAY_MS - 0.5 + SKY_J1970 - SKY_J2000; }
function _skyDate(julian) { return new Date((julian + 0.5 - SKY_J1970) * SKY_DAY_MS); }
function _skyRA(l, b) { return Math.atan2(Math.sin(l) * Math.cos(SKY_TILT) - Math.tan(b) * Math.sin(SKY_TILT), Math.cos(l)); }
function _skyDec(l, b) { return Math.asin(Math.sin(b) * Math.cos(SKY_TILT) + Math.cos(b) * Math.sin(SKY_TILT) * Math.sin(l)); }
function _skySidereal(d, lw) { return SKY_RAD * (280.16 + 360.9856235 * d) - lw; }
function _skySunAnomaly(d) { return SKY_RAD * (357.5291 + 0.98560028 * d); }
function _skySunLongitude(M) {
  return M + SKY_RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + SKY_RAD * 102.9372 + Math.PI;
}
/* Altitude and azimuth in degrees, the azimuth clockwise from north. */
function _skyHorizontal(H, phi, dec) {
  var alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  var fromSouth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  return { altitude: alt / SKY_RAD, azimuth: (fromSouth / SKY_RAD + 540) % 360 };
}

function sunPosition(date, lat, lon) {
  var d = _skyDays(date), L = _skySunLongitude(_skySunAnomaly(d));
  return _skyHorizontal(_skySidereal(d, -lon * SKY_RAD) - _skyRA(L, 0), lat * SKY_RAD, _skyDec(L, 0));
}

/* Civil dawn and dusk (sun 6 degrees down), sunrise and sunset (-0.833 degrees), for the local day of `date`. */
function sunTimes(date, lat, lon) {
  var noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  var lw = -lon * SKY_RAD, phi = lat * SKY_RAD, J0 = 0.0009;
  var n = Math.round(_skyDays(noon) - J0 - lw / (2 * Math.PI));
  var ds = J0 + lw / (2 * Math.PI) + n, M = _skySunAnomaly(ds), L = _skySunLongitude(M), dec = _skyDec(L, 0);
  var shift = 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L), transit = SKY_J2000 + ds + shift;
  function when(h) {
    var w = Math.acos((Math.sin(h * SKY_RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
    var set = SKY_J2000 + J0 + (w + lw) / (2 * Math.PI) + n + shift;
    return [_skyDate(transit - (set - transit)), _skyDate(set)];
  }
  var horizon = when(-0.833), civil = when(-6);
  return { dawn: civil[0], sunrise: horizon[0], sunset: horizon[1], dusk: civil[1] };
}

function moonPosition(date, lat, lon) {
  var d = _skyDays(date);
  var Lm = SKY_RAD * (218.3165 + 13.17639648 * d), Mm = SKY_RAD * (134.9634 + 13.06499295 * d);
  var D = SKY_RAD * (297.8502 + 12.19074912 * d), F = SKY_RAD * (93.2721 + 13.22935024 * d), Ms = _skySunAnomaly(d);
  var l = Lm + SKY_RAD * (6.2888 * Math.sin(Mm) + 1.274 * Math.sin(2 * D - Mm) + 0.6583 * Math.sin(2 * D)
    + 0.2136 * Math.sin(2 * Mm) - 0.1851 * Math.sin(Ms) - 0.1143 * Math.sin(2 * F));
  var b = SKY_RAD * (5.1281 * Math.sin(F) + 0.2806 * Math.sin(Mm + F) + 0.2777 * Math.sin(Mm - F) + 0.1732 * Math.sin(2 * D - F));
  var p = _skyHorizontal(_skySidereal(d, -lon * SKY_RAD) - _skyRA(l, b), lat * SKY_RAD, _skyDec(l, b));
  p.altitude -= 0.95 * Math.cos(p.altitude * SKY_RAD); /* seen from the ground, the moon sits about a degree lower */
  return p;
}

/* 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter. */
function moonPhase(date) {
  var p = ((date.valueOf() - Date.UTC(2000, 0, 6, 18, 14)) / SKY_DAY_MS / 29.530588853) % 1;
  return p < 0 ? p + 1 : p;
}

function locationFor(timeZone, offsetMinutes) {
  return NATEAY_LOCATION || SKY_PLACES[timeZone] || [40, -offsetMinutes / 4];
}

function warmthFor(altitude) { return _skyClamp(1 - Math.abs(altitude - 1) / 7, 0, 1); }

/* Where a body at (azimuth, altitude) goes on the banner, as fractions: east on the left, west on the right. */
function toBanner(azimuth, altitude) {
  /* Near the equator and south of it the sun can cross the north; folded over, it still goes left to right. */
  var across = azimuth < 90 ? 180 - azimuth : azimuth > 270 ? 540 - azimuth : azimuth;
  return { x: 0.36 + 0.5 * _skyClamp((across - 90) / 180, 0, 1), y: 0.58 - 0.34 * _skyClamp(altitude / 60, 0, 1) };
}

function _skyGreeting(date, lat, lon) {
  var t = sunTimes(date, lat, lon), day = [date.getFullYear(), date.getMonth(), date.getDate()];
  var dawn = isNaN(t.dawn) ? new Date(day[0], day[1], day[2], 5) : t.dawn;
  var sunset = isNaN(t.sunset) ? new Date(day[0], day[1], day[2], 18) : t.sunset;
  if (date < dawn) return "GOOD EVENING";
  if (date < new Date(day[0], day[1], day[2], 12)) return "GOOD MORNING";
  return date < sunset ? "GOOD AFTERNOON" : "GOOD EVENING";
}

function skyState(date, lat, lon) {
  var sun = sunPosition(date, lat, lon), alt = sun.altitude, morning = date.getHours() < 12;
  var phase = alt < -6 ? "night" : alt < 0 ? (morning ? "dawn" : "dusk") : alt < 6 ? (morning ? "sunrise" : "sunset") : "day";
  var warmth = warmthFor(alt), sunAt = null, moonAt = null;
  if (alt > -6) {
    sunAt = toBanner(sun.azimuth, alt);
    if (alt < 0) sunAt.y = 0.58 + 0.34 * Math.min(1, -alt / 6); /* below the horizon it sinks behind the mountains */
  }
  var moon = moonPosition(date, lat, lon);
  if (moon.altitude > 0 && phase !== "day") {
    moonAt = toBanner(moon.azimuth, moon.altitude);
    moonAt.phase = moonPhase(date);
  }
  return {
    phase: phase, sun: sunAt, moon: moonAt, warmth: warmth, stars: _skyClamp(-alt / 6, 0, 1),
    lift: 0.75 * _skyClamp((alt + 4) / 14, 0, 1), glow: 0.8 + 0.6 * warmth, greeting: _skyGreeting(date, lat, lon)
  };
}

/* Seven rows of "0"/"1" for `text`, glyphs joined by one blank column, like Tab's PixelFont.rows. */
function ledRows(text, glyphs) {
  var chars = Array.from(String(text).toUpperCase()), rows = ["", "", "", "", "", "", ""];
  chars.forEach(function (ch, i) {
    var glyph = (glyphs[ch] || glyphs[" "]).split("/");
    for (var r = 0; r < 7; r++) rows[r] += glyph[r] + (i < chars.length - 1 ? "0" : "");
  });
  return rows;
}
