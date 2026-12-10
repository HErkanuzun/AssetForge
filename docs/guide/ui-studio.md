# UI Studio

The **UI Studio** (UI Studio in the left menu) designs how your game's interface looks, moves and sounds, as one
theme: colors, the shape of buttons and panels, a font, how buttons react when you hover and press them, and a
matching set of UI sounds. A live game menu shows the theme as you change it. Nothing is downloaded and nothing costs
money.

The switch at the top has two modes: **Theme** (this page down to [Bank, files and Unreal](#bank-files-and-unreal)) and
**Scene menu**, which puts a 3D scene behind your menus and moves the camera from screen to screen; see
[Scene menu](#scene-menu).

## Start

- **Starter themes:** Fantasy gold, Sci-fi neon, Clean modern, Cozy pastel, Dark horror and Retro pixel. Each sets
  every color, shape, motion and sound setting.
- **Random** mixes the colors of one starter (with its accent moved to another hue) with the shape, motion and
  sounds of others.
- **New sound variation** keeps the sound settings and changes the small details of every sound.
- **Describe it to AI** turns a sentence ("dark fantasy RPG, old gold and parchment") into a theme. Tick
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

## Scene menu

In many games the menu is not a flat page: the title screen is a camera shot of a hangar or a camp, and opening
**Settings** flies the camera to another corner of the same place. **Scene menu** builds this from the menu screens of
[Game Design](game.md#game-design). HUD screens are left out.

If the project has no menu screens yet, **Add sample menu screens** adds a title screen, a main menu, settings,
character and credits, with their buttons linked.

### Scene

Pick the place behind the menu:

- **Hangar / ship interior:** a metal hall with light strips and a craft in the middle.
- **Campfire:** night, a fire among trees, stars.
- **Throne hall:** columns, banners and torches.
- **Orbit:** a planet and its atmosphere in space.
- **Map Table map:** a flight over one of your own maps from the [Map Table](map-designer.md), with its height, water
  and points. The shots look at the player start.

**Day**, **Sunset** and **Night** change the light, sky and fog. The scene uses the accent color of the open theme, and
the buttons are drawn in the theme.

**Centerpiece** puts one of your own produced 3D models into the set: in the hangar it takes the craft's place on the
landing pad, by the campfire it stands next to the fire, in the throne hall it stands on the dais in front of the throne,
and in orbit it floats in front of the planet. The list shows the latest model of each asset. A model keeps its real
size when it fits the place, and is scaled when it is much smaller or larger (for example, 2.5 to 7 m in the hangar).
The Map Table set has no centerpiece.

### Shots

Every menu screen gets a shot: where the camera stands, what it looks at, and how it gets there. The first suggestion
reads the screen's name: a main menu gets a wide shot with the menu on the left, settings a close shot from the side,
character a shot that circles the focus. Each shot leaves the subject on the side away from the menu.

The strip under the scene lists the shots. Click one to go there, or click the buttons in the scene: a button that opens
a screen plays that screen's transition, **Esc** goes back, and **↑ ↓** and **Enter** work as in the live preview.
**Tour** visits every screen in turn.

For the selected shot:

- **Menu:** on the left, in the centre or on the right.
- **Transition here:** **Fly** (rises and flies along an arc), **Dolly** (slides in a straight line), **Orbit** (circles
  around the focus), **Whip pan** (turns fast with a blur), **Fade** (fades to black and opens on the new shot) or
  **Cut** (switches at once), with its **Duration**.
- **Field of view** and **Background blur**.
- **While idle:** **Still**, **Drift**, **Slow orbit** or **Handheld**, the small camera motion while the screen is open.
- **Frame the shot** frees the camera (drag to rotate, right-drag to pan, the wheel to zoom); **Save this angle** keeps
  it. **Replay** plays the transition from the previous screen again.

**Suggest the shots again** replaces every shot with a new suggestion. When you add or remove menu screens, the other
shots keep your changes.

### In Unreal

**Send to Unreal** puts one cine camera per shot into the open level, in the `AF/MenuScene` folder, named
`CAM_Menu_<screen>` and tagged `AF.MenuShot.<widget>`. The field of view becomes the focal length, and the background
blur the aperture and focus distance. Sending again moves the same cameras; the camera of a deleted screen is removed.
The centerpiece is placed too, from the asset's own Unreal folder, at the same place and size as in the preview, and
tagged `AF.MenuCenterpiece`. Send the asset to Unreal first; if it is not there, the result says so.

The cameras stand in your level: build your own set around them (for example, a ship interior). With a Map Table map,
the scene sits where the map's Landscape is.

Tick **Rebuild the menu widgets** to rebuild the menu Widget Blueprints as well (see
[UI in Unreal (UMG)](game.md#ui-in-unreal-umg)). Their buttons then blend the view to the camera of the screen they open, with the
transition's duration, and **Play** blends back to the player. When the game starts, the view cuts to the camera of
the first menu.
