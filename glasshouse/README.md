# Geiss for Glasshouse

Geiss as a screen saver for [Glasshouse](https://github.com/rorygallagher2024/glasshouse)
on rooted LG TVs. It follows whatever the TV is playing, and in silence it
follows music it makes up itself. It has run on an OLED65CX (webOS 5.6.2), taking
25 to 30% of one core at 60 fps and a little less at 30.

- `geiss/` is the screen saver, the folder that goes on the TV.
  - `shaders.js`: the drawing, ported from the Mac app's `Shaders.metal`.
  - `geiss.js`: modes, motion, colors, effects and the beat.
  - `main.qml`: joins both to the TV's window, clock and sound.
  - `Warped.qml`: what its full-screen layer and its waveform have in common.
- `preview/index.html` runs the same two `.js` files in a desktop browser with
  made-up music. Open it from disk. It shows the look, not the TV's speed.

**In it:** all 25 of the original's modes and the Mac app's own 26th, all six
waveform styles, and the SOLAR, SHADE and CHASERS effects. Modes change about
every 18 seconds, on the first beat of a bar when Glasshouse has found the tempo.
The dashboard's **Mode** list can hold one mode, or go through all of them with one
of the six shapes of line, or with the glowing lights always on: SOLAR's sparks,
SHADE's glow or both. Otherwise those come and go with the modes.

**60 fps:** each mode also comes in a 60 fps version. It moves at the same speed
in steps half the size, one for each picture the screen has shown. Twice as many
lines go into the trails, so it looks denser and brighter. If the TV cannot
draw that fast, the trails go from 1280x720 to 960x540, and after that to a new
picture on every second refresh, as an uneven pace looks worse than either.

**In silence:** after three seconds without sound it makes up its own readings:
songs with their own tempo, beat and bass, in parts of eight bars. The TV's sound
takes over at the first reading that has any, within about half a second.

**Reading the sound:** about eight times a second, and twice a second while it
makes up its own. Each reading costs the processor more than a frame's numbers do,
and asking twice as often made the line no livelier.

**Different from the Mac app:** the lights are larger but settle at the scene's
color, the chasers are a softer white, and modes 20 to 23 are dimmer, as all of
these could fill a TV with white. Glasshouse gives eight frequency bands, not the
sound itself, so the waveform is rebuilt from those. The center wanders slowly
over the screen, to wear an OLED evenly. There are no keys: any button on the
remote closes a screen saver.

## On the TV

```sh
scp -r glasshouse/geiss root@<tv-ip>:/var/lib/tvweb/screensavers/
```

Then pick **Geiss** on the dashboard's **Screensaver** tab. After changing a
file, copy the folder again and pick it again, with no screen saver showing.

To have it with music, play a radio station in Glasshouse with **Screen saver
during radio** on, and leave the remote alone until the TV starts it. On the CX,
**Start screen saver** opened it in a way that left the TV refusing every screen
saver until it was restarted.

Glasshouse's `check-screensavers.py` says only its own screen savers are given
`audio`. The server on the TV does allow it, as the guide to writing one says.
