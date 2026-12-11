# Release

The **Release** page gets your assets and your game ready for stores.

## License ledger and commercial mode

Every pipeline step records its service, model, ComfyUI workflow and seed. The **Ledger** lists each
generated asset with the service / model, its license and whether it is **commercially usable** (yes,
conditional, no, unknown), with notes such as region limits or attribution. Meshy and ElevenLabs depend on
whether you have a paid plan; tick **Meshy paid plan** / **ElevenLabs paid plan** if you do. **Needs
attention** filters to the assets to look at.

**Commercial mode on** stops pipelines that would use a service or model whose license forbids commercial
use. Always check the current license of each model yourself before selling.

**Export ledger** writes `release/ledger.md`, `ledger.csv`, `ledger.json` and `steam_ai_disclosure.txt`.

## Steam AI content disclosure

**Steam AI content disclosure (draft)** is an English text grouped by content type, ready to adapt for the
Steam publishing form. Fab asks for AI-made products to be labelled too; the ledger and the pack's
`AI_DISCLOSURE.md` cover that.

If a generated asset's job has no record of the tools that made it (an old or hand-edited job whose pipeline
was deleted), or an asset is marked **Generated** but has no job at all (marked by hand, or its job was deleted
from the queue), the ledger marks it **Unknown** rather than "not AI", and the draft starts with a line asking
you to check those assets before you submit it.

## Sales pack (Fab / store)

Pick produced assets and **Build pack**. In `release/packs/<Name>/` you get:

- `Source/`: engine-independent files (FBX / GLB, textures and PBR maps, audio, animation FBX).
- `Unreal/`: a clean Unreal project with only those assets and their dependencies, copied from the open
  editor (read-only; warnings list anything missing or unsaved).
- `Previews/`: Blender renders and optional turntable videos (4 s MP4).
- Buyer docs (`README.md`, `AI_DISCLOSURE.md`, `CONTENTS.csv`), separate buyer ZIPs, and a seller checklist.

Assets whose license forbids commercial use are left out automatically.

## Store art (Steam / itch.io)

Choose a key art image (or **+ Make key art** with the key art pipeline), set the game name, an optional
subtitle or a transparent logo, font and accent colour, then **Make images**. You get the 12 Steam assets
(header, small, main, vertical, page background, library capsule / header / hero / logo, event cover /
header, community icon) and the itch.io cover and banner at exact sizes. The subject is found automatically,
or click the preview to place it.

For a mobile game, tick **Google Play** and **App Store** (they are ticked by default when the Project Bible's
target platform is Mobile). Google Play gives the 512 app icon, the 1024×500 feature graphic and Android
launcher icons in `android/res/mipmap-*` (48 to 192 px). App Store gives Xcode's `AppIcon.appiconset` with one
1024 icon without transparency and its `Contents.json`. Icons have no text. `STORE_ASSETS.md` in
`release/store/` says where each file goes (Play Console, Android Studio, Xcode, Godot, Unreal).

**Screenshots (Unreal)** captures a high-resolution shot from each camera in the open level (or the current
view) in game view, then restores the editor camera.

## Trailer (Unreal Sequencer)

**Build sequence** makes a Level Sequence from the open level: one shot per camera with a slow push-in, or
four planned shots if the level has none, with fades and music (the longest imported music track, a track
you pick, or silent). Cameras live inside the sequence, so your level is unchanged. **Build and render MP4**
renders with Movie Render Queue to `release/store/trailer/LS_AF_Trailer.mp4` (up to 4K, 24 / 30 / 60 fps) with
live progress and cancel.

## Game build (Win64)

**Build** packages the Unreal project like the editor's *Package Project* (RunUAT BuildCookRun), for
Blueprint-only and C++ projects. Set the version, configuration (**Shipping (store)** for release), and
optionally Steam app / depot ids and branch or an itch.io target. Output goes to
`release/builds/<Game>_<version>_<config>/` with a ZIP, a SteamPipe build script, an itch.io butler script
and `BUILD_INFO.md` with an upload checklist. Save your work in Unreal first: the build uses what is on
disk, and AssetForge warns about unsaved packages.

**Launch test.** After the build, AssetForge starts the packaged game for a few seconds without a window or
sound and reads its log: the build is only reported as ready when the game loads a map (Development) or stays
up (Shipping writes no log). The result shows the map and the GameMode; the log is `launch-test.log` next
to the build.

**Plugins that crash the packaged game.** Some editor plugins depend on plugins that never go into a game
build. In UE 5.8 this happens with the experimental Toolset plugins (EditorToolset, UMGToolSet →
ToolsetRegistry) and with some Fab plugins installed into the engine (for example Cargo → USDImporter). The
game then closes at startup with *Unable to load plugin*. AssetForge checks the build's plugin list the way
the game does at startup: before cooking when UBT builds a target for the project (its target receipt),
otherwise right after staging (the plugin manifest the game reads). When a chain is broken, the build stops
there and lists every broken chain at once. **Fix the .uproject** limits these plugins to the editor
(`"TargetAllowList": ["Editor"]`): they stay on in the editor, the game does not load them, and a backup of the
`.uproject` is made first. Build again afterwards.
