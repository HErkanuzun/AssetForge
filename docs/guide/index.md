# AssetForge documentation

AssetForge is a free, open-source Windows app that turns a short description into game-ready assets for
Unreal Engine 5: 3D models with LODs, collision and materials, PBR textures, sound effects and music, VFX,
UI art, animation systems, terrain, game data and gameplay Blueprints. It also helps you ship: license
ledger, Steam AI disclosure, store art, a trailer and a packaged game build.

You describe what you want; AssetForge writes the prompts from your Project Bible, calls the services you
connect (Claude or another LLM, Meshy, ElevenLabs, ComfyUI, NVIDIA Kimodo), checks the results, cleans them
up in Blender and imports them into the open Unreal Editor.

## Finding your way

The menu on the left is grouped:

| Group | Pages |
|---|---|
| (top) | **Workshop**: the brief chat where most work starts |
| Production | **Queue** (running and finished jobs), **Pipelines** (how each asset type is made), **Library** (every asset in the project) |
| Studios | **Animation**, **Sound Studio** (mixer, Beat Maker, SFX Lab, Ambience), **Texture Lab**, **Pixel** |
| Design & Story | **Game Design**, **Story Room**, **World**, **Project Bible** |
| Game & Release | **Game Data**, **Release** |

Click a group's header to close or open it; a closed group shows how many pages it holds, and a dot when the
page you are on or a running job is inside it. The button at the bottom (or **Ctrl+B**) shrinks the menu to
icons; hover an icon to see its name. Settings and the open project sit at the bottom. The menu remembers
these choices.

### Command palette

Press **Ctrl+K**, or click the search box in the middle of the top bar, and type where you want to go: a page
("library"), a tab inside a page ("ambience", "beat maker", "store art"), a Settings section ("api keys",
"mcp") or the name of an asset (the Library opens filtered to it). It also runs a few actions: start a new
brief, toggle the Producer, collapse the menu, open help for the current page and open the project folder.
Accents and Turkish letters do not matter, words can be typed in any order, and abbreviations work: "sst"
finds Ses Stüdyosu. Use the arrow keys and Enter; the commands you used last are listed first.

Long forms such as the Project Bible and Game Design are split into cards. Click a card's title to close or
open it: a closed card shows a one-line preview, and the ring next to the title shows how many of its fields
are filled. Each card remembers whether you left it open.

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
