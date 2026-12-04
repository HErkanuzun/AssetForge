# UI Studio

The **UI Studio** (UI Studio in the left menu) designs how your game's interface looks, moves and sounds, as one
theme: colors, the shape of buttons and panels, a font, how buttons react when you hover and press them, and a
matching set of UI sounds. A live game menu shows the theme as you change it. Nothing is downloaded and nothing costs
money.

## Start

- **Starter themes:** Fantasy gold, Sci-fi neon, Clean modern, Cozy pastel, Dark horror and Retro pixel. Each sets
  every color, shape, motion and sound setting.
- **Random** mixes the colors of one starter (with its accent moved to another hue) with the shape, motion and
  sounds of others.
- **New sound variation** keeps the sound settings and changes the small details of every sound.
- **Describe it to Claude** turns a sentence ("dark fantasy RPG, old gold and parchment") into a theme. Tick
  **Start from the open theme** to change the current one as asked.

## Live preview

The preview is a small game menu: **New game** (plays a loading screen), **Continue** (unavailable, so it shakes
and plays the error sound), **Settings** and **Quit** (a dialog that asks first). The buttons, panel, sliders and
check box are drawn from the same textures that **Write files** and **Send to Unreal** export.

Use the mouse, or click the preview and use the keyboard the way a gamepad would:

- **↑ ↓** move the focus from button to button and play the focus move sound.
- **← →** change the focused slider or difficulty tab.
- **Enter** presses the focused button; **Esc** goes back.

In **Settings**, **Music** and **Effects** really set the preview's music and UI sound volume. Each slider step plays
the slider sound a little higher as the value rises. **Subtitles** plays the toggle sounds and **Difficulty** the tab
sound.

**Menu music** plays a new menu cue from the [Music Room](music-room.md), or any cue from its bank. It gets quieter
while the quit dialog is open.

## Look

- **Colors:** background, panel, accent, text, muted text, danger and success. The readability line shows the
  contrast of panel text and button text, and warns when it is low (under 4.5:1 for text, 3:1 for buttons).
- **Shape:** Flat, Bevel, Glass, Outline or Pixel, then **Corner**, **Border**, **Bevel** (light at the top, shade at
  the bottom), **Glow** and **Shadow**. Button text picks the most readable color on the button.
- **Font:** used in the preview only. Fonts are not exported; pick your own in the engine.

## Motion and feel

- **Smooth**, **Snappy**, **Bouncy** or **Linear** easing, and the **Duration** of every change.
- **Grow** and **Lift** when hovered, **Press** (shrink) and **Sink** when pressed.
- **Focus mark** for keyboard and gamepad focus: glow, outline, arrow or underline.
- **Ripple when pressed** spreads a ripple from the pointer.

## UI sound set

Every UI sound is made from the same **timbre**, so the set sounds like it belongs together: **Glass**, **Wood**,
**Digital**, **Soft**, **Metal** or **Retro 8-bit**. **Pitch**, **Brightness**, **Length**, **Room** and **Volume**
apply to the whole set.

There are twelve events: hover, focus move, click, confirm, back, error, toggle on, toggle off, slider, tab, panel
open and panel close. Each has a play button, an on/off box, a level and a pitch. An event that is off has no
sound and is not exported.

## Bank, files and Unreal

**Save to bank** keeps the theme in the project file.

**Write files** writes `ui/<Name>/` in the project folder:

- `textures/`: button (normal, hovered, pressed, disabled), panel, slider track, fill and thumb, and check box (off,
  on) as PNG at twice the size, for sharp screens.
- `sounds/`: one WAV per event that is on.
- `<Name>_ui.json`: the colors, shape, motion (with the ease as a cubic Bézier), button text color, 9-slice edges and
  file names, for any engine.

**Send to Unreal** writes the files if needed and imports them into the open editor under `<content root>/UI/<Name>`:

- The textures as UI textures (no mips, UI compression), with a 9-slice Slate brush for each stretchable part.
- The sounds in the **SC_UI** sound class.
- Slate Widget Style assets: `WS_UI_<Name>_Button` with the hover and click sounds linked, and
  `WS_UI_<Name>_CheckBox` with the toggle sounds.
- Unreal has no style asset for sliders. Use the slider brushes (`SB_UI_<Name>_Slider_Bar`, `SB_UI_<Name>_Slider_Fill`)
  and the thumb texture in the **Style** of a Slider widget.
- A Common UI button style, `BP_UI_<Name>_ButtonStyle`, when the Common UI plugin is on.

The result lists what was made. A setting that this Unreal version does not accept is reported as a warning, and the
rest still goes in.

The Unreal editor has to be open with the AssetForge connection running; see [Unreal Engine](unreal.md#connect).
