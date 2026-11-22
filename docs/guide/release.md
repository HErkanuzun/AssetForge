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
