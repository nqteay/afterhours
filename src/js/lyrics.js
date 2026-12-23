/* The lyrics' timing. Spotify only says when each line starts, so the words in it are lit at the song's own pace: close to the
   singer, not exact. Plain functions with no DOM, so the tests run them under JavaScriptCore. */

var LYRIC_VOWELS = /[aeiouyà-æè-ïò-öø-ýāăąēĕėęěĩīĭįıōŏőœũūŭůűųŷаеёиоуыэюяєіїўαεηιουωάέήίόύώϊϋΐΰ]+/gi;

/* A line's words, each as [its first letter, how many letters, how long it takes]. A word takes as long as it has syllables
   (runs of vowels; in scripts that don't write them, half its letters) and a breath. */
function lyricWords(text) {
  var words = [], word, each = /\S+/g;
  while ((word = each.exec(text))) {
    var letters = word[0].length, beats = (word[0].match(LYRIC_VOWELS) || []).length;
    if (!beats) beats = /[a-zа-яα-ω]/i.test(word[0]) ? 1 : Math.ceil(letters / 2);
    words.push([word.index, letters, beats + 0.35]);
  }
  return words;
}
function lyricBeats(text) { return lyricWords(text).reduce(function (sum, word) { return sum + word[2]; }, 0); }

/* The song's usual pace in ms per beat. `lines` are [start, text]. Lines with a pause after them seem slow, so it goes by the
   quicker ones; and nobody sings slower than about two syllables a second, so when every line has a pause it goes by that. */
function lyricPace(lines) {
  var paces = [];
  lines.forEach(function (line, i) {
    var next = lines[i + 1], beats = lyricBeats(line[1]);
    if (next && next[0] > line[0] && beats > 1.5) paces.push((next[0] - line[0]) / beats);
  });
  paces.sort(function (a, b) { return a - b; });
  return paces.length ? Math.min(420, paces[Math.floor(paces.length * 0.4)]) : 300;
}

/* How long a line is sung (ms), when the next one starts `gap` later: until just before that, or less if there's a pause. */
function lyricSung(beats, gap, pace) { return Math.min(gap * 0.94, beats * pace * 1.25); }

/* How many letters are lit when `share` of a line's singing time has gone. Never half an emoji, or a letter without its accent. */
function lyricLit(text, share) {
  var words = lyricWords(text), left = Math.min(1, share) * lyricBeats(text), lit = 0;
  for (var i = 0; i < words.length && left > 0; i++) {
    lit = words[i][0] + Math.ceil(words[i][1] * Math.min(1, left / words[i][2] + 1e-9));
    left -= words[i][2];
  }
  if (share >= 1) lit = text.length;
  while (lit > 0 && lit < text.length && /[\u0300-\u036f\u200d\ufe0f\udc00-\udfff]|\p{M}/u.test(text.charAt(lit))) lit++;
  return Math.min(lit, text.length);
}

/* Where the song is (ms). Spotify's bar glides: it's told `shown`, where the song will be in `glide` ms, and `since` ms have
   passed. A paused song is where the bar stands. */
function lyricNow(shown, glide, since) { return Math.max(0, Math.min(shown, shown - glide + since)); }

function lyricBreak(text) { return /^[\s\u2669-\u266c]*[\u2669-\u266c][\s\u2669-\u266c]*$/.test(text); }

/* Backing vocals are written in brackets: [from, to] of each. */
function lyricBacking(text) {
  var found = [], part, each = /[(\uff08][^)\uff09]*[)\uff09]/g;
  while ((part = each.exec(text))) found.push([part.index, part.index + part[0].length]);
  return found;
}
