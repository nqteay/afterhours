/* Which icon goes with which row of Spotify's menus (src/js/menus.js), run by tests/js/run.sh. The words are Spotify's own. */
[["Go to album", "disc"], ["Go to artist", "person"], ["Go to artist radio", "radio"], ["Go to song radio", "radio"], ["Go to playlist radio", "radio"], ["View credits", "page"], ["Go to audiobook", "page"],
  ["See Episode Description", "page"], ["Go to podcast", "mic"], ["Remove from this playlist", "trash"], ["Delete", "trash"], ["Remove from queue", "minus"], ["Remove from Your Library", "minus"],
  ["Remove from Your Episodes", "minus"], ["Remove recommendation", "minus"], ["Mark as not started", "minus"], ["Mark as finished", "check"], ["Include in your taste profile", "check"], ["Unblock", "check"],
  ["Exclude from your taste profile", "block"], ["Block", "block"], ["Hide Canvas", "eye"], ["Show Canvas", "eye"], ["Add to Liked Songs", "heart"], ["Remove from Liked Songs", "heart-full"],
  ["Remove from your Liked Songs", "heart-full"], ["Add to profile", "person"], ["Remove from profile", "person"], ["Follow", "person"], ["Unfollow", "person"], ["Make collaborator", "person"],
  ["Remove as collaborator", "person"], ["Edit profile", "pencil"], ["Rename", "pencil"], ["Edit details", "pencil"], ["Make private", "lock"], ["Make public", "globe"], ["Invite collaborators", "invite"],
  ["Leave playlist", "leave"], ["Move to folder", "folder"], ["Add to folder", "folder"], ["Remove from folders", "folder"], ["Add to other playlist", "plus"], ["Add to another playlist", "plus"],
  ["Add to Your Library", "plus"], ["Save to Your Episodes", "plus"], ["Copy link to Song", "link"], ["Copy link to profile", "link"], ["Copy Spotify URI", "link"], ["Embed track", "link"],
  ["Open in Desktop app", "screen"], ["Report", "flag"], ["About recommendations", "info"]].forEach(function (c) {
  assert(menuIcon(c[0], "", "") === c[1], JSON.stringify(c[0]) + " gets " + menuIcon(c[0], "", "") + ", want " + c[1]);
});
/* Other languages: the shortcut and the address still tell the common ones. */
[["Ir al álbum", "A", "/album/x", "disc"], ["Ir al artista", "Alt+A", "/artist/x", "person"], ["Ir a la radio de la canción", "R", "", "radio"], ["Zum Album", "", "/album/x", "disc"],
  ["Aus dieser Playlist entfernen", "Backspace", "", "trash"], ["Añadir a tus canciones favoritas", "L", "", "heart"], ["Ver créditos", "", "", "dot"]].forEach(function (c) {
  assert(menuIcon(c[0], c[1], c[2]) === c[3], JSON.stringify(c[0]) + " gets " + menuIcon(c[0], c[1], c[2]) + ", want " + c[3]);
});
assert(menuIcon("Something new", "", "") === "dot" && menuIcon("", null, null) === "dot", "what nobody knows gets a dot");
