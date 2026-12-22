<p align="center"><img src="docs/art/hero.gif" width="100%" alt="Afterhours, a living sky for Spotify. The name glows in LED letters over a pixel-art night: a clean white moon, snowy mountains, pines and a glittering lake. Two shooting stars fall."></p>

<p align="center"><b>A black-and-white <a href="https://spicetify.app">Spicetify</a> theme that opens on the sky outside your window.</b></p>

<p align="center"><a href="#install">Install</a> &nbsp;·&nbsp; <a href="#make-it-yours">Make it yours</a> &nbsp;·&nbsp; <a href="#good-to-know">Good to know</a></p>

<br>

<p align="center"><img src="docs/screenshots/app.png" width="100%" alt="The whole app in the theme, with made-up playlists: the library on the left, the sky with GOOD EVENING in LED letters, playlists below, and the player bar."></p>

Black glass, LED letters and one colour: white. The only things in colour are your album covers and the sunset.

<br>

<p align="center"><img src="docs/art/skies.png" width="100%" alt="The same mountains and lake four times: a warm orange sunrise, a black-and-white noon, a warm sunset, and a night with a crescent moon."></p>

### The real sky, all day

The sun and moon sit where they really are, right now, where you live. Stars breathe, clouds drift, the lake glitters, and at night a few shooting stars fall every minute.

<br>

<p align="center"><img src="docs/art/moons.png" width="100%" alt="The moon through a month, from a thin crescent to full and back, as clean white shapes on black."></p>

### Tonight's moon

It has the same phase as the one outside. On nights when it's down, there are only stars.

<br>

<p align="center"><img src="docs/art/lyrics.gif" width="100%" alt="An LED board with four lines of lyrics. Each line lights up white in turn while the others stay dim."></p>

### Lyrics in lights

The line being sung lights up, full screen and in the side panel.

### And

- **For the other monitor:** the full-screen view becomes the sky, with your song in LED letters.
- **Whole covers:** playlists and albums show their full picture, and the playing song's cover glows.
- **Quiet:** no green, no upgrade buttons, no bell. The sky stops moving when you can't see it, and slows down on battery.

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

To go back, set `current_theme` to your old theme and apply again.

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

macOS will ask to let your terminal manage other apps (System Settings → Privacy & Security → App Management): changing Spotify needs it. If Spicetify is already on your Mac, the script stops without touching it.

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
| `--nateay-stars` | still stars behind the panels: 1 on, 0 off | `1` |
| `--nateay-grey-covers` | grey covers that turn to colour when you point at them | `0` |

The sky takes your place from your time zone's main city. For somewhere exact, set `NATEAY_LOCATION` at the top of `src/js/sky.js`.

<br>

## Good to know

- **Side-panel lyrics** start as a still preview. Press **Show more** and they follow the song. Some songs have lyrics without timings, and Spotify can't follow those.
- **After a Spotify update,** apply the theme again. If something looks off, `python3 tools/check_selectors.py` lists what moved.
- **One theme at a time:** themes installed from the Marketplace would mix with this one.
- **Use Spotify in English.** A few parts are found by their English labels.
- **Windows and Linux** should work with the same three steps and a different text font, but I've only used it on a Mac.

<details>
<summary><b>How it works</b></summary>
<br>

- `src/js/sky.js` works out where the sun and moon are: SunCalc's formulas for the sun, the main terms of Meeus for the moon. `src/js/scene.js` paints the picture in 14 greys and redraws only what moves. `src/js/runtime.js` puts it on the page. None of it touches your account or the network.
- `src/css/` is the look, in numbered files. The LED font is built from `src/led-glyphs.json` by `tools/ledfont.py`.
- Text is set in SF Mono, copied from your own Mac when you build. It isn't in this repository, because it's Apple's.
- The pictures above come from the same code: `python3 tools/readme_art.py`.
- `tests/run_all.sh` runs every test. It needs a Mac with Google Chrome.
</details>

<br>

<p align="center"><sub>Thanks to <a href="https://github.com/spicetify/cli">Spicetify</a> for making this possible, and to <a href="https://github.com/sanoojes/spicetify-lucid">spicetify-lucid</a> for showing how good glass can look.<br>Not made or supported by Spotify. <a href="LICENSE">MIT license</a>. Built with <a href="https://claude.com/claude-code">Claude Code</a>.</sub></p>
