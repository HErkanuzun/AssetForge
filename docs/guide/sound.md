# Sound Studio

The **Sound Studio** is a small multitrack mixer inside AssetForge. Lay out the sounds your project produced, or
files from your computer, on tracks; trim and fade them; set EQ, pan and reverb per track; and export the mix as a
WAV. It runs on your computer (Web Audio): nothing is uploaded.

## The sound list

The left column lists every sound in the project:

- **Generated:** finished jobs that made sound: effects, music, music states, engine layers, voice lines.
- **Imported:** files you added with the folder button or by dragging them from Explorer onto a track. They are
  copied to `audio/imported` in the project folder (WAV, MP3, OGG, FLAC, M4A, AAC, WebM; 200 MB at most).
- **Effects:** sounds written by the SFX Lab, under `audio/sfx`.
- **Loops:** loops from the Beat Maker, under `audio/loops`.
- **Ambience:** loops from the Ambience tab, under `audio/ambience`.
- **Mixes:** mixes you exported, under `audio/mixes`.

Press ▶ to listen. Drag a sound onto a track, or double-click it to put it on the selected track at the playhead.

## Generate a sound onto a track

**Generate sound** asks what it should sound like (effect, music or ambience), how long, and which track. AssetForge
adds a sound row to the Asset List and starts its pipeline, the same as producing it from the Library; a dashed
placeholder shows where it will land. When the job is done the sound drops onto that track at the playhead. It uses
the sound service in Settings (an ElevenLabs key or a ComfyUI server).

## Tracks

Each track has a fader, a pan knob, **M**ute and **S**olo. **FX** opens a three-band EQ (low shelf at 220 Hz, a
bell at 1.2 kHz, high shelf at 4.5 kHz) and a reverb send. Knobs: drag up or down, hold Shift for fine steps,
double-click to reset. Up to 16 tracks.

## Clips

- Drag a clip to move it, also onto another track. With the grid on it snaps to beats (bars when zoomed out); set
  the tempo in **BPM**.
- Drag a clip's left or right edge to trim it; the trimmed part comes back when you drag it out again.
- Drag the small dot in a top corner for a fade in or fade out.
- The bar under the timeline sets the selected clip's gain and fades, and splits, duplicates or deletes it.

Keys: **Space** play / pause, **S** split at the playhead, **Ctrl+D** duplicate, **Delete** remove.

## Beat Maker

The **Beat Maker** tab next to **Mix** is a step sequencer with its own sounds: nothing to download, nothing to pay
for. The drums (kick, snare, clap, hi-hat, open hat, tom, rim, shaker) and the synths (bass, pluck, keys, pad, lead)
are made in the app as they play.

- **Drums:** each row is a voice, each square a 16th note. Click to switch a step on or off, Shift-click for an
  accent, right-click to change how hard it hits, drag to paint. Every row has mute, level, tune and decay; add more
  voices with **Add a voice**.
- **Bass and melody:** the grid under the drums is locked to a key and scale (minor, major, dorian, phrygian,
  harmonic minor, both pentatonics), so every note fits. Click to add a note and drag right to make it longer; drag a
  note to move it, click it to remove it. Each lane has a sound, an octave, level, brightness and pan. Up to four
  lanes; a chord is several notes on one step.
- **Loop settings:** tempo, 16 or 32 steps (going to 32 copies the loop into the second half), swing, key and scale.
  Keep as many loops as you like and switch between them.
- **Suggest with Claude:** describe a style ("dark synthwave chase, 110 BPM", "lo-fi village evening") and Claude
  writes drums, bass and melody that start playing right away. Add it as a new loop or let it replace the current one;
  tick "Start from" to have Claude change your loop in the direction you ask.
- **Add to the mix** writes the loop as a seamless WAV (1, 2, 4 or 8 repeats) into `audio/loops` and puts it on the
  track you pick, at the playhead. It also shows up under **Loops** in the sound list.

**Space** plays and stops the loop while you are on this tab.

## SFX Lab

