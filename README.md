<div align="center">

<a href="https://github.com/HErkanuzun/AssetForge/releases/latest"><img src="docs/screenshots/banner.png" alt="AssetForge: describe what your game needs, AssetForge makes the rest" width="100%" /></a>

<br />

[![Open in your browser](https://img.shields.io/badge/Open-in%20your%20browser-ff9a5c?style=for-the-badge&logo=googlechrome&logoColor=white)](https://herkanuzun.github.io/AssetForge/app/) [![Download for Windows](https://img.shields.io/badge/Download-Windows%20installer-ff6a3d?style=for-the-badge&logo=windows)](https://github.com/HErkanuzun/AssetForge/releases/latest) [![Documentation](https://img.shields.io/badge/Docs-guides%20%26%20reference-2f2f2f?style=for-the-badge&logo=readthedocs)](https://herkanuzun.github.io/AssetForge/) [![Changelog](https://img.shields.io/badge/What's%20new-changelog-8a2be2?style=for-the-badge)](CHANGELOG.md)

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0078d4)
![Unreal Engine](https://img.shields.io/badge/Unreal%20Engine-5.x-313131?logo=unrealengine)
![Electron](https://img.shields.io/badge/Electron-React%20%2B%20TypeScript-47848f?logo=electron)
![MCP](https://img.shields.io/badge/MCP-server%20%2B%20client-8a2be2)
![Version](https://img.shields.io/badge/version-0.63.2%20alpha-orange)
![Road to 1.0](https://img.shields.io/badge/road%20to%201.0-89%25-2ea44f)

**English** · [Türkçe](README.tr.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md)

</div>

---

**AssetForge** is a free, open-source **AI-assisted game production studio for Windows**. Describe what your game needs in plain words: AssetForge turns it into a plan, makes every part with the AI tools you choose (hosted services, local models or the studios built into the app), checks each result against your project's style and budgets, and delivers it **game-ready into Unreal Engine 5**.

<table>
<tr>
<td align="center" width="20%"><h3>17</h3>studios and workspaces</td>
<td align="center" width="20%"><h3>27</h3>ready-made pipelines</td>
<td align="center" width="20%"><h3>Any LLM</h3>Claude, OpenAI-compatible, local, or your Claude Code / Codex subscription</td>
<td align="center" width="20%"><h3>MCP</h3>drive it from Claude Code or any agent</td>
<td align="center" width="20%"><h3>1,300+</h3>automated tests, live Unreal checks</td>
</tr>
</table>

## Contents

[How it works](#how-it-works) · [Tour](#a-tour-of-the-studio) · [What you can make](#what-you-can-make) · [What's new](#whats-new) · [Where we are](#where-we-are) · [Roadmap](#roadmap) · [Install](#download-and-install) · [Build](#build-from-source) · [FAQ](#faq) · [License](#license)

## How it works

```mermaid
flowchart LR
  A["Describe<br/>Workshop chat, a picture,<br/>a spreadsheet or your GDD"] --> B["Plan<br/>Project Bible, production kit,<br/>service-specific prompts"]
  B --> C["Generate<br/>Meshy · ComfyUI · ElevenLabs · Kimodo<br/>or the in-app studios"]
  C --> D{"Check<br/>technical + AI vision<br/>and audio / motion checks"}
  D -- "below your threshold:<br/>better prompt, retry" --> B
  D -- passes --> E["Deliver<br/>Blender cleanup, LODs,<br/>Unreal Engine 5 import"]
```

AssetForge is **tool-agnostic**: every generator is an interchangeable connector, so the same project can use a hosted service today and a local model tomorrow. It remembers which tool made what, scores every result and ranks the tools by how well they actually do on *your* project.

## A tour of the studio

### Workshop: describe it, the factory makes it

Type "a rusty pickup driving through the desert". The AI director asks a few clickable questions (pace, terrain, style, palette, polygon budget) and builds a **production kit**: the model plus engine sound, door and impact effects, dust VFX, damage variants and animations. One click sends everything to the queue.

Have a game already? **Introduce your game** learns its design language from 4–10 of your images, so new characters, effects, sounds and music match it; starting from scratch, you set it up with a few choices. Wrote everything at once? Switch to **Auto** and the director fills the gaps and builds the kit without asking.

<img src="docs/screenshots/home.webp" alt="AssetForge Workshop: describe a game asset and the AI factory produces the whole set" width="100%" />

### Production queue: every step on a timeline

Each job reads as a step-by-step timeline with status, time, attempts, outputs and costs. Failed quality checks show why, and the queue can be searched, filtered and sorted. A picture-in-picture window keeps the current job in view while you work elsewhere.

<img src="docs/screenshots/jobs.webp" alt="Production queue with a step timeline for each AI generation job" width="100%" />

### Studios: make it right inside the app

Many kinds of content are made **in the app itself**, procedurally or with AI, and sent to Unreal with one click.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/pixel.webp" alt="Pixel Studio: pixel art sprite editor with animation timeline and tags" /><br /><b>Pixel Studio</b><br /><sub>Sprites and animation with palettes, dither and shading brushes, pixel-perfect lines, outlines, frame timing and tags. Exports sprite sheets, Aseprite JSON and GIF.</sub></td>
<td width="50%"><img src="docs/screenshots/pixel-ai.webp" alt="Pixel Studio AI: Claude draws a sprite pixel by pixel or an image model is pixelized" /><br /><b>Sprites with AI</b><br /><sub>Claude draws the grid pixel by pixel with your palette and animates it (idle, walk, attack…), or an image model makes a picture that is pixelized with dithering and outline techniques.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/texture.webp" alt="Texture Lab: seamless PBR textures with 3D preview" /><br /><b>Texture Lab</b><br /><sub>Seamless PBR textures from settings (bricks, stone, wood, sand, metal…) with a 3D preview and maps for Unreal.</sub></td>
<td><img src="docs/screenshots/vfx.webp" alt="VFX Lab: particle effects baked into flipbook atlases for Niagara" /><br /><b>VFX Lab</b><br /><sub>Fire, smoke, sparks, magic and more as seamless flipbook atlases; one click makes the texture, material and Niagara system in Unreal.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/music.webp" alt="Music Room: adaptive game music composed in the app" /><br /><b>Music Room</b><br /><sub>Menu, exploration, battle, boss and victory music composed in the app, seamless loops and adaptive layers sent to Unreal as one MetaSound.</sub></td>
<td><img src="docs/screenshots/uistudio.webp" alt="UI Studio: game UI theme with live menu preview" /><br /><b>UI Studio</b><br /><sub>A complete game UI theme: colors, 9-slice buttons and panels, motion, a matching UI sound set and a live, playable menu.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/beatmaker.webp" alt="Beat Maker: step sequencer with drums and melody" /><br /><b>Beat Maker</b><br /><sub>Step sequencer with built-in drums and synths, scale-locked melody and Claude suggestions; loops go straight into the mix.</sub></td>
<td><img src="docs/screenshots/sfxlab.webp" alt="SFX Lab: retro game sound effects from settings" /><br /><b>SFX Lab</b><br /><sub>Retro game sound effects from settings: one click per category (coin, laser, jump, hit…), variation sets and a sound bank.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/ambience.webp" alt="Ambience: layered seamless background loops" /><br /><b>Ambience</b><br /><sub>Layered, seamless background loops (rain, wind, fire, birds, ocean, hum…) written as WAV or added to the mix.</sub></td>
<td><img src="docs/screenshots/sound.webp" alt="Sound Studio: multitrack mixer" /><br /><b>Sound Studio</b><br /><sub>Multitrack mixer for music, ambience, effects and voice, with WAV export at a loudness target.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/anim.webp" alt="Animation Studio: blend spaces, montages and motion matching" /><br /><b>Animation Studio</b><br /><sub>Text-to-motion with NVIDIA Kimodo and whole animation systems built in Unreal: Blend Spaces, Montages, Aim Offsets, jump state machines and Motion Matching.</sub></td>
<td><img src="docs/screenshots/pipeline.webp" alt="Node-based pipeline editor" /><br /><b>Pipelines</b><br /><sub>Node editor with 27 ready-made pipelines; any step can be a hosted service, a ComfyUI workflow, a Gradio app or a plain HTTP API.</sub></td>
</tr>
</table>

### Design, story and quality

<table>
<tr>
<td width="50%"><img src="docs/screenshots/design.webp" alt="Game Design page: pitch, pillars, mechanics and game loops" /><br /><b>Game Design</b><br /><sub>Pitch, pillars, mechanics, game loops, story acts, characters and UI screens, with genre starter templates and a GDD export.</sub></td>
<td width="50%"><img src="docs/screenshots/story.webp" alt="Story Room cork board with cards and red string" /><br /><b>Story Room</b><br /><sub>Chapters written with AI, a cork board with cards and red string, and story circles (Hero's Journey, Kishōtenketsu…).</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/gamedata.webp" alt="Dialogue map with branching lines" /><br /><b>Game Data and dialogue map</b><br /><sub>Items, enemies, quests and branching dialogue as cards and arrows with a play-through; exported to Unreal as Data Assets and String Tables.</sub></td>
<td><img src="docs/screenshots/quality.webp" alt="Quality settings per production kind" /><br /><b>Quality control</b><br /><sub>Rules per production kind, a model scorecard and a capability map: what to retry, when to stop and which tool does best.</sub></td>
</tr>
</table>

### A new look

Version 0.52 brought a full-window sign-in screen with announcements and plans, a content-sized layout for wide and 21:9 screens, and step timelines in the queue. Accounts are optional for local work; keys and files stay on your computer.

<img src="docs/screenshots/signin.webp" alt="AssetForge sign-in screen with announcements and membership plans" width="100%" />

## What you can make

| Content | Made with | Lands in Unreal as |
|---|---|---|
| 3D props, buildings, modular kits | Meshy, ComfyUI (TRELLIS.2, Hunyuan3D…), Blender cleanup | Static meshes with LOD 50/25/10 %, materials, collisions |
| Characters and creatures | Meshy rigging, UE5 Manny/Quinn naming | Skeletal meshes, IK Rig and retargeter |
| Vehicles | Assembly rig in Blender (parts, sockets, damage) | Vehicle setup that drives in Unreal (live editor test pending) |
| Terrain and scatter | Height maps, layer masks, region rules | Landscape and placed foliage |
| Textures | Texture Lab, ComfyUI, OpenAI-compatible image APIs | PBR material instances |
| Sprites, pixel art, tilesets, icons | Pixel Studio (Claude or image model + pixelize), 2D nodes | Textures, flipbooks, sprite sheets |
| VFX | VFX Lab, flipbook nodes | Texture + flipbook material + Niagara system |
| Sound effects and engine audio | ElevenLabs, SFX Lab | Sound waves and an RPM-layered MetaSound |
| Music and ambience | Music Room, Beat Maker, Ambience, ACE-Step | Seamless loops and an adaptive MetaSound |
| Game UI | UI Studio | Textures, UI sounds and Slate styles |
| Animation | NVIDIA Kimodo, animation systems | Clips, Blend Spaces, Montages, Pose Search database |
| Game data, story, dialogue | Game Design, Story Room, Game Data | Data Assets, String Tables, gameplay templates |
| Release | Store art, trailer, sales pack, licence ledger | Game build, store screenshots, Sequencer trailer |

### Connectors

| Step | Service | Output |
|---|---|---|
| Prompt engine, art direction, vision QA | Claude, or any OpenAI-compatible / local LLM (Ollama, LM Studio, vLLM, OpenRouter), or Claude Code / Codex with no key | Service-specific prompts that respect your project's style bible |
| Text / image to 3D, retexture, rigging | Meshy | GLB/FBX meshes, PBR textures, UE5 Manny-compatible rigs |
| Text to motion | NVIDIA Kimodo (local, CUDA) | Looping, root-motion animation clips |
| Sound effects and dynamic engine audio | ElevenLabs | SFX plus RPM layers wired into a MetaSound |
| Images, textures, 3D, audio and motion | ComfyUI (any workflow: local models such as TRELLIS.2 or ACE-Step for free, or partner nodes such as Meshy, Tripo, Rodin and ElevenLabs with a Comfy account) | Textures, sprites, image-to-3D models, music, motion clips |
| Cleanup and LODs | Blender (headless) | Scaled, decimated and renamed FBX with LOD 50/25/10 % |
| Import | Unreal Engine 5 Python Remote Execution and MCP | Assets in the right folders, material instances, Blend Spaces, Montages, Pose Search databases |

Any step can be swapped: an OpenAI-compatible endpoint, a custom backend installed from a git repo, a Gradio app, any ComfyUI workflow or a plain HTTP API can take the place of a built-in service.

### More highlights

- **Producer agent (Ctrl+J):** an in-app assistant with 20+ tools that writes assets, runs pipelines, reviews previews and runs Python inside Unreal. Paid or irreversible actions always ask first.
- **MCP server and client:** a token-protected [Model Context Protocol](https://modelcontextprotocol.io) server at `http://127.0.0.1:9560/mcp` lets Claude Code, Claude Desktop or any MCP client drive your pipeline; external MCP servers (Blender, Unreal, filesystem…) plug in as tools.
- **Project Bible:** art direction, palette, materials, category rules and technical budgets, filled automatically from your GDD or world-guide PDFs.
- **Seamless animation:** loops cut from foot plant to foot plant (0.00° seam measured in Unreal), pose-matched transitions and measured speeds for Blend Spaces.
- **Unreal housekeeping:** one folder per asset, tidy up, find and search in Unreal, collections and AssetForge metadata.
- **Mobile target:** touch-sized UI, mobile sounds and Google Play / App Store store art.
- **Teams and the web:** open the same app in a browser and invite editors or viewers; it can also run as a server only. Cloud backup of projects is optional.
- **Command palette (Ctrl+K)**, a grouped collapsible menu, English and Turkish UI, and documentation in four languages.

## What's new

| Version | Highlights |
|---|---|
| **0.58** | **Try it free:** every page and studio is open without an account, with 10 free AI requests or productions, then a free account for unlimited use; the web version shows every studio too |
| **0.57** | **AssetForge in the browser:** a home page and the web version on GitHub Pages (nothing to install, any device, try it without an account); **Produce on desktop** sends jobs from the web to your computer, which downloads the project and saves the files there |
| **0.56** | **Use it without an account:** every feature works after **Continue without an account**; four optional first-run questions; an anonymous install count you can turn off; a gentle reminder that an account backs your projects up; an admin view of installs and answers |
| **0.55** | **Check Unreal:** see which of your assets are in place, moved, missing or left over in the open Unreal project, and jump to them; a Cozy / life sim genre profile; readable layouts down to the smallest window; Electron 45.6.1 and CI actions pinned to fixed commits |
| **0.54** | **Your game's design language:** upload 4–10 images of your game (or start from scratch) and everything new follows its style; genre profiles with the right budgets and base animation and sound sets; a question list per asset kind; **Guided** or **Auto** production |
| **0.53** | **Pixel Studio with AI:** sprites and animation drawn by Claude or an image model, pixelizing techniques (dithering, outline, cleanup), pixel density presets and a Canvas resize, frame durations and tags, Motion generator |
| **0.52** | Full-window sign-in screen with announcements and plans, content-sized layout on wide screens, step timeline for jobs, pre-release channel |
| **0.51** | Picture-in-picture production window with zoom transitions |
| **0.50** | Quality settings per production kind, set up quality with AI, model scorecard, concept images for 3D |
| **0.49** | Adaptive layout for every screen size, queue search / filter / sort, quick connect |
| **0.48** | Lighter app: lower idle CPU, faster first screen (674 → 484 ms), smaller install (421 → 319 MB) |
| **0.42 – 0.47** | Unreal folders, collections and search, mobile target and store art, game build, AI connects by itself |

Full history: [CHANGELOG.md](CHANGELOG.md)

## Where we are

Current version: **0.63.2 (alpha)**, about 89 % of the way to 1.0. The core pipeline and every content type (sound, music, VFX, UI, 2D, materials, characters, kits, terrain, region lighting and scatter) are tested in a live Unreal editor.

| ✅ Done | 🟡 In progress | ⏭️ Next |
|---|---|---|
| Pipeline editor, runner and QA retry loop | ComfyUI: ready-made workflows, independent steps at the same time | Vehicle rig tier 3 (suspension, brakes) |
| Meshy, ElevenLabs, Blender, UE5 import, MCP | Unreal vehicle setup tested in a live editor | Niagara templates for VFX sprites |
| Brief chat (guided or auto), production kits, design language learned from your images, Project Bible, spreadsheet import | Kimodo live generation verified end to end | Signed installer (beta) |
| Animation systems verified in UE 5.8 | Code signing (ready; waiting for a certificate) | 1.0: stable release, upgrade path from 0.x |
| All in-app studios (Pixel, Texture, VFX, Sound, Beat Maker, SFX, Ambience, Music, UI, Story, Dialogue) | | 1.x: native Unreal Editor plugin, more AI providers, Linux/macOS research |
| Auto-update, frozen project format and MCP API, docs site, end-to-end Unreal test | | |
| No-key language model, accounts, cloud backup, web server for teams | | |

Details: [ROADMAP.md](ROADMAP.md)

## Roadmap

| Milestone | When | Goal |
|---|---|---|
| 0.4 – 0.16 | Nov 2026 ✅ | First public alpha, ComfyUI, agent tasks, vehicle rig, game design, world, game data, release page |
| 0.17 – 0.23 | Nov – Dec 2026 ✅ | English UI, auto-update, frozen format and MCP API, documentation site, live Unreal tests, no-key LLM, accounts |
| 0.24 – 0.41 | Dec 2026 ✅ | Browser access and cloud backup, Story Room, Sound Studio, Beat Maker, SFX Lab, Texture Lab, Pixel Studio, Ambience, VFX Lab, Music Room, UI Studio |
| 0.42 – 0.58 | Dec 2026 ✅ | Unreal housekeeping, mobile target, lighter app, adaptive layout, quality control, new look, Pixel Studio with AI, design language from your game, Unreal check, use without an account, web version with production on your desktop, free trial |
| 0.8 | Mar 2027 | Content: vehicle rig tier 3, Niagara templates, more pipeline templates |
| 0.9 | Apr 2027 | Beta: signed installer |
| **1.0** | May 2027 | Stable release: frozen project format and MCP API, upgrade path from 0.x |

## Download and install

1. Download **`AssetForge-Setup-x.y.z.exe`** from the [latest release](https://github.com/HErkanuzun/AssetForge/releases/latest) (or the portable `.exe`).
2. Run the installer. The build is not code-signed yet, so Windows SmartScreen may warn you: click **More info → Run anyway**. The installer (Turkish or English, following Windows) lets you choose the folder, all users or just you, and a desktop shortcut.
3. Open **Settings** and add the services you plan to use. A signed-in Claude Code or Codex on the computer works with no key; API keys are stored encrypted with Windows DPAPI.
4. Pick a project folder and start in the **Workshop**.

> **Updates:** the installed app checks for new versions and installs them from Settings → About → Updates (verified before installing; settings and projects are kept). The portable version tells you when a new one is out. Pre-releases come from a separate `development` channel and never reach stable installs.

> The interface is in **English** or **Turkish** and follows Windows by default (Settings → General and project → Interface language). Translations are welcome.

### Requirements

| Component | Needed for | Notes |
|---|---|---|
| Windows 10/11 x64 | the app | |
| Unreal Engine 5.x | import and build | Enable *Python Editor Script Plugin* and *Project Settings → Python → Enable Remote Execution*. Tested on UE 5.8. |
| Blender 4.x / 5.x | cleanup, LODs, FBX | Detected automatically. Tested on Blender 5.2. |
| Claude Code or Codex on this computer (no key) **or** an Anthropic API key **or** an OpenAI-compatible endpoint | prompts, brief chat, QA, agent, Claude-drawn sprites | Claude Code / Codex use your subscription. Local models through Ollama or LM Studio work too. |
| Meshy API key | 3D models, textures, rigging, sprite pictures | |
| ElevenLabs API key | sound effects, engine audio | |
| Custom backends (optional) | anything with a Gradio demo or HTTP API | Install an AI project from its git repo with an install recipe; it gets its own Python environment and starts when a node needs it. |
| ComfyUI (optional) | images, 3D, audio, motion | Any API-format workflow, several servers (this PC, your network, a rented GPU) with automatic choice. A Comfy account key is needed only for partner nodes. |
| NVIDIA GPU + ~25 GB disk (optional) | Kimodo text-to-motion | One-click setup in the Animation page. Needs a Hugging Face token. |

The in-app studios (Pixel, Texture, VFX, Sound, Beat Maker, SFX, Ambience, Music, UI) work without any key.

## Build from source

```bash
git clone https://github.com/HErkanuzun/AssetForge.git
cd AssetForge
npm install
npm run dev        # development with hot reload
npm run check      # typecheck, lint, format check, tests, notices and audit (same as CI)
npm run dist       # build the Windows installer into dist/ and archive it in versions/
npm run docs:site  # build the documentation site into site/
```

### Architecture

- `src/main/engine`: pipeline runner (topological order, QA retries, job queue) and node executors
- `src/main/anim`: animation systems (root-path builder, production phases, UE build manifest)
- `src/main/agent`: Producer agent, MCP server and MCP client
- `src/shared`: project format, node definitions and the studios' generators (pixel, texture, VFX, music, UI)
- `resources/kimodo/forge_motion.py`: Kimodo constraints, loop extraction, measurement and sync markers
- `resources/python/ue_animsys.py`: builds Blend Spaces, Aim Offsets, Montages and Pose Search assets in Unreal

To add a new AI service, add a node definition in `src/shared/nodes.ts` and an executor in `src/main/engine/executors.ts`.

## FAQ

**Is AssetForge free?**
Yes. It is open source under the AGPL-3.0, free for everyone, including studios making commercial games. The assets you generate are yours to use under the terms of the AI services that made them. A commercial license is only needed to put AssetForge's code into closed-source products (see [License](#license)).

**Do I need API keys?**
No, not to start. The in-app studios need none, and a signed-in Claude Code or Codex on your computer runs the AI features with your subscription. Keys for Meshy, ElevenLabs or other services are added only for what you use.

**Can it make pixel art?**
Yes. Pixel Studio draws sprites and animations with Claude pixel by pixel in your palette, or pixelizes a picture from an image model, and exports sprite sheets, Aseprite JSON and GIFs.

**Can it generate Unreal Engine motion matching data?**
Yes. It generates a full locomotion clip set with NVIDIA Kimodo, then creates a Pose Search Schema and Database in UE5 and adds every clip automatically.

**Does it work without Claude?**
Yes. Any OpenAI-compatible or Anthropic-compatible endpoint works, including fully local LLMs.

**Can I control it from Claude Code or another AI agent?**
Yes. Connect any MCP client to `http://127.0.0.1:9560/mcp` with the token shown in Settings.

**Can my team use it together?**
Yes. Turn on the web server in Settings → "Web and sharing", set an owner password and send invite links. By default it is reachable only from your PC. You can open it to your local network, or use Tailscale or Cloudflare Tunnel for access from outside. On a local network the connection is plain HTTP, so use a tunnel on networks you don't trust.

**Which skeleton do animations use?**
Clips are generated on Kimodo's SOMA skeleton, renamed to UE5 Manny bones with root motion in Blender, and retargeted to your character in Unreal.

## Contributing

Bug reports, ideas, translations and pull requests are welcome, in English or Turkish. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report security problems privately as described in [SECURITY.md](SECURITY.md). Every pull request is reviewed by hand; nothing is merged automatically.

## License

AssetForge is **free and open-source software** under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only).

- ✅ Free for everyone: individuals, studios, schools and companies, including commercial game projects
- ✅ The assets you generate are not covered by the AGPL. What you may do with them depends on the AI services and models that produced them (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md))
- ✅ Modify it and share your changes, as long as you share their source code under the AGPL
- ⚠️ If you offer a modified version to others over a network, you must offer them its source code (AGPL section 13)

**Commercial license:** to use AssetForge's code in a closed-source product or service, or under terms other than the AGPL, see [COMMERCIAL.md](COMMERCIAL.md). Contributions are accepted under the [CLA](CLA.md), see [CONTRIBUTING.md](CONTRIBUTING.md).

Versions up to 0.4.2 were released under the PolyForm Noncommercial License 1.0.0. From 0.4.3 on, AssetForge is AGPL-3.0.

Copyright © 2026 Hasan Erkan Uzun. Unreal Engine, Meshy, ElevenLabs, ComfyUI, Blender, Claude and NVIDIA Kimodo are trademarks of their respective owners. AssetForge is not affiliated with them. Each service is subject to its own terms. Screenshots show a sample project made for this page.

<sub>Keywords: AI game asset generator, AI game production studio, Unreal Engine 5 asset pipeline, text to 3D for games, AI pixel art and sprite animation, AI animation generator, text to motion, motion matching, blend space generator, Pose Search, procedural textures and VFX, game music generator, game dev tools, MCP server for game development.</sub>
