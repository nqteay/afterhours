/* The sky engine: where the sun and moon are, what Home's banner looks like, and its greeting. Plain functions with
   no DOM, so the tests run them under JavaScriptCore.
   - Sun: SunCalc's formulas (after NOAA), with Meeus' position for today's equinox. Good to about a minute.
   - Moon: the main terms of Meeus chapter 47. Rises and sets within a minute or two of the US Naval Observatory's times.
   The picture itself is drawn by scene.js from the state this file works out. */

var NATEAY_LOCATION = null; /* dial: set to [latitude, longitude] to use instead of the time zone's city */

var SKY_RAD = Math.PI / 180, SKY_DAY_MS = 864e5, SKY_J1970 = 2440588, SKY_J2000 = 2451545;
var SKY_TILT = SKY_RAD * 23.4397; /* the Earth's axial tilt */

function _skyClamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function _skyDays(date) { return date.valueOf() / SKY_DAY_MS - 0.5 + SKY_J1970 - SKY_J2000; }
function _skyDate(julian) { return new Date((julian + 0.5 - SKY_J1970) * SKY_DAY_MS); }
function _skyRA(l, b) { return Math.atan2(Math.sin(l) * Math.cos(SKY_TILT) - Math.tan(b) * Math.sin(SKY_TILT), Math.cos(l)); }
function _skyDec(l, b) { return Math.asin(Math.sin(b) * Math.cos(SKY_TILT) + Math.cos(b) * Math.sin(SKY_TILT) * Math.sin(l)); }
function _skySidereal(d, lw) { return SKY_RAD * (280.46062 + 360.98564737 * d) - lw; }
function _skySunAnomaly(d) { return SKY_RAD * (357.5291 + 0.98560028 * d); }
/* Where the sun and moon stand along their yearly and monthly paths, measured from today's equinox. */
function _skySunLongitude(d) {
  var M = _skySunAnomaly(d);
  return SKY_RAD * (280.46646 + 0.98564736 * d + 1.9146 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
}
/* The moon's wobbles: [degrees, then how many times D, the sun's anomaly, the moon's anomaly and F go into the angle]. */
var SKY_MOON_LONGITUDE = [[6.2888, 0, 0, 1, 0], [1.274, 2, 0, -1, 0], [0.6583, 2, 0, 0, 0], [0.2136, 0, 0, 2, 0], [-0.1851, 0, 1, 0, 0],
  [-0.1143, 0, 0, 0, 2], [0.0588, 2, 0, -2, 0], [0.0571, 2, -1, -1, 0], [0.0533, 2, 0, 1, 0], [0.0458, 2, -1, 0, 0], [-0.0409, 0, 1, -1, 0],
  [-0.0347, 1, 0, 0, 0], [-0.0304, 0, 1, 1, 0]];
var SKY_MOON_LATITUDE = [[5.1281, 0, 0, 0, 1], [0.2806, 0, 0, 1, 1], [0.2777, 0, 0, 1, -1], [0.1732, 2, 0, 0, -1], [0.0554, 2, 0, -1, 1],
  [0.0463, 2, 0, -1, -1], [0.0326, 2, 0, 0, 1], [0.0172, 0, 0, 2, 1]];
function _skyMoon(d) {
  var D = SKY_RAD * (297.8502 + 12.19074912 * d), Ms = _skySunAnomaly(d);
  var Mm = SKY_RAD * (134.9634 + 13.06499295 * d), F = SKY_RAD * (93.2721 + 13.22935024 * d);
  function sum(terms) {
    return SKY_RAD * terms.reduce(function (total, t) { return total + t[0] * Math.sin(t[1] * D + t[2] * Ms + t[3] * Mm + t[4] * F); }, 0);
  }
  return {
    longitude: SKY_RAD * (218.3164 + 13.17639648 * d) + sum(SKY_MOON_LONGITUDE), latitude: sum(SKY_MOON_LATITUDE),
    /* Seen from the ground, not the middle of the Earth, the moon sits this many degrees lower at the horizon. */
    parallax: 0.9507 + 0.0518 * Math.cos(Mm) + 0.0095 * Math.cos(2 * D - Mm) + 0.0078 * Math.cos(2 * D) + 0.0028 * Math.cos(2 * Mm)
  };
}
/* Altitude and azimuth in degrees, the azimuth clockwise from north, and how far along its way across the banner. */
function _skyHorizontal(H, phi, dec) {
  var alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  var fromSouth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  return { altitude: alt / SKY_RAD, azimuth: (fromSouth / SKY_RAD + 540) % 360, along: _skyAlong(H, phi, dec) };
}
/* 0 where a body stands highest, negative before that, positive after: it glides evenly from its rise to its set, wherever on
   Earth. (Going by the compass, a tropical sun waits at the edge all morning and leaps across at noon.) The compass only says
   how wide the arc is: -1 to 1 for one that rises due east or beyond, as in summer, and less for a short winter's day. */
function _skyAlong(H, phi, dec) {
  H = Math.atan2(Math.sin(H), Math.cos(H));
  var rises = -Math.tan(phi) * Math.tan(dec); /* the cosine of the hour angle at which it rises and sets */
  if (Math.abs(rises) >= 1) return Math.sin(H); /* it never does: round and round it goes */
  var fromNorth = Math.acos(_skyClamp(Math.sin(dec) / Math.cos(phi), -1, 1)) / SKY_RAD;
  return Math.min(1, (phi > dec ? 180 - fromNorth : fromNorth) / 90) * H / Math.acos(rises);
}

function sunPosition(date, lat, lon) {
  var d = _skyDays(date), L = _skySunLongitude(d);
  return _skyHorizontal(_skySidereal(d, -lon * SKY_RAD) - _skyRA(L, 0), lat * SKY_RAD, _skyDec(L, 0));
}

/* Civil dawn and dusk (sun 6 degrees down), sunrise and sunset (-0.833 degrees), for the local day of `date`. */
function sunTimes(date, lat, lon) {
  var noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  var lw = -lon * SKY_RAD, phi = lat * SKY_RAD, J0 = 0.0009;
  var n = Math.round(_skyDays(noon) - J0 - lw / (2 * Math.PI));
  var ds = J0 + lw / (2 * Math.PI) + n, M = _skySunAnomaly(ds), L = _skySunLongitude(ds), dec = _skyDec(L, 0);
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
  var d = _skyDays(date), moon = _skyMoon(d), l = moon.longitude, b = moon.latitude;
  var p = _skyHorizontal(_skySidereal(d, -lon * SKY_RAD) - _skyRA(l, b), lat * SKY_RAD, _skyDec(l, b));
  p.altitude -= moon.parallax * Math.cos(p.altitude * SKY_RAD);
  return p;
}

/* 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter: how far the moon is ahead of the sun. */
function moonPhase(date) {
  var d = _skyDays(date), p = (_skyMoon(d).longitude - _skySunLongitude(d)) / (2 * Math.PI) % 1;
  return p < 0 ? p + 1 : p;
}

/* How the moon leans: the turn (radians, clockwise) that points its lit side at the sun. On the banner east is always left
   and west right, so a waxing moon is lit on its right and a waning one on its left; how much the light comes from above or
   below depends on the place. Near the equator a young moon lies on its back. */
function moonLean(moon, sun, waxing) {
  var h = sun.altitude * SKY_RAD, m = moon.altitude * SKY_RAD, apart = (sun.azimuth - moon.azimuth) * SKY_RAD;
  var across = Math.abs(Math.cos(h) * Math.sin(apart)), rise = Math.cos(m) * Math.sin(h) - Math.sin(m) * Math.cos(h) * Math.cos(apart);
  return Math.atan2(waxing ? -rise : rise, across);
}

function locationFor(timeZone, offsetMinutes) {
  return NATEAY_LOCATION || SKY_PLACES[timeZone] || [40, -offsetMinutes / 4];
}

function warmthFor(altitude) { return _skyClamp(1 - Math.abs(altitude - 1) / 7, 0, 1); }

/* Where a body goes on the banner, as fractions: always from the left to the right, even where the sun crosses the north. */
function toBanner(body) {
  return { x: 0.61 + 0.25 * _skyClamp(body.along, -1, 1), y: 0.58 - 0.34 * _skyClamp(body.altitude / 60, 0, 1) };
}

/* By the sun, but never later than anyone would say it: morning by eight, evening by nine, whatever the sun does up north. */
function _skyGreeting(date, lat, lon) {
  var t = sunTimes(date, lat, lon), day = [date.getFullYear(), date.getMonth(), date.getDate()];
  function clock(hour) { return new Date(day[0], day[1], day[2], hour); }
  var morning = isNaN(t.dawn) ? clock(5) : Math.min(t.dawn, clock(8));
  var evening = isNaN(t.sunset) ? clock(sunPosition(date, lat, lon).altitude > 0 ? 21 : 18) : Math.min(t.sunset, clock(21));
  if (date < morning) return "GOOD EVENING";
  if (date < clock(12)) return "GOOD MORNING";
  return date < evening ? "GOOD AFTERNOON" : "GOOD EVENING";
}

function skyState(date, lat, lon) {
  var sun = sunPosition(date, lat, lon), alt = sun.altitude, morning = date.getHours() < 12;
  var phase = alt < -6 ? "night" : alt < 0 ? (morning ? "dawn" : "dusk") : alt < 6 ? (morning ? "sunrise" : "sunset") : "day";
  var warmth = warmthFor(alt), sunAt = null, moonAt = null;
  if (alt > -6) {
    sunAt = toBanner(sun);
    if (alt < 0) sunAt.y = 0.58 + 0.34 * Math.min(1, -alt / 6); /* below the horizon it sinks behind the mountains */
  }
  var moon = moonPosition(date, lat, lon);
  if (moon.altitude > 0 && phase !== "day") {
    moonAt = toBanner(moon);
    moonAt.phase = moonPhase(date);
    moonAt.lean = moonLean(moon, sun, moonAt.phase < 0.5);
  }
  return {
    phase: phase, sun: sunAt, moon: moonAt, warmth: warmth, stars: _skyClamp(-alt / 6, 0, 1),
    lift: 0.75 * _skyClamp((alt + 4) / 14, 0, 1), glow: 0.8 + 0.6 * warmth, greeting: _skyGreeting(date, lat, lon)
  };
}
