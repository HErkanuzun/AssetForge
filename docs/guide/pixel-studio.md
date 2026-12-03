# Pixel Studio

**Pixel** in the left menu opens a pixel art editor for sprites, items, icons and small animations. Everything is
drawn in the app; documents are saved by themselves under `pixel/` in the project folder.

## Start a sprite

**New** asks for a name, a size (16×16 to 128×128, or 32×16) and a palette: PICO-8, Sweetie 16, Endesga 32, Game Boy
or black and white. The list at the top switches between sprites; the copy button duplicates one and the bin moves it
to `pixel/.trash` (exported files stay).

## Draw

| Tool | Key | What it does |
| --- | --- | --- |
| Pencil | B | Paints one pixel at a time; dragging draws a continuous line |
| Eraser | E | Clears pixels (the right mouse button also erases with the pencil) |
| Fill | G | Fills the touching area of the same color |
| Line | L | Drag from start to end |
| Rectangle | R | Drag a box; hold Shift for a filled one |
| Picker | I | Takes the color under the cursor |
| Move | M | Drags the whole frame; what leaves one edge comes back on the other |

**Mirror (X)** paints both halves at once, which helps with characters and symmetrical items. **Onion skin** shows the
previous frame faded under the current one. **Flip** turns the frame around. Ctrl+Z undoes and Ctrl+Y redoes, including
frame and palette changes.

## Palette

Click a color to draw with it; double-click to change it, and every pixel with that color changes too. **+** adds a
color, the bin removes the selected one (its pixels move to the nearest remaining color). **Preset palette** switches
to another palette and moves every pixel to the nearest new color.

**Palette with Claude:** describe a scene or mood ("desert sunset: sand, orange sky, purple shadows") and pick how
many colors. Claude builds a palette with an outline color, highlights and shading ramps; **Apply** moves the sprite
onto it.

## Animate

The strip under the canvas holds the frames: **+** adds a blank frame, the buttons duplicate, move and delete the
selected one; `,` and `.` step through them. The preview on the right plays the animation at the FPS you set; Space
plays and pauses it.

## From an image

**From image** fits a picture to the sprite's size and reduces it to the palette, so you can touch it up by hand. Pick
an image the project generated (sprites, icons, UI) or a file from your computer. Choose **Use the current palette**,
or **Palette from the image** with 4 to 32 colors; tick **Add as a new frame** to keep the current frame.

## Export

**Write sprite sheet** writes into `sprites/<name>/`:

- `<name>_sheet.png`: every frame in one row or a grid, scaled 1×, 2×, 4× or 8× without blurring.
- `<name>_sheet.json`: frame positions and timing in the Aseprite layout, which Godot, Phaser and Unity importers read.
- `<name>_anim.gif`: the animation as a looping GIF (optional).
- `<name>_f00.png`, `<name>_f01.png`…: each frame on its own (optional).

After writing, **Show in folder** opens the folder, and the open-with menu sends the sheet to Aseprite or another
editor you have.
