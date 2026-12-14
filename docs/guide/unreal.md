# Unreal Engine

AssetForge drives the **open Unreal Editor** with Python. No plugin is installed into your project and your
`.uproject` is not changed; AssetForge only creates assets under its content folder. Project config is only
written when you ask (Game Data → Test level → start map).

## Connect

1. **Edit → Plugins → Python Editor Script Plugin**: enable it and restart the editor.
2. **Project Settings → Plugins → Python → Enable Remote Execution**: tick it.
3. Open your project, then press **Find Unreal** under **Settings → Unreal Engine**. The Workshop's Setup panel
   shows it as connected.

With several editors open, set **Settings → Unreal Engine → Target project** to the project name that **Find
Unreal** shows (for example `KirilmaProto`). Commands then go only to that editor, and AssetForge refuses to run
them anywhere else, including over MCP.

If Remote Execution cannot be reached, AssetForge uses Unreal's MCP server instead (address under
Settings → Unreal Engine), on Unreal 5.8 and 5.9. If neither works, the message names the real cause. Features built on Unreal's toolsets (UMG widgets, gameplay Blueprints) need those
toolsets enabled in your project (Edit → Plugins): Editor Toolset and UMG Toolset on Unreal 5.8, Editor Toolset
and Blueprint Toolsets on Unreal 5.9.

## What gets created

Everything goes under the **UE content root** from the Project Bible (for example `/Game/AssetForge`):

- **Static meshes** with LODs, collision (simple, convex or complex per category), optional Nanite, pivot on
  the ground at real-world scale, and a material instance of an AssetForge master material
  (`M_AF_Standard`, `M_AF_Masked`, `M_AF_Foliage` with wind, `M_AF_FX` for effects) or your own master
  material from the Project Bible.
- **Skeletal meshes** with Manny bone names, LODs, IK Rig and retargeting.
- **Textures** with PBR maps (normal, ORM).
- **Sounds** with sound classes, attenuation and concurrency; MetaSounds for dynamic engine sound and
  adaptive music; subtitles.
