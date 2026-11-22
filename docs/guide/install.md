# Install and set up

## Requirements

| Component | Needed for | Notes |
|---|---|---|
| Windows 10 / 11 x64 | the app | About 400 MB on disk |
| An LLM: Anthropic API key, or any OpenAI-compatible endpoint | prompts, brief chat, quality checks, the Producer | Local models through Ollama or LM Studio work too |
| Blender 4.x / 5.x | cleanup, LODs, collision, PBR maps, icons, terrain | Found automatically in `C:\Program Files\Blender Foundation`. Tested with Blender 5.2 |
| Unreal Engine 5.x | importing and building in your project | See [Unreal Engine](unreal.md). Tested with UE 5.8 |
| Meshy API key (optional) | 3D models, retexturing, rigging | Or generate 3D locally with ComfyUI |
| ElevenLabs API key (optional) | sound effects, engine sounds, speech | Or generate audio locally with ComfyUI |
| ComfyUI (optional) | images, textures, 3D, music, motion on your own GPU | AssetForge can install and run it for you |
| NVIDIA GPU and about 25 GB (optional) | Kimodo text-to-motion | One-click setup under Animation |

Only the LLM and Blender are required. The **Setup** panel on the Workshop page shows what is connected.

## Install

1. Download `AssetForge-Setup-x.y.z.exe` from the [latest release](https://github.com/HErkanuzun/AssetForge/releases/latest).
2. Run it. Until releases are code-signed, Windows SmartScreen may say "Windows protected your PC": click
   **More info → Run anyway**. You can pick the folder, all users or just you, and a desktop shortcut.
3. Prefer not to install? `AssetForge-x.y.z-Portable.exe` runs without installing and uses the same settings.

To pin AssetForge to the taskbar, right-click its icon while it is open and choose **Pin to taskbar**. The
pinned icon's right-click menu jumps straight to the Workshop, Library, Animation Studio, Production Queue or
Settings.

## Connect services

Open **Settings → Accounts and API**. **Quick connect** opens each service's key page: sign in, create or
copy a key, and AssetForge picks it up from the clipboard, tests it and stores it. You can also paste keys
by hand. Keys are encrypted on this computer with Windows DPAPI and never written to project files.

- **AI models:** choose which LLM writes prompts, runs the assistant and checks images. Add OpenAI-compatible
  providers (OpenRouter, Ollama, LM Studio, vLLM…) and connect Claude Code / Codex CLI for agent steps here.
- **General and project:** interface language, project folder, how many jobs run at once, audio format.
- **Local tools:** Blender path, ComfyUI (servers, the ready-made workflow pack, the workflow library, a local
  install AssetForge manages) and custom backends.
- **Animation:** Kimodo setup and model folder.
- **Unreal Engine:** Remote Execution connection and the Manny IK Rig used for retargeting.

## Projects

A project is a folder with `forge-project.json` (the Project Bible, asset list, pipelines, world, game data)
and the generated files. Pick or create one under **Settings → General and project → Project folder**.
Projects from older versions are upgraded automatically after a backup; see
[Project file format](../FORMAT.md).

## Updates

The installed app checks for a new version shortly after start and once a day. When one is out, a button
appears in the top bar. **Settings → About → Updates** shows the release notes, **Download** fetches the
installer and verifies it, and **Restart and install** installs it silently and reopens the app. Settings,
keys and projects are kept. If a job is running, the update waits, or installs when you close the app. You
can turn the check off on the same card. The portable version only tells you about new versions.

## Uninstall

Use Windows **Settings → Apps**. The uninstaller asks whether to delete settings, encrypted keys and logs
(and Kimodo models in the default folder). Your project folders are never deleted.
