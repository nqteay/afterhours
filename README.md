<p align="center"><img src="docs/art/hero.svg" width="100%" alt="Afterhours, a living sky for Spotify. The name glows in LED letters over a pixel-art lake that mirrors it: the sun sinks red behind the mountains, the Milky Way and a thin crescent moon come out, and the sun rises again."></p>

<p align="center"><b>A black-and-white <a href="https://spicetify.app">Spicetify</a> theme that opens on the sky outside your window.</b></p>

<p align="center"><a href="#install"><img src="docs/art/to-install.svg" width="33.33%" alt="Install"></a><a href="#make-it-yours"><img src="docs/art/to-dials.svg" width="33.33%" alt="Make it yours"></a><a href="#good-to-know"><img src="docs/art/to-know.svg" width="33.33%" alt="Good to know"></a></p>

<br>

<p align="center"><a href="docs/screenshots/app.png"><img src="docs/art/app.svg" width="100%" alt="Black glass. The whole app in the theme floats over a lake at dusk, with made-up playlists: the library on the left, the night sky with GOOD EVENING in LED letters and playlists below it, the lyrics lit up on the right, and the player bar."></a></p>

<p align="center"><b>Black glass, LED letters and one colour: white.</b><br>The only things in colour are your album covers and the sunset.</p>

<br>

<p align="center"><img src="docs/art/day.svg" width="100%" alt="The real sky. The same mountains and lake in eight strips, each a later hour: a warm sunrise, a black-and-white noon, a warm sunset, dusk with the first stars, and a night with a crescent moon. The sun, then the moon, cross them in an arc."></p>

<p align="center"><b>The sun and moon sit where they really are, right now, where you live.</b><br>Stars breathe, clouds drift, the lake glitters, and at night a few shooting stars fall every minute.<br>When it's dark enough, the Milky Way comes out.</p>

<br>

<p align="center"><img src="docs/art/moons.svg" width="100%" alt="Tonight's moon. One big, clean moon goes slowly through its month, from crescent to full and back. Under it hang eleven small ones, mirrored in black water, and the one that matches is lit."></p>

<p align="center"><b>The same phase as the one outside, leaning the way it does where you live.</b><br>When it's down, there are only stars.</p>

<br>

<p align="center"><img src="docs/art/fullscreen.svg" width="100%" alt="Full screen. The song's cover floats over a dark lake, and beside it the name NIGHT DRIVE glows in LED letters, with MARA VALE above it. Behind them are snowy mountains, the Milky Way and a crescent moon, and the water mirrors all of it."></p>

<p align="center"><b>Your song's cover floats over the lake, its name glows beside it, and the water mirrors them both.</b><br>Pick Canvas and the song's video stands there instead; pick the artist and their photo takes the whole screen.<br>When the song changes, all of it changes in one move. Leave it on the other monitor.</p>

<br>

<p align="center"><img src="docs/art/water.svg" width="100%" alt="Lyrics on the water. At the last red of dusk the cover of Paper Boats by Mara Vale floats over a lake, and beside it the line PAPER BOATS ON THE BAY lights up letter by letter in front of a low red sun. The next line waits under it, smaller and grey, and the water mirrors all of it."></p>

<p align="center"><b>Open the lyrics and they join the picture.</b><br>The next line rises out of the lake, lights up as it's sung, and drifts off into the sky.<br>The sun and the moon step back when a line passes in front of them, so it's always easy to read.<br>Scroll, and the whole song is there, to read ahead or to jump to a line.</p>

<br>

<p align="center"><img src="docs/art/sign.svg" width="100%" alt="Lyrics in lights. An LED board with all its unlit dots shows three lines of a song: the middle one, COUNT THE LIGHTS AGAIN, lights up white letter by letter, and the lines before and after it are grey. Three round dots fill up one after the other where nobody sings."></p>

<p align="center"><b>The song's words on a real LED sign, unlit dots and all.</b><br>In the side panel, and in full screen when you scroll, with the cover beside them.<br>A line comes up with the singer and lights up as it goes, the lines around it step back,<br>and three dots count you through the instrumental parts.<br>It keeps time with what you hear, on wireless headphones too, which play everything a moment later.</p>

<br>

<p align="center"><a href="docs/screenshots/playlist.png"><img src="docs/art/covers.svg" width="100%" alt="Whole covers. A playlist's page with made-up songs floats over the lake at night: its whole cover on the left with a soft glow around it, the title MARKET OPEN in LED letters beside it, and the songs below."></a></p>

