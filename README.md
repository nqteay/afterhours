<p align="center"><img src="docs/art/hero.gif" width="100%" alt="Afterhours, a living sky for Spotify. The name glows in LED letters over a pixel-art night: the Milky Way rising from snowy mountains, a thin crescent moon, pines and a glittering lake. Shooting stars fall."></p>

<p align="center"><b>A black-and-white <a href="https://spicetify.app">Spicetify</a> theme that opens on the sky outside your window.</b></p>

<p align="center"><a href="#install">Install</a> &nbsp;·&nbsp; <a href="#make-it-yours">Make it yours</a> &nbsp;·&nbsp; <a href="#good-to-know">Good to know</a></p>

<br>

<p align="center"><img src="docs/screenshots/app.png" width="100%" alt="The whole app in the theme, with made-up playlists: the library on the left, the night sky with GOOD EVENING in LED letters and playlists below it, the lyrics lit up on the right, and the player bar."></p>

Black glass, LED letters and one colour: white. The only things in colour are your album covers and the sunset.

<br>

<p align="center"><img src="docs/art/skies.png" width="100%" alt="The same mountains and lake four times: a warm orange sunrise, a black-and-white noon, a warm sunset, and a night with a crescent moon."></p>

### The real sky, all day

The sun and moon sit where they really are, right now, where you live. Stars breathe, clouds drift, the lake glitters, and at night a few shooting stars fall every minute. When it's dark enough, the Milky Way comes out.

<br>

<p align="center"><img src="docs/art/moons.png" width="100%" alt="The moon through a month, from a thin crescent to full and back, as clean white shapes on black."></p>

### Tonight's moon

It has the same phase as the one outside, and leans the way it does where you live. When it's down, there are only stars.

<br>

<p align="center"><img src="docs/art/lyrics.gif" width="100%" alt="An LED board with lines of lyrics. The letters light up white as they're sung, the lines around them step back, and three dots fill up during an instrumental part."></p>

### Lyrics in lights

A real LED sign, unlit dots and all. Words light up as they're sung, the lines around them step back, and three dots count you through the instrumental parts. In the side panel, and full screen with the cover beside it.

<br>

<p align="center"><img src="docs/art/sings.gif" width="100%" alt="The full-screen lyrics at sunset: orange mountains and a glittering lake, and under them a black LED sign on which a line of lyrics lights up, with the next line waiting below it."></p>

### Leave the mouse alone

After a few seconds the full-screen lyrics make way for the sky, with just the line being sung on a sign under the lake. Touch the mouse and the whole board is back.

<br>

<p align="center"><img src="docs/screenshots/playlist.png" width="100%" alt="A playlist's page with made-up songs: its whole cover on the left with a soft glow around it, the title MARKET OPEN in LED letters beside it, and the songs below."></p>

### Whole covers

Playlists and albums show all of their picture, in an even frame, with a glow of its own. Artists get their photo from edge to edge.

### And

- **For the other monitor:** without lyrics, the full-screen view is the sky with your song in LED letters.
- **Menus** have the icons Spotify leaves out, and shortcuts that look like little keys.
- **The mini player** matches, and so do search, settings and dialogs.
- **LED letters** for Europe's Latin, Greek and Cyrillic alphabets, sharp at any zoom: each dot is a whole number of screen pixels.
- **Quiet:** no green, no upgrade buttons, no bell. The sky stops moving when you can't see it, and slows down on battery.
- **It fixes Home:** Spicetify sometimes makes Home say "Something went wrong" when Spotify opens. The theme notices and reloads it, once.

<br>

## Install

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

## Make it yours

Change a number at the top of `src/css/00-dials.css`, then build and apply again.

| Dial | What it does | Default |
|---|---|---|
| `--nateay-glass` | how dark the panels are, from 0 (clear) to 1 (black) | `.45` |
| `--nateay-glow` | how strongly the playing cover glows | `.6` |
| `--nateay-motion` | the sky's movement: 1 on, 0 still | `1` |
| `--nateay-words` | lyrics light up word by word: 1 on, 0 the whole line at once | `1` |
| `--nateay-stars` | still stars behind the top bar: 1 on, 0 off | `1` |
| `--nateay-grey-covers` | grey covers that turn to colour when you point at them | `0` |

The sky takes your place from your time zone's main city. For somewhere exact, set `NATEAY_LOCATION` at the top of `src/js/sky.js`.

<br>

## Good to know

- **Lyrics:** Spotify only says when each line starts, so the words in it light up at the song's own pace: close to the singer, not exact. Lyrics without timings are shown all lit, because nothing can follow those.
- **Want to change it?** Ask first: [open an issue](https://github.com/nqteay/afterhours/issues). The dials above are yours to set.
- **After a Spotify update,** run `spicetify backup apply` (the script's helper does it for you). If something looks off, `python3 tools/check_selectors.py` lists what moved.
- **One theme at a time:** themes installed from the Marketplace would mix with this one.
- **Use Spotify in English.** A few parts are found by their English labels.
- **South of the tropics,** the sun and moon cross the sky from right to left. Here they always go from left to right, so the moon is a mirror image.
- **Windows and Linux** should work, with a different text font, but I've only used it on a Mac. On Windows, copy the files from `theme` by hand, into `Themes\Afterhours` in the folder that `spicetify config-dir` opens.

<details>
<summary><b>How it works</b></summary>
<br>

- `src/js/sky.js` works out where the sun and moon are: SunCalc's formulas for the sun, the main terms of Meeus for the moon. `src/js/scene.js` paints the picture in 14 greys and redraws only what moves. `src/js/lyrics.js` works out which letters are lit when. `src/js/runtime.js` puts it all on the page. None of it touches your account or sends anything anywhere. The one thing it loads is the playing song's cover in a larger size, from where Spotify gets it.
- `src/css/` is the look, in numbered files. The LED font is built from `src/led-glyphs.json` by `tools/ledfont.py`.
- Text is set in SF Mono, copied from your own Mac when you build. It isn't in this repository, because it's Apple's.
- The drawings above come from the same code (`tools/readme_art.py`). The two pictures of the app are the real app with made-up names and covers (`tools/dev/pictures.py`).
- `tests/run_all.sh` runs every test. It needs a Mac with Google Chrome.
</details>

<br>

<p align="center"><sub>Thanks to <a href="https://github.com/spicetify/cli">Spicetify</a> for making this possible, to <a href="https://github.com/sanoojes/spicetify-lucid">spicetify-lucid</a> for showing how good glass can look, to <a href="https://github.com/sobrycen/beautiful-lyrics">beautiful-lyrics</a> for ideas about lyrics, and to <a href="https://github.com/mourner/suncalc">SunCalc</a> for the sun.<br>Not made or supported by Spotify. Built with <a href="https://claude.com/claude-code">Claude Code</a>.</sub></p>

<p align="center"><b>Afterhours by <a href="https://github.com/nqteay">Nateay</a>.</b> Use it and share it freely, with credit. Ask before you change it: <a href="LICENSE">the license</a>.</p>
