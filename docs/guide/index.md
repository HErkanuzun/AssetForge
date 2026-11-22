# AssetForge documentation

AssetForge is a free, open-source Windows app that turns a short description into game-ready assets for
Unreal Engine 5: 3D models with LODs, collision and materials, PBR textures, sound effects and music, VFX,
UI art, animation systems, terrain, game data and gameplay Blueprints. It also helps you ship: license
ledger, Steam AI disclosure, store art, a trailer and a packaged game build.

You describe what you want; AssetForge writes the prompts from your Project Bible, calls the services you
connect (Claude or another LLM, Meshy, ElevenLabs, ComfyUI, NVIDIA Kimodo), checks the results, cleans them
up in Blender and imports them into the open Unreal Editor.

## Start here

1. [Install and set up](install.md): requirements, API keys, Blender, Unreal, updates.
2. [Make your first asset](workshop.md): the Workshop brief chat, the Library and the production queue.
3. [Pipelines and quality checks](pipelines.md): how production works and how to change it.

## Build a game

- [Animation](animation.md): text-to-motion clips and complete animation systems (Blend Spaces, Motion Matching).
- [World](world.md): factions and regions, terrain, scattering rocks and plants, sky and light.
- [Game design and game data](game.md): GDD, genre starter templates, items, enemies, quests, dialogue, gameplay Blueprints and UMG screens.
- [Release](release.md): license ledger, commercial mode, Steam AI disclosure, sales packs, store art, trailer and game build.

## Connect tools

- [Unreal Engine](unreal.md): what to enable, and what AssetForge creates in your project.
- [ComfyUI and other backends](comfyui.md): local models, several servers, workflow library, custom backends.
- [AI agents and MCP](agents.md): the Producer assistant, Claude Code / Desktop over MCP, LLM providers.
- [Working as a team](team.md): open the app in a browser and invite editors or viewers.

## Reference

- [Node reference](../reference/nodes.md): every pipeline node, its inputs, outputs and settings.
- [MCP tools](../reference/mcp.md): the tools AssetForge exposes to MCP clients.
- [Project file format and API stability](../FORMAT.md)
- [Troubleshooting](troubleshooting.md)
- [Releasing AssetForge](../RELEASING.md) (for maintainers)

The interface is available in English and Turkish (Settings → General and project → Interface language).
