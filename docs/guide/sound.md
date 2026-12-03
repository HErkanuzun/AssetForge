# Sound Studio

The **Sound Studio** is a small multitrack mixer inside AssetForge. Lay out the sounds your project produced, or
files from your computer, on tracks; trim and fade them; set EQ, pan and reverb per track; and export the mix as a
WAV. It runs on your computer (Web Audio): nothing is uploaded.

## The sound list

The left column lists every sound in the project:

- **Generated:** finished jobs that made sound: effects, music, music states, engine layers, voice lines.
- **Imported:** files you added with the folder button or by dragging them from Explorer onto a track. They are
  copied to `audio/imported` in the project folder (WAV, MP3, OGG, FLAC, M4A, AAC, WebM; 200 MB at most).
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

## Master and export

The master section has a level knob, the room size of the reverb, a **limiter** that holds peaks at -2 dB, and a
stereo meter (click it to clear the red clip light).

**Export** renders the mix offline as a 48 kHz stereo 16-bit WAV, with the reverb tail, into `audio/mixes`. You can
bring it to a loudness target on the way: -14 LUFS for streaming, -16 for effects, -18 for game music, -23 for
ambience. The mix then shows in the sound list, ready to use on another track or in Unreal.

The mix layout is saved in the project file (sound paths relative to the project folder), so it opens the same on
another computer once the sound files are there too. The Sound Studio is not in the browser version: the sound
files stay on this computer.
