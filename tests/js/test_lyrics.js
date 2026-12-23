/* The lyrics' timing (src/js/lyrics.js), run by tests/js/run.sh. The words are made up. */

/* Words: where each starts, how many letters it has, and how long it takes compared with the others. */
var line = "Paper boats on silver rain", words = lyricWords(line);
assert(words.length === 5 && words.map(function (w) { return line.substr(w[0], w[1]); }).join("|") === "Paper|boats|on|silver|rain", "a line's words, letter for letter");
assert(words[3][2] > words[2][2], "a word with more syllables takes longer");
assert(lyricWords("  two   gaps ").map(function (w) { return w[0]; }).join() === "2,8", "extra spaces don't count as letters");
assert(lyricWords("").length === 0 && lyricWords("   ").length === 0, "an empty line has no words");
assert(lyricWords("hmm")[0][2] === lyricWords("oh")[0][2], "a word without vowels still takes a beat");
assert(lyricWords("дождь")[0][2] < lyricWords("дорога")[0][2] && lyricWords("φως")[0][2] < lyricWords("θάλασσα")[0][2] && lyricWords("canción")[0][2] > lyricWords("sol")[0][2],
  "syllables count in Russian, Greek and Spanish too");
assert(lyricWords("夜の海を渡る")[0][2] > lyricWords("海")[0][2] + 1, "in scripts without vowels, more letters take longer");

/* Letters lit as the line is sung. */
assert(lyricLit(line, 0) === 0 && lyricLit(line, -3) === 0, "nothing is lit before the line starts");
assert(lyricLit(line, 1) === line.length && lyricLit(line, 9) === line.length, "all of it is lit at the end");
var before = 0, back = false, most = 0;
for (var k = 0; k <= 1000; k++) { var lit = lyricLit(line, k / 1000); if (lit < before) back = true; most = Math.max(most, lit - before); before = lit; }
assert(!back && most <= 2, "the letters light one after another, a space with the letter after it (at most " + most + " at once)");
var half = lyricLit(line, 0.5);
assert(half > 9 && half < 17, "halfway through the line, about half of it is lit (" + half + " of " + line.length + ")");
assert(lyricLit("", 0.5) === 0, "an empty line lights nothing");
var pair = "a\ud83c\udf19b", splits = false, marked = "e\u0301te\u0301", torn = false;
for (k = 0; k <= 200; k++) {
  var cut = pair.charCodeAt(lyricLit(pair, k / 200)), mark = marked.charCodeAt(lyricLit(marked, k / 200));
  if (cut >= 0xdc00 && cut <= 0xdfff) splits = true;
  if (mark === 0x301) torn = true;
}
assert(!splits && !torn, "an emoji or an accent never lights in halves");

/* The song's usual pace, whatever pauses there are between the lines. */
var song = [], at = 1000;
for (k = 0; k < 20; k++) { song.push([at, line]); at += k % 5 === 4 ? 9000 : 2000; }
var beats = lyricBeats(line), pace = lyricPace(song);
near(pace * beats, 2000, 1, "four lines in five take two seconds, so that's the pace");
var dreamy = lyricPace([[0, line], [8000, line], [16000, line], [24000, line]]);
assert(dreamy <= 420 && lyricSung(beats, 8000, dreamy) < 6000, "with a pause after every line the letters still don't crawl (" + lyricSung(beats, 8000, dreamy).toFixed() + " ms of 8000)");
assert(lyricPace([]) > 100 && lyricPace([[0, "one"]]) > 100, "with nothing to go by there's still a pace");
near(lyricSung(beats, 2000, pace), 1880, 1, "a line that runs into the next one is lit just before that starts");
assert(lyricSung(beats, 9000, pace) < 2600 && lyricSung(beats, 9000, pace) > 2000, "a line before a pause doesn't crawl through the pause (" + lyricSung(beats, 9000, pace).toFixed() + " ms)");
assert(lyricSung(beats, Infinity, pace) < 2600, "nor does the last line of the song");

/* The song's position, from Spotify's bar. While it plays, the bar is told once a second where the song will be a second later. */
near(lyricNow(62011, 1000, 0), 61011, 1e-9, "as the bar is told, the song is a second behind what it says");
near(lyricNow(62011, 1000, 400), 61411, 1e-9, "...and moves on with the clock");
near(lyricNow(62011, 1000, 5000), 62011, 1e-9, "a paused song stays where the bar is");
near(lyricNow(500, 1000, 0), 0, 1e-9, "never before the start");

/* An instrumental part. */
assert(["\u266a", " \u266a ", "\u266a \u266a", "\u266b"].every(lyricBreak) && !["\u266a la la", "la", ""].some(lyricBreak), "a line of nothing but notes is an instrumental part");
/* Backing vocals: the parts in brackets, brackets and all. */
assert(JSON.stringify(lyricBacking("Stay (stay) all night (all night)")) === "[[5,11],[22,33]]", "backing vocals are what's in brackets");
assert(lyricBacking("no brackets").length === 0 && JSON.stringify(lyricBacking("\u591c\uff08\u591c\uff09")) === "[[1,4]]", "...in Japanese brackets too");
