# Install and set up

## Requirements

| Component | Needed for | Notes |
|---|---|---|
| Windows 10 / 11 x64 | the app | About 400 MB on disk |
| An LLM: Claude Code or Codex on this computer (no key), an Anthropic API key, or any OpenAI-compatible endpoint | prompts, brief chat, quality checks, the Producer | Local models through Ollama or LM Studio work too |
| Blender 4.x / 5.x | cleanup, LODs, collision, PBR maps, icons, terrain | Found automatically in `C:\Program Files\Blender Foundation`. Tested with Blender 5.2 |
| Unreal Engine 5.x | importing and building in your project | See [Unreal Engine](unreal.md). Tested with UE 5.8 and 5.9 |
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
4. If AssetForge opens with a sign-in screen, create a free account with your email: see
   [Accounts and privacy](accounts.md).

To pin AssetForge to the taskbar, right-click its icon while it is open and choose **Pin to taskbar**. The
pinned icon's right-click menu jumps straight to the Workshop, Library, Animation Studio, Production Queue or
Settings.

## Connect services

### The easiest way: AI on this computer (no API key)

If [Claude Code](https://claude.com/claude-code) or [Codex](https://developers.openai.com/codex) is installed
on your computer, AssetForge can use it as its language model with your Claude or ChatGPT subscription. You
don't need an API key.

When no language model is connected yet, AssetForge looks for a signed-in Claude Code (then Codex) a few
seconds after it starts and picks it by itself; a message tells you when it does. To set it up by hand:

1. Open **Settings → Accounts and API**. The **AI on this computer** card at the top shows each CLI.
2. If it says **not signed in**, press **Sign in**. A small window opens and your browser asks you to sign in;
   the card updates by itself when you are done.
3. Press **Use**. AssetForge tests the connection and uses it for the prompt engine, brief chat, quality
   checks, the Project Bible, the Producer assistant and agent tasks.

Each call runs as a fresh, unsaved CLI session with your own CLAUDE.md, hooks, plugins and MCP servers turned
off. Under **AI models** you can set a model for it (for example `sonnet` or `opus` for Claude Code; empty uses
the CLI's default) or assign the tasks to different providers.

The token that `claude setup-token` prints (`sk-ant-oat…`) is **not** an API key, and pasting it into the
Claude key field gives an "invalid key" error. Use the **Use** button instead.

### API keys

Open **Settings → Accounts and API**. **Quick connect** opens each service's key page: sign in, create or
copy a key, and AssetForge picks it up from the clipboard, tests it and stores it. You can also paste keys
by hand (Ctrl+V or right-click → Paste): **Check and save** asks the service first, so a wrong key is never
stored and the message says why it was refused. Keys are encrypted on this computer with Windows DPAPI and
never written to project files.

Quick connect lists AI services by what they make: **language models**, **3D models**, **images and textures**,
**sound effects**, **music**, **voice** and **animation**. Each card says what the service is best at, and one
card per area is marked **Start here**. A search box and category buttons narrow the list (search works without
Turkish letters too: *muzik* finds *Müzik*). The colour of a card tells you what it does:

- **Connects and is used** (orange): a **Connect** button. Claude, OpenAI, Google Gemini, xAI Grok, DeepSeek,
  Mistral, Groq, OpenRouter, Meshy, ElevenLabs and Hugging Face. For OpenAI, Gemini, Grok, DeepSeek, Mistral and
  Groq the key is checked against the service's model list, the service is added under **AI models** with a
  suitable chat model chosen for you, and tasks that had no working provider move to it (a model that cannot read
  images is not given the visual check). Tasks that already work are left alone.
- **Runs on this computer** (blue): Claude Code, Codex, Ollama / LM Studio, ComfyUI, Hunyuan3D / TRELLIS,
  ACE-Step and Kokoro. **Open in Settings** takes you to the section where you set it up.
- **Built into AssetForge** (green): the Music Room and the Sound Studio, nothing to connect.
- **Not connected yet** (dashed): Tripo, Hyper3D Rodin, 3D AI Studio, Krea, Scenario, Leonardo, Stable Audio,
  Lyria, Suno and Gemini CLI are listed with what they are good at and a link to their site, but AssetForge does
  not use them yet. Suno has no public API, so it cannot be connected; you can add a track you made to the
  Library as a file.

A Claude API key can also be pasted straight into the **Claude** row under **AI models**. Once it is
accepted, tasks that were on Claude Code / Codex (or on nothing) move to the Claude API; providers you set up
yourself, such as Ollama, keep their tasks. **Pick automatically** next to *Task assignments* chooses the best
connection for all three tasks: the Claude API key if there is one, otherwise Claude Code, otherwise Codex.
If a task points to a provider that cannot run (for example Claude without a key), the next working one takes
over and the page says so under that task.

- **AI models:** choose which LLM writes prompts, runs the assistant and checks images. Add OpenAI-compatible
  providers (OpenRouter, Ollama, LM Studio, vLLM…) here, and the Claude Code / Codex entries added with **Use**.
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

The installed app updates itself. Shortly after start and then every few hours it asks GitHub for a new
version. When there is one, it downloads it in the background and verifies it, and the top bar shows the
download and then **ready to install**. The update installs quietly the next time you close the app. To
install right away, click the top-bar button or **Settings → About → Updates → Restart and install**: the app
closes, updates and opens again. If a job is running, it waits until you close the app. Settings, keys and
projects are kept. To turn this off, use the switch on the same card; you can then check and download
yourself. The portable version only tells you about new versions.

**Running a newer setup over an installed copy.** When AssetForge is already installed and you open a newer
`AssetForge-Setup-x.y.z.exe`, setup shows one page with the installed and the new version and an **Update**
button. It skips the licence, folder and shortcut pages, keeps the install folder and shortcuts, and updates
in place. Opening the same version offers **Reinstall** (to repair the app files). Opening an older version
asks first, because it would replace a newer one. Versions before 0.18 cannot update themselves, so this is
also the way to bring an old copy up to date once.

## Uninstall

Use Windows **Settings → Apps**. The uninstaller asks whether to delete settings, encrypted keys and logs
(and Kimodo models in the default folder). Your project folders are never deleted.
