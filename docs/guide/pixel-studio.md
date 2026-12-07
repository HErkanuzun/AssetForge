# Pixel Studio

**Pixel** in the left menu opens a pixel art editor for sprites, items, tiles, icons and animations. You can draw by
hand, have AI draw or animate for you, or pixelize a picture. Documents are saved automatically under `pixel/` in the
project folder.

## Start a sprite

**New** asks for a name, a size and a palette (PICO-8, Sweetie 16, Endesga 32, Game Boy or black and white).
Sizes go from 16×16 up to 256×256, and include tall characters (16×24, 24×32, 32×48) and wide objects (32×16,
64×32). You can also type any width and height from 4 to 256. Under the size, a hint says what that pixel density is
good for:

- **16×16**: 8-bit look, bold silhouette, few details.
- **32×32**: 16-bit look, details like eyes and buckles are single pixels.
- **48 to 64**: detailed, 3 or 4 tones per material.
- **96 and up**: HD pixel art, close to an illustration.

The list at the top switches between sprites; the copy button duplicates one and the bin moves it to `pixel/.trash`
(exported files stay).

## Draw

| Tool | Key | What it does |
| --- | --- | --- |
| Pencil | B | Paints one pixel at a time; dragging draws a continuous line |
| Eraser | E | Clears pixels (the right mouse button also erases with the pencil) |
| Fill | G | Fills the touching area of the same color |
| Line | L | Drag from start to end |
| Rectangle | R | Drag a box; hold Shift for a filled one |
| Dither | D | Paints a checker pattern, the classic way to blend two colors; the right button erases in the same pattern |
| Shading | S | Moves pixels to the next palette color (left button) or the previous one (right button); each pixel changes once per stroke |
| Picker | I | Takes the color under the cursor |
| Move | M | Drags the whole frame; what leaves one edge comes back on the other |

**Pixel-perfect (P)**, on by default, removes the doubled corners a freehand pencil line leaves, so lines come out
one pixel thick. **Mirror (X)** paints both halves at once. **Onion skin** shows the previous frame faded under the
current one and the next frame more faintly. Ctrl+Z undoes and Ctrl+Y redoes, including frame, palette and size
changes.

The shading brush works best with palettes ordered dark to light inside each ramp, like the ones **Palette with
Claude** and **Color ramp** make.

## Techniques

The **Techniques** menu applies to the selected frame, or to every frame if you tick **Apply to every frame**:

- **Outer outline**: an outline in the selected color around the drawing. The 4-direction version gives clean
  corners; the thick one also fills the diagonals.
- **Inner outline**: the edge pixels of the drawing turn the selected color.
- **Clean stray pixels**: single pixels surrounded by one color take that color. Lines and corners are left alone.
- **Flip horizontally** and **Flip vertically**.

## Canvas and pixel density

**Canvas** changes the pixel count of the whole document:

- **Scale (density)** carries the drawing to the new size. ½ and ¼ make a lower-detail version (each cell keeps its
  most common color, so thin lines survive); 2×, 3× and 4× turn each pixel into a block, ready for you to add detail
  at the higher density.
- **Canvas size** adds or crops edges without touching the drawing; the 3×3 grid picks where the drawing sits.

## Palette

Click a color to draw with it; double-click to change it, and every pixel with that color changes too. **+** adds a
color, the bin removes the selected one (its pixels move to the nearest remaining color). **Preset palette** switches
to another palette and moves every pixel to the nearest new color.

**Color ramp** (the slider button next to the preset list) builds a dark-to-light ramp of 3 to 8 colors from the
selected color and adds it to the end of the palette. Shadows shift toward blue and lights toward yellow (hue
shifting), which avoids the muddy look of plain darkening. You choose the number of steps, how far the hue shifts and
how wide the light range is.

**Palette with Claude:** describe a scene or mood ("desert sunset: sand, orange sky, purple shadows") and pick how
many colors. Claude builds a palette with an outline color, highlights and shading ramps; **Apply** moves the sprite
onto it.

## Animate

The strip under the canvas holds the frames: **+** adds a blank frame, the buttons duplicate, move and delete the
selected one; `,` and `.` step through them. The preview on the right plays the animation; Space plays and pauses it.

- **Frame duration:** the ms box next to the strip sets how long the selected frame shows, for example a longer
  anticipation or impact frame. Frames left empty follow the FPS. Frames with their own duration show it on the
  thumbnail, and the preview shows the total length.
