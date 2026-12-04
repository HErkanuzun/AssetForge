# Music Room

The **Music Room** (Music Room in the left menu) composes game music in the app: title and intro music, main menu
loops, exploration, battle and boss loops, stealth and tension, and short victory and defeat stingers. Nothing is
downloaded and nothing costs money. The app writes the chords, the tune, the ostinatos, the bass line and the drums,
then plays them with synthesized orchestral sounds: strings, staccato strings, brass, choir, piano, harp, flute, bass,
epic drums (taiko, toms, snare, timpani, cymbals) and cinematic effects (braams, risers, impacts, drones) in a concert
hall. The same settings always give the same music.

## Start

- **Where it plays:** eight roles. Each click starts a new cue for that role with its own tempo, key, mode,
  arrangement and drum style, and a new tune.
  - **Intro** builds slowly from a drone and a braam to a big hit. It is not looped.
  - **Main menu** is a calm loop of piano, harp and soft strings.
  - **Exploration** is a roaming loop with a flute tune, harp and light percussion.
  - **Battle** is an epic loop of taiko, staccato strings and a brass tune.
  - **Boss fight** is heavier, with choir, braams and faster drums.
  - **Tension** has a pulsing bass and a low drone for stealth.
  - **Victory** and **Defeat** are short stingers that ring out. They are not looped.
- **Random** picks a role, a key, a mode and a chord progression, and varies the layers.
- **New tune** keeps every setting and writes a new tune and rhythm.
- **Describe it to Claude** turns a sentence ("an epic boss fight against a dragon, choir and drums") into settings.
  Tick **Start from the open cue** to change the current one as asked.

## The score

The score shows the chords above each bar, every note in its layer's color, the drums and effects in a strip below,
and the waveform at the bottom. The orange line above the bars is the energy. Loops grow louder in their second half;
intros rise to the end. Click anywhere in the score to play from there. **Space** plays and stops. When you change a
setting while it plays, the new version takes over at the same spot.

The meter shows the loudness. Every cue is set to -18 LUFS, the same music level the audio processing step uses,
with peaks below -1 dBFS.

## Settings

- **Key** and **Mode**: minor and harmonic minor for epic and dark music, Dorian and Phrygian for older or stranger
  colors, major, Lydian and Mixolydian for bright and heroic music.
- **Chords**: the chord progressions of the mode, written out in the key (for example Dm – Bb – F – C).
- **Chord / 1 bar** or **Chord / 2 bars**: how fast the harmony moves.
- **Length**: 4 to 32 bars (at most two and a half minutes).
- **Tune**: the instrument that plays the tune (brass, strings, choir, flute or piano).
- **Loop** or **One-shot**: a loop runs from its end back to its start without a seam (the hall's tail is carried
  over to the start); a one-shot ends on the home chord and rings out.
- **BPM**, **Intensity** (how early the layers come in and how busy the drums are), **Tune** (how busy the tune is;
  0 leaves it out) and **Hall**.
- **Mixer**: a level for each of the ten layers. **M** turns a layer off, **S** plays it alone.

## Bank and adaptive music

**Save to bank** keeps the cue's settings in the project file. The bank lists each cue with its key, tempo and length.

**Layers from this theme** makes three loops from the open cue: Exploration, Tension and Battle. They share the key,
tempo, length, chords and tune, and differ in their instruments and drums. They go into the bank already ticked.
**Send to Unreal as a set** sends 2–4 ticked loops of the same tempo and length as one MetaSound. They play together,
and the **State** input (0, 1, 2…) cross-fades between them in the game. Set it with
`AudioComponent → Set Float Parameter ("State", 2)` when a fight starts, and back to 0 when it ends.

## Writing and sending

- **Write WAV** renders the cue at 44.1 kHz and writes `audio/music/<Name>/<Name>.wav` in the project folder, with a
  small JSON file holding the role, tempo, bars, loop and key. Names are made safe for Unreal ("Kale kapısı savaşı" →
  `KaleKapisiSavasi`). The files also show up in the Sound Studio under **Music Room**.
- **Send to Unreal** writes the WAV if needed and imports it into the open editor under
  `<content root>/Audio/Music`. A loop is a looping SoundWave in the **SC_Music** sound class.

The Unreal editor has to be open with the AssetForge connection running; see
[Unreal Engine](unreal.md#connect).
