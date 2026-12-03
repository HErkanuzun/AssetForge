# VFX Lab

The **VFX Lab** (VFX Lab in the left menu) makes particle effects in the app and writes them as flipbook atlases for
Unreal's Niagara: sparks, explosions, flames, smoke puffs, magic sparkles, heal auras, shockwaves, hit impacts, blood
splashes, poison bubbles, portals and dust. Nothing is downloaded and nothing costs money. A small particle
simulation draws every frame; the same settings and seed always give the same atlas.

## Start

- **Starters:** twelve ready effects. Each click starts from that effect with a new random scatter.
- **Random** mixes a starter with other motion and look settings, and sometimes another starter's colors.
- **New seed** keeps every setting and changes only where the particles go.
- **Describe it to Claude:** write the effect you want ("a blue magic missile impact", "a looping torch flame") and
  Claude picks the emission, the motion, the colors and the Niagara settings; the preview changes at once. Tick
  "Start from the open effect" to have Claude change the current one ("more smoke, slower").

## Preview

**Play** runs the effect at its real length; pause it and drag the slider to step through the frames. **Atlas** shows
the whole flipbook with the frame grid. Change the background between **Dark**, **Checker** (to judge transparency)
and **Scene** (a sky and ground) to see how the effect reads in a level.

## Settings

- **One-shot** or **Loop:** a one-shot effect spawns everything at the start and fades out (explosions, hits, puffs).
  A loop spawns particles all the time and runs from the last frame into the first without a seam (fire, auras,
  portals, dust).
- **Light (additive)** or **Matter (translucent):** light adds to what is behind it, so dark colors disappear (fire,
  sparks, magic). Matter covers what is behind it and uses both color and opacity (smoke, blood, dust, bubbles). The
  choice also picks the Unreal material.
- **Niagara:** the emitter template added in Unreal: single burst, spark spray, directional spurt, looping in place,
  floating or weather.
- **Grid:** 4 × 4, 5 × 5, 6 × 6, 8 × 4 or 8 × 8 frames. More frames play more smoothly; each frame is then smaller in
  the same texture.
- **Color over life:** the bar colors each particle from birth (left) to death (right). Click a stop to pick its color
  and its opacity (α), drag it to move it, click an empty spot to add a stop (up to eight) and use the bin to remove
  the selected one. Start a loop with an invisible stop so new particles fade in, and end every effect invisible.
- **Emission knobs:** count, life (how long each particle lives, as part of the clip), life variation, angle (0 is
  up, 90 right), spread (360 is every direction), speed, speed variation, source (the size of the emitting area),
  height (where the emitter sits in the frame) and length (the clip's length in seconds).
- **Motion knobs:** gravity (positive pulls down, negative lifts like heat), drag, turbulence (swirling noise for
  flames and smoke) and swirl (spin around the emitter, for portals and vortices).
- **Look knobs:** start size, end size, size variation, softness (hard disc to soft blob), grain (noise inside each
  particle, for puffy smoke and flame licks), stretch (streaks along the motion, for sparks), glow (a halo), flash (a
  bright core: a flash at the start of a one-shot, a steady glow in a loop) and shock ring (an expanding ring).

Drag a knob up or down (Shift for fine steps), double-click it to reset it. Changed knobs are lit; hover a knob to see
what it does.

## Write the flipbook

Pick a **frame size** (64 to 512 pixels; the atlas stays at most 4096 pixels wide) and press **Write flipbook PNG**.
Two files go to `vfx/<Name>/` in the project folder; the name is turned into an Unreal-safe one (`Büyü pırıltısı`
becomes `BuyuPiriltisi`):

| File | What it holds |
| --- | --- |
| `T_<Name>_Flipbook.png` | the frames, row by row from the top left. Light effects are color on black, matter effects have transparency. |
| `<Name>_flipbook.json` | the grid (columns, rows, frames), the blend mode, the Niagara template and whether it loops, for Unity, Godot or another tool |

Writing again with the same name replaces those files. **Show in folder** opens the folder.

## Send to Unreal

With the Unreal editor open and connected (see [Unreal Engine](unreal.md)), **Send to Unreal** writes the flipbook and
sets it up under `<content root>/VFX`:

- the texture `T_<Name>_Flipbook` in the effects texture group;
- the material instance `MI_<Name>` of AssetForge's unlit particle material (additive or translucent), with the
  rows, columns and atlas filled in, so the frame follows each particle's life;
- the Niagara system `NS_<Name>` with the chosen emitter template and its sprite renderer set to that material.

The result lists every step. If the Niagara toolset is not enabled in Unreal, the texture and material are still
made, and the result says how to add the emitter by hand. A Niagara system that already exists is left as it is;
delete it in Unreal to rebuild it.

## Effect bank

**Save to bank** keeps the settings (not the pictures) in the project file, so you can open an effect later, change
it and write it again. Click a saved effect to open it; the bin deletes it from the bank (written files and Unreal
assets stay).
