# AssetForge Roadmap

AssetForge follows [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`.

- **0.x.y** = pre-release. Every `0.MINOR` is a milestone below; `PATCH` releases are bug fixes.
- **1.0.0** = first stable release. The project file format and the MCP tool API are frozen, and later breaking changes need a new MAJOR version.
- Tags look like `v0.4.0`. Pushing a tag builds the Windows installer on GitHub Actions and publishes it as a GitHub Release.

## Where we are: v0.64.0 (alpha), December 2026

About **90 %** of the way to 1.0. The core pipeline and every content type (sound, music, VFX, UI, 2D, materials, characters, kits, terrain, region lighting and scatter) are tested in a live Unreal editor, and so is the Unreal vehicle setup (re-run on 11 Dec 2026); live Kimodo motion is still untested live, and releases are unsigned.

| Area | Status |
|---|---|
| Node pipeline editor, runner, QA retry loop | ✅ Done |
| Meshy, ElevenLabs, Blender, UE5 import | ✅ Done |
| ComfyUI as the production backend (any workflow: images, 3D, audio, motion; partner nodes) | ✅ Workflow node, managed local install, several servers with automatic choice, a workflow library (API or normal saved workflows), a bundled workflow pack (FLUX.1 schnell, Hunyuan3D 2.1, TRELLIS.2, ACE-Step, Stable Audio) and independent steps running at the same time (0.9) |
| Custom backends from a git repo (install recipe, own Python environment) and a Gradio app node | ✅ Done, live-tested with a real Gradio app; AI-written recipes next |
| Agent task node (API, Claude Code, Codex CLI with MCP tools) | ✅ Done, live-tested with Claude Code and Codex |
| Vehicle assembly rig and Unreal vehicle setup | ✅ Rig live-tested in Blender; Unreal setup live-tested in UE 5.8 (the car sits on its wheels, drives forward on throttle and stays upright) |
| Game design page (loops, story, UI screens, GDD, Unreal Agent Skills) | ✅ Done |
| Story Room (chapters written with AI, cork board, story loops) | ✅ Done in 0.27 |
| Sound Studio (multitrack mixer, generate onto a track, WAV export with loudness target) | ✅ Done in 0.28 |
| Blender bridge and open-with (edit a model in Blender, it comes back on save; Krita, GIMP, Aseprite, Audacity, Inkscape) | ✅ Done in 0.29 |
| Beat Maker (step sequencer with built-in drums and synths, scale-locked melody, Claude suggestions, loops into the mix) | ✅ Done in 0.30 |
| SFX Lab (retro game sound effects from settings, one click per category, Claude descriptions, sound bank, variation sets) | ✅ Done in 0.31 |
| Texture Lab (seamless PBR textures from settings, 3D preview, color ramp, Claude descriptions, PNG maps for Unreal) | ✅ Done in 0.32 |
| Pixel Studio (pixel art sprites and animation, palettes, Claude palettes, import from images, sprite sheet, JSON and GIF export) | ✅ Done in 0.33 |
| Ambience (layered, seamless background loops: rain, wind, fire, ocean, birds, hum…, Claude scenes, WAV and mix) and better knobs | ✅ Done in 0.34 |
| Grouped, collapsible menu (icon-only mode, Ctrl+B), collapsible form sections with fill rings, growing text boxes, searchable node list | ✅ Done in 0.35 |
| Command palette (Ctrl+K): pages, tabs, Settings sections, assets and actions with forgiving search | ✅ Done in 0.36 |
| Docs for every version in four languages (English, Turkish, Spanish, Chinese), clean addresses, Help opens your version's docs | ✅ Done in 0.37 |
| VFX Lab (particle effects from settings, seamless loops, flipbook atlas, Claude descriptions, one click into Unreal as texture, flipbook material and Niagara system) | ✅ Done in 0.38 |
| Dialogue map (branching dialogue as cards and arrows: drag to link or add lines, side panel, tidy up, play-through) | ✅ Done in 0.39 |
| Music Room (intro, menu, exploration, battle, boss, tension, victory and defeat music composed in the app, orchestral sounds, seamless loops, Claude descriptions, adaptive layers sent to Unreal as one MetaSound) | ✅ Done in 0.40 |
| UI Studio (game UI theme: colors, 9-slice buttons and panels, motion and feel, a matching UI sound set, a live menu with keyboard focus and menu music; Unreal textures, UI sounds and Slate styles) | ✅ Done in 0.41 (live-tested in UE 5.8: UI textures, 9-slice brushes, UI sounds, Slate button and check box styles, Common UI button style) |
| Brief chat, production kits, project bible, spreadsheet import | ✅ Done |
| Producer agent, multi-LLM providers, MCP server and client | ✅ Done |
| No-key language model | ✅ Done in 0.22: a signed-in Claude Code or Codex on the computer runs the prompt engine, brief chat, quality checks, Project Bible, Producer and agent tasks with the user's subscription |
| Accounts and usage view | ✅ Done in 0.23: sign-up / sign-in with an email code, 14 days offline, My account, admin Users view; the server is a free Supabase project, connected since 0.23.1; the code box also takes the email link (0.23.2) |
| Animation systems (Blend Space, Montage, Aim Offset, State Machine, Motion Matching) | ✅ Built and verified in UE 5.8 |
| Kimodo text-to-motion | 🟡 Pipeline tested with sample data; live generation not verified yet |
| English UI | ✅ Done in 0.17: English and Turkish, follows Windows or Settings; AI replies follow the UI language |
| Automated tests and CI | ✅ Done |
| Auto-update | ✅ Done in 0.18: installed app downloads, verifies (SHA-512) and installs from GitHub Releases; portable reports new versions |
| Code signing | 🟡 Build signs when a certificate or Azure Trusted Signing is configured (0.18); releases are unsigned until a certificate is bought |
| Stable project format and MCP API | ✅ Frozen in 0.18 (format 1, backups and upgrade steps; MCP tool list checked by tests) |
| Documentation site | ✅ Done in 0.19: English guides, node and MCP reference generated from the code, search, published to GitHub Pages; Help button on every page |
| Live content check | ✅ Done in 0.21: an automated test imports every content type into a throwaway UE 5.8 project and checks the result in the editor; the UE 5.8 bugs it found are fixed |
| End-to-end Unreal test | ✅ Done in 0.20: one click builds a playable test level from the project's templates and props; an automated test runs asset → import → gameplay → UI → Play in Editor → packaged build in a throwaway UE 5.8 project |
| Lighter app: idle CPU, startup time, memory, install size | ✅ Done in 0.48: decorative motion runs on the GPU compositor and pauses while you are not looking, 3D and VFX previews draw only on change, dependencies bundled into the app code (installed size 421 → 319 MB, first screen 674 → 484 ms) |
| Adaptive layout (wide and 21:9 screens) and production queue search / filter / sort | ✅ Done in 0.49 |
| Quality settings per production kind (stop after failures in a row, AI setup), model scorecard and capability map | ✅ Done in 0.50 |
| Picture-in-picture production window with zoom transitions into the queue | ✅ Done in 0.51 |
| Full-window sign-in screen with announcements and plans from the website | ✅ Done in 0.52 |
| Content-sized layout on wide screens and a step timeline for jobs | ✅ Done in 0.52 |
| Pre-release channel from a `development` branch | ✅ Done in 0.52 |
| Pixel Studio: AI sprites and animation, pixelizing and drawing techniques, density, frame timing and tags | ✅ Done in 0.53 |
| Design language learned from your game's images, genre profiles, question playbooks, guided or automatic production | ✅ Done in 0.54 |
| Check Unreal: where each asset is in the open Unreal project (in place, moved, missing, leftovers) | ✅ Done in 0.55 |
| Use without an account, optional first-run questions, anonymous install count with an admin summary | ✅ Done in 0.56 |
| Web version on GitHub Pages with a home page; production sent from the web to the signed-in desktop | ✅ Done in 0.57 |
| Free trial without an account (every page open, 10 AI requests or productions), every studio shown in the web version | ✅ Done in 0.58 |
| Agent Task permission for external tools and the terminal; versioned, validated skills (asset brief check, pipeline choice) with a harness; a game-like website | ✅ Done in 0.59 |
| Map Table: heights, sea, rivers and lakes, biome paint, gated areas with level ranges, breaking points, reach per story stage and a map check; the story laid on the map (with AI or automatically) and played along its route; one click builds the Landscape, water, areas and points in Unreal through the new editor plugin | ✅ Done in 0.61 (live-tested in a UE 5.8 World Partition level) |
| Scene menu in UI Studio: a 3D set (hangar, campfire, throne hall, orbit or a Map Table map) behind the game's menus, a camera shot per screen with fly, dolly, orbit, whip-pan, fade and cut transitions and idle motion; in Unreal, a tagged cine camera per shot and menu widgets that blend the view between them | ✅ Done in 0.62 (live-tested in UE 5.8) |

## Direction

AssetForge is the producer: brief, project bible, prompts, quality checks, Blender cleanup and Unreal import. Generation runs on services and on ComfyUI, which gives access to local models (free on your own GPU) and to many paid partner models with one integration. Direct Meshy and ElevenLabs connections stay for users without a GPU or with their own keys.

## Milestones (estimated)

The dates are estimates for one main developer and can move.

| Version | Target | Goal |
|---|---|---|
| **0.4.0** | Nov 2026 | First public alpha: installer, docs in 4 languages, non-commercial license |
| **0.5.0** | Nov 2026 | ✅ Local ComfyUI managed by AssetForge, agent task node (Claude Code / Codex / API), vehicle assembly rig and Unreal vehicle setup, game design page |
| **0.5.x** | Dec 2026 | Independent pipeline steps run at the same time (for example 3D on one ComfyUI PC while sound runs on another), ready-made ComfyUI workflows (TRELLIS.2 image-to-3D, Hunyuan3D, ACE-Step music, Kimodo motion, Meshy / Tripo / Rodin / ElevenLabs partner nodes), live Unreal vehicle test, live Kimodo verified, first-run setup wizard |
| **0.6.0** | Jan 2027 | Internationalization: English UI (Turkish kept), language switch in Settings |
| **0.7.0** | Feb 2027 | Quality: unit tests for the pipeline and animation math, CI checks, crash and log reporting |
| **0.8.0** | Mar 2027 | Content: vehicle rig tier 3 (suspension, brakes), Niagara templates for VFX sprites, more pipeline templates |
| **0.9.0** | Apr 2027 | Beta: auto-update, signed installer, stable project file format, documentation site |
| **1.0.0** | May 2027 | Stable release: frozen project format and MCP API, upgrade path from 0.x projects |
| 1.x | after 1.0 | Native Unreal Editor plugin, more AI providers, Linux/macOS research |

Estimated time to 1.0: **about 6 months** from v0.4.0.

## How to release (maintainers)

```bash
npm run release:patch   # 0.4.0 -> 0.4.1  bug fixes
npm run release:minor   # 0.4.1 -> 0.5.0  new milestone
git push --follow-tags  # GitHub Actions builds the installer and publishes the release
```

Before tagging, add the changes to [CHANGELOG.md](CHANGELOG.md).
