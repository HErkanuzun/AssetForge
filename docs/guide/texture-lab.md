# Texture Lab

The **Texture Lab** (Texture Lab in the left menu) makes seamless PBR textures in the app, from settings: stone walls,
bricks, cobblestones, soil, sand, cliffs, wood planks, marble, tiles, rusty metal, fabric, lava. Nothing is
downloaded and nothing costs money. Every texture tiles without a visible seam, because each pattern is built from
noise that repeats exactly at the edge of the tile.

## Start

- **Starters:** twelve ready textures. Each click starts from that look with a new random layout.
- **Random** mixes a starter with other settings and sometimes another starter's colors.
- **New seed** keeps every setting and changes only the layout (where the stones, cracks and rings fall).
- **Describe it to Claude:** write the surface you want ("an old castle wall with moss", "polished dark walnut
  floor") and Claude picks the pattern, the colors and the surface settings; the preview changes at once. Tick
  "Start from the open texture" to have Claude change the current one ("smaller bricks, more worn").

## Preview

Turn the **sphere**, **cube** or **floor** with the mouse; the light and reflections show the bump, the roughness and
the metal. **Tiling** shows the texture repeated side by side, so you can check that no seam or obvious repeat shows.
**Maps** shows the four maps that will be written.

## Settings

- **Pattern:** clouds / soil (soft noise), rock (sharp ridges), cells / cobble (stones with mortar), bricks (offset
  rows), tiles (a grid), wood (rings along planks), marble (veins), weave (fabric threads).
- **Color ramp:** the bar colors the surface by height: the left end is the crevices and mortar, the right end the
  raised surface. Drag a stop to move it, click a stop to pick its color, click an empty spot to add a stop (up to
  eight), and use the bin to remove the selected one.
- **Pattern knobs:** scale, octaves (layers of detail), detail, warp (swirls noise; makes bricks and tiles look laid by
  hand), contrast, bias.
- **Layout knobs** (bricks, tiles, cells, wood, weave): columns, rows, gap (mortar), bevel (rounded edges), variety
  (difference between pieces), surface (wear on top).
- **Surface knobs:** grime (dirt in low areas and ambient occlusion), bump (normal strength), roughness in low and high
  areas, metal.

Drag a knob up or down (Shift for fine steps), double-click it to reset it. Changed knobs are lit.

## Write the maps

Pick a **size** (512, 1024 or 2048) and the **normal** format (DirectX for Unreal, OpenGL for Unity, Godot and
Blender), then press **Write PNG maps**. Four files go to `textures/<name>/` in the project folder:

| File | What it holds |
| --- | --- |
| `<name>_BaseColor.png` | color (sRGB) |
| `<name>_Normal.png` | normal map |
| `<name>_ORM.png` | red: ambient occlusion, green: roughness, blue: metal (Unreal's packed layout) |
| `<name>_Height.png` | height (for displacement or parallax) |

Writing again with the same name replaces those files. After writing, **Show in folder** opens the folder and the
open-with menu sends the color map to Krita, GIMP or another tool you have.

In Unreal, import the PNGs, set the Normal texture's compression to Normalmap and turn sRGB off on ORM and Height.

## Texture bank

**Save to bank** keeps the settings (not the pictures) in the project file, so you can open a texture later, change it
and write it again. Click a saved texture to open it; the bin deletes it from the bank (written PNGs stay).
