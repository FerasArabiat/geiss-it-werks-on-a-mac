# Geiss for Glasshouse

Geiss as a screen saver for [Glasshouse](https://github.com/rorygallagher2024/glasshouse)
on rooted LG TVs. It follows whatever the TV is playing, and in silence it
follows music it makes up itself. It has run on an OLED65CX (webOS 5.6.2), taking
about 17 to 22% of one core at 30 fps, the default, and 24 to 28% at 60. The more
pictures its screen shows, the more it takes: it can run at 50 or 60 Hz.

- `geiss/` is the screen saver, the folder that goes on the TV.
  - `shaders.js`: the drawing, ported from the Mac app's `Shaders.metal`.
  - `geiss.js`: modes, motion, colors, effects and the beat.
  - `main.qml`: joins both to the TV's window, clock and sound.
  - `Warped.qml`: what its full-screen layer and its waveform have in common.
  - `preview.html` and `preview.js`: the picture beside its settings in the
    dashboard, and in the mixer. The TV does not run them.
- `mixer/` is a page for mixing several modes and shapes of line, below.
- `catalog.py` makes the folder for Glasshouse's community catalog.
- `preview/index.html` runs the same `.js` files in a desktop browser with
  made-up music. Open it from disk. It shows the look, not the TV's speed.

**In it:** all 25 of the original's modes and the Mac app's own 26th, all six
waveform styles, and all seven effects: SOLAR, SHADE, CHASERS, BAR, DOTS, GRID and,
while nothing plays, NUCLIDE. Modes change about every 18 seconds, on the first beat of
a bar when Glasshouse has found the tempo. The effects come and go with them, as often
as in the original. So do its smaller surprises: a burst of sparks as mode 1 begins, a
steeper mode 5, and on a third of the visits the whole picture drifting another way on
each beat.

**60 fps:** a setting, and options of their own in the list. It moves at the same speed
in steps half the size, one for each picture the screen has shown. Twice as many
lines go into the trails, so it looks denser and brighter. While the TV's own screen
runs at 50 Hz, as it may after a 50 Hz video, it draws 50, at the same speed in longer
steps; should the 30 fps setting then come down to 25, that keeps its speed too. If the
TV cannot draw 50 or 60 fast enough, the trails go from 1280x720 to 960x540, and after
that to a new picture on every second refresh, as an uneven pace looks worse than either.

**In silence:** after three seconds without sound it makes up its own readings:
songs with their own tempo, beat and bass, in parts of eight bars. The TV's sound
takes over at the first reading that has any, within about half a second.

**Reading the sound:** about eight times a second, and twice a second while it
makes up its own. Each reading costs the processor more than a frame's numbers do,
and asking twice as often made the line no livelier.

**RGB flairs:** in the original each spark has a color of its own, and the glow turns its
red, green and blue on and off. The Mac app gives both the scene's color, and so does this
one until **RGB flairs** is on. BAR and DOTS have colors of their own anyway, but take the
picked ones where there are any, unless it is on.

**Different from the Mac app:** the lights are larger but settle at the scene's
color, GRID's lean toward it, the chasers are a softer white, and modes 20 to 23 are
dimmer, as all of these could fill a TV with white. Glasshouse gives eight frequency bands, not the
sound itself, so the waveform is rebuilt from those. The center wanders slowly
over the screen, to wear an OLED evenly. There are no keys: any button on the
remote closes a screen saver.

## Settings

Geiss has settings on the dashboard's **Screensaver** tab, with a live preview: the modes
it goes through and the shapes of line, any number of each and all where none is ticked,
60 fps, which of the sparks, the glow and the grid are always on, up to four colors, how
fast they change, **RGB flairs**, and what a few of the modes have a choice of: the zoom
of mode 1, the rings and spin of 8, the spread of 9 and the petals of 15. A change shows
on the TV within about a second while Geiss is on it, and does not close it.

They start at what the option picked under **Look** has, and the changes are kept for each
option until **Undo all changes**. That list has an option for each mode, each shape of
line and the lights too. A Glasshouse before 0.199 has modes and shapes only there, and
one before 0.197 has no settings at all.

## Mixing

The mixer page sets the same things from a computer or a phone, all on one page. With a
Glasshouse before 0.199 it is the only way to several modes or shapes of line. Tell it
once where the TV is and which SSH key logs in to it as root:

```sh
python3 glasshouse/mixer/mixer.py --tv <tv-ip> --key ~/.ssh/<key>
```

It opens at http://localhost:8765, and for a phone on the same network at the address
it prints (`--only-here` keeps it to the computer). After that, a double-click on
`Geiss Mixer.command` does it. **Put it on the TV** copies `geiss/` there with the mix
as the option **My mix**. If that is picked already, a Geiss that is showing goes on with
the new mix. Otherwise, or with a Glasshouse before 0.197, the page closes a screen saver
that is showing and picks it, and the TV then starts it by itself. A new mix takes the
place of what was changed in the dashboard since the last. Nothing has to keep running
for the TV to keep the mix, and **My mix** stays in the dashboard's list.

Anyone on the same network can open the page while it runs, as they can Glasshouse's
own dashboard. All it can do to the TV is set a mix.

## On the TV

Geiss is in Glasshouse's community catalog. It needs webOS 4 or later and Glasshouse
0.199 or later:

1. In the dashboard, open the **Screensaver** tab and its **Community** sub-tab.
2. Press **Install** on **Geiss it werks on Glasshouse**. New versions show there too,
   as updates.
3. Pick it on the **Screen savers** sub-tab.

To put this folder on the TV instead, such as after changing a file, copy it and pick
Geiss again:

```sh
scp -r glasshouse/geiss root@<tv-ip>:/var/lib/tvweb/screensavers/
```

Pick another option under **Look** only with no screen saver showing, or Glasshouse
opens it as **Start screen saver** does, below. Settings can be changed at any time.

To have it with music, play a radio station in Glasshouse with **Screen saver
during radio** on, and leave the remote alone until the TV starts it. On the CX,
**Start screen saver** opened it in a way that left the TV refusing every screen
saver until it was restarted.

Glasshouse's `check-screensavers.py` says only its own screen savers are given
`audio`. The server on the TV does allow it, as the guide to writing one says.
