/* Which icon goes with a row of Spotify's menus: Spotify leaves it out of about half of them. A plain function with no DOM, so the
   tests run it under JavaScriptCore. It goes by the English words; in other languages the shortcut, or the address the row leads
   to, still tells the common ones. What nobody knows gets a dot. The first line that fits wins. The drawings are in
   91-menus.css. */
var MENU_ICONS = [
  ["link", /^(copy|embed)/i],
  ["heart-full", /^remove from (your )?liked songs/i],
  ["heart", /liked songs/i, /^L$/],
  ["eye", /canvas/i],
  ["block", /^(exclude|block|hide|don.t|not interested)/i],
  ["check", /^(include|unblock|mark as (finished|played))/i],
  ["radio", /radio/i, /^R$/],
  ["page", /credits|description|audiobook$/i],
  ["pencil", /^(rename|edit)/i],
  ["lock", /^make (private|secret)/i],
  ["globe", /^make public/i],
  ["invite", /^invite/i],
  ["leave", /^leave/i],
  ["trash", /^(delete|remove from (this )?playlist)/i, /^(Backspace|Delete)$/],
  ["folder", /folder/i],
  ["person", /profile$|^(un)?follow$|artist$|author$|collaborator$/i, /^Alt\+A$/, /^\/(artist|author|user)\//],
  ["minus", /^(remove|mark as not|unpin)/i],
  ["disc", /album$/i, /^A$/, /^\/(album|prerelease)\//],
  ["mic", /(podcast|show|episode)$/i, null, /^\/(show|episode)\//],
  ["screen", /desktop app/i],
  ["flag", /^report/i],
  ["info", /^(about|see)/i],
  ["plus", /^(add|save|create|new)/i, /^P$/]
];
function menuIcon(words, keys, address) {
  var by = [words, keys, address];
  for (var clue = 1; clue <= 3; clue++) for (var i = 0; i < MENU_ICONS.length; i++) {
    if (MENU_ICONS[i][clue] && by[clue - 1] && MENU_ICONS[i][clue].test(by[clue - 1])) return MENU_ICONS[i][0];
  }
  return "dot";
}
