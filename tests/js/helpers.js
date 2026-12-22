/* Test helpers: assert, near, finish (which throws, so osascript exits non-zero, if any check failed). */
var _fails = [], _count = 0;
function assert(ok, message) { _count++; if (!ok) _fails.push(message); }
function near(got, want, tolerance, message) {
  assert(Math.abs(got - want) <= tolerance, message + ": got " + got + ", want " + want + " +/- " + tolerance);
}
function minutes(date) { return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60; }
function finish() {
  if (_fails.length) throw new Error(_fails.length + " of " + _count + " checks failed:\n  " + _fails.join("\n  "));
  return _count + " checks passed";
}