<p align="center"><b>Playlists and albums show all of their picture, in an even frame, with a glow of its own.</b><br>Artists get their photo from edge to edge.</p>

<br>

<p align="center"><img src="docs/art/small.svg" width="100%" alt="Small things. A grid of LED letters from the Latin, Greek and Cyrillic alphabets, one to a cell, such as É, Ñ, Ω and Ж. A few are lit, and slowly others take their turn, like stars."></p>

<table>
<tr><td nowrap><b>Letters</b></td><td width="100%">LED letters for Europe's Latin, Greek and Cyrillic alphabets, sharp at any zoom: each dot is a whole number of screen pixels.</td></tr>
<tr><td nowrap><b>Menus</b></td><td>They have the icons Spotify leaves out, and shortcuts that look like little keys.</td></tr>
<tr><td nowrap><b>Mini player</b></td><td>It matches, and so do search, settings and dialogs.</td></tr>
<tr><td nowrap><b>Quiet</b></td><td>No green, no upgrade buttons, no bell. The sky stops moving when you can't see it, and slows down on battery.</td></tr>
<tr><td nowrap><b>Light</b></td><td>With lyrics running beside a playlist it takes about a tenth of a watt. With the music paused and no sky in view, nothing at all.</td></tr>
<tr><td nowrap><b>Home</b></td><td>Spicetify sometimes makes it say "Something went wrong" when Spotify opens. The theme notices and reloads it, once.</td></tr>
</table>

<br>

<a id="install"></a>
<p align="center"><img src="docs/art/install.svg" width="100%" alt="Install. The lake late at night in black and white, with the last stars and a thin red line of dawn behind the mountains."></p>

Made and tested on a Mac, with Spotify 1.3.14 and Spicetify 2.46.7.

```bash
git clone https://github.com/nqteay/afterhours.git
```

```bash
cd afterhours
```

**Already use Spicetify?** Build it, copy it into your themes, and switch:

```bash
python3 tools/build.py && mkdir -p "$(dirname "$(spicetify -c)")/Themes/Afterhours" && cp theme/* "$(dirname "$(spicetify -c)")/Themes/Afterhours/"
```

```bash
spicetify config current_theme Afterhours color_scheme night inject_css 1 replace_colors 1 inject_theme_js 1
```

```bash
spicetify apply
```

To go back, set `current_theme` and `color_scheme` to what they were, and apply again.

<details>
<summary><b>New to Spicetify?</b> One script sets it all up (Macs with Apple silicon)</summary>
<br>

