# Blender and other tools

AssetForge makes the files; you can finish them in the tools you already use. Every model, image and sound in the
**Production** page (and every sound in the **Sound Studio** list) has an **Edit / open** menu that lists the
applications found on this computer:

| File | Applications |
| --- | --- |
| Models (FBX, GLB, glTF, OBJ) | Blender |
| Images (PNG, JPG, WebP, TGA, PSD…) | Krita, GIMP, Aseprite |
| Sounds (WAV, MP3, OGG, FLAC…) | Audacity |
| Vector (SVG) | Inkscape |

The menu also has **Default application** (whatever Windows opens the file with) and **Show in folder**. Blender is
found from Settings → Blender path; the others from their usual install folders (Steam's Aseprite too). A tool you
install later shows up the next time you open the menu.

## Edit a model in Blender

**Edit in Blender** opens Blender with your own preferences and add-ons and puts the model into a working file,
`blender/<model>-<job>/<model>.blend` in the project folder. Change it however you like, then save with **Ctrl+S**.

Every save sends the model back:

1. Blender exports the scene next to the `.blend`: a GLB, and an FBX with Unreal settings when the original was an
   FBX (modifiers applied, no leaf bones, embedded textures). Files are written whole, so AssetForge never reads a
   half-written export.
2. AssetForge sees the save, runs a background Blender over the export for fresh triangle counts, size, UV checks
   and preview renders, and puts the edited model in place of the original in that job. The Production page shows
   **Edited in Blender** with the time; the Library card and the Unreal import use the edited model from then on.

**Revert to original** brings back the generated model, its numbers and renders. The `.blend` stays on disk: edit
in Blender again and you continue where you stopped.

Saving a different `.blend` in the same Blender window does not touch the asset; only the working file sends the
model back.

## Images and sounds

Krita, GIMP, Aseprite and Audacity open the file itself. When you save over it, the preview in AssetForge refreshes
by itself (the Sound Studio redraws the waveform and plays the new version). Save under a new name if you want to
keep the original too.

These menus are only in the desktop app: the applications run on this computer.