- **Tags:** the list button adds a tag, a named range of frames such as idle, walk or attack, with a direction:
  forward, reverse or ping-pong. Tags appear as colored bars above the frames; click one to edit or delete it.
  **Play** in the preview card plays a single tag. When you add or delete frames, tags and durations move with them.

**Motion** builds frames from the selected frame and adds them right after it, optionally with a tag:

- **Idle / breathing:** the upper body sinks and rises in a wave while the feet stay put (2 to 8 frames, 1 to 3 px).
- **Jump (squash and stretch):** anticipation squash, take-off stretch, peak, landing squash, in 6 frames.
- **Hit flash:** one frame where every filled pixel turns the chosen color (by default the lightest one).
- **Color cycling:** colors starting at the selected palette color rotate one step per frame. Use it for water, lava,
  fire or blinking lights without redrawing anything.

## Draw with AI

The **AI** card at the top of the right column has three buttons:

- **Sprite from a description** opens the AI window.
- **Animate this frame** opens it with the selected frame as the starting point.
- **Palette with Claude** opens the palette window described above.

In the AI window you describe the subject and pick:

- **Type:** character, creature, item or weapon, prop, tile, UI icon or effect. Tiles are made seamless and fill the
  canvas; effects have no outline.
- **View:** side (platformer), front, 3/4 (RPG), top-down or isometric.
- **Target:** a new sprite, or this document (its size and palette are kept).
- **Pixel density:** Tiny 16×16 (8 colors), 16-bit 32×32 (16), Detailed 48×48 (24), High 64×64 (32), or HD pixel
  128×128 (48). Each level also tells the AI how much detail to draw.

There are two methods:

**Claude draws** pixel by pixel on the grid, with exactly your palette and canvas size, up to 64×64. It follows
pixel art rules: silhouette first, a single light source, clusters instead of noise, clean diagonals, and a dark
outline if you leave it on. It can also animate: idle, walk, run, attack, jump, hurt, death, cast, or a motion you
describe. Each animation type comes with production guidance, such as contact, down, passing and up poses for a walk,
or anticipation, a smear frame, impact and recovery for an attack. Up to 12 frames, depending on the size. With
**Start from the selected frame**, Claude keeps your design and colors and animates your own drawing. It uses the
engine you pick at the bottom: Claude Code, Codex or the API.

**Image model + pixelize** asks an image model for a richer picture. It works with an OpenAI-compatible provider from
Settings → AI models (gpt-image-1) or with Meshy, if you have a key. AssetForge then brings the picture down to
pixels. The source picture is saved under `pixel/refs/`. The result is recomputed instantly when you change the
techniques, without making the picture again:

- **Downsampling:** *Dominant color* keeps the most common color of each cell and drops the blur and noise of AI
  pictures. *Average* gives soft blends. *Nearest* suits pictures that are already upscaled pixel art.
- **Dithering:** none (flat areas), *Ordered (Bayer)* for the 8/16-bit pattern that does not flicker in animation, or
  *Floyd–Steinberg* for smooth blends; with a strength slider.
- **Remove background:** makes the flat background touching the edges transparent. Areas of the same color inside
  the subject stay.
- **Clean stray pixels** and **Add outline** (the darkest palette color).
- **Palette:** taken from the picture with the color count of the chosen density, or a preset palette.

The result plays on the right. **Make again** tries another version; **Open as a new sprite** or **Add frames** keeps
it. An animation added to a document gets its own tag. When it starts from the selected frame, the first AI frame
replaces the selected one.

## From an image

**From image** fits a picture to the sprite's size and reduces it to the palette, so you can touch it up by hand. Pick
an image the project generated (sprites, icons, UI) or a file from your computer. Choose **Use the current palette**,
or **Palette from the image** with 4 to 32 colors; tick **Add as a new frame** to keep the current frame. The same
pixelizing techniques as in the AI window apply: downsampling, dithering, background removal, stray pixel cleanup and
outline.

## Export

**Write sprite sheet** writes into `sprites/<name>/`:

- `<name>_sheet.png`: every frame in one row or a grid, scaled from 1× up to 16× without blurring (large scales are
  offered only while a frame stays within 2048 px).
- `<name>_sheet.json`: frame positions, each frame's duration and the tags, in the Aseprite layout
  (`frameTags`), which Godot, Phaser and Unity importers read to split the animations.
- `<name>_anim.gif`: the animation as a looping GIF, with each frame's own duration (optional).
- `<name>_f00.png`, `<name>_f01.png`…: each frame on its own (optional).

After writing, **Show in folder** opens the folder, and the open-with menu sends the sheet to Aseprite or another
editor you have.