- **Animations** and animation systems (Blend Spaces, Aim Offsets, Montages, Pose Search).
- **VFX** flipbooks with Niagara systems, **UI** textures and Paper2D sprites.
- **World**: terrain meshes, scattered instances and environment settings in the open level.
- **Game data**: Data Assets, a dialogue StringTable, gameplay Blueprints and UMG widgets.
- **Test level**: a playable grey-box map with the gameplay templates, a NavMesh and the AssetForge GameMode
  ([Test level](game.md#test-level-unreal)).

## Folders

New projects use the **organized** layout (Project Bible → Technical → Unreal folder layout). Every asset gets
its own folder, grouped by kind and category, and everything that belongs to it sits inside:

```
/Game/AssetForge/
  Vehicles/Car/V01_RustyPickup/        SM_, MI_, Blueprint, physics
    Textures/                          T_ maps
    Audio/                             the kit's engine, door and crash sounds
    VFX/                               the kit's dust effect
  Characters/Npc/C02_Villager/
  Props/Crates/P01_WoodenCrate/
  Audio/SFX/…   Audio/Music/…   UI/…   Sprites/…
  _Forge/                              AssetForge's shared materials, sound classes
```

- Kit members (sounds, effects, animations linked to a main asset) go into the main asset's `Audio`, `VFX` or
  `Animations` subfolder, so a vehicle, character or weapon keeps all of its files in one place.
- Folder names are made safe for Unreal: spaces, commas, `&` and non-ASCII letters are removed
  (`Crates & Boxes, v2` → `CratesBoxesV2`). Sounds added from outside take the asset's name
  (`hit.wav` → `S_P01_WoodenCrate_Hit`).
- Every imported asset carries **AssetForge metadata** (`AssetForge.Id`, `Name`, `Kind`, `Category`, `Parent`,
  `Project`). In Unreal: right-click the asset → Asset Actions → Show Metadata.
- **Find in Unreal**: select one asset in the Library and press the button in the selection bar. AssetForge
  finds its files in the open editor and selects them in the Content Browser.
- **Collections**: every imported asset is also added to a collection in the Content Browser's Collections
  panel, one per kind: **AssetForge → KumYolu → KumYolu_Props**, `KumYolu_Characters`, `KumYolu_Audio_SFX`…
  (the project name without spaces). All of a project's sounds or characters are one click away, whatever their
  folders. The collections are local (the Unreal project's `Saved/Collections` on this computer) and add no files
  to `Content` or source control. For assets imported earlier, press **Update collections** (Project Bible →
  Technical → Unreal collections): it finds them by name, like Find in Unreal, and never moves or removes anything.
- **Search in Unreal**: press **Make searchable…** (Project Bible → Technical → Search in Unreal) once per Unreal
  project. The AssetForge metadata then becomes searchable tags, so you can type `AssetForge.Id=P01`,
  `AssetForge.Kind=sfx` or `AssetForge.Parent=P01` (the kit's members) into the Content Browser's search box. It
  adds the six tags to Project Settings → Asset Manager → Metadata Tags For Asset Registry in the open editor,
  writes them to `Config/DefaultGame.ini` (nothing else in the file changes; with source control the change shows
  up there) and saves the assets imported earlier again so their tags are read. Assets imported afterwards are
  tagged right away. With one asset selected, the Library's **Search line** button copies the line to paste.
- **Check Unreal**: the Library's **Check Unreal** button lists where this project's assets are in the open
  Unreal project, and changes nothing there:
  - **In place**: in its expected folder.
  - **Moved**: some files are outside it, for example moved by hand in the Content Browser. **Show** selects them
    in the Content Browser; **Tidy up in Unreal…** puts them back.
  - **Not in Unreal**: generated but not found. **Select the missing** selects them in the Library so you can
    generate or send them again.
  - **Not sent yet**: not generated yet.
  - **Leftovers**: files of assets that are no longer in this project.

  With **Make searchable…** done, the whole `/Game` folder is searched by tag, so moved files and leftovers are
  found anywhere. Without it, only the AssetForge root folder is searched by file name, and files moved out of it
  show as Not in Unreal. After a check, Library cards carry a small **UE** badge with the result.

Projects saved before this layout existed keep the **classic** layout (`<root>/<category>/`), so assets already
in Unreal do not move. Switching layouts in the Project Bible does not move existing assets; new imports use
the new layout.

To move the assets of a classic project, press **Tidy up in Unreal…** next to the layout. AssetForge first shows
which assets would move where and changes nothing until you confirm. It uses Unreal's own move, so maps and
Blueprints that use the assets are relinked and saved, then fixes redirectors and removes emptied folders. Only
files named after an AssetForge asset are moved; your own assets and the `_Forge` folder stay where they are.
Save everything in Unreal first.

Scripts run in their own Python namespace, which is cleared afterwards, so AssetForge does not keep your
assets "in use". Level changes (environment, scatter) are not saved for you, so you can review and undo them. The test level
is AssetForge's own map and is saved.

## Mobile games

Set **Project Bible → Technical → Target platform** to **Mobile (Android / iOS)**. AssetForge offers a smaller
default triangle budget and texture resolution (only lowering values; category rules stay as they are). Then,
on Unreal import:

- Nanite is turned off and LODs are built instead (the node's or category's LOD settings, or 50%, 25% and 12%
  if there are none), because the mobile renderer does not draw Nanite. This also applies when a category rule
  or the node asks for Nanite.
- Textures are limited to 1024 px in Unreal (Maximum Texture Size). The source files stay at full size.
- UMG screens built from the Design page put their content inside a **SafeZone**, so buttons and bars stay
  clear of notches and rounded corners; menu backgrounds still cover the whole screen.
- UMG text, widgets and spacing are built twice as large, and every button gets a touch area of at least 120
  units (about 44 pt / 48 dp, the size Apple and Google recommend for a finger). Unreal counts the short side of
  the screen as 1080 units: on a monitor that is about 30 cm, on a phone held sideways about 6.5 cm, so text sized
  for PC ends up around a millimetre tall on a phone.
- **Game Design → UI** shows a **preview** of the selected screen on a PC, phone or tablet frame, with the notch,
  rounded corners and the safe area, laid out the way Unreal will build it. Under the preview it says how tall the
  smallest text and the buttons will be on that device, and warns when a PC-scale screen would be too small on a
  phone.
- Sounds get mobile settings by purpose (read from their sound class): music and ambience load when they play
  (Loading Behavior Override: Load on Demand), so they do not sit in memory, and are compressed harder; voice
  and ambience use the Medium sample rate (about 24 kHz with the default platform settings); UI sounds stay in
  memory and use ADPCM, so clicks play without delay and are cheap to decode. Sound effects keep their sample
  rate, because high sounds such as glass or metal suffer at lower rates. Sounds from the Music Room, UI Studio and
  VFX Lab get the same settings and join the [collections](#folders).

Store art for Google Play and App Store, with Android and iOS app icons, is under
[Release → Store art](release.md#store-art-steam--itchio).

## Tips

- Unreal renders slowly while it is in the background. For screenshots and trailer renders, AssetForge
  turns off "Use Less CPU when in Background" in memory and restores it afterwards.
- Packaging uses what is saved on disk; save all before **Release → Game build**.
