/* Spotify's menus, row for row like the real ones (1.3.14): a slot for the icon, the words, and a tail with the shortcut and an
   arrow. In a menu where nothing has an icon the slots have no width. */
function fakeMenu(rows, parent, narrow) {
  var menu = document.createElement("div");
  menu.className = "e-101111-menu encore-dark-theme" + (narrow ? " spotify-narrow" : "");
  menu.setAttribute("role", "menu");
  menu.innerHTML = rows.map(function (r) {
    return '<div role="' + (r.role || "menuitem") + '" class="e-101111-menu-row encore-text-body-small"' + (r.keys ? ' aria-keyshortcuts="' + r.keys + '"' : "") + (r.sub ? ' aria-haspopup="menu" data-has-submenu="true"' : "") + '><div class="spotify-slot">' + (r.icon || "") + "</div>" +
      '<div class="spotify-label"><span class="encore-text-body-small">' + r.text + "</span></div>" + '<div class="spotify-tail">' + (r.keys ? '<div class="spotify-keys" aria-hidden="true"><span class="encore-text-marginal encore-internal-color-text-subdued">' + r.keys.slice(-1) + "</span></div>" : "") +
      (r.sub ? '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M14 10 8 4l-6 6z"></path></svg>' : "") + "</div></div>";
  }).join("");
  (parent || document.querySelector(".Root")).appendChild(menu);
  return menu;
}
async function menuTests(ok) {
  var plus = '<svg data-encore-id="icon" viewBox="0 0 16 16" width="16" height="16"><path d="M1 8h14"></path></svg>';
  var menu = fakeMenu([{ text: "Add to playlist", keys: "P", icon: plus, sub: true }, { text: "Remove from this playlist", keys: "Backspace" }, { text: "Add to Liked Songs", keys: "L", icon: '<img src="https://127.0.0.1:9/liked-songs/liked-songs-300.png" width="16" height="16">' },
    { text: "Go to album", keys: "A" }, { text: "Brand new thing" }, { text: "Download", role: "menuitemcheckbox", icon: plus }, { text: "Compact", role: "menuitemradio", icon: plus }]);
  await wait(200);
  var rows = [].slice.call(menu.children), slot = function (row) { return row.firstElementChild; }, drawn = function (row) { return getComputedStyle(slot(row), "::before"); };
  ok(rows.map(function (r) { return r.getAttribute("data-nateay-icon"); }).join() === ",trash,heart,disc,dot,,", "every row of a menu has an icon: Spotify's own, or one of ours where it left it out (" + rows.map(function (r) { return r.getAttribute("data-nateay-icon"); }).join() + ")");
  ok(rows.slice(1, 5).every(function (r) { var d = drawn(r); return /svg/.test(d.maskImage) && Math.abs(parseFloat(d.width) - 16) < 0.4 && d.width === d.height && d.backgroundColor === "rgb(154, 154, 154)"; }) && drawn(rows[0]).content === "none", "...of the same size and grey as Spotify's");
  ok(new Set(rows.slice(1, 5).map(function (r) { return drawn(r).maskImage; })).size === 4, "...each its own");
  ok(getComputedStyle(slot(rows[2]).querySelector("img")).display === "none", "the liked songs' little picture makes way for a heart");
  rows[2].querySelector(".spotify-label span").textContent = "Remove from Liked Songs";
  document.body.appendChild(document.createElement("b"));
  await wait(150);
  ok(rows[2].getAttribute("data-nateay-icon") === "heart-full", "...which is full once the song is liked");
  var arrow = getComputedStyle(rows[0].querySelector(".spotify-tail path")), key = getComputedStyle(rows[3].querySelector(".spotify-keys span"));
  ok(arrow.fill === "none" && arrow.stroke !== "none" && parseFloat(arrow.strokeWidth) === 1.5, "a row that opens another menu has a thin arrow, not a solid triangle");
  ok(new Set(rows.map(function (r) { return getComputedStyle(r.querySelector(".spotify-label span")).color; })).size === 1, "ticks and choices in a menu are as grey as the rest (" + rows.map(function (r) { return getComputedStyle(r.querySelector(".spotify-label span")).color; }).slice(-3).join(", ") + ")");
  ok(px(rows[1].querySelector(".spotify-keys span")) >= 14, "the delete key's little sign is big enough to see");
  ok(parseFloat(key.borderTopWidth) > 0 && key.fontSize === "11px" && parseFloat(key.minWidth) >= 18 && parseFloat(key.borderTopLeftRadius) > 2, "a shortcut looks like a key");

  /* A menu in a pop-up of its own (every sub-menu): one box, not two. And names have no room for icons. */
  var popover = document.createElement("div");
  popover.className = "e-101111-popover";
  document.querySelector(".Root").appendChild(popover);
  var names = fakeMenu([{ text: "Slow burn" }, { text: "Go to album" }], popover, true);
  await wait(200);
  var inner = getComputedStyle(names), outer = getComputedStyle(popover), alone = getComputedStyle(menu);
  ok(parseFloat(inner.borderTopWidth) === 0 && inner.backgroundColor === "rgba(0, 0, 0, 0)" && inner.boxShadow === "none" && inner.backdropFilter === "none" && parseFloat(outer.borderTopWidth) > 0, "a sub-menu is one box, not a box in a box");
  ok(outer.borderTopLeftRadius === alone.borderTopLeftRadius && outer.backgroundColor === alone.backgroundColor, "...that looks like any other menu (" + outer.borderTopLeftRadius + ", " + outer.backgroundColor + ")");
  ok(![].some.call(names.children, function (r) { return r.hasAttribute("data-nateay-icon"); }), "a list of names gets no icons");
  menu.remove();
  popover.remove();
}
