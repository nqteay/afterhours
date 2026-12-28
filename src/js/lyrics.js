/* The lyrics' timing. Spotify only says when each line starts, so the words in it are lit at the song's own pace: close to the
   singer, not exact. Plain functions with no DOM, so the tests run them under JavaScriptCore. */

var LYRIC_VOWELS = /[aeiouyà-æè-ïò-öø-ýāăąēĕėęěĩīĭįıōŏőœũūŭůűųŷаеёиоуыэюяєіїўαεηιουωάέήίόύώϊϋΐΰ]+/gi;

/* A line's words, each as [its first letter, how many letters, how long it takes]. A word takes as long as it has syllables
   (runs of vowels; in scripts that don't write them, half its letters) and a breath. This is asked for at every letter that lights up, so
   it's remembered for the last few songs' lines. */
var _lyricKnown = new Map();
function lyricWords(text) {
  if (_lyricKnown.has(text)) return _lyricKnown.get(text);
  if (_lyricKnown.size > 400) _lyricKnown.clear();
  var words = [], word, each = /\S+/g;
  _lyricKnown.set(text, words);
  while ((word = each.exec(text))) {
    var letters = word[0].length, beats = (word[0].match(LYRIC_VOWELS) || []).length;
    if (!beats) beats = /[a-zа-яα-ω]/i.test(word[0]) ? 1 : Math.ceil(letters / 2);
    words.push([word.index, letters, beats + 0.35]);
  }
  return words;
}
function lyricBeats(text) { return lyricWords(text).reduce(function (sum, word) { return sum + word[2]; }, 0); }

/* How much time this song's lines usually have for a beat of their words, in ms: until the next line starts, rests and all. `lines` are
   [start, text]. */
function lyricPace(lines) {
  var paces = [];
  lines.forEach(function (line, i) {
    var next = lines[i + 1], beats = lyricBeats(line[1]);
    if (next && next[0] > line[0] && beats > 1.5) paces.push((next[0] - line[0]) / beats);
  });
  paces.sort(function (a, b) { return a - b; });
  return paces.length ? paces[Math.floor(paces.length / 2)] : 400;
}

/* A line comes up a moment before it's sung, 0.1 seconds, or less if the line before starts only `gap` ms earlier. An eye that's that much
   ahead of the ear doesn't notice, but one that's behind does. */
function lyricEarly(gap) { return Math.min(100, gap * 0.1); }
/* How long a line is sung (ms), when the next one starts `gap` later. Nobody says when it's over, so this is what singers mostly do: dense
   words run almost into the next line, in most songs there's a breath after two thirds of the time, and in slow ones after half of it.
   Far more time than this song's lines usually have for their words (`pace`) is a pause. */
function lyricSung(beats, gap, pace) {
  var each = gap === Infinity ? pace : Math.min(gap / beats, 1.6 * pace);
  return Math.min(gap * 0.92, gap === Infinity ? gap : gap - lyricEarly(gap), beats * 579 * each / (each + 448));
}

/* When each line comes up (ms). `starts` are the lines' own times, null for a line that has none. */
function lyricUps(starts) {
  var before = -Infinity;
  return starts.map(function (start) {
    if (start === null) return null;
    var up = start - lyricEarly(start - before);
    before = start;
    return up;
  });
}
/* The line that's up at `at` ms, or -1. */
function lyricAt(ups, at) {
  for (var i = 0, up = -1; i < ups.length; i++) if (ups[i] !== null && ups[i] <= at) up = i;
  return up;
}

/* How many letters are lit when `share` of a line's singing time has gone. Never half an emoji, or a letter without its accent. */
function lyricLit(text, share) {
  var words = lyricWords(text), left = Math.min(1, share) * lyricBeats(text), lit = 0;
  for (var i = 0; i < words.length && left > 0; i++) {
    lit = words[i][0] + Math.ceil(words[i][1] * Math.min(1, left / words[i][2] + 1e-9));
    left -= words[i][2];
  }
  return share >= 1 ? text.length : lit > 0 ? lyricStep(text, lit - 1) : 0;
}
/* The share at which the next letter lights up. */
function lyricNext(text, share) {
  var words = lyricWords(text), all = lyricBeats(text), before = 0;
  for (var i = 0; i < words.length; i++) {
    for (var k = 0; k < words[i][1]; k++) {
      var next = (before + words[i][2] * k / words[i][1]) / all;
      if (next > share) return next;
    }
    before += words[i][2];
  }
  return share < 1 ? 1 : Infinity;
}
/* The end of the letter that starts at i, whole: with its accents, and an emoji with both its halves. */
function lyricStep(text, i) {
  i++;
  while (i < text.length && /[\u0300-\u036f\u200d\ufe0f\udc00-\udfff]|\p{M}/u.test(text.charAt(i))) i++;
  return Math.min(i, text.length);
}

/* Where the song is (ms). Spotify's bar glides: it's told `shown`, where the song will be in `glide` ms, and `since` ms have
   passed. A song that stands still has no glide. */
function lyricNow(shown, glide, since) { return Math.max(0, Math.min(shown, shown - glide + since)); }

/* How long the bar really glides. While the song plays it's told every second where the song will be in a second. But as the song
   pauses, jumps or goes on, it's told where the song is, in the very same words ("in a second"). Only the first fits where the song
   ought to be by now. */
function lyricGlide(shown, glide, now) { return Math.abs(shown - glide - now) < 300 ? glide : 0; }

function lyricBreak(text) { return /^[\s\u2669-\u266c]*[\u2669-\u266c][\s\u2669-\u266c]*$/.test(text); }

/* Backing vocals are written in brackets: [from, to] of each. */
function lyricBacking(text) {
  var found = [], part, each = /[(\uff08][^)\uff09]*[)\uff09]/g;
  while ((part = each.exec(text))) found.push([part.index, part.index + part[0].length]);
  return found;
}