The **SFX Lab** tab makes retro and arcade game sounds from settings, in the app: coins, lasers, explosions,
power-ups, hits, jumps, menu blips, magic and UI clicks. Nothing is downloaded and nothing costs money.

- **One click, one sound:** each category button makes a new variation and plays it. **Random** makes anything,
  **Mutate** nudges the current sound a little.
- **Fine-tune:** the knobs are grouped as envelope (attack, sustain, punch, decay), pitch (start pitch, slide,
  curve, floor, vibrato, pitch jump, repeat), wave (square, saw, triangle, sine, noise; square width), filter
  (low-pass with sweep and resonance, high-pass) and effects (flanger, bit depth, downsampling, level). Drag a knob up
  or down (Shift for fine steps), double-click to reset it; the sound plays again when you let go. Changed knobs are
  lit.
- **Describe it to Claude:** write what you want to hear ("a muffled cannon in the distance", "a soft tick for a
  menu") and Claude picks the settings; it plays at once. Tick "Start from the open sound" to have Claude change the
  current one ("shorter and brighter").
- **Sound bank:** **Save to bank** keeps the settings in the project file, so you can come back and tweak a sound
  later. Click a saved sound to open it, ▶ to hear it.
- **Write WAV** saves the sound into `audio/sfx`; **4 variations** writes four slightly different takes
  (`Name 01`…`04`) so a sound played often in the game does not feel repetitive. **Add to the mix** writes it and puts
  it on the track you pick, at the playhead.

**Space** plays the sound again while you are on this tab.

## Ambience

The **Ambience** tab builds background sound beds for levels and scenes from layers, in the app: rain, wind, fire,
ocean waves, a stream, birds, crickets, cave drips (with echo), hum or machinery, and thunder. The result is a
seamless loop: its end is blended into its start, so no seam is heard when the game repeats it.

- **Scenes:** start from a ready scene (rainy forest, desert night, cave, campfire, seaside, storm, spaceship, summer
  meadow). Each click makes a new variation and starts playing.
- **Layers:** add up to 8 from the buttons on the left. Each layer has **Level**, **Pan**, **Density** (heavier rain,
  stronger gusts, more birds, more crackles, more frequent thunder), **Tone** (darker to brighter; for hum and drips
  also lower to higher) and **Width** (mono to wide). **M** mutes a layer, **S** plays it alone, ↻ gives the same
  settings with different randomness, × removes it. The same kind can appear twice, for example a low and a high hum.
- Changes are heard while it plays, with a short crossfade and without losing the position. The picture above the
  layers shows how loud each layer is across the loop; the white line is the playhead.
- **Length** sets the loop from 12 to 60 seconds; **Master** sets the overall level.
- **Describe it to Claude:** describe the place, the time and the weather ("a mountain hut in a blizzard, a fire in
  the hearth") and Claude picks and sets the layers. Tick "Start from the open scene" to have it change the current
  one.
- **Scene bank:** **Save to bank** keeps the scene in the project file; click a saved scene to play and edit it.
- **Write WAV loop** saves 44.1 kHz stereo into `audio/ambience`; **Add to the mix** writes it and puts it on the
  track you pick (a track named Ambience is chosen first).

**Space** plays and stops while you are on this tab.

## Knobs

Drag a knob up or down; Shift moves it in fine steps and a double-click resets it. While you drag, the pointer is
hidden so you can keep going past the edge of the screen, and the value is shown above the knob; the pointer comes
back where it was when you let go.

## Master and export

The master section has a level knob, the room size of the reverb, a **limiter** that holds peaks at -2 dB, and a
stereo meter (click it to clear the red clip light).

**Export** renders the mix offline as a 48 kHz stereo 16-bit WAV, with the reverb tail, into `audio/mixes`. You can
bring it to a loudness target on the way: -14 LUFS for streaming, -16 for effects, -18 for game music, -23 for
ambience. The mix then shows in the sound list, ready to use on another track or in Unreal.

The mix layout is saved in the project file (sound paths relative to the project folder), so it opens the same on
another computer once the sound files are there too. The Sound Studio is not in the browser version: the sound
files stay on this computer.