It needs [GitHub's command-line tool](https://cli.github.com), signed in, to check the downloads. Then:

```bash
tools/install.sh
```

```bash
~/.spicetify/spicetify backup apply
```

It installs:

- Spicetify 2.46.7, checked against its checksum and GitHub's build record;
- the theme, and the [Spicetify Marketplace](https://github.com/spicetify/marketplace);
- a small background helper that puts the theme back after Spotify updates, once Spotify is closed.

macOS will ask to let your terminal manage other apps (System Settings → Privacy & Security → App Management): changing Spotify needs it. After the first Spotify update it asks the same for `spicetify` itself. Allow that too, or the helper can't put the theme back.

If Spicetify is already on your Mac, the script stops without touching it.

`tools/uninstall.sh` puts Spotify back and removes everything the script installed. Add `--dry-run` to only see the list.
</details>

<br>

<a id="make-it-yours"></a>
<p align="center"><img src="docs/art/dials.svg" width="100%" alt="Make it yours. The first glow of the morning, red and orange behind dark mountains, mirrored in the lake."></p>

<p align="center"><img src="docs/art/panel.svg" width="100%" alt="The seven dials as bars of LED dots, lit up to their defaults: glass .45, glow .6, motion 1, words 1, stars 1, grey covers 0, and lead 0, which sits in the middle of its bar."></p>

Change a number in `src/css/00-dials.css` (the last one is in `01-dials.css`), then build and apply again.

<table>
<tr><th align="left" width="100%">Dial, and what it does</th><th>Default</th></tr>
<tr><td><code>--nateay-glass</code><br>How dark the panels are, from 0 (clear) to 1 (black).</td><td align="center"><code>.45</code></td></tr>
<tr><td><code>--nateay-glow</code><br>How strongly the playing cover glows.</td><td align="center"><code>.6</code></td></tr>
<tr><td><code>--nateay-motion</code><br>The sky's movement: 1 on, 0 still.</td><td align="center"><code>1</code></td></tr>
<tr><td><code>--nateay-words</code><br>Lyrics light up word by word: 1 on, 0 the whole line at once.</td><td align="center"><code>1</code></td></tr>
<tr><td><code>--nateay-stars</code><br>Still stars behind the top bar: 1 on, 0 off.</td><td align="center"><code>1</code></td></tr>
<tr><td><code>--nateay-grey-covers</code><br>Grey covers that turn to colour when you point at them: 1 on, 0 off.</td><td align="center"><code>0</code></td></tr>
<tr><td><code>--nateay-lead</code><br>How many milliseconds earlier the lyrics come than what you hear (your headphones' delay is counted in already). <code>-100</code> is later.</td><td align="center"><code>0</code></td></tr>
</table>

The sky takes your place from your time zone's main city. For somewhere exact, set `NATEAY_LOCATION` at the top of `src/js/sky.js`.

<br>

<a id="good-to-know"></a>
<p align="center"><img src="docs/art/know.svg" width="100%" alt="Good to know. The sun is just behind the peaks, the whole sky is amber and the first light glitters on the lake."></p>

**Lyrics.** Spotify only says when each line starts, so inside a line the words light up at the pace singers mostly keep: close, not exact. Lyrics without timings are shown all lit, because nothing can follow those.

**Want to change it?** Ask first: [open an issue](https://github.com/nqteay/afterhours/issues). The dials above are yours to set.

**After a Spotify update,** run `spicetify backup apply` (the script's helper does it for you). If something looks off, `python3 tools/check_selectors.py` lists what moved.

**One theme at a time.** Themes installed from the Marketplace would mix with this one.

**Use Spotify in English.** A few parts are found by their English labels.

**South of the tropics,** the sun and moon cross the sky from right to left. Here they always go from left to right, so the moon is a mirror image.

**Windows and Linux** should work, with a different text font, but I've only used it on a Mac. On Windows, copy the files from `theme` by hand, into `Themes\Afterhours` in the folder that `spicetify config-dir` opens.

<details>
<summary><b>How it works</b></summary>
<br>

- `src/js/sky.js` works out where the sun and moon are: SunCalc's formulas for the sun, the main terms of Meeus for the moon. `src/js/scene.js` paints the picture in 14 greys and redraws only what moves. `src/js/lyrics.js` works out which letters are lit when. `src/js/runtime.js` puts it all on the page. None of it touches your account or sends anything anywhere. To keep time with your headphones it asks the browser how much later they play; it can't hear anything. The one thing it loads is covers in larger sizes, the playing song's and the next one's, from where Spotify gets them.
- `src/css/` is the look, in numbered files. The LED font is built from `src/led-glyphs.json` by `tools/ledfont.py`.
- Text is set in SF Mono, copied from your own Mac when you build. It isn't in this repository, because it's Apple's.
- Every picture on this page is drawn by the same code (`tools/readme_art.py`): the skies, the water, the letters, the full screen. The two photographs of the app in it are the real app with made-up names and covers (`tools/dev/pictures.py`).
- `tests/run_all.sh` runs every test. It needs a Mac with Google Chrome.
</details>

<br>

<p align="center"><img src="docs/art/record.svg" width="100%" alt="A huge moon stands half out of a black lake, and at the second look it's a vinyl record, with fine grooves and a small white label. Its light turns slowly, and the water mirrors it."></p>

<p align="center"><b>Afterhours by <a href="https://github.com/nqteay">Nateay</a>.</b> Use it and share it freely, with credit. Ask before you change it: <a href="LICENSE">the license</a>.</p>

<p align="center"><sub>Thanks to <a href="https://github.com/spicetify/cli">Spicetify</a> for making this possible, to <a href="https://github.com/sanoojes/spicetify-lucid">spicetify-lucid</a> for showing how good glass can look,<br>to <a href="https://github.com/sobrycen/beautiful-lyrics">beautiful-lyrics</a> for ideas about lyrics, and to <a href="https://github.com/mourner/suncalc">SunCalc</a> for the sun.<br>Not made or supported by Spotify. Built with <a href="https://claude.com/claude-code">Claude Code</a>.</sub></p>
