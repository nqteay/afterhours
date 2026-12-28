/* The lyrics' timing (src/js/lyrics.js), run by tests/js/run.sh. The words are made up. */

/* Words: where each starts, how many letters it has, and how long it takes compared with the others. */
var line = "Paper boats on silver rain", words = lyricWords(line);
assert(words.length === 5 && words.map(function (w) { return line.substr(w[0], w[1]); }).join("|") === "Paper|boats|on|silver|rain", "a line's words, letter for letter");
assert(words[3][2] > words[2][2], "a word with more syllables takes longer");
assert(lyricWords("  two   gaps ").map(function (w) { return w[0]; }).join() === "2,8", "extra spaces don't count as letters");
assert(lyricWords(line) === words && lyricWords("Paper boats") !== words, "they're only looked for once, not for every letter that lights up");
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
/* When to look again: the moment the next letter is due. */
[line, "a", "Hold the night (hold the night)", "\u591c\u306e\u6d77\u3092\u6e21\u308b", "  two   gaps  "].forEach(function (text) {
  var share = -0.5, early = "", late = "", n = 0;
  while (lyricLit(text, share) < text.length && n < 200) {
    var next = lyricNext(text, share);
    if (!(next > share)) { early = "no way on from " + share; break; }
    if (lyricLit(text, next - 1e-6) !== lyricLit(text, share)) early = "a letter before " + next;
    if (lyricLit(text, next + 1e-6) <= lyricLit(text, share)) late = "nothing new at " + next;
    share = next + 1e-6;
    n++;
  }
  assert(!early && !late && n > 0 && n <= text.length + 1, "the next letter's moment is known (" + JSON.stringify(text) + ": " + (early || late || n + " looks") + ")");
});
assert(lyricNext(line, 1) === Infinity && lyricNext(line, 3) === Infinity && lyricNext("", 0.5) === 1, "after the last one there's nothing to wait for");

/* The song's usual pace, whatever pauses there are between the lines. */
var song = [], at = 1000;
for (k = 0; k < 20; k++) { song.push([at, line]); at += k % 5 === 4 ? 9000 : 2000; }
var beats = lyricBeats(line), pace = lyricPace(song);
near(pace * beats, 2000, 1, "four lines in five have two seconds, so that's usual");
/* Nobody says when a line is over, only when the next one starts. What singers make of that time: */
function share(gap, usual) { return lyricSung(beats, gap, usual) / gap; }
var each = [130, 200, 350, 500, 700].map(function (x) { return share(x * beats, x); });
assert(each[0] > 0.9 && each[0] <= 0.92, "words as dense as in a rap run almost into the next line (" + each[0] + ")");
assert(each[2] > 0.68 && each[2] < 0.76 && each[3] > 0.57 && each[3] < 0.65, "in most songs a line is done after about two thirds of the time, and then there's a breath (" + each[2].toFixed(2) + ", " + each[3].toFixed(2) + ")");
assert(each.every(function (v, i) { return !i || v < each[i - 1]; }) && 700 * each[4] > 500 * each[3], "the more time there is for the words, the longer they take, but the more of it is a rest (" + each.map(function (v) { return v.toFixed(2); }).join(", ") + ")");
assert(lyricSung(beats, 9000, pace) < 2600 && lyricSung(beats, 9000, pace) > lyricSung(beats, 2000, pace), "a line before a long pause doesn't crawl through the pause (" + lyricSung(beats, 9000, pace).toFixed() + " ms of 9000)");
assert(lyricSung(beats, Infinity, pace) > 1000 && lyricSung(beats, Infinity, pace) < 2000, "nor does the last line of the song (" + lyricSung(beats, Infinity, pace).toFixed() + ")");
near(lyricPace([[0, line], [2000, ""], [9000, line], [11000, ""], [20000, line], [22000, ""]]) * beats, 2000, 1, "an empty line says that the singer is done: the pause after it isn't singing");
assert(lyricPace([]) > 100 && lyricPace([[0, "one"]]) > 100, "with nothing to go by there's still a pace");

/* A line comes up a moment before it's sung, by less than anybody notices. */
var starts = [null, null, 1000, 3000, 3400, 9000], ups = lyricUps(starts);
assert(ups[0] === null && ups[1] === null, "Spotify's empty lines never come up");
near(ups[2], 900, 1e-9, "the first line comes up 0.1 seconds early");
near(ups[3], 2900, 1e-9, "so does the next");
near(ups[4], 3360, 1e-9, "after a very short line there's less time for that");
near(ups[5], 8900, 1e-9, "and after a pause there's plenty");
assert([0, 899, 900, 2899, 2900, 3359, 3360, 8899, 8900, 99999].map(function (t) { return lyricAt(ups, t); }).join() === "-1,-1,2,2,3,3,4,4,5,5", "...and stays up until the next one does");
assert(lyricAt([], 5) === -1 && lyricAt([null, null], 5) === -1, "a song with no lines, or no times, has none up");
assert([100, 400, 1000, 1900, 2000, 6000].every(function (gap) { return lyricSung(9, gap, gap / 9) > gap * 0.4 && lyricSung(9, gap, gap / 9) <= lyricUps([0, gap])[1] + 1e-9; }), "every line is all lit when the next one comes up, however short it is");
/* The song's position, from Spotify's bar. While it plays, the bar is told once a second where the song will be a second later. */
near(lyricNow(62011, 1000, 0), 61011, 1e-9, "as the bar is told, the song is a second behind what it says");
near(lyricNow(62011, 1000, 400), 61411, 1e-9, "...and moves on with the clock");
near(lyricNow(62011, 1000, 5000), 62011, 1e-9, "a paused song stays where the bar is");
near(lyricNow(500, 1000, 0), 0, 1e-9, "never before the start");
/* The same words mean two things: "64832 in a second" while it plays, and "63471 in a second" as it pauses right there. */
assert(lyricGlide(64832, 1000, 63850) === 1000 && lyricGlide(65833, 1000, 64790) === 1000, "while it plays, the bar's news is about a second from now");
assert(lyricGlide(63471, 1000, 63470) === 0, "as it pauses, about right now");
assert(lyricGlide(63832, 1000, 63471) === 0 && lyricGlide(64832, 1000, 63832) === 1000, "as it plays on, first the one and then the other");
assert(lyricGlide(90000, 1000, 65468) === 0 && lyricGlide(91000, 1000, 90000) === 1000, "as it jumps, too");
assert(lyricGlide(30000, 1000, 91359) === 0, "...backwards, while it's paused");

/* An instrumental part. */
assert(["\u266a", " \u266a ", "\u266a \u266a", "\u266b"].every(lyricBreak) && !["\u266a la la", "la", ""].some(lyricBreak), "a line of nothing but notes is an instrumental part");
/* Backing vocals: the parts in brackets, brackets and all. */
assert(JSON.stringify(lyricBacking("Stay (stay) all night (all night)")) === "[[5,11],[22,33]]", "backing vocals are what's in brackets");
assert(lyricBacking("no brackets").length === 0 && JSON.stringify(lyricBacking("\u591c\uff08\u591c\uff09")) === "[[1,4]]", "...in Japanese brackets too");
