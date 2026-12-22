<p align="center"><img src="docs/preview.gif" width="100%" alt="A pixel-art night: a clean white moon over snowy mountains, pines and a glittering lake. Stars slowly brighten and dim, and two shooting stars fall."></p>

# Nateay for Spotify

**A black-and-white [Spicetify](https://spicetify.app) theme with a living pixel sky.** Home opens on a night landscape that follows the real sun and moon where you are. Everything else is black glass, an LED pixel font and one colour: white. Album art keeps its colours.

<p align="center"><img src="docs/screenshots/app.png" width="100%" alt="The whole app in the theme, with made-up playlists: the library on the left, Home's sky with GOOD EVENING in LED letters, playlists below, and the player bar."></p>

## What it does

- **A sky that's really outside.** The sun and moon sit where they are right now for your time zone, with tonight's moon phase. Sunrise and sunset turn warm; the rest of the day is black and white. The greeting follows the sun too.
- **It moves, gently.** Stars breathe, clouds drift, the lake glitters, and a few shooting stars fall every minute at night. It stops when you can't see it, and slows down on battery.
- **LED lyrics.** The line being sung lights up white on a dark dot-matrix board, full screen and in the side panel.
- **A screen for the other monitor.** Spotify's full-screen view becomes the sky, with the song in LED letters.
- **Whole covers.** Playlists and albums show their full picture over a soft blur of itself, and the playing song's cover glows.
- **Quiet.** No green, no upgrade buttons, no bell.

| Sunset | Noon |
|---|---|
| ![The sky at sunset, warm orange with a pale moon](docs/screenshots/home-sunset.png) | ![The sky at noon in black and white](docs/screenshots/home-noon.png) |

## Install

Made and tested on macOS with Spotify 1.3.14 and Spicetify 2.46.7. You need Python 3 (macOS offers to install it the first time you run `python3`).

```bash
git clone https://github.com/nqteay/nateay-spotify.git
```

```bash
cd nateay-spotify
```

### Already use Spicetify?

Build the theme and copy it into your themes:

```bash
python3 tools/build.py && mkdir -p "$(dirname "$(spicetify -c)")/Themes/Nateay" && cp theme/* "$(dirname "$(spicetify -c)")/Themes/Nateay/"
```

Switch to it:

```bash
spicetify config current_theme Nateay color_scheme night inject_css 1 replace_colors 1 inject_theme_js 1
```

```bash
spicetify apply
```

To go back, set `current_theme` to your old theme and apply again. On Windows and Linux this should work the same way (with a different fallback font), but I've only used it on a Mac.

### New to Spicetify? (Macs with Apple silicon)

`tools/install.sh` sets everything up. It needs [GitHub's command-line tool](https://cli.github.com), signed in, to check the downloads. It installs:

- Spicetify 2.46.7, checked against its checksum and GitHub's build record;
- the theme, and the [Spicetify Marketplace](https://github.com/spicetify/marketplace);
- a small background helper that puts the theme back after Spotify updates, once Spotify is closed.

```bash
tools/install.sh
```

```bash
~/.spicetify/spicetify backup apply
```

macOS will ask to let your terminal manage other apps (System Settings → Privacy & Security → App Management): changing Spotify needs it. If Spicetify is already on your Mac, the script stops without touching it.

`tools/uninstall.sh` puts Spotify back and removes everything the script installed. `tools/uninstall.sh --dry-run` only lists it.

## Make it yours

Change a number at the top of `src/css/00-dials.css`, then build and apply again:

| Dial | What it does | Default |
|---|---|---|
| `--nateay-glass` | how dark the panels are (0 clear, 1 black) | `.45` |
| `--nateay-glow` | how strongly the playing cover glows | `.6` |
| `--nateay-stars` | still stars behind the panels (1 on, 0 off) | `1` |
| `--nateay-motion` | the sky's movement (1 on, 0 still) | `1` |
| `--nateay-grey-covers` | grey covers that turn to colour when you point at them | `0` |

The sky takes your place from the time zone's main city. For somewhere exact, set `NATEAY_LOCATION` at the top of `src/js/sky.js`.

## Good to know

- **Lyrics in the side panel** start as a still preview; **Show more** makes them follow the song. Some songs have lyrics without timings, and Spotify can't follow those.
- **After a Spotify update** the theme is gone until it's applied again. Big updates can also move things around; `python3 tools/check_selectors.py` lists what no longer matches.
- **Don't install other themes from the Marketplace** on top of this one; they'd mix.
- **On a Mac the text is SF Mono,** copied from your own system when you build. It isn't in this repository, because it's Apple's.
- It works on the English version of Spotify; a few parts are found by their English labels.
- This isn't made or supported by Spotify, and neither is Spicetify.

## How it works

- `src/js/sky.js` works out where the sun and moon are (SunCalc's formulas for the sun, the main terms of Meeus for the moon). `src/js/scene.js` paints the picture, dithered to 14 greys, and redraws only what moves. `src/js/runtime.js` puts it on the page. It's plain JavaScript that never touches your account or the network.
- `src/css/` is the look, in numbered files. The LED font is built from `src/led-glyphs.json` by `tools/ledfont.py`.
- `tests/run_all.sh` runs every test. It needs a Mac with Google Chrome.

## Thanks

To [Spicetify](https://github.com/spicetify/cli) for making this possible, and to [spicetify-lucid](https://github.com/sanoojes/spicetify-lucid) for showing how good glass panels can look. No code is shared with either.

[MIT license](LICENSE). Built with [Claude Code](https://claude.com/claude-code).
