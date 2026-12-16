# Changelog

All notable changes to AssetForge are listed here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org). See [ROADMAP.md](ROADMAP.md) for planned versions.

## [Unreleased]

### Added
- Simplified Chinese interface language, available under Settings → General and project and detected automatically on supported Chinese system locales.

## [0.66.2] - 2026-12-14

### Changed
- **Map Table → Unreal: a map now goes into its own level.** AssetForge creates `L_<Map>` with light and sky, builds the map there and saves it; the level you were working in is not touched. If that level has unsaved changes, AssetForge stops and asks you to save it first.
- You can still build inside the level that is open in the editor. The Unreal tab shows its name and asks before it builds.

### Added
- **Remove from the level** takes a map out of the open level and leaves the rest as it was.

### Fixed
- **Crash after Ctrl+Z (Unreal through MCP):** undoing something AssetForge had built also emptied the new meshes, and opening one of them closed Unreal. AssetForge's work is no longer recorded as an undo step.

## [0.66.1] - 2026-12-14

### Fixed
- **Unreal 5.9 through MCP:** AssetForge said "Unreal is not open" while it was open, and sent nothing. Unreal 5.9 changed how its MCP server lists tools, takes Python code and returns the output; AssetForge now speaks both the 5.8 and the 5.9 form. This affected projects where Python Remote Execution is off, which is the default.
- **Map Table, large maps on Unreal 5.9:** maps of 2017 points and more could not be built in a World Partition level, because Unreal allows at most 16 components per side there. The Landscape now uses larger components. A 4033 map becomes 4065 points in such a level, at the same size in metres.
- **Map Table:** on Unreal 5.9, a map sent after another one in the same session could come out flat.
- **Map Table:** sending a map into a level that already holds another map is refused with an explanation, because both would be built in the same place.
- **VFX on Unreal 5.9:** the Niagara effect gets its material again.
- When Unreal answers but a command fails, the message says what went wrong instead of "not open".
- AssetForge reconnects by itself after the editor is closed and opened again.

## [0.66.0] - 2026-12-14

### Added
- **Generate a planet:** the Map Table can now make a whole world in a few seconds: up to 24 km wide, with its own climate, biomes, mountains, sea, rivers, lakes and cave entrances ([guide](docs/guide/map-designer.md#generate-a-planet)).
  - Eight types: living, ocean, desert, ice, crystal, volcanic, airless moon and heavy world. The same recipe and seed always give the same world.
  - Every biome has its own landform, such as canyons, stone pillars, tilted plates, dunes, volcanoes, craters, crystal valleys, snowy peaks and glacier fields.
  - Arrange the biomes on a climate table, and choose a sun that rises and sets or one that never moves, with a live preview.
  - The sea can be water, ice, lava, acid, liquid metal or a cloud sea.
  - The biomes become regions in World with their own colours. Landing site, landmarks, resources, the highest peak and the caves are placed as points.
  - Gravity, day length and danger are kept with the map and exported with it.

### Changed
- A region can have its own colour on the map.
- **Map Table, story:** in a project with several maps, a chapter, character or quest placed on another map no longer counts as missing; the list shows which map it is on.
- Cave entrances and lookouts may stand on steep ground without a warning.

### Fixed
- **Map Table, 3D view:** the land is grey instead of black for the moment before its colours are ready.

## [0.65.1] - 2026-12-13

### Fixed
- **Map Table, 3D view:** the land was black because its colours were never drawn while 3D was open. It now shows the painted map, lakes have a flat water surface, and the camera starts closer.

## [0.65.0] - 2026-12-11

### Added
- **Unreal Engine 5.9 support:** AssetForge works with Unreal 5.9 as well as 5.8 ([guide](docs/guide/unreal.md)).
  - The **Map Table** builds the Landscape with Unreal 5.9's own tools, so the AssetForge Editor Helper plugin is not needed there: the Unreal tab says so and does not offer to install it.
  - **UI in Unreal (UMG)**, the **scene-backed menu** and the **gameplay Blueprints** (pickup, door, breakable, damage zone, enemy) work on 5.9 and behave as on 5.8. Epic removed the UMG Toolset in 5.9 and replaced the text language for Blueprint graphs, so AssetForge now writes them with 5.9's new Blueprint tools.
  - On 5.9, enable **Editor Toolset** and **Blueprint Toolsets** in your project (Edit → Plugins).

## [0.64.0] - 2026-12-11

### Added
- **Rivers that find their own way:** the Map Table's river tool has a **Flow** mode. Click high ground where the river should rise: the water runs downhill on its own, the deep hollows on its way fill up into lakes, and the river ends at the sea, a lake, another river or the map edge. **Draw it myself** keeps drawing by hand, and you can now hold and drag to draw a river, a road or an area in one stroke ([guide](docs/guide/map-designer.md#water)).
- **Rivers and lakes from the land:** **Generate terrain** can make the rivers and lakes too, where the water gathers on the new land. **Ctrl+Z** undoes a generation together with its rivers, lakes and sea level.
- **Erosion** when generating terrain: rain carves branching valleys and sharpens the ridges, so the land looks weathered instead of noisy.
- **Three new terrain shapes:** a coast with the sea on one side, an archipelago, and a canyon cut into a terraced plateau. The island, coast and archipelago shapes set the sea level themselves.
- **4 ideas** shows four small previews of the chosen shape; click one to make the full map from it.

### Changed
- **Rivers look like rivers:** a river is a smooth curve through your points with natural bends (**Meander**, with the source and the mouth kept in place), narrow and shallow at its source and wider towards its mouth. It is drawn as a water ribbon with a slow flow along it, instead of a straight blue line, and the same curve is carved into the land and sent to Unreal. **Reverse the flow** swaps the source and the mouth.
- **A more natural map view:** smooth coastlines instead of pixel steps, water that goes from turquoise shallows to deep blue with a light surf line, sandy beaches, rock on steep slopes, greener ground along rivers and lakes, soft shading in the valleys, and every fifth contour line stronger. Snow appears only on maps that are high enough for it. The view also draws about three times faster.
- **Roads are smooth curves** with a dark edge; Unreal's ground layers follow the same curve.
- **Plains are flat:** the Plains shape used to come out as hills, because every shape was stretched to the full height range. It now uses the lower part of the range.

### Fixed
- A lake could spread down the bed of the river flowing out of it; lakes now stay in their hollow.
- On the Map Table, a short panel stretched its fields apart to fill the column, and wrapped switch labels were centred.

## [0.63.2] - 2026-12-11

### Changed
- **Every dropdown has the same look:** the remaining plain system dropdowns (VFX Lab, Music Room, Sound Studio, Pixel and others) now use the app's own style and arrow.
- **Texture Lab** shows the sphere and cube a little smaller and lower, so the view tabs no longer cover the top of the material.
- **Project Bible:** the **Fill from PDFs** button no longer says "(Claude)": it uses whichever AI engine you picked. AI result messages no longer show a cost of $0.000 when the engine has no per-call price (Claude Code, Codex).

### Fixed
- **Release → License ledger** skipped assets marked **Generated** that had no job record (marked by hand, or their job was deleted from the queue). The Steam AI disclosure draft could then say the game has no AI-generated content even when those assets were made with AI. They now count as generated with an unknown source, the ledger asks you to check them by hand, and the draft starts with a reminder to check them.

## [0.63.1] - 2026-12-10

### Changed
- **Pipelines open readable:** a long pipeline used to be shrunk until its nodes' text was unreadable. It now opens at a readable size starting from its first node; the minimap and **Fit everything** show the whole of it.
- **The Map Table centers the map** in its view, and keeps it centered when the window or the side panel changes size, until you pan or zoom.
- **The title screen of the scene menu shows your game's pitch** under its name, from Game Design, instead of the screen's own name.
- **3D previews show that a model is loading:** the Jobs page and the scene menu's centerpiece show a loading indicator for large models, and the set's own craft no longer appears for a moment before your model fades in.

### Fixed
- The sidebar did not fit windows under about 940 px tall: the open page could end up hidden under the bottom bar. The sidebar is now more compact in short windows, and scrolls to the open page.
- On the Map Table, the panel's **Regenerate** button was squashed into a thin line when the panel was short.
- Library cards showed the **Queued** and **Error** statuses in Turkish when the app was in English; the Map Table's **3D** button did the same.
- The installed app's window and tray had no icon.

## [0.63.0] - 2026-12-10

### Added
- **Your own model in the scene menu:** **Centerpiece** puts one of your produced 3D models into the menu's set: on the hangar's landing pad in place of the craft, next to the campfire, on the throne hall's dais or in front of the planet in orbit. It keeps its real size when it fits and is scaled when it is much smaller or larger. **Send to Unreal** places the same asset from its Unreal folder at the same spot and size ([guide](docs/guide/ui-studio.md#scene)).

### Fixed
- 3D previews of GLB models with embedded textures (the Jobs page, the scene menu) showed the model without its textures: the app's content security rules blocked the texture data. The textures now load.

## [0.62.0] - 2026-12-10

### Added
- **Scene menu: a 3D scene behind your game's menus:** UI Studio has a new **Scene menu** mode. Pick a set (a hangar or ship interior, a campfire at night, a throne hall, a planet in orbit, or a flight over one of your own Map Table maps), and every menu screen from Game Design gets a camera shot in it. Click the menu's buttons and the camera moves to the next screen: it flies along an arc, dollies, orbits, whip-pans with a blur, fades through black or cuts, and drifts, orbits or sways while the screen is open. The first shots are suggested from the screen names and keep the subject on the side away from the menu; change the side, the transition and its duration, the field of view and the background blur, or free the camera and save your own angle. **Tour** visits every screen in turn, and **Add sample menu screens** gives an empty project a linked title screen, main menu, settings, character and credits ([guide](docs/guide/ui-studio.md#scene-menu)).
- **The scene menu works in Unreal:** **Send to Unreal** places a tagged cine camera per shot in the open level (focal length from the field of view, aperture and focus distance from the background blur), moves them when you send again and removes the camera of a deleted screen. The rebuilt menu Widget Blueprints blend the view to the camera of the screen a button opens, with the transition's duration, and back to the player on **Play**; the game starts on the first menu's camera.

## [0.61.0] - 2026-12-10

### Added
- **Map Table: design the game map and send it to Unreal:** a new page under Design & Story. Generate a landscape (hills, mountains, island, basin, plains, valley) or import one: a 16-bit heightmap (PNG, R16, RAW) is used as is, and a drawn colour map is split into its colours so you can say which colour is water, lowland, hills, mountain or peak, and which region it is. Raise, lower, smooth, flatten and roughen the land with brushes (with undo), add the sea, rivers that carve their bed and lakes that fill their hollow, and paint the World regions as biomes. Draw gameplay areas with a level range, the story stage they open at and an optional invisible wall, and place the spawn, story beats, **breaking points** (reaching one opens the next stage), quests, towns, dungeons, bosses and more. Pick a stage and a player level to see where the player can and cannot go; the **Check** tab lists unreachable story points, stages nothing opens, points under water or on cliffs, level jumps and enemies that do not fit an area, and draws the story route with its length and running time ([guide](docs/guide/map-designer.md)).
- **The map is built in the open Unreal level in one click:** a Landscape with the 16-bit heights and paint layers (grass, forest floor, sand, snow, rock, mud, gravel, ash, spread by biome, slope and water) and a layer material, split into streaming proxies in World Partition levels; sea, lake and river surfaces; areas as tagged volumes that are invisible in the game (walled ones stop the player); points as tagged Target Points; roads and the story route as splines; and a world map texture for an in-game map screen. Sending again updates the same Landscape. Unreal's Python cannot create a Landscape, so AssetForge brings a small editor plugin, **AssetForge Editor Helper**, built for Unreal 5.8; the Unreal tab installs it into the open project. Without it the terrain is placed as a Nanite mesh.
- **Lay your story on the map and play it:** the Map Table's Story tab brings in the acts and characters from Game Design, the chapters from the Story Room and the quests, quest givers and speakers from Game Data, and lists which of them are on the map. **Place with AI** reads a summary of the map (water, cliffs, regions, areas) and your story and proposes the stages, a story point per chapter, a breaking point at the end of each act, NPC points where characters are first met and quest points; **Auto place** does it without AI. You see the proposal faded on the map before applying it, points land on walkable dry ground and nothing is added twice. **Play the story** walks the route from the spawn with the camera following a marker, shows a card for each chapter with the NPCs and quest there, and at a breaking point switches the stage so you see the newly opened areas. NPC points and chapter links reach Unreal as `AF.NPC` and `AF.POI.Chapter` tags ([guide](docs/guide/map-designer.md#lay-the-story-on-the-map)).
- **The website shows the quality range you can make, from pixel art to realistic:** the 3D studio now shows four real models that AssetForge made with Meshy (a treasure chest, an anvil, a barrel and a round shield), and a slider moves each one through five levels: a pixel art sprite, voxels, low poly, a mid model with 3,000 triangles and the realistic 30,000-triangle model with 1K PBR textures. A forge sweep turns one level into the next, and each level shows what it costs (sprite size, voxels, triangles, colours) and what kind of game it suits. All five levels are made from the one model in your browser.
- **The site's music has the same scale:** the Music room plays the same tune as 8-bit (pulse waves, a triangle bass, noise drums), simple notes (a music box, no drums), layered synth, or realistic (a string section, piano, horn, timpani and pizzicato bass in a hall). Everything is still synthesized in the browser, with no sound files.
- **Short or detailed descriptions and an explainer for each studio:** a switch on every studio shows a one-line summary or the detailed text, and remembers your choice. Under each studio, an explainer plays the way an asset is made, step by step, with captions, a progress bar and chapters you can click: the recipe, the generation, the checks and what arrives in Unreal. The 3D explainer uses the chest's real concept image and real numbers (concept 7.5, model 6.5, size 0.90 × 0.56 × 0.64 m, UV coverage 76%).
- **The web version opens on a welcome page:** coming from the website you now land on **Start** instead of straight in Game Design. It greets you, continues your project in one click, and shows in three coloured lanes what works in your browser right away (Game Design, Story Room, World, Game Data, Project Bible, Pipelines), what a free account opens (cloud backup, unlimited projects, producing on your desktop from the web, unlimited AI and production) and what runs in the desktop app (the Library, the studios, Release). Each card opens its page or its preview.
- **The web menu shows what needs an account:** the menu uses the same three colours. Pages that work in the browser are bright, what a free account opens has an amber lock, and desktop-only pages are dimmed with a monitor icon, with a short legend at the bottom. You can see what needs an account without trying each page.
- **Quick connect is now a catalogue of AI services, by category, with search:** Settings → Accounts and API lists language models, 3D models, images and textures, sound effects, music, voice and animation, with a line on what each service is best at and a **Start here** mark per area. A search box (it also finds *Müzik* when you type *muzik*) and category buttons narrow the list. Coloured cards show what connects and is used, what runs on this computer, what is built into AssetForge, and what is listed but not connected yet (Tripo, Hyper3D Rodin, 3D AI Studio, Krea, Scenario, Leonardo, Stable Audio, Lyria, Suno and Gemini CLI, with a link to their site; Suno has no public API) ([guide](docs/guide/install.md#api-keys)).
- **Connect OpenAI, Google Gemini, xAI Grok, DeepSeek, Mistral and Groq in one click:** like the other services, **Connect** opens the key page and picks the key up from the clipboard. The key is checked against the service's model list, the service is added under AI models with a suitable chat model chosen for you (for example the newest Gemini Flash or Grok), and tasks that had no working provider move to it. Tasks that already work keep their provider, and a model that cannot read images is not given the visual check.
- **Missing setup is shown before a job starts, not after it fails:** every pipeline knows what its nodes need (a language model, Meshy, ElevenLabs, an OpenAI image or voice service, ComfyUI, Blender, Kimodo, a Hugging Face key). Before anything is queued (from the Library, the asset table, a pipeline, a batch, or the Sound and Animation studios), AssetForge checks them, and if something is missing a window lists it with what it is for and a button that goes to where it is set up: **Connect** opens Quick connect with that service highlighted, **Install Kimodo** opens the Kimodo box. **Start anyway** still runs it. The open pipeline shows the same list in a strip above the canvas. Unreal is optional and does not block. The Producer, MCP clients and the web version get the same answer instead of a failed job ([guide](docs/guide/pipelines.md#before-a-run-what-it-needs)).
- **AI engine lists say which engines work here:** the Claude Code / Codex / API lists in the studios mark an engine that is not installed or not signed in, and a studio whose saved engine does not work opens with one that does.
- **Install Kimodo with one button:** the NVIDIA Kimodo box first checks the graphics card (NVIDIA with CUDA), the free disk space, the Hugging Face key and Blender, with a fix next to each: if the install drive has less than 30 GB free, one click moves the install folder to the drive with the most space. Then **Install Kimodo** installs Python and PyTorch, the Kimodo repository and its dependencies, checks the Hugging Face access and starts the service, showing the output as it goes. The big downloads do not wait for the Hugging Face key; the last step says exactly what to do if the key is missing or the Llama-3 license is not accepted yet, and **Continue setup** picks up where it stopped ([guide](docs/guide/animation.md#set-up-kimodo)).
- **The Library marks assets whose last generation failed:** a red **failed** badge replaces the status on the card, and hovering it shows the error, so you see what needs another try without opening the Production queue.
- **The Sound Studio shows its four tools from the start:** with no mix yet, the page offered only **New mix**, and the SFX Lab, Beat Maker and Ambience tabs appeared only after a mix existed. It now opens with four cards (Mix, SFX Lab, Beat Maker, Ambience); picking one sets up the blank mix its results go to.
- **The Pixel studio starts from your asset list:** with no sprite yet, sprites and tilesets in your asset list are offered under **New sprite**; one click opens the new sprite window with the asset's name and size (for example 32×32) filled in.
- **A smoother way from the website into the app:** the curtain that closes when you leave the site now continues in the app. The app starts behind the same orange stripes with the AssetForge mark and a progress bar, and they slide open once it is ready, so there is no white page and no bare spinner. The menu and the page then glide in. In browsers that support it, the two pages also blend into each other. Reduced motion is respected.

### Changed
- **AI buttons no longer say "Claude" when another engine does the work:** the studios' **Describe it to AI**, **Suggest with AI** and **Palette with AI** buttons, the pixel drawing method and the cost total in the Production queue now name the AI in general, since the engine can be Claude Code, Codex or an API model such as Gemini. Places that are only about Claude (its model, its key, the MCP connection) keep the name.
- **Weapon cards show the weapon:** an ungenerated weapon in the Library was always drawn as a rifle; a sword, dagger or spear, a shield and an axe now get their own drawing, picked from the asset's name.
- **No freezes in large projects:** the job list read and parsed every job file each time it was asked for, and the Animation Studio's *Systems* tab asks every few seconds. With 2,000 jobs that blocked the app for over a second each time. Jobs are now read again only when their file changes (about 25 ms for the same project). The sound list uses the same cache, and progress from several jobs running at once is drawn together instead of redrawing the page for each job.
- **The Animation Studio no longer runs PowerShell every 8 seconds:** checking Kimodo's setup opened a PowerShell script each time the page asked (every 8 seconds on *Single clips*, every minute on *Systems*). The setup state is now kept for a minute and re-read as soon as a setup step runs; the service's health is still checked live. Nothing is checked while the window is minimized.
- **A smaller, faster-loading app:** the interface code is now minified, which halves it (from 5.1 MB to 2.8 MB); function names are kept so error reports stay readable.

### Fixed
- **Kimodo's Windows setup no longer stops at the repository step:** Windows PowerShell treated git's normal *Cloning into…* message as an error and stopped the setup script, so the native install always failed after PyTorch had downloaded. The same could happen on an update (`git pull`) and on the optional MotionCorrection step. These tools now run without that, and success is read from their exit code.
- **Rigged characters come out at their real height, without a stray sphere:** when Blender imports a rigged glTF model it adds a 2 m sphere that only draws the bones. AssetForge counted it as part of the model, so a 1.78 m character from Meshy was shrunk to about 1.14 m, the sphere was exported in the character's FBX, and the UV check reported overlap that was not there. The sphere is now removed right after import in processing, icon renders, the Blender bridge and vehicle assembly. Running the pipeline again redoes only the Blender step: the Meshy model and rig come from the cache, so no credits are spent again.
- **A dropped connection no longer fails a paid Meshy job:** one network blip while AssetForge was waiting for a Meshy model ended the job with *fetch failed*, although the task kept running at Meshy and its credits were spent. Status checks and downloads now retry; a long outage is waited out for up to 10 minutes. Requests that start a new paid task are retried only when they never reached Meshy, so nothing is charged twice.
- **Extra models from a brief get their own size and materials:** a rifle, tool or prop in a character's kit had no size, so it kept the roughly 2 m box the 3D model comes in (a 0.9 m rifle came out 1.9 m long and failed the quality check), and it was given the character's materials (jumpsuit fabric, breathing mask). The director now gives each extra model its real size and its own materials; if it leaves the size out, the size written in the description ("about 0.9 m long") is used, and a model of another kind gets only the palette. The same applies to assets you already have: an empty size field falls back to the size in the description for models, characters, creatures, vehicles and weapons.
- **Library cards show their names again with many assets:** with more assets than fit on the screen, the cards were squeezed to fit and their name and kind line was cut off, so the Library showed only thumbnails. Rows now keep their full height and the list scrolls.
- **Untranslated English text:** in English, the Animation Studio's *Systems* tab showed "Karakterler", "Sistemler" and "0 sistem", and the web server settings showed "Uygula" and "Sahip". Counts now use the singular for one ("1 clip", "1 track", "1 frame") instead of "1 clips".
- **The asset editor no longer spreads its fields apart:** in the panel that opens beside the asset table, some fields stretched to fill the panel's height, leaving large gaps between Name and Kind or Color and Priority. With the Producer open, the table's title also no longer squeezes to one word per line: the buttons move below it. The "Name" label in the asset, design and world editors was not translated in English.
- **Settings fit a narrow column:** with the Producer open, *AI models* squeezed the Claude API key box to "API a", cut the CLI model box and pushed the task selectors past the card's edge; the rows now fold onto two lines. In *Quality*, the per-kind rules hid their column names at that width, so each rule showed three unlabeled "Pipeline" boxes; each box now carries its own label.
- **The second of two quickly finished jobs gets its Library picture:** the Library's pictures were kept for 4 seconds, so when two jobs finished close together the second asset kept its placeholder drawing until something else refreshed the page. Pictures are now rebuilt from the cached job list on every request.
- **The license ledger no longer vouches for assets it cannot trace:** a generated asset whose job had no step records (and whose pipeline could not tell either) was counted as "Commercial use OK" and "not made with AI", and the Steam draft could then say the game has no AI content. Such assets are now *Unknown* with a note to check them by hand, and the Steam draft starts with a reminder to check them before submitting. Jobs from current versions always record their tools; this guards older or hand-edited records.
- **Error messages and job logs in English:** some errors from Meshy, Gradio, ComfyUI, the Claude API, HTTP requests, PNG maps, key checks and the updater still appeared in Turkish in the English interface, and so did some job log lines (mesh checks, PBR maps, icons, UI elements, tilesets, adaptive music, modular kits, terrain and trailer rendering).
- **The "engine not found" release error names a real control:** it told you to press "Açık editörden al", a button that does not exist; it now says to open the project in the Unreal editor or fill in *Engine folder*.
- **Batch run window:** with many pipelines, the total cost and the start button were below the window's edge; the pipeline table now scrolls on its own and they stay in view. Missing setup (Meshy, ElevenLabs, Kimodo…) for the pipelines in the run shows as soon as the window opens, with its fix buttons, instead of only after pressing start. The cost line says "AI" instead of "Claude".
- **Asset pickers say when a list is cut:** the pipeline's *Run* picker showed at most 200 assets and the brief's library drawer 120, without saying so; both now say how many are hidden. A search with no match in the *Run* picker no longer says "No assets — import some first".
- **Setup steps in the Workshop are readable:** long steps such as "3D: Meshy key or local ComfyUI" were cut with "…"; they now wrap to a second line.
- **Load failures are reported:** when the Producer's conversations or a brief could not be loaded, the panel stayed empty without saying why; it now shows the error.
- **Icon buttons say what they do:** about twenty buttons that showed only an icon (send, remove an image or link, close, delete a row, clear the selection, octave up / down, play / pause, refresh) had no tooltip and no name for screen readers.
- **The page name stays readable in a narrow window:** at the minimum window width the page name at the top was cut to "Atöl…" or "Kütüphan…"; the project name and the search box now get narrower first.
- **Quick connect counts Claude when it is used through Claude Code or Codex:** the summary said "0 services connected" while the Claude card showed "✓ via Claude Code".
- **The whole menu is reachable at the default window size:** at 1500×920 the last menu items (Game Data and Release) were below the edge of the menu with no scroll bar or other sign of them. The menu is a little tighter on short windows so it all fits, and when it still does not fit, its bottom edge fades and an arrow scrolls down.
- **The chest on the website no longer flickers:** in the scene at the top of the home page, the chest's lid ends and the sides of its gold bands sat exactly on the faces under them, so as the scene turned the graphics card kept switching between the two and the edges shimmered. The crate, the sword, the shield, the crystal and the pickup truck had the same kind of overlap. The parts now end slightly inside or outside each other, and a test checks every 3D model on the site for overlapping faces.
- **Kimodo says what is missing instead of "start the service":** generating an animation without Kimodo installed queued a job that failed with "The Kimodo service is not running… Start service", pointing at a button that does not exist and a box that the default *Systems* tab does not show. The Animation Studio now checks first: both tabs show a strip with **Install Kimodo**, and nothing is queued until Kimodo is installed. The producer assistant gets the same answer. Once installed, a generation starts the stopped service itself and waits for it. An empty setup folder no longer counts as installed (checking the status used to create it), the panel warns when the install disk has less than 30 GB free, and the PyTorch download cache now stays on the install disk instead of C:.
- **Blender is now counted as a need of Kimodo animations and PBR textures:** both use Blender (the motion is converted to FBX, the texture maps are baked), so a missing Blender is reported before the run instead of failing at that step.
- **Image and voice nodes no longer go to a chat-only service:** when no provider is chosen on an OpenAI image, OpenAI voice or Pixel studio node, AssetForge picks the first OpenAI-compatible provider that is not chat-only, so a connected Gemini, Grok or OpenRouter is not sent an image request.
- **"Sign up free" on the website opens sign-up:** the button took you into the app's Game Design page, and if you had tried the app without an account you never saw a sign-up form. It now opens the sign-up form (over your guest project if you have one, so nothing is lost), and "Try free without an account" opens the app as a guest straight away without the sign-in screen.

## [0.60.0] - 2026-12-08

### Added
- **Right-click menus:** the common actions are now one right-click away instead of in wide panels ([guide](docs/guide/shortcuts.md#right-click-menus)). **An asset** (a Library card or a Table row): Edit, Generate (the suggested pipeline first, then every pipeline), Status, Priority, Select, Duplicate, Open output folder, Show the last job, Find in Unreal, Copy ID and Remove from list. With several assets selected, right-clicking one of them acts on the whole selection, and in the Library the **Delete** key removes the selected assets after asking. **A job** in Production: Open details, Run again, Cancel, Open the output folder, Go to the asset, Copy the error and Copy the job ID. **Pipelines:** a node offers Settings, Duplicate, Disconnect and Delete (all selected nodes at once); the empty canvas offers **Add a node here** by category at the clicked spot, Fit everything, and duplicating or deleting the pipeline; a connection can be deleted. Menus work from the keyboard too (Menu key or Shift+F10, arrows, Enter, Esc).
- **The project box at the bottom left is now a menu:** it shows how many assets are produced and how many jobs are running, and opens Assets, Project Bible, Game Design, the Production queue, the project folder, **Open another project…** and the project settings.

### Fixed
- **A model's preview no longer looks like glossy plastic:** the Blender preview the quality check looks at ignored the model's roughness map and drew every model at a fixed, shiny value, and its colour transform darkened the textures, so rough stone came out wet and plastic and lost points. The preview now uses the average of the roughness and metallic maps and shows the texture colours as they are.
- **An existing model (Existing Model node) keeps its textures in Unreal:** textures saved next to the model with its name (such as an earlier Meshy download's `T_<name>_BaseColor.png`, `_Normal`, `_Roughness`, `_Metallic`) are now picked up and go to the Unreal material; before, Unreal used the FBX's old Phong material and the roughness was lost.
- **No unused material copies in Unreal:** when a model comes with separate PBR textures, the FBX import no longer also creates the FBX's own material and textures next to the material instance AssetForge sets up.

## [0.59.1] - 2026-12-08

### Fixed
- **Concept → Image → 3D no longer fails at the 3D step with "TexturePrompt must be a maximum of 800 characters":** the concept image prompt may be up to 1500 characters, and its texture description was allowed the same length, but Meshy's image-to-3D accepts at most 800. The prompt writer now keeps the texture description within 800 characters, and every Meshy 3D and retexture request shortens a longer one on a word boundary and notes it in the job log, so the credits spent on the concept image are not wasted.

## [0.59.0] - 2026-12-08

### Added
- **Skills:** small, versioned AI steps for one narrow job, shipped with AssetForge and checked every time ([guide](docs/guide/agents.md#skills)). **Asset brief check** (`asset-intake`) reads an asset's description with the Project Bible and returns its kind, triangle budget, texture resolution, platform and style rules, what is missing with suggested values, risks, and whether it is ready for production. **Pipeline choice** (`pipeline-selection`) recommends the best of the project's pipelines with the reason and alternatives; the services it needs, and which are not connected, are worked out from the pipeline's steps. Both only read: no tools, no files, no terminal. Every result passes a schema and a validator before it is used (ids must exist, values in range), runs have time and cost limits, and every run, accepted or refused, is recorded in `jobs/skill-runs.jsonl`. The Producer and MCP clients use them through the new `list_skills` and `run_skill` tools.
- **Pre-check for the Agent Task:** **Pre-check (skill)** → **Asset brief check** checks the asset before the agent starts; if something that blocks production is missing, the paid agent does not run and you are told what is missing ([guide](docs/guide/agents.md#agent-precheck)).

### Security
- **The Agent Task asks for permission before it uses external tools or the terminal:** inside a pipeline it uses them without asking each time, so such a node now runs only after you allow it on this computer for this project. Starting it on the desktop asks once and shows the tools, the terminal setting and the task; for runs started by the Producer or from the web, allow it first on the node in Pipelines (**Allow** / **Remove permission**). The permission is tied to the task text, the tools and their settings, the terminal setting, the engine and the pre-check, and is kept on this computer, never in the project, so a project from someone else brings none ([guide](docs/guide/agents.md#agent-permission)).
- The Agent Task only uses result files inside its output folder with a known type and size; a link pointing out of the folder stops the step. Quality-check feedback reaches the agent cleaned and shortened. Each agent step's job record shows what was allowed, the pre-check result and the file check.

### Changed
- **A new website, like a game:** [herkanuzun.github.io/AssetForge](https://herkanuzun.github.io/AssetForge/) is now a tour in levels (Describe, Make, Check, Ship, Design, Web + desktop, Free, FAQ) over a 3D floating forge island drawn with WebGL, where every hammer blow sends a new asset into orbit. Music and effects are made in the browser and the music adapts as you move through the levels (off until you turn it on). Every studio has a live demo: a 3D showcase with a wireframe view, sound effect pads, a beat maker, adaptive music layers, an animated pixel knight with its sprite sheet, seamless textures with a lit preview and a normal map, particle effects with a live flipbook, a Blend Space mannequin and a switchable game UI theme. The Workshop conversation, quality checks and the Unreal folder play out as you scroll, and the Turkish text is much fuller. Nothing is loaded from outside: no fonts, trackers or cookies; the models, sounds and textures are generated from code.

## [0.58.0] - 2026-12-07

### Added
- **Try it free without an account:** every page and studio opens and you can edit and save as much as you like; AI requests and starting production are free 10 times (a Workshop or assistant message, an AI fill-in or generation in a studio, a production however many assets it has; a request that fails does not count). The top bar shows the tries left. When they run out, a window offers **Sign up free** to carry on without limits; nothing you made is lost. The count stays on this computer and is never sent ([guide](docs/guide/accounts.md#use-assetforge-without-an-account)).
- **The whole app in the web version:** the Workshop, Queue, Library and every studio are in the web menu too, marked with a screen icon; opening one shows what it does with a screenshot, and how to get it (sign up free, or the Windows download and **Produce on desktop**).
- The sign-in screen lists everything included in the free account, compares trying without an account with a free account, and opens on **Sign up free** the first time.

### Changed
- In the web version, trying without an account keeps one project in the browser; **Sign up free** for more (the project moves to the cloud).
- Clearer free wording everywhere: **Sign up free**, **Try it free without an account**; the free plan card lists every studio.

### Fixed
- The cube on the Workshop page had a black triangle on top; it now shows its edges.

## [0.57.1] - 2026-12-07

### Fixed
- A cloud project already on this computer is found again when the folder's real path differs from the path it was linked with (a redirected or linked Documents folder, a short 8.3 folder name): web jobs no longer fail with "project not found", and no second cloud copy is opened. 0.57.0 was never published because of this; 0.57.1 contains everything in it.

## [0.57.0] - 2026-12-07

### Added
- **AssetForge in the browser, on GitHub Pages:** [herkanuzun.github.io/AssetForge/app/](https://herkanuzun.github.io/AssetForge/app/) opens the web version with nothing to install, on any device. The site's new home page explains what AssetForge does, how the web and the desktop work together, and links to the web version, the Windows download and the docs (Turkish or English, picked from the browser).
- **Produce on desktop** from the web: on the Pipelines page, pick the assets and send them to AssetForge on your computer signed in with the same account. A computer that is on starts within seconds; one that is off picks the queue up when it opens. If the project isn't on that computer it is downloaded into Documents/AssetForge first, otherwise the latest web changes are taken; the files are saved there and only the status and a short summary go back. The web shows which computer will do it and lists the jobs with their status; a queued job can be cancelled ([guide](docs/guide/accounts.md#produce-on-your-desktop-from-the-web)).
- **Run production from the web on this computer** in Settings → My account on the desktop, with the account's computers and the latest web jobs.
- **Try the web version without an account:** projects stay in that browser and nothing is sent to the server; opening a free account moves them to the cloud and opens the one you had open.
- `server/remote.sql` for maintainers: `af_devices` and `af_remote_jobs` behind functions that only touch the caller's own computers and jobs; a job can only be taken by one of the sender's computers, at most 20 wait at a time, and old jobs and computers are cleared out.

### Fixed
- **Continue without an account** in the web version no longer fails with "only in the desktop app".

## [0.56.0] - 2026-12-07

### Added
- **Continue without an account** on the sign-in screen: the app opens with every feature (projects, production, the Library, Unreal, ComfyUI, MCP, the web server) and opens straight away from then on. **Settings → My account** explains what a free account adds (cloud backup, carrying on from another computer) and opens sign-up or sign-in on top of the app, so nothing you were doing is lost. After the first finished production a small card says once that the projects live only on this computer; closing it keeps it closed ([guide](docs/guide/accounts.md#use-assetforge-without-an-account)).
- **First-run questions:** four short, optional questions the first time the app opens: what you will use it for, team size, studio or team name and where you heard about AssetForge. **Skip** closes them. Answers are stored with a random id for this install, never with a name, email or account; if the server cannot be reached they are sent later.
- **Anonymous install count:** with or without an account, each install sends a random id, its version, Windows version, interface language and whether it is signed in, at start and once a day. **Count this install** in Settings → My account turns it off, which also deletes the install's record and answers from the server and gives it a new id ([privacy](docs/guide/accounts.md#privacy)).
- **Installs and first-run questions** for admins (Settings → My account): installs with and without an account, guests who later signed up, installs open this week, versions, and the answers with the studio names people entered.
- `server/guests.sql` for maintainers: the tables sit in a private schema the app cannot read; the app can only add its own install through three limited functions (at most 20 new installs a day from one network and 5000 in all; network addresses are kept only as a hash for a day), and only admins can read the summary.

## [0.55.0] - 2026-12-07

### Added
- **Check Unreal** (Library): lists where this project's assets are in the open Unreal project, and changes nothing there. Each asset is In place, Moved (some files outside its expected folder), Not in Unreal (generated but not found) or Not sent yet. Leftovers are files of assets no longer in the project. **Show** selects files in the Content Browser, and **Select the missing** selects those assets in the Library to send again. With Make searchable done, the whole `/Game` folder is searched by tag; otherwise only the AssetForge root, by file name. Library cards then carry a small UE badge.
- **Cozy / life sim genre profile** for farming, town and life-sim games: low to moderate budgets, 1K textures, tool actions (hoe, watering can, harvest, fishing) each with an animation, a small effect and a gentle sound, and no gore or harsh impacts unless you ask.

### Fixed
- The genre you type picks its profile more reliably. "Third person" now counts, and general words such as "adventure" or "fantasy" no longer outweigh a clear genre: "cozy farming adventure" picks Cozy, "third-person shooter" picks Shooter. Parts of other words no longer match: "cross-platform" is not a platformer, "hyper-realistic" is not mobile, "sports" is not strategy.
- Narrow windows (down to the 1100 px minimum):
  - In the Animation Studio, the open system card's text is readable again: its middle column was squeezed until the text was cut off.
  - Preset cards in the Texture and VFX Labs and the Music Room's roles stay inside their side panel.
  - The page name and project in the top bar no longer break onto two lines.
  - The MCP server switch is no longer squashed.
  - The Workshop's brief cards no longer overflow.

### Security
- Electron 45.6.1: Chromium 156.0.8078.129 and Node.js 24.23.0, with fixes from upstream Chromium, V8, ANGLE, Skia, Dawn and zstd.
- Every GitHub Actions step is pinned to a full commit SHA instead of a movable version tag, and the Python linter in CI has a fixed version. A test fails if a workflow uses an unpinned action.

## [0.54.0] - 2026-12-07

### Added
- **Your game's design language:** the new **Introduce your game** card in the Workshop. **I have a game** asks for the game's name, genre and a short description, then for its designs in five groups (characters, environment, items, interface, effects). It says how many images it needs (at least 4, ideally 10, up to 16 studied together) and shows how close you are. The vision model learns the design language from them: a style sentence for every generation prompt, notes on shapes, colours, materials, lighting, detail, proportions, interface, effects and sound, a **Never** list, a palette, and what the images did not show. You check **Here's what I understood**, edit any field or correct it in words and re-learn, then save it to the Project Bible (fill empty fields, refresh all, or design language only). **Start from scratch** builds the same design language from a few chosen looks and your words. From then on every pipeline prompt and quality review includes it, and the director keeps its options inside it ([guide](docs/guide/game-style.md)).
- **Genre profiles:** 2D / pixel, racing, mobile, horror, shooter, open world, top-down / strategy, third-person action and general 3D. Each sets the triangle ranges, texture size, the base animation, sound and effect sets the director offers and the ready-made pipelines used: in a 2D game, characters and props become 2D sprites and environments tilesets. The profile is guessed from the genre you type and can be changed.
- **Question playbooks for the director:** for each kind of asset the director follows a list of topics. A character covers its look, abilities, how it runs and moves, the animation set, effects and sounds, and each ability becomes an animation, an effect and a sound in the kit. Music covers where it plays, atmosphere, tempo, instruments and layers; it takes tempo and hit points from an animation dropped from the Library and offers 2 or 3 contrasting samples when you ask for examples. Sound effects, effects, vehicles, props, animation, textures, interface and sprites have their own lists.
- **Guided or Auto:** under the Workshop text box, in the wizard and at the top of every brief chat. **Guided** asks step by step with clickable options and skips what you already said. **Auto** is for when everything is written at once: the director fills the gaps from the design language and the genre profile, says what it decided and builds the kit without asking. In Auto, clicking a kind gives a template to fill in. **You decide the rest** under an open question switches to Auto and lets the director finish.

## [0.53.0] - 2026-12-07

### Added
- **Pixel Studio, sprites and animation with AI:** **Sprite from a description** draws a character, creature, item, prop, tile, icon or effect with your choice of view and pixel density (16×16 up to 128×128). **Claude draws** the grid pixel by pixel with your palette, follows pixel art rules (silhouette, one light source, clusters, clean lines, optional dark outline) and can animate: idle, walk, run, attack, jump, hurt, death, cast or a motion you describe, up to 12 frames, each type with its production guidance (walk contact/down/passing/up, attack anticipation/smear/impact/recovery). **Animate this frame** animates your own drawing and keeps its design and colors. **Image model + pixelize** makes a richer picture with an OpenAI-compatible provider or Meshy and brings it down to pixels; the techniques can be changed afterwards without making the picture again ([guide](docs/guide/pixel-studio.md#draw-with-ai)).
- **Pixel Studio, pixelizing techniques:** dominant color, average or nearest downsampling, ordered (Bayer) or Floyd–Steinberg dithering with a strength slider, background removal from the edges, stray pixel cleanup and an outline, for AI pictures and for **From image**.
- **Pixel Studio, drawing techniques:** dither and shading brushes, a pixel-perfect pencil (on by default), outer, thick and inner outlines, stray pixel cleanup and vertical flip from the **Techniques** menu (for one frame or all), a hue-shifted **Color ramp** from the selected color, and onion skin that also shows the next frame.
- **Pixel Studio, pixel count and density:** **Canvas** scales the drawing to a new pixel count (½, ¼, 2×, 3×, 4× or any size up to 256) or adds and crops edges with an anchor; new sprites accept any size from 4 to 256 with tall and wide presets and a note on what each density suits.
- **Pixel Studio, animation timing:** per-frame durations, named tags (idle, walk…) with forward, reverse or ping-pong direction that move with the frames, playback of a single tag, and **Motion**, which builds idle breathing, a squash-and-stretch jump, a hit flash or color cycling from the selected frame. Export writes the durations into the GIF and the durations and tags into the Aseprite JSON (`frameTags`), and offers scales up to 16×.

## [0.52.1] - 2026-12-06

### Fixed
- **Sign-in screen on shorter windows:** below about 960 px of height the four feature tiles step aside, so the announcement, the plans and the footer fit without a scroll bar.

## [0.52.0] - 2026-12-06

### Added
- **New sign-in screen:** instead of a small card floating over the window, sign-in and sign-up fill the window. The left half explains what AssetForge does (describe, generate, check, deliver), shows rotating announcements and the membership plans; the right half holds the form, with a short line on what stays on your computer and the privacy details folded away. Announcements and plans come from `news.json` on the documentation site, so they can be changed without an app update ([format](docs/guide/accounts.md#announcements-and-plans-on-the-sign-in-screen-maintainers)); without internet the last downloaded copy or a built-in set is shown.
- **Production timeline:** a job in the production queue now reads as a step-by-step timeline: each step has a status mark, its name, time and attempts, outputs and logs fold out under it, steps not reached are shown as skipped, and the duration, steps and costs sit in small tiles under the title. The status sits next to the job name and Cancel / Output folder are compact buttons.
- **Pre-release channel:** a separate `development` branch publishes pre-releases (`vX.Y.Z-dev.N`, marked Pre-release on GitHub) for trying out work before it reaches the stable version. Stable installs never update to a pre-release; a pre-release install receives the newer pre-releases of its own channel. Maintainers cut one with `npm run release:pre` ([Releasing](docs/RELEASING.md#branches-and-pre-releases)).

### Changed
- **Sized to content on wide screens:** on 21:9 and other wide monitors fields, text and buttons no longer stretch across the whole window. Descriptions keep a readable line length, settings fields are sized by purpose (paths ~640 px, lists ~460 px) and Game Design and the Project Bible read in a narrower document column.

## [0.51.1] - 2026-12-06

### Fixed
- **Failures in a row** now counts all parts of one Workshop brief together: kit items of the same kind that go to different pipelines (for example two 3D pipelines) share one counter, so the rest stops after the set limit instead of each pipeline counting separately. Animations that wait for their character join the same count.

## [0.51.0] - 2026-12-06

### Added
- **Production window (picture in picture):** when production starts, a small live window appears in the bottom-right corner of every page: how many jobs are done, the running job with its steps advancing one after another, and what is up next. Click it and it grows into the production queue with a smooth zoom transition (the job it showed is selected); the new minimize button in the queue shrinks it back into the corner and returns to the page you were on. It stays out of the producer panel's way, keeps notifications above it, shows a summary when everything is finished and closes by itself. Hiding it does not stop production.

## [0.50.0] - 2026-12-06

### Added
- **Settings → Quality:** one place for quality rules, per production kind (3D model, 2D image, texture, sound, music, animation, VFX). **Failures in a row** stops the rest of a batch of that kind when it keeps failing the quality check (default 3: if the first three of ten models fail, the other seven do not spend credits; a passing job resets the count). **Threshold**, **Retries** and **If not met** override the pipeline's Quality Check step. The reviewer's strictness, which criteria matter most or not at all (brief, palette, proportions, style, technical, cleanliness) and a free note apply to every quality check.
- **Set up quality with AI:** describe what you want ("be lenient with sounds, stop 3D after 2 failures") and Claude suggests the changes; you see the list before applying.
- **Model scorecard:** every quality check is recorded with the model that made the result. Each model shows its average score, pass rate, trend, results per requested style (photoreal, stylized, pixel art, low poly) and the issues it runs into most. A struggling model gets a suggestion (a model that did better on the same work, or one not tried yet). A **capability map** shows what each generator can make (2D, 3D, texture, audio, animation) and its known limits.
- Quality Check **If it still fails → Continue with the best try**: when the tries run out, the job finishes with the highest-scoring try and a warning instead of losing the work.

### Changed
- **No wasted retries:** the reviewer now says whether a better prompt can fix the issues. When it cannot (for example the hidden back of a single-image 3D model) or a measured technical check fails (triangle budget, UVs), the step is not retried.
- **Concept images for 3D** are drawn in the asset's own proportions (Aspect: *Automatic*, a 4 m × 3 m wall at 4:3 instead of square) on a background that contrasts with the object (dark for light objects), and every surface is asked to be solid. Light-colored panels no longer disappear with the background removal. Built-in 3D pipelines in existing projects that still had the old square default switch to *Automatic* once; if you pick 1:1 again afterwards, it stays.
- The quality error now says how many tries were made, the best score and the threshold.

## [0.49.0] - 2026-12-06

### Added
- **Production queue search, filter and sort:** search jobs by asset, pipeline or error text (accents and case do not matter), filter by status (Running, Queued, Failed, Done, Canceled) with counts, and sort by newest, oldest, status, name, longest or most expensive. The filter and sort are remembered. Failed jobs show their reason in the list.

### Changed
- **Adaptive layout for every screen size:** pages now share one width system that grows with the window and stays centered: full width with margins at 1280 px, about 1,380 px at 1920, about 1,840 px on a 21:9 2560×1080 display. Before, some pages stuck to the left (Settings, Game Data, World) and others sat in a narrow 980–1,180 px column, leaving half of a wide screen empty. Settings content is centered in its pane, and the production job list widens on large screens.

### Fixed
- **Quick connect:** the "✓ Claude Code (this computer)" badge on the Claude card overflowed into the Meshy card. The header now wraps, the badge stays inside its card (full name in its tooltip), and the cards are a little wider. Empty-state buttons wrap instead of spilling out of narrow boxes.

## [0.48.0] - 2026-12-06

### Changed
- **Lighter and faster, nothing removed:** the packaged app is ready about 30 % sooner (674 → 484 ms to the first screen) and uses less memory (233 → 199 MB private). The installed app is about 100 MB smaller (421 → 319 MB): the app's dependencies are bundled into its code (app.asar 60 MB in 8,488 files → 8 MB in 55 files), and only the Chromium language packs for the app's own languages (English, Turkish) ship.
- The full license texts of the bundled open-source packages ship as `THIRD_PARTY_LICENSES.txt` in the installation folder (they used to sit inside app.asar).

### Fixed
- **Idle CPU:** the Home page artwork kept about two CPU cores busy for as long as the window was visible. It now runs on the GPU compositor and pauses while you are not looking (window not focused, artwork scrolled away, or no mouse or keyboard input for a minute), then continues where it stopped. It looks the same.
- The "generating" pulse dot and the live dot on closing questions no longer repaint every frame (about 40 % of a core while a job ran).
- **3D previews** (model viewer, texture preview) draw only when something changes and request no frames when still; a model that is not moving was redrawn on every display refresh. The texture preview's automatic turn pauses while you are not looking; turning it yourself always works.
- The **VFX preview** repaints only when the flipbook frame changes (on a 180 Hz display: 69 % → 12 % of a core).
- Sound level meters no longer restyle the page while there is no sound.
- Word counts and triangle budgets are formatted in the app's language.

## [0.47.0] - 2026-12-06

### Added
- **AI connects by itself:** when no language model is connected, AssetForge finds a signed-in Claude Code (then Codex) on this computer a few seconds after it starts and picks it, with a message. Opening Settings scans again.
- **Pick automatically** (Settings → AI models → Task assignments) assigns all three tasks to the best connection: the Claude API key, otherwise Claude Code, otherwise Codex.
- The **Claude** row under AI models takes the API key directly (**Connect**), and offers **Use for tasks** when a key is saved but the tasks run elsewhere.
- Each task shows when its provider cannot run and which one runs instead; providers without a key are marked in the lists.

### Fixed
- **Right-click menu in text fields:** there was none, so keys could not be pasted with right-click → Paste. Text fields now have Cut / Copy / Paste / Select all, and selected text has Copy.
- **Provider key and Test:** typing a key on a provider row and pressing **Test** right away tested before the key was saved and showed a red "no key" error. Test now waits for the key; Enter saves it too.
- **Claude key "does nothing":** keys entered by hand are checked with the service before they are saved. A refused key is not stored and the message says why; without a network the key is saved with a warning. A text such as `ANTHROPIC_API_KEY=…` is accepted. After a Claude key is accepted, tasks on Claude Code / Codex or on a provider that cannot run move to the Claude API (your own working providers keep theirs).
- A task assigned to Claude without a key now runs on the next working provider (Claude Code, Codex, then keyed or local ones) instead of failing.
- OpenAI-compatible providers explain a refused key (401/403) and where to paste it again; the Quick connect Claude tile shows when Claude Code / Codex is in use.

## [0.46.1] - 2026-12-05

### Fixed
- **Mobile sounds:** the layered engine sound of a vehicle (Unreal Export of an assembly) now gets the mobile sound settings too; it was sent with its own manifest that left them out.

## [0.46.0] - 2026-12-05

### Added
- **Search in Unreal.** Project Bible → Technical → Search in Unreal → **Make searchable…** turns the AssetForge metadata on imported assets into Asset Registry tags in the open Unreal project, so the Content Browser's search box finds them with `AssetForge.Id=P01`, `AssetForge.Kind=sfx` or `AssetForge.Parent=P01` (a kit's members). It adds the six tags to Project Settings → Asset Manager → Metadata Tags For Asset Registry, writes them to `Config/DefaultGame.ini` without touching anything else there, and saves assets imported earlier again so their tags are read; it asks first. With one asset selected, the Library's **Search line** button copies the line to paste. Teach Unreal mentions the search when it is on.

### Tests
- `ueSearch.test.ts`: the searchable tags match the metadata the Unreal Export node writes; the script and its result; the Library's search line. The live layout test (`AF_UELAYOUT_LIVE=1`) checks in a temporary Unreal 5.8 project that an asset imported before has no tag, gets it after Make searchable, that `DefaultGame.ini` lists each tag once, that a second run changes nothing, and that an asset imported afterwards is tagged right away.

## [0.45.0] - 2026-12-05

### Added
- **Mobile sounds.** For a mobile project, sounds imported into Unreal get settings by purpose: music and ambience load when they play (Load on Demand) and are compressed harder, voice and ambience use the Medium sample rate (about 24 kHz), UI sounds stay in memory as ADPCM so clicks play without delay, and sound effects keep their sample rate. Applies to the Unreal Export node, the Music Room and UI Studio.
- **Music Room, UI Studio and VFX Lab** exports now follow the project like the Unreal Export node: the mobile texture limit and sound settings apply, and what they send joins the Unreal collections (`<Project>_Audio_Music`, `<Project>_UI`, `<Project>_VFX`).

### Changed
- One place builds the Unreal import script (`src/main/integrations/ueImport.ts`) for the Unreal Export node, the Music Room, UI Studio and VFX Lab.

### Tests
- `platform.test.ts`: mobile sound settings, the shared import manifest (mobile settings and collections) and a Music Room send. The live mobile test (`AF_MOBILE_LIVE=1`) imports music, a UI sound and a voice line into a temporary Unreal 5.8 project and reads the loading behavior, sample rate, codec and compression back.

## [0.44.0] - 2026-12-05

### Added
- **Unreal collections.** Every asset imported into Unreal is also added to a collection in the Content Browser's Collections panel, one per kind: AssetForge → project → `<Project>_Props`, `<Project>_Characters`, `<Project>_Audio_SFX`… All of a project's sounds, characters or effects are one click away, whatever their folders. Collections are local (the Unreal project's `Saved/Collections`) and add no files to `Content` or source control. **Update collections** (Project Bible → Technical → Unreal collections) adds the assets imported earlier, found by name; nothing is moved or removed. Can be turned off per project. Teach Unreal mentions them.

- **Touch-sized mobile UI.** For a mobile project, UMG screens are built with text, widgets and spacing twice as large and a touch area of at least 120 units for every button (about 44 pt / 48 dp). Unreal counts the short side of the screen as 1080 units, which is about 6.5 cm on a phone held sideways, so PC-sized text ended up around a millimetre tall.
- **Screen preview.** Game Design → UI shows the selected screen on a PC, phone or tablet frame with the notch, rounded corners and safe area, laid out as Unreal will build it, with the size of the smallest text and the buttons on that device and a warning when a PC-scale screen is too small for a phone.

### Fixed
- **Game build:** after a build was stopped (plugin check or Cancel), the last lines printed while Unreal's processes closed could still move the progress to the next stage (e.g. "Staging") before "Failed".

### Tests
- `ueCollections.test.ts`: the collection chain, the setting, the Unreal Export manifest and the update script. The live layout test (`AF_UELAYOUT_LIVE=1`) checks the collections, their parent links and Update collections in a temporary Unreal 5.8 project.
- The live mobile test (`AF_MOBILE_LIVE=1`) checks that every button sits in a SizeBox with the touch minimum and that HUD text is scaled.

## [0.43.1] - 2026-12-05

### Changed
- **Faster start.** Pages now load when you first open them instead of all at start-up: the code loaded at start goes from 4.4 MB to 0.9 MB in the desktop app and to 0.47 MB in the web version. A moment after start, the other pages load in the background, so switching pages does not wait.

### Docs
- `docs/RELEASING.md` has a **Before going live** checklist: tests (with the live test switches), installer signing, the account server (SQL, email templates and SMTP, the sign-up hook, leaked password protection, which database linter notes are expected) and publishing.

## [0.43.0] - 2026-12-05

### Added
- **Mobile target** (Project Bible → Technical → **Target platform: Mobile (Android / iOS)**). Choosing it offers a smaller default triangle budget (3000) and texture resolution (1K); it only lowers values and leaves category rules alone. On Unreal import, Nanite is turned off and LODs are built instead (the node's or category's LOD settings, or 50% / 25% / 12% if there are none), because the mobile renderer does not draw Nanite. This also applies when a category rule or the node asks for Nanite. Textures are limited to 1024 px in Unreal (the source files stay full size). UMG screens built from the Design page keep their content inside a **SafeZone** (notches, rounded corners), while menu backgrounds still cover the whole screen. The language model, the assistant (it can set the platform) and the notes AssetForge teaches the Unreal assistant are told the target platform too.
- **Google Play and App Store store art** (Release → Store art). Google Play: the 512 app icon, the 1024×500 feature graphic, and Android launcher icons in `android/res/mipmap-*` (48 to 192 px). App Store: Xcode's `AppIcon.appiconset` (one 1024 icon without transparency, with `Contents.json`). They are ticked by default for mobile projects, and `STORE_ASSETS.md` says where each file goes (Play Console, Android Studio, Xcode, Godot, Unreal).

### Fixed
- **Unreal 5.8: LODs were not used.** Unreal 5.8's importer can turn Nanite on for a new static mesh by itself, so a mesh whose category asked for LODs came in with Nanite on and its LODs were ignored. Nanite is now turned off whenever LODs are built.
- Store art now clears only the folders listed for the chosen stores; before, it used the store name sent with the request as a folder name.
- **Teach Unreal** (Design page) still told the Unreal assistant that assets are under `<root>/<category>/` in the organized layout (since 0.42.0). It now describes the layout the project uses.

### Tests
- `tests/platform.test.ts`: the budget suggestion, Nanite → LODs and the texture cap in the Unreal Export manifest (and nothing changes on PC), the UMG safe zone flag, the mobile store sizes, folders and upload notes.
- `tests/promo.test.ts` (with `FORGE_BLENDER`): the mobile stores are made with Blender at exact sizes; the App Store icon has no alpha channel and `Contents.json` is written; Steam images made before stay in place.
- `tests/mobile.live.test.ts` (`AF_MOBILE_LIVE=1`): in a temporary, empty Unreal 5.8 project with the Editor and UMG toolsets, a mobile model is imported (Nanite off, 4 LODs, every texture at most 1024 px) and mobile UMG screens are built (HUD groups and menu content inside the SafeZone, the menu background directly on the root).

## [0.42.0] - 2026-12-05

### Added
- **Unreal folders: one folder per asset.** New projects put every asset in its own folder in Unreal, grouped by kind and category (`/Game/AssetForge/Vehicles/Car/V01_RustyPickup/`). The asset's textures go into its `Textures` subfolder. Kit members (sounds, effects and animations linked to a main asset) go into the main asset's `Audio`, `VFX` or `Animations` subfolder, so a vehicle, character or weapon keeps everything in one place. Choose the layout under **Project Bible → Technical → Unreal folder layout**. Projects saved before this version stay in the **classic** layout (`<root>/<category>/`), so nothing already in Unreal moves.
- **Tidy up in Unreal…** (Project Bible, classic layout): moves the AssetForge assets already in Unreal into the new layout. It shows a preview first and moves nothing until you confirm. Unreal's own move is used, so maps and Blueprints that use the assets are relinked and saved; redirectors are fixed and emptied folders removed. Your own assets and AssetForge's shared `_Forge` folder are not touched.
- **Find in Unreal** (Library, one asset selected): selects the asset's files in the open editor's Content Browser, or says where they will go if it has not been imported yet.
- **AssetForge metadata** on every imported asset (`AssetForge.Id`, `Name`, `Kind`, `Category`, `Parent`, `Project`; in Unreal: Asset Actions → Show Metadata), so you can see which AssetForge asset a file came from.

### Changed
- Unreal folder names are made safe for Unreal: spaces, commas, `&` and non-ASCII letters are removed (`Crates & Boxes, v2` → `CratesBoxesV2`). In the classic layout, a category name changes only if Unreal would reject it.
- In the organized layout, a sound added from outside takes the asset's name (`hit.wav` → `S_P01_WoodenCrate_Hit`), so it can be found in Unreal. In the classic layout, names stay as before.
- World scatter and animation systems find meshes and characters in either layout.

### Tests
- `tests/ueLayout.live.test.ts` (`AF_UELAYOUT_LIVE=1`): in a temporary, empty Unreal 5.8 project, a model and a sound from its kit are imported in the organized layout, and the folders, metadata and Find in Unreal are checked. A model imported in the classic layout is previewed (nothing changes), moved, and checked: the mesh uses the moved material and the material uses the moved texture, no redirectors are left and the old folder is gone.

## [0.41.3] - 2026-12-04

Found by running the tests the v0.39.0 report could not run, on this computer (Unreal Engine 5.8, Blender 5.2, local web server, update feed, account emails).

### Fixed
- **UI Studio → Send to Unreal** (since 0.41.0): on Unreal 5.8 the button, check box and slider styles were not made, only reported as warnings. Unreal's Python does not list the style asset classes by name. The button and check box styles (`WS_UI_<Name>_Button` with hover and click sounds, `WS_UI_<Name>_CheckBox` with toggle sounds) are now made. Unreal has no style asset for sliders, so instead of a warning the result says which brushes to use in the Slider widget.
- **Account emails:** when the mail app blocks images, the logo no longer shows a cut-off "AssetFo" label. Paste the updated templates from `server/email/` into Supabase.

### Tests
- `tests/uiStudio.live.test.ts` (`AF_UISTUDIO_LIVE=1`): two starter themes are written with real PNG and WAV files and sent to a temporary, empty Unreal 5.8 project with Common UI on; the textures, 9-slice brushes, SC_UI sounds, button and check box styles with their sounds, the slider note and the Common UI button style are checked in the editor.
- `tests/security.test.ts`, `tests/web.test.ts`: the path rules are also checked with this computer's own paths, so they pass on Linux and macOS too.

## [0.41.2] - 2026-12-04

Fixes from the v0.39.0 pre-release test report.

### Fixed
- **3D previews on computers without WebGL** (Texture Lab, model viewer, animation preview): the page no longer goes blank. The preview says that 3D can't open on this computer, and the rest of the page keeps working.
- **A page that fails no longer blanks the whole window.** It shows what went wrong with **Retry**, **Copy details** and **Open log**; other pages keep working.
- The brief card could show a stray "0" when a brief had no images or links.
- **Settings paths in messages** pointed to sections that no longer exist (for example "Settings → Claude", "Settings → Blender"). Every message now names the real section ("Settings → Local tools → Blender"), and a message that names one has an **Open settings** button that goes there. A test checks every path in the code.
- **Documentation site:** `/en/`, `/tr/`, `/v/0.39/` and `/v/0.39/tr/` returned "not found"; they now open the guide. The Settings link reads **Documentation** (it opens the guide in your language when there is one).
- With the language on **Automatic**, AssetForge follows the Windows display language, in the main window and in messages from the background.
- **Workshop:** the floating vehicle card no longer covers the title.
- **Start without a language model:** instead of the same error three times, the button reads **Connect a language model first** and opens Settings → Accounts and API, with a line saying what to connect. A director error shows once, in the chat, with **Open settings** when it names a setting.
- **Animation Studio** has the same page header as the other studios, in every state.
- **Texture Lab and VFX Lab:** the view tabs over the preview have a dark backdrop, so they stay readable over light textures and backgrounds.
- **Engine selector** (Game Design, Game Data, Fill with AI): shorter names ("Claude Code (subscription)") that are no longer cut off.
- **Quick connect** cards are the same height, and the Llama-3 licence link sits under the Connect button.
- The first project's folder is named in the interface language ("My project" in English). An existing "Projem" folder is kept.

### Tests
- `tests/settingsPaths.test.ts`: every "Settings → …" path in the code starts with a real section, and messages map to the right section.
- `tests/llmReady.test.ts`: when a language model counts as connected (Claude key, a CLI on this computer, or an added provider with a key).
- `tests/docsSite.test.ts`: the language and version roots of the documentation site redirect to the guide.
- `tests/i18n.test.ts`: the system language order (FORGE_LANG, the Windows language from the main process, the browser).

## [0.41.1] - 2026-12-04

### Added
- **Closing while work runs:** closing AssetForge saves the last change first. If jobs, a build, a trailer or an AI, Unreal or ComfyUI task are still running, an AssetForge dialog asks first and lists what would stop: **Cancel**, **Close when done** (closes by itself after the last job, with a note that can cancel it) or **Close anyway**. Quitting from the notification area menu asks too.

### Fixed
- Closing the window within half a second of a change could lose that change. It is now saved before closing.
- A job or batch left running when AssetForge closed showed as running forever. It now shows as cancelled ("Stopped halfway because AssetForge was closed").

### Tests
- `tests/closeGuard.test.ts`: what the close dialog lists, which running tasks count, when **Close when done** is offered.
- `tests/staleJobs.test.ts`: jobs and batches left running by a close are settled on disk; jobs running in this session are left alone.

## [0.41.0] - 2026-12-04

### Added
- **UI Studio** (UI Studio in the left menu): how your game's interface looks, moves and sounds, as one theme tried in a live game menu.
  - Six starter themes (Fantasy gold, Sci-fi neon, Clean modern, Cozy pastel, Dark horror, Retro pixel), **Random**, **New sound variation** and **Describe it to Claude**.
  - Look: seven colors with a readability check, five shapes (Flat, Bevel, Glass, Outline, Pixel) with corner, border, bevel, glow and shadow, and a preview font. Button text picks the most readable color.
  - Motion and feel: easing (Smooth, Snappy, Bouncy, Linear), duration, grow and lift on hover, press and sink on press, a focus mark for keyboard and gamepad (glow, outline, arrow, underline) and a ripple.
  - A UI sound set made from one timbre (Glass, Wood, Digital, Soft, Metal, Retro 8-bit) with pitch, brightness, length, room and volume: hover, focus move, click, confirm, back, error, toggle on and off, slider, tab, panel open and close, each with its own switch, level and pitch.
  - The live menu uses the exported textures: New game, Continue (unavailable: shakes with the error sound), Settings (working music and effects sliders, subtitles switch, difficulty tabs) and a Quit dialog. Arrow keys, Enter and Esc move through it like a gamepad. Menu music comes from the Music Room.
  - A theme bank in the project file. **Write files** writes `ui/<Name>/`: 9-slice PNG textures at twice the size, one WAV per event and a JSON file with the colors, shape, motion and 9-slice edges for any engine.
  - **Send to Unreal** imports UI textures with 9-slice Slate brushes, the sounds in the SC_UI class, Slate Widget Styles for the button (hover and click sounds), check box (toggle sounds) and slider, and a Common UI button style when that plugin is on.

### Tests
- `tests/uiStudio.test.ts`: theme repair, readable starter themes, textures (size, clear corners and edges, 9-slice edges, distinct button states, hard pixel edges), UI sounds (levels, soft end, determinism, timbre, length and pitch) and writing, safe reading and the Unreal manifest.

## [0.40.0] - 2026-12-04

### Added
- **Music Room** (Music Room in the left menu): game music composed and played in the app, with no files, services or costs.
  - Eight roles to start from: Intro (builds to a big hit), Main menu, Exploration, Battle, Boss fight, Tension, Victory and Defeat (short stingers). Each starts a new cue with its own tempo, key, mode, arrangement and drums.
  - The app writes the chords, tune, ostinatos, bass line and drums, and plays them with synthesized strings, staccato strings, brass, choir, piano, harp, flute, bass, epic drums (taiko, toms, snare, timpani, cymbals) and cinematic effects (braams, risers, impacts, drones) in a concert hall. The same settings always give the same music.
  - Settings: key, mode (minor, harmonic minor, Dorian, Phrygian, major, Lydian, Mixolydian), chord progression written out in the key, chord speed, length (4–32 bars), tune instrument, loop or one-shot, BPM, intensity, tune density and hall, plus a ten-layer mixer with mute and solo. **Random**, **New tune** and **Describe it to Claude**.
  - The score shows chords, sections, energy, every note in its layer's color, the drums and the waveform; click to play from a spot, Space plays and stops, and changes take over at the same spot while it plays.
  - Loops run from the end back to the start without a seam (the hall's tail is carried over); one-shots end on the home chord. Every cue is set to −18 LUFS with peaks below −1 dBFS.
  - A music bank in the project file. **Layers from this theme** makes Exploration, Tension and Battle loops with the same key, tempo, chords and tune.
  - **Write WAV** writes `audio/music/<Name>/<Name>.wav` (44.1 kHz) with a small info file; **Send to Unreal** imports a looping SoundWave in the SC_Music class, and **Send to Unreal as a set** turns 2–4 matching loops into one MetaSound whose **State** input cross-fades between them.
- Music Room files show up in the Sound Studio under their own group.

### Tests
- `tests/musicRoom.test.ts`: settings and presets, chord names, composition (in key, bass on the chord root, cadence, energy, theme layers, determinism), sound (seamless loop, peak, loudness, stinger fade, solo, cached remix) and writing and sending to Unreal.

## [0.39.0] - 2026-12-03

### Added
- **Dialogue map** (Game Data → Dialogue → Map): branching dialogue as cards and arrows, the new default view (List keeps the rows).
  - Cards are colored by speaker and show the text, quest, event, voice and each choice; conversation starts and lines that can never be reached are marked.
  - Drag from a card's or a choice's dot onto another card to link them, or onto an empty spot to open a new line that follows it (same speaker and quest). Delete removes the selected arrow or card and clears arrows into a deleted line.
  - A side panel edits the selected line: id (arrows and quests follow the new id), speaker with suggestions, text, choices and their targets, quest and event; **+ Choice** turns a plain next into the first choice.
  - **Tidy up** lays conversations out left to right, one under another, without overlapping cards; moved cards keep their place in the project file (not exported).
  - **Play** / **Play from here** runs the conversation as the player sees it: speech bubbles, replies and the events as they fire.

### Fixed
- Renaming a dialogue line on the map no longer breaks the arrows and quests that pointed to it.
- When the AI updates a dialogue line, the line keeps its place on the map.

### Tests
- `tests/dialogueGraph.test.ts`: arrows and broken links, starts and unreachable loops, layout by depth without overlap, saved positions, connect / disconnect / delete / rename, new line on drop, play-through and positions kept on merge.

## [0.38.0] - 2026-12-03

### Added
- **VFX Lab** (Studios → VFX Lab): particle effects made in the app and written as flipbook atlases for Niagara. Twelve starters (sparks, explosion, flame, smoke puff, magic sparkle, heal aura, shockwave, hit impact, blood splash, poison bubbles, portal, dust motes), Random and New seed, and **Describe it to Claude** (Claude picks the emission, motion, colors and Niagara template; it can also change the open effect).
  - **One-shot** effects spawn at the start and fade out; **Loop** effects spawn all the time and run from the last frame into the first without a seam.
  - **Light (additive)** or **Matter (translucent)**, the Niagara emitter template, and a 4 × 4 to 8 × 8 frame grid.
  - **Color over life** with opacity per stop, and 23 knobs for emission (count, life, angle, spread, speed, source, height, length), motion (gravity, drag, turbulence, swirl) and look (sizes, softness, grain, stretch, glow, flash, shock ring).
  - Live preview with play, pause and frame stepping, an atlas view and dark, checker or scene backgrounds.
  - **Write flipbook PNG** writes `vfx/<Name>/T_<Name>_Flipbook.png` (64 to 512 px frames, at most 4096 px) and a grid file for other engines. Names become Unreal-safe (`Büyü pırıltısı` → `BuyuPiriltisi`).
  - **Send to Unreal** sets up the texture, a flipbook material instance and a Niagara system with its sprite material in the open editor.
  - An effect bank in the project file.
- Guide page [VFX Lab](docs/guide/vfx-lab.md), in English and Turkish.

### Tests
- `tests/vfxLab.test.ts`: every starter draws visible frames and keeps light inside its frame; one-shots fade out; loops are seamless; rendering is repeatable per seed; frames are laid out row by row; additive alpha and translucent coverage; atlas size limit; settings repair; random effects; writing the atlas and grid file; only atlases under `vfx/` can be sent to Unreal.

## [0.37.1] - 2026-12-03

### Changed
- **The whole guide is in Turkish** (Türkçe): the 15 remaining guide pages are translated: Pipelines, Animation, Sound Studio, Texture Lab, Pixel Studio, Blender and other tools, World, Game design and game data, Story Room, Release, Unreal Engine, ComfyUI, AI agents and MCP, Working as a team, Accounts and privacy. Button and menu names match the Turkish interface. The maintainer pages (node and MCP reference, file format, releasing) stay in English.

### Tests
- `tests/docsSite.test.ts` covers the new translations: each one carries its source mark and has the same sections and anchors as its English page, so links from the app and from other pages land in the right place.

## [0.37.0] - 2026-12-03

### Added
- **Docs for every version** ([about the docs](docs/guide/index.md#about-these-docs)): the help site now keeps the documentation of each version, from 0.19 on, at its own address (`…/v/0.30/en/guide/install/`). A list at the top of every page switches version; a page of an older version says so and links to the same page in the latest docs and to the release notes, which are now part of the site.
- **Docs in four languages**: English, Türkçe, Español and 简体中文, switched from the top of every page. The start page, Install and set up, Make your first asset, Keyboard shortcuts and Troubleshooting are translated; other pages are shown in English with a note and marked EN in the menu until they are translated. Search, menus and buttons of the site are in the chosen language.
- **Keyboard shortcuts** page ([guide](docs/guide/shortcuts.md)): every shortcut in one place: the command palette, the menu, the Workshop, Pipelines, the Sound Studio (Mix, Beat Maker, SFX Lab, Ambience, knobs), Pixel Studio and the Story Room.

### Changed
- **Help opens the docs for your version, in your language**: the Help button and the command palette open the page for the installed version in the interface language (Turkish or English), so what you read matches what you see.
- **Cleaner docs addresses**, without `.html`: `herkanuzun.github.io/AssetForge/en/guide/install/`. Old addresses, including those opened by earlier versions of the app, still work and lead to the same page in the browser's language. Each page has a "On this page" list that follows the scroll, and search ignores accents.

### Tests
- `tests/docsSite.test.ts`: clean addresses and relative links, fixed heading anchors (`{#id}`), Chinese line joining, every page in every language and in the versioned copy, the "not translated yet" note, per-language search, redirects from the old addresses, an older version with its banner and links (from a fixture), translations carrying a source mark and the same anchors as the English page, and every page and heading the app links to existing in every language.

## [0.36.0] - 2026-12-03

### Added
- **Command palette** ([guide](docs/guide/index.md#command-palette)): press **Ctrl+K** (or click the search box in the middle of the top bar) to jump anywhere by typing: every page, the tabs inside them (Sound Studio's Mix, Beat Maker, SFX Lab and Ambience; Game Design, Project Bible, Story Room, Release and Animation tabs), each Settings section, and the project's assets (opens the Library filtered to that asset). Also a few actions: start a new brief, toggle the Producer, collapse the menu, help for this page, open the project folder. Typing is forgiving: Turkish letters and accents do not matter, words can come in any order, and abbreviations work ("sst" finds Ses Stüdyosu); matched letters are highlighted. Arrow keys and Enter; the last commands you used come first.

### Changed
- World: empty faction and region lists show a short explanation and an "add the first…" button in the middle of the card.
- The highlight bar of the open page in the menu now always shows inside the item (it was cut off for most pages).

### Tests
- `tests/fuzzy.test.ts`: letter folding keeps the length; contiguous and abbreviation matches, words in any order, highlight positions, score order, keyword-only matches and the result limit. In the app (isolated folder): Ctrl+K opened the palette; typing "ortam" and Enter opened the Ambience tab, then SFX Lab while already on the Sound Studio, then Settings › MCP.

## [0.35.0] - 2026-12-03

### Changed
- **Menu** ([guide](docs/guide/index.md#finding-your-way)): the long list on the left is now grouped into Production, Studios, Design & Story and Game & Release. Each group opens and closes with its header; a closed group shows how many pages it holds and a dot when the open page or a running job is inside it. The menu can shrink to icons (the button at the bottom, or Ctrl+B) and remembers both choices. The project name and asset count sit at the bottom; the top bar shows the group before the page title.
- **Collapsible sections** on the long forms: the Project Bible (identity, art and sound direction, lore; technical rules, naming) and Game Design (core idea, mechanics, premise, acts, characters) are split into cards with an icon, a short description and a ring showing how many fields are filled. A closed card shows a one-line preview; each card remembers whether it was open. Related fields sit side by side, and empty lists show one clear "add the first…" button.
- **Text boxes grow with their content** instead of opening as large empty boxes, and can still be dragged taller.
- **Pipelines:** the node list has a search box, and its categories open and close (with colour dots and counts).

### Added
- `npm run install:local` ([releasing](docs/RELEASING.md)): updates the AssetForge installed on this computer to the newest build in `versions/` with a silent install that keeps the folder, shortcuts and user data; it does nothing while the installed app is open.

## [0.34.0] - 2026-12-03

### Added
- **🌧️ Ambience** ([guide](docs/guide/sound.md#ambience)), a new tab in the Sound Studio: background sound beds built from layers in the app (rain, wind, fire, ocean, stream, birds, crickets, cave drips, hum or machinery, thunder), written as seamless loops.
  - Eight ready scenes; up to 8 layers with level, pan, density, tone and width; mute, solo and new variation per layer.
  - Changes are heard while it plays with a short crossfade; a flowing picture shows each layer's loudness across the loop with a playhead.
  - **Describe it to Claude:** a place, time and weather become a set of layers.
  - Scene bank in the project file; **Write WAV loop** (44.1 kHz stereo, `audio/ambience`) and **Add to the mix**; the sound list gains an "Ambience" group.

### Changed
- **Knobs** across the Sound Studio (mixer, Beat Maker, SFX Lab, Ambience): an open hand on hover; while dragging the pointer is hidden and movement no longer stops at the screen edge, and the value appears in a bubble above the knob. Thicker ring, shaded cap, glow while dragging. The Ambience knobs are larger.

### Security
- The app still refuses every browser permission except writing to the clipboard; it now also allows pointer lock, only for its own pages, so knobs can hide the pointer while dragging.

### Tests
- `tests/ambience.test.ts`: broken scenes and layers are repaired; every layer kind makes finite, audible stereo sound within range and the same seed gives the same sound; the loop has no seam; mute and solo; the layer cache skips re-synthesis for level and pan changes and stays bounded; loudness envelopes; every ready scene is valid and audible; loops are written as stereo WAV into `audio/ambience` and listed in the Ambience group. `tests/ambience.live.test.ts` (with `AF_AMB_ENGINE`) asks a real engine for a scene; it passed with Claude Code. In the app (isolated folder): scenes played, layers were added, soloed, muted and turned with real mouse drags (the pointer was locked while dragging and the bubble showed the value); a scene was saved to the bank and added to the mix (`audio/ambience/Kamp ateşi.wav`); Claude built a five-layer mountain hut scene.

## [0.33.0] - 2026-12-03

### Added
- **👾 Pixel Studio** ([guide](docs/guide/pixel-studio.md)), a new page in the left menu: a palette-based pixel art editor for sprites and small animations, saved by itself under `pixel/` in the project folder.
  - Pencil, eraser, fill, line, rectangle (filled with Shift), picker and move, with keyboard shortcuts; mirror drawing, onion skin, flip, and undo / redo for strokes, frames and palette changes.
  - Palettes: PICO-8, Sweetie 16, Endesga 32, Game Boy, black and white; edit, add and remove colors; switching palettes moves pixels to the nearest color.
  - **Palette with Claude:** a scene or mood becomes a palette with outline, highlight and shading ramps.
  - Frames: add, duplicate, reorder, delete; animated preview with adjustable FPS.
  - **From image:** fit a generated image or a file to the sprite and reduce it to the palette, or build a palette from the image.
  - **Write sprite sheet:** sheet PNG (row or grid, 1× to 8×), Aseprite-style JSON, optional looping GIF and separate frame PNGs into `sprites/<name>/`; show in folder and open with Aseprite and others.

### Tests
- `tests/pixel.test.ts`: frame encoding is lossless and broken data is repaired; documents are repaired (sizes, ids, colors, frame and FPS limits); lines, rectangles, fill, mirror, move and flip draw the expected pixels; palette colors are found again exactly and half-transparent pixels become clear; a palette from an image finds the real colors without near-duplicates; switching and removing colors move pixels as expected; sprite sheet layout, pixel placement and the Aseprite JSON; the GIF encoder round-trips through a decoder for small and large palettes, frames large enough to reset the dictionary, scaling and looping; documents are saved, listed and moved to `.trash`; exports go to `sprites/<name>/` and unknown parts, wrong formats and names that try to leave the folder are refused; only absolute image paths are read. `tests/pixel.live.test.ts` (with `AF_PIXEL_ENGINE`) asks a real engine for a palette; it passed with Claude Code. In the app (isolated folder): a character was drawn with real mouse drags (mirror, rectangle, fill, pencil, line), animated over three frames and exported (sheet, JSON, GIF that Windows reads as three frames, separate frames); a generated image was imported into a 24×24 sprite with its own palette; a Claude palette was applied and undone.

## [0.32.0] - 2026-12-03

### Added
- **🧱 Texture Lab** ([guide](docs/guide/texture-lab.md)), a new page in the left menu: seamless PBR textures made in the app from settings, no files or services needed.
  - Eight patterns (clouds / soil, rock, cells / cobble, bricks, tiles, wood, marble, weave) built from noise that repeats exactly at the tile edge, so every texture tiles without a seam.
  - Twelve starters (stone wall, red brick, cobblestone, soil and grass, cliff rock, sand, wood planks, white marble, ceramic tiles, rusty metal, linen, lava), random, and new seed.
  - A color ramp editor over height (drag, add, recolor and remove stops) and knobs for pattern, layout and surface (grime, bump, roughness low and high, metal).
  - Live 3D preview on a sphere, cube or floor with reflections and displacement, a tiling view and a maps view; the preview is computed off the main thread.
  - **Describe it to Claude:** a description becomes pattern, colors and surface settings, or a change to the open texture.
  - **Write PNG maps** at 512, 1024 or 2048: BaseColor, Normal (DirectX for Unreal or OpenGL), ORM (occlusion, roughness, metal) and Height into `textures/<name>/`; show in folder and open with Krita, GIMP and others.
  - A texture bank kept in the project file.

### Fixed
- Saving settings on Windows no longer fails when a virus scanner or the search indexer briefly holds the settings file: the app copies the new file over instead of renaming it.

### Tests
- `tests/texture.test.ts`: every pattern and starter repeats exactly across the tile edge in both directions; odd brick rows are rounded to even so offset rows stay seamless; heights stay in 0-1 with no NaN; the color ramp gives its stop colors at the ends and repairs broken ramps; a flat surface's normal points up and DirectX and OpenGL differ only in green; ORM channels hold occlusion, roughness between the low and high settings, and metal; broken settings are repaired; the same seed gives the same random texture; the four PNGs go to `textures/<name>/`, writing again replaces them, and non-PNG data, unknown or repeated maps and names that try to leave the folder are refused. `tests/texture.live.test.ts` (with `AF_TEX_ENGINE`) asks a real engine for a brick wall and then for smaller, more worn bricks; it passed with Claude Code. In the app (isolated folder): every view was checked, two textures saved to the bank, four 1024 px maps written in 1.3 s, and a Claude description ("an old castle wall with moss") applied from the dialog.

## [0.31.0] - 2026-12-03

### Added
- **✨ SFX Lab** in the Sound Studio ([guide](docs/guide/sound.md#sfx-lab)): retro and arcade game sound effects made in the app from settings, no files or services needed.
  - One click per category (coin, laser, explosion, power-up, hit, jump, blip, magic, UI click), plus random and mutate.
  - 24 knobs in five groups: envelope, pitch (slide, curve, floor, vibrato, pitch jump, repeat), wave (five waveforms, square width), filter (low-pass with sweep and resonance, high-pass) and effects (flanger, bit depth, downsampling, level). Pitch and filter knobs turn on a log scale.
  - **Describe it to Claude:** a description becomes settings that play right away, or a change to the open sound.
  - A sound bank kept in the project file; **Write WAV**, **4 variations** (slightly different takes) and **Add to the mix**. Effects get their own group in the sound list.

### Tests
- `tests/sfx.test.ts`: every category with 40 seeds gives a sound that is audible, never above full scale and never broken (no NaN); the same seed gives the same sound; categories keep their character (clicks short, explosions long and noisy, lasers falling, power-ups rising); a falling sound stops at its floor; broken settings are repaired; mutate keeps the wave and level and stays in range; the sound bank is kept in the project; effect WAVs go to `audio/sfx` and get their own group. `tests/sfx.live.test.ts` (with `AF_SFX_ENGINE`) asks a real engine for a sound and then for a shorter, brighter version of it; it passed with Claude Code. In the app (isolated folder): three sounds saved to the bank, four variations written, one added to the Effects track, and a Claude description played from the dialog.

## [0.30.0] - 2026-12-03

### Added
- **🥁 Beat Maker** in the Sound Studio ([guide](docs/guide/sound.md#beat-maker)): a step sequencer with drums and synths made in the app, no samples or services needed.
  - Drum rows (kick, snare, clap, hi-hat, open hat, tom, rim, shaker) with accents, velocity, paint-by-dragging, mute, level, tune and decay.
  - Bass and melody lanes on a grid locked to a key and scale (seven scales), with five sounds (bass, pluck, keys, pad, lead), octave, brightness and pan; draw, stretch, move and remove notes; chords.
  - Tempo, 16 or 32 steps, swing; any number of loops per project.
  - **Suggest with Claude:** describe a style and get drums, bass and melody that play right away; add it as a new loop, replace the current one, or have Claude change your loop.
  - **Add to the mix** renders a seamless WAV loop (1-8 repeats) into `audio/loops` and places it on a track; loops get their own group in the sound list.

### Tests
- `tests/loops.test.ts`: scale degrees to notes, 16th-note timing and swing, repairing broken patterns, switching between 16 and 32 steps, changing the scale, reading the AI's hit strings, key names and scale names, loops kept in the project, loop WAVs written to `audio/loops` and listed in their own group. `tests/loops.live.test.ts` (with `AF_LOOPS_ENGINE`) asks a real engine for a loop and then for a 32-step variation; it passed with Claude Code. In the app (isolated folder): a melody was drawn and played with the moving step highlight, the loop was added to the mix as an 8 s WAV, and a Claude suggestion played from the dialog.

## [0.29.0] - 2026-12-03

### Added
- **🧩 Blender and other tools.** An **Edit / open** menu on models, images and sounds lists the applications found on this computer ([guide](docs/guide/external-tools.md)):
  - **Edit in Blender** opens the model in your own Blender in a working `.blend` inside the project. Every **Ctrl+S** exports it back (GLB, plus an Unreal-ready FBX when the original was FBX); AssetForge renders fresh previews and numbers in the background and puts the edited model in place of the original in its job. **Revert to original** brings the generated one back; the `.blend` stays so you can continue later.
  - Images open in Krita, GIMP or Aseprite, sounds in Audacity (also from the Sound Studio list), SVGs in Inkscape; saving over the file refreshes its preview in AssetForge. Default application and Show in folder are always there.

### Fixed
- An update to a finished job (for example an edited model) no longer shows the "ready" notice again.

### Tests
- `tests/external.test.ts`: finding installed applications (newest GIMP, Steam's Aseprite; paths never reach the interface), the Blender working folder and launch arguments (import first, then reopen the `.blend`), writing an edited model into its job (original kept once, every node pointing at the file updated, stale renders dropped) and reverting it, and refusing files outside the project, unknown tools and the wrong file type. With `AF_BLENDER` set, the bridge script runs in a real Blender: import, save, GLB + FBX export, and the second open continuing from the `.blend`. In the app (isolated folder): the menu opened Blender with the model, a save with a bevel came back as 188 triangles with new renders and the "Edited in Blender" badge, and Revert restored the 12-triangle original.

## [0.28.0] - 2026-12-03

### Added
- **🎚️ Sound Studio.** A multitrack mixer for the project's sounds ([guide](docs/guide/sound.md)):
  - A sound list with everything the project generated (effects, music and its states, engine layers, voice), files you add from your computer (copied into the project) and your exported mixes. Listen with one click; drag a sound onto a track.
  - Tracks with fader, pan, mute, solo, a three-band EQ and a reverb send; up to 16.
  - Clips you can move (also between tracks), trim from either edge, fade in and out, split, duplicate, with a per-clip gain; a beat grid with tempo, zoom, a playhead that follows playback, keyboard shortcuts.
  - **Generate sound** makes a new effect, music or ambience straight onto a track: it adds the sound to the Asset List, runs its pipeline and drops the result at the playhead.
  - Master level, room size, a limiter and a stereo meter. **Export** renders a 48 kHz WAV into `audio/mixes`, optionally at a loudness target (-14, -16, -18 or -23 LUFS).

### Tests
- `tests/mix.test.ts`: broken mix data is repaired (limits, trims never pass the source, clips on missing tracks dropped), new clips take the first free spot, grid snapping, splitting, fade envelope, mute and solo, project-relative paths, safe file names; the sound list (generated, imported, mixes; nothing from outside the project), importing (only sound files, numbered names) and saving mixes (WAV only, always inside `audio/mixes`). Playback, the meter and export were checked in the app in an isolated folder: a 4-track mix played with moving playhead and levels, and exported to a 26 s WAV at -18 LUFS.

## [0.27.0] - 2026-12-03

### Changed
- **New account emails.** The sign-up and password reset emails have a new dark design with the AssetForge logo, and a new **Password changed** email warns the owner if someone else changed their password. They live in `server/email/`; the account guide says where each goes in Supabase.

### Added
- **📖 Story Room.** A new page for writing your game's story ([guide](docs/guide/story.md)):
  - **Writing desk:** chapters with a plan, status (idea, draft, done), point of view and word count, on a calm page with a serif font and a focus mode. The AI can **write a draft**, **continue**, **expand** the chapter or only the selected text, **rewrite** it the way you ask, **summarize** it, **write the next chapter** and **plan chapters**. You see the result first and choose how to apply it; **Undo** brings the previous text back. A narrative voice note goes with every request, and the Project Bible and the story in Game Design go along as context.
  - **Cork board:** pinned index cards in six colours on a large cork board; drag them, edit them, link them to a chapter, tie them together with red string, zoom out, line them up by chapter. **Suggest cards with AI** proposes scenes, reveals and open questions that aren't on the board yet. Cards linked to a chapter are its scene plan when the AI writes it.
  - **Story loops:** the story circle (8 steps), hero's journey (12), kishōtenketsu (4) and a quest loop (6), drawn as a glowing ring; filled steps light up and join. **Fill with AI** fills every step for your story, **Turn into chapters** makes a chapter plan from the loop.
  - **Export** writes the whole book to `story/Story.md`. In the browser version you can write and arrange; the AI runs in the desktop app.
- **At most 5 new accounts a day from one network.** [`server/signup-limit.sql`](server/signup-limit.sql) adds a Supabase "Before User Created" hook, so one person can't use up the email quota (Brevo's free plan sends 300 a day) by opening throwaway accounts. The address is stored only as a hash and deleted after a day; IPv6 is counted per /64. The app says to try again tomorrow.

### Fixed
- The sign-up trigger function on the account server can't be called through the API any more (Supabase's security check flagged it).

### Tests
- `tests/story.test.ts`: broken story data is repaired (cards stay on the board, strings to missing cards are dropped), new cards never overlap, arranging by chapter, the book export, the AI context, and every AI action (chapter required, rewrite needs a request, card chapters, loop step count) with a stub model.
- `tests/story.live.test.ts` (`AF_STORY_ENGINE=claude-code`): summarizes a chapter and suggests cards with Claude Code on this computer. The three tabs, dragging a card, its menu and the AI dialog were checked on screen in an isolated copy of the app.

## [0.26.0] - 2026-12-03

### Added
- **✨ Fill with AI.** One button fills a form or adds rows to a list from a sentence, or from nothing at all: then it picks the best options from your Project Bible, design and lists. If it needs to, the AI first asks 1-4 short multiple-choice questions, with its recommendation selected. A preview shows the suggestions next to the current values; only what you tick is applied. The engine can be Claude Code or Codex with your subscription, or the API in Settings. It is on these pages:
  - **Project Bible:** identity and mood, technical rules, category rules, palette and material library.
  - **Asset List:** add rows, and fill one open asset.
  - **World:** factions, regions and the selected region.
- **Asset List: New asset and Remove from list.** Until now the only way to add an asset was an Excel/CSV import or a brief. An empty Library now offers **Create the list with AI** too.
- Palette colours and materials in the Project Bible can be deleted.

### Changed
- **No pull request is merged automatically any more, Dependabot's included.** CI only prepares Dependabot's updates; the owner reviews and merges every pull request.

### Fixed
- The "Night" time of day was shown in Turkish in the English interface.

### Tests
- `tests/aiFill.test.ts`: value fixing (number ranges, options, lists, colours), duplicate rows, every form description turns into a structured-output schema, the request, answers and engine reach the model, and questions are cleaned up.
- `tests/aiFill.live.test.ts` (`AF_AIFILL_LIVE=1`, Claude Code on this computer): asks questions for a vague request, fills the Project Bible identity, adds palette colours. The dialog was also checked on screen with real replies on the Project Bible, Asset List and World pages.

## [0.25.0] - 2026-12-02

### Added
- Sign-up and password reset emails (`server/email/`): the 6-digit code in Turkish and English, with the link as a fallback. The [accounts guide](docs/guide/accounts.md#set-up-the-account-server-maintainers) now walks through sending them with Brevo.
- **Setup updates an installed copy in one step.** If AssetForge is already installed when you open a newer setup, it shows the installed and the new version and an **Update** button. It skips the licence, folder and shortcut pages and updates in place, keeping the folder and your desktop shortcut choice. The same version offers **Reinstall**; an older version asks before replacing a newer one. Updates started by the app itself stay silent as before.

### Changed
- **Automatic updates.** The installed app checks GitHub at start and every few hours (was once a day). It downloads a new version in the background and installs it when you close the app; you no longer have to press **Download**. The top bar shows the download progress, and a notice says when the update is ready. **Restart and install** still installs right away. The switch in Settings → About → Updates turns all of this off.
- GitHub release notes cover every version since the last one published on GitHub: the new version's full notes, then one line of highlights per version in between. Links to the guides point at the tagged version.

### Tests
- `tests/installer.test.ts`: every setup text exists in Turkish and English, the variables they use are declared, and the update shortcut matches the wizard's page order. The setup itself was built under a separate app id and run on Windows: update from an installed version, reinstall of the same version, the warning for an older version, and a fresh install.
- `tests/updater.test.ts`: only the installed app downloads automatically, and the check runs every few hours.

## [0.24.0] - 2026-12-02

### Added
- **Cloud backup of projects and preferences.** When you are signed in, the open project is saved to your account a few seconds after each save. AssetForge also checks for changes from other computers at sign-in, when you switch projects and every few minutes. Settings → My account → **Cloud backup**:
  - Shows the sync state and has a **Sync now** button.
  - Has an on/off switch. It is on by default.
  - Lists your cloud projects. You can **Download** one into an empty folder on another computer, or delete the cloud copy.
- When the same project changed in two places, both sets of changes are merged. Different assets, pipelines and sections are kept from both sides. If both sides changed the same field, this computer wins.
- **Never uploaded:**
  - API keys, tokens and `Authorization` header lines.
  - Folder paths and server addresses.
  - Embedded files.
  - Models, images and sounds.

  The card shows how many private fields were left out.
- Preferences (language, model, commercial mode, concurrency) come over once, on the first sign-in on a new computer.
- The project folder keeps a small `.forge-cloud.json` link file. After a reinstall, the same folder reconnects to its cloud copy. A copied folder becomes a separate cloud project.
- If the app closes right after a save, it waits up to 4 seconds for the upload to finish.
- Limits: 50 projects per account, 4 MB per project file.
- **AssetForge in the browser.** `npm run build:cloud` builds a web version as a static site. You can host it anywhere, and it talks to the same Supabase project. People sign up or sign in there and edit their cloud projects:
  - Game Design, World, Game Data, Project Bible and Pipelines are edited in the browser. They are saved as you type and merged with changes from the desktop.
  - The project name at the top opens your project list. You can switch project, start a new one or delete one there.
  - Settings shows only the account and the interface language.
  - Production, AI fill-in, Library, Animation and Release stay in the desktop app. In the browser they show a short note instead.

  Details are in the [accounts guide](docs/guide/accounts.md#use-assetforge-in-the-browser).
- Server side: `server/cloud.sql` adds the `af_projects` and `af_user_settings` tables and their functions. Every call touches only the caller's own rows, and deleting the account deletes them too. `npm run account:setup` checks that it ran. The sign-up privacy note and the [accounts guide](docs/guide/accounts.md#cloud-backup) say what is stored.

### Changed
- **A cleaner, calmer interface.** Pages show less text and are easier to find your way around:
  - Page and card titles show one short line. The longer explanation moves to an ⓘ next to the title and appears when you hover over it. Long field help moves next to the field label the same way.
  - Content sits centered at a comfortable width instead of stretching edge to edge.
  - Long pages are split into tabs. Release: license and disclosure, sales pack, store art, trailer, game build. Project Bible: identity and mood, technical rules, voice cast, categories, palette and materials. The chosen tab is remembered.
  - Deleting or rebuilding asks in a themed warning window instead of the system dialog. It names what will be lost and uses a red button.
  - Manual API key entry opens in a side panel. The Accounts page shows which keys are set as chips.
  - "New pipeline" opens a window with every template as a card instead of a long dropdown.
  - Empty pages (Production, Library, Animation, World) show an icon, one sentence and the next step as a button.
  - The Workshop setup card shows a progress bar and one line per step. Each step's details appear on hover.
  - Gameplay templates in Game Data are shown as tiles, with their settings on hover.
- **Motion.** Pages fade in when you switch, their sections rise in one after another, and windows and side panels open and close with a short animation. Tabs, buttons, tiles and the side menu respond to hover. All of this turns off when Windows asks for reduced motion.
- Secondary buttons have a visible frame. Dropdowns, checkboxes and sliders use the app's colors and font instead of the system defaults.

### Fixed
- **Vehicles now sit on their wheels and drive in Unreal.** Tested live for the first time (Blender assembly → Unreal import → vehicle Blueprint from a KirilmaVehicles template → Play in Editor, next to the template car): the generated car hovered at wheel height, reared up under throttle and rolled over. Causes and fixes:
  - The assembly FBX came into Unreal with a 100× scale on the root bone (metres scene + FBX unit scaling). Chaos divides wheel positions by the root body's transform, so it put all four wheels at the middle of the car. The assembly is now exported in centimetres with the scale applied to the bones, mesh and damage shapes, and sliding-part clips are written in centimetres.
  - The root bone pointed up and arrived in Unreal rolled 90°, so the car lay on its side. It now points forward-flat.
  - When the template's wheel classes are missing (template dependencies not in the project), the vehicle script crashed. It now builds front (steering) and rear (handbrake) wheel Blueprints from `ChaosVehicleWheel`.
  - The template's own visual parts (body, wheel and glass static meshes) showed on top of the generated model. They are emptied and hidden; inherited ones are reported instead of changed.
  - The center of mass is pinned to the root bone instead of the middle of the collision boxes.
- Measured after the fixes: wheels touch the ground (0.1 cm gap), the car drives 870 m straight at full throttle with 0.01° roll, the same as the template car.
- The Production page's cost total and the Library's asset count were not translated in English.

### Tests
- `tests/cloud.test.ts` runs against a fake Supabase. It covers:
  - the first upload, with secrets left out;
  - no upload when nothing changed;
  - pulling and merging a change made elsewhere;
  - a conflict during upload;
  - listing, downloading into an empty folder and deleting;
  - a project deleted in the cloud;
  - reconnecting after a reinstall, and a copied folder;
  - preferences;
  - offline, a missing server schema, backup turned off, and signed out.
- `tests/cloudData.test.ts` checks what is left out before upload.
- `tests/cloudBridge.test.ts` runs the web version's bridge against a fake Supabase. It covers:
  - sign-in and the first project;
  - saving, with secrets left out;
  - merging with a change made on the desktop at the same time;
  - pulling remote changes;
  - creating, listing, opening and deleting projects;
  - preferences;
  - desktop-only actions;
  - signing out.
- `server/cloud.sql` was checked in PGlite with stand-ins for Supabase's auth and roles. It is safe to run twice. Signed-out callers and direct table access are refused, and no one can read, overwrite or delete another person's project. The tests also cover revision conflicts, the size and project-count limits, and cascade deletion with the account.
- `tests/vehicle.live.test.ts` (`AF_VEHICLE_LIVE=1`, `AF_VEHICLE_SOURCE=<Unreal project with KirilmaVehicles>`): builds a test sedan in Blender, makes the vehicle Blueprint in a temporary Unreal project and drives it in Play in Editor beside the template car. Checks bones, wheel classes and sizes, doors, seats, damage morphs, root bone scale, hidden template visuals, wheel contact and ground gap at rest, distance and roll under throttle.

## [0.23.2] - 2026-12-02

### Fixed
- Accounts: the code box also takes the link from the email (right-click → copy link address), for sign-up and for password reset. Supabase's default emails hold only a link, and password reset could not be finished in the app without a code in the email.
- Sign-up with an address the account server cannot email yet (Supabase's built-in sender only reaches the project team) now says so and asks to tell the admin, instead of showing the server's raw message.

## [0.23.1] - 2026-12-02

### Changed
- Accounts are on: this build connects to the AssetForge account server, so it opens with the sign-up / sign-in screen. The first account that signs up becomes the admin by itself; others become admins with one SQL line.

### Fixed
- If the sign-up email holds a link instead of a 6-digit code, click it and press **I clicked the link in the email, sign me in** on the code screen.

## [0.23.0] - 2026-12-02

### Added
- **Accounts.** When the build is connected to an account server, AssetForge opens with a sign-up / sign-in screen: name, email and password, a 6-digit code from the email, and password reset with a code. The session is stored encrypted on the computer and AssetForge keeps opening offline for 14 days. Before sign-in only account, update and diagnostics calls run; the MCP and web servers start after sign-in. **Settings → My account** changes the name, password and usage sharing, signs out or deletes the account. The server is a free Supabase project: `server/accounts.sql` sets it up, `npm run account:setup -- <url> <publishable key>` checks it and connects the build, and secret keys are refused. Builds without a server (`account.config.json` empty) never ask for an account. See [Accounts and privacy](docs/guide/accounts.md).
- **Who uses AssetForge.** Admins see **Settings → My account → Users**: how many people signed up, were seen in the last 7 and 30 days or joined this week, and per person when they joined and were last seen, version, opens, active days and most viewed pages, with search and CSV copy. AssetForge sends only the account, start and daily "open" check-ins with version, Windows version and language, and the pages someone opens if they turned **Share which pages I open** on (off by default; turning it off deletes past page records). Projects, files, prompts and keys are never sent.

### Security
- `cross-spawn` 7.1.2: command injection on Windows when spawning batch files (GHSA-ghv9-86vm-4v8m), reached through the MCP SDK's stdio client.

## [0.22.0] - 2026-12-02

### Added
- **AI on this computer, no API key.** If Claude Code or Codex is installed and signed in, press **Use** under Settings → Accounts and API → **AI on this computer**. AssetForge then uses it with your Claude or ChatGPT subscription for the prompt engine, brief chat, quality checks, the Project Bible, the Producer assistant and agent tasks. The card shows whether each CLI is installed and signed in, and **Sign in** opens the CLI's sign-in in the browser. Each call is a fresh, unsaved CLI session with your own CLAUDE.md, hooks, plugins and MCP servers off; replies are checked against a JSON schema, and tool steps of the brief chat and the Producer run in AssetForge.
- **Pull request automation.** Every pull request, forks included, gets an automatic risk report and labels (`scripts/pr-triage.mjs`, `.github/workflows/pr-triage.yml`). The report only reads the diff and never runs it. It flags workflow, build-script, security and install-hook changes, risky lock file entries, hidden Unicode and text aimed at AI reviewers. Dependabot's npm patch and minor updates are merged automatically once CI passes. CI regenerates `THIRD_PARTY_NOTICES.md` for them, and the update must be at least 7 days old. Pull requests from people are always merged by hand.

### Changed
- CI runs with a read-only token and does not leave the token in the checkout.
- The Setup panel's first step is now "Language model": a signed-in Claude Code or Codex counts.

### Fixed
- Pasting the token from `claude setup-token` (`sk-ant-oat…`) into the Claude key field gave only "The Claude API key is invalid". It is a subscription token, not an API key: AssetForge now says so, does not save it, and points to **Use** on the AI on this computer card. Quick connect no longer picks such a token up from the clipboard.

## [0.21.0] - 2026-11-23

### Added
- **Live content test for Unreal** (`AF_CONTENT_LIVE=1 npx vitest run tests/content.live.test.ts`): opens a throwaway blank UE 5.8 project (with its own Unreal MCP port, so it never touches another open editor), runs the Unreal Export node with real files for every content type and checks the result in the editor: sound effect variations, a dialogue line with subtitle, a looping music track, adaptive music, an engine sound, a VFX flipbook with its Niagara system, a 9-slice UI button and icons, a Paper2D sprite and tile set, a PBR material, a skeletal character, a modular kit, terrain, a region's lighting and a region's scatter. It also checks that nothing is left unsaved.

### Fixed
- **Sound effect variations** (footsteps, hits) never became a random-pick MetaSound in UE 5.8: the random pitch node had a wrong name and the source was built as looping, which has no "On Finished" output. They now build as a one-shot MetaSound.
- **Dialogue subtitles** were not added in UE 5.8: the old spoken-text property is deprecated there and its error stopped the subtitle too.
- **Paper2D sprites and tile sets** could not be created in UE 5.8 (the factory's texture is not reachable from Python). The texture is now set on the new sprite or tile set, and the sprite takes the texture's full size.
- Region scatter left the rocks' and plants' material unsaved: Unreal changes it when it first draws them as instanced meshes. Scatter now saves it shortly after, and turns on "Used with Instanced Static Meshes" on project materials itself.
- The parent sound class `SC_Master` was left unsaved after the first sound import.
- Unreal steps that failed (subtitle, varied MetaSound, LOD, collision, Niagara system, 9-slice brush) were shown as done (✓) in the job log. They are now warnings; skipped optional steps (no Mannequin IK Rig for retargeting) are shown with "·".
- A failed engine MetaSound in the vehicle setup was reported as done.
- Unreal MCP tool calls (the Niagara emitter, vehicle physics) now check the target Unreal project like Python calls do, so with several editors open they cannot change another project.
- The "no models to scatter" message was Turkish in the English interface.

## [0.20.0] - 2026-11-23

### Added
- **Test level in Unreal.** Game data → **Test level (Unreal)** → **Build the level** builds `Maps/L_AF_Slice` from what the project already has: a floor with walls and a gated middle, light, sky and fog, a player start, a NavMesh, the five gameplay templates (pickups, breakables, a door, a damage zone, a patrolling enemy) and a row of your generated props. The world's GameMode is `BP_AF_GameMode` when the UMG widgets are built, so pressing Play shows your menu and HUD.
  - Building it again only renews the actors AssetForge placed (tagged `AF_Slice`); actors you add yourself are kept. It refuses while Play in Editor is running or when another level has unsaved changes.
  - **Make it the game and editor start map** (optional) writes `GameDefaultMap` / `EditorStartupMap` to `Config/DefaultEngine.ini`, so a packaged build opens the test level.
  - The NavMesh is rebuilt and the level saved once it is ready; if it takes too long you get a "Build → Build Paths" note instead.
- **Target Unreal project** (Settings → Unreal Engine): when several editors are open, AssetForge sends its work to the one with this project name, over Python Remote Execution and over Unreal MCP. If none of them is the target it stops with a message instead of changing the wrong project.
- **End-to-end Unreal test** (`AF_SLICE_LIVE=1 npx vitest run tests/slice.live.test.ts`): creates a throwaway blank UE project on D:, opens the editor, imports a generated GLB through a pipeline, builds game data, gameplay templates, UMG widgets and the test level, plays it in PIE (menu button, pickup, door, breakable, enemy patrol and chase, damage zone, no Blueprint errors in the log), packages a Win64 build, starts it and checks that it opens the test level with the AssetForge GameMode. Then it closes the editor and deletes the project.

- **Launch test after every game build.** The packaged game is started for a few seconds without a window or sound; the build only counts as ready when it loads a map (the result shows the map and GameMode). A build that crashes at startup is reported as failed with the reason from the game's log, and no ZIP or upload scripts are written for it.
- **Plugin check for game builds.** AssetForge checks the build's plugin list the way the packaged game does at startup: before cooking when UBT builds a target for the project, otherwise right after staging (Blueprint-only projects). In UE 5.8 the experimental Toolset plugins (EditorToolset, UMGToolSet → ToolsetRegistry) and some Fab plugins in the engine (Cargo → USDImporter) make the packaged game close at once with "Unable to load plugin". The build now stops, lists every broken chain at once, and **Fix the .uproject** limits those editor-only plugins to the editor (`TargetAllowList: Editor`, backup first); they stay available in the editor.

### Changed
- **Unreal agent skills follow the interface language.** The game design and asset rules skills written into Unreal are English when the interface is English. The asset rules skill now explains the test level.
- GLB / glTF models get asset-specific material and image names (`M_<asset>`, `T_<asset>_1`…) before Unreal import, so the common names in Meshy or Blender output ("Material_0") no longer overwrite another asset's material in the same folder.

### Fixed
- **GLB models imported into UE 5.8 skipped their setup.** UE 5.8's glTF import puts each asset in its own subfolders (`SM_X/StaticMeshes/SM_X`), so AssetForge did not find the mesh and silently skipped LODs, collision, the material instance and the pivot. The subfolders are now turned off during the import (only in memory; the engine's pipeline asset is not changed), and a mesh found in an unexpected place is reported as an error.
- An untranslated "Ayarlar:" label on the Game data page.
- Imported assets are saved at the end of an Unreal import, and again shortly after for the target folders, because UE finishes some materials after the import script returns. Before, a new material could stay unsaved and the game build used what was on disk.
- The launch test and the end-to-end test now also close the real game process. A packaged game's exe is only a launcher that starts `Binaries/Win64/<Game>.exe`, and that process was left running.
- A canceled game build reported "Derleme iptal edildi" in Turkish in the English interface.

## [0.19.1] - 2026-11-22

### Fixed
- The top bar's help link is now a **Help** button with a book icon instead of an underlined "?", and link buttons are no longer underlined anywhere in the app.

## [0.19.0] - 2026-11-22

### Added
- **Documentation site** at <https://herkanuzun.github.io/AssetForge/>: English guides for installing and updating, making a first asset, pipelines and quality checks, animation, world, game design and game data, release, Unreal, ComfyUI and other backends, agents and MCP, working as a team, and troubleshooting. Search, light and dark themes, works on phones.
  - **Reference pages generated from the code:** every pipeline node with its inputs, outputs and settings, and every MCP tool with its parameters. Tests fail when they fall behind the code (`npm run docs:ref` updates them).
  - `npm run docs:site` builds the site with no extra dependencies and fails on broken links; a GitHub Actions workflow publishes it to GitHub Pages.
  - A **?** button in the top bar opens the guide for the page you are on; **Settings → About** links to the documentation.

### Changed
- **The Producer and MCP tools speak English** when the interface is English: tool descriptions, parameter help and tool results (project overview, job details, QA reports, animation systems, Unreal output). MCP clients such as Claude Code see English descriptions. Stored values (statuses, asset fields) are unchanged.
- The taskbar jump list's Settings entry, the owner role label in the web server and the image size options are translated.

### Fixed
- **GitHub releases now carry the auto-update files.** The release workflow uploads `latest.yml` and the installer's `.blockmap` next to the installers, so installed copies can see new versions, and it signs the installer when the repository has `CSC_LINK` / `CSC_KEY_PASSWORD` secrets. A test checks that the workflow keeps uploading these files.

## [0.18.0] - 2026-11-22

### Added
- **Automatic updates.** The installed app checks GitHub Releases 15 seconds after start and once a day, and shows a "New version" button in the top bar when one is out.
  - **Settings → About → Updates:** current status, release notes, **Download** (with progress) and **Restart and install**. The check can be turned off; it only asks github.com for release info.
  - **Safe install:** the installer is verified with SHA-512 from `latest.yml` before it runs (and against the publisher certificate when the build is signed). Installing waits while a job, build or trailer is running; a downloaded update otherwise installs when you close the app. Settings, keys and projects are kept.
  - **Portable version:** reports the new version and links to the release page instead of updating itself.
  - **Testing:** `FORGE_UPDATE_URL` points the app at a local feed; in that mode it downloads and verifies but never installs. See [docs/RELEASING.md](docs/RELEASING.md).
- **Code signing support.** `npm run dist` signs the installer when a certificate (`CSC_LINK` / `CSC_KEY_PASSWORD`) or Azure Trusted Signing is configured, checks the result and can refuse unsigned builds (`FORGE_REQUIRE_SIGNING=1`). Each version's `NOTES.md` and the archive index show whether it is signed.
- **Frozen project file format.** `forge-project.json` is format 1 ([docs/FORMAT.md](docs/FORMAT.md)): the format number is written first, files from older formats are backed up once and upgraded step by step, and a file saved by a newer AssetForge is neither opened nor overwritten. Instead of hanging on "Loading…", the app explains why and offers to pick another folder or check for updates.
- **Frozen MCP API.** The exposed MCP tools and their parameters are recorded in `docs/api/mcp-tools.json`; tests fail on a breaking change (removed tool or parameter, new required parameter, narrowed type, removed enum value). The MCP server now reports the AssetForge version.

### Changed
- Release builds go through `scripts/dist.mjs` and never upload anything. Each version folder now also holds `latest.yml` and the installer's `.blockmap`, the files GitHub releases need for auto-update.

## [0.17.0] - 2026-11-21

### Added
- **English interface.** Every page, dialog and component is available in English as well as Turkish.
  - **Language:** follows the Windows language by default (Turkish if Windows is Turkish, otherwise English). Change it under Settings → General and project → Interface language.
  - **Switching:** the interface reloads at once. If no job, build or trailer is running, AssetForge also restarts so background texts switch too; otherwise they switch on the next start.
  - **Covered:** the node catalog and its parameters, genre, world, animation-system and pipeline templates, job logs, quality-check messages, batch reports, error messages, build notes (`BUILD_INFO.md`), store-art notes, the license ledger, pack checklists and the GDD export.
  - **AI follows the language:** the Producer, brief director, prompt engineer, QA reviewer, game designer, game-data writer and rigger reply and write player-facing text in the interface language. The brief's "(Recommended)" option and "Send to production" button names match the interface.
  - **Projects stay compatible:** stored values (asset status, extra field names, biome and category names) keep working whichever language created them. Rocks, plants and props from an English world are scattered like Turkish ones, and a Turkish biome label is still recognised in English.

### Notes
- Agent tool outputs (read only by the AI) and the Unreal agent skills are still in Turkish.

## [0.16.0] - 2026-11-20

### Added
- **Genre starter templates.** Design → Özet → "Tür başlangıç şablonu" starts a project as one of five genres: third-person action, FPS, top-down, survival or racing.
  - **What it adds:** design pillars, mechanics, a core loop and five UI screens (main menu, settings, HUD, pause, game over), shaped for the genre. HUDs differ: ammo for FPS, hunger and thirst for survival, speed, lap and position for racing.
  - **Starter asset list:** 10–13 assets per genre with a suggested pipeline and priority, for example the hero, enemies, weapons, props, modular kit, SFX, VFX and music. Racing includes a drivable-vehicle asset.
  - **Game data:** sample items and enemies with matching loot, plus a hint for which Unreal template character to use.
  - **Nothing is overwritten:** only empty design fields are filled, assets with the same name and items or enemies with the same id are skipped, and applying a template twice adds nothing.
  - The template's screens build straight into working UMG widgets.
- **Game UI in Unreal (UMG).** Design → Unreal → "Arayüzü Unreal’da kur" builds every screen from the Arayüz tab as a Widget Blueprint under `<content root>/UI` (`WBP_AF_<Screen>`), using Unreal 5.8's UMG Toolset.
  - **Layout:** HUD screens put bars and text top-left, lists and icons top-right, and buttons bottom-centre. Menus are centred on a dimmed full-screen background with the game title. Pop-ups are a centred panel. Health, stamina, mana and XP bars get their own colours; other accents come from the Project Bible palette.
  - **Buttons work:**
    - Start, Continue and similar return to the game.
    - Restart / Try again reloads the current level.
    - Quit closes the game.
    - Back returns to the menu that opened the screen.
    - A button named after a linked screen opens that screen.
  - **Pausing:** menus and pop-ups pause the game and show the cursor while open. A screen opened from the HUD keeps the HUD.
  - **`BP_AF_HUD`:** a HUD class that opens the HUD screens and the main menu at start, and opens the pause screen on Esc or P during play.
  - **`BP_AF_GameMode`:** inherits from your project's default GameMode, so your player character and controller stay the same, and uses `BP_AF_HUD`. Pick it in the level's World Settings → GameMode Override.
  - Every widget is a variable, so Blueprints can set values such as bar percent and text.
  - Existing widgets are left untouched. "Yeniden kur" rebuilds them.
  - Verified live in Unreal 5.8: widgets, HUD and GameMode compile, and button events are wired. Not yet played in PIE.
- **Enemy AI (`BP_AF_EnemyBase`).** The enemy template is now a state machine instead of "chase when near".
  - **Patrol:** walks to random reachable points around where it was placed.
  - **Sight:** sees the player inside a view cone (`SightAngle`, `AggroRange`) only with a clear line of sight. It also notices the player close by in any direction (`HearingRange`).
  - **Chase and attack:** chases at `ChaseSpeed` with an alert sound, then attacks in range (attack montage, sound, damage) while turning to face the player.
  - **Search:** when the player is lost, goes to where it last saw them (`LoseSightTime`), searches the area (`SearchTime`), then returns home at `PatrolSpeed`.
  - **Being hit:** a hit while patrolling or searching makes it hunt the attacker.
  - **Death:** stops, plays the death sound and montage, and is removed when the montage ends.
  - **Game data:** when `EnemyData` points to an enemy Data Asset, its health, damage and speed are used. Its behavior sets the tuning: ranged and caster attack from a distance, a boss sees all around and gives up later, a swarm hears further, and a passive enemy never attacks.
  - **Setup:** the AI controller takes over enemies that are placed in the level or spawned, and they turn toward where they walk. The level needs a NavMesh.
  - **Existing projects:** an enemy Blueprint that is already installed is not changed. Use "Yeniden kur" on the Game Data page to get the new one.
- **Store trailer (Release page → "Fragman (Unreal Sequencer)").** Builds a Level Sequence from the open level and can render it to MP4.
  - One shot per camera in the level, with a slow push-in, camera cuts, a fade in from black and a fade out at the end. If the level has no cameras, it plans four shots from the level's bounds: a high orbit, an approach, a sideways move and a pull-back.
  - The cameras live inside the sequence (spawnables), so nothing is added to your level. You can open and edit the sequence in Sequencer.
  - Music: picks the longest imported music track (sound class SC_Music) automatically, or you choose a track or silence. The music fades out with the picture.
  - "Kur ve MP4 render et" renders with Movie Render Queue to `release/store/trailer/LS_AF_Trailer.mp4` (H.264, 24 / 30 / 60 fps, up to 4K) and shows live progress. Your Movie Render Queue list is not touched, and the render can be canceled.
  - Unreal renders slowly while it is in the background, so "Use Less CPU when in Background" is turned off during the render (in memory only) and restored afterwards, also after a cancel or an error.
  - Verified live in Unreal 5.8: sequence built and a short MP4 rendered.
- **Plants sway in the wind (`M_AF_Foliage`).** A third AssetForge master material for vegetation.
  - It is alpha-masked, two-sided, and uses Unreal's two-sided foliage shading, so light shows through the leaves.
  - Engine SimpleGrassWind drives World Position Offset. The base of the model stays still and the top moves most, measured from the model's own height, so it also works on scattered instances.
  - Material instances can tune it with `WindIntensity`, `WindSpeed` and `WindWeight`.
  - **Distant plants keep their leaves.** With Nanite on, plant meshes use Nanite's Preserve Area shape preservation, so leaves don't thin out or vanish in the distance. This replaces impostor cards on Unreal 5.8.
  - The Unreal import node's "Materyal" setting now defaults to "Proje Kitabı kategorisinden": the Bitki category gets the foliage material and everything else stays opaque. The Project Bible category table has a new "Materyal" column to override this per category.
  - **Existing projects:** pipelines keep the material choice they already had. To use the new default, set "Materyal" to "Proje Kitabı kategorisinden" or "Bitki" in the Unreal import node.

### Fixed
- **Unreal assets stayed "in use" after AssetForge scripts.** Every script AssetForge ran in Unreal left its variables in the editor's shared Python namespace. That kept Unreal objects alive, so assets AssetForge touched could fail to delete or rename with "Blueprint … is in use".
  - Scripts now run in their own namespace, which is emptied afterwards, even when the script fails.
  - Remote Execution now uses the same wrapper as MCP, so it also handles scripts that mention ".py".

## [0.15.0] - 2026-11-20

### Added
- **Game build (Release page → "Oyun derlemesi").** Packages the Unreal project for Win64 with one click.
  - Uses the same RunUAT BuildCookRun command as the editor's "Package Project": cook, pak / IoStore, prerequisites, archive.
  - Detects Blueprint-only and C++ projects. Blueprint-only projects use the engine's prebuilt binaries; C++ projects build their game target.
  - Finds the engine from the open editor, the Epic Launcher install list, or the registry for source builds. You can also set the engine folder by hand.
  - Warns about packages that have unsaved changes in the editor, because the cook uses what is on disk.
  - Shows live stages and a log, and can be canceled (stops the whole process tree).
  - Writes the build to `release/builds/<Game>_<version>_<config>/`, plus a ZIP (via Windows tar, zip64), a SteamPipe app build VDF with an upload script, an itch.io butler script, and BUILD_INFO.md with a store upload checklist.
  - Verified live: an empty Blueprint project packaged with UE 5.8.4 in about two minutes.
- **Store art (Release page → "Mağaza görselleri").** Turns one key art image into every Steam and itch.io capsule.
  - 12 Steam assets (header, small, main, vertical, page background, library capsule / header / hero / logo, event cover / header, community icon) and itch.io cover and banner, at the exact sizes.
  - Finds the subject automatically (saliency peak) or uses a point you click on the preview. Wide capsules put the subject on a third and the title on the other side; tall capsules put the title at the bottom.
  - Draws the game title (Turkish characters supported) with an outline and shadow, or uses your transparent logo PNG. Library Hero and the page background stay text-free, as Steam requires.
  - A new "Anahtar görsel (key art)" pipeline (`tpl_key_art`) makes a wide, text-free key art image from the Project Bible.
- **Store screenshots from Unreal.** Captures one high-resolution screenshot from each camera in the open level, or from the current view if the level has none, in game view without editor icons.
  - Puts the editor viewport camera back afterwards.
  - Unreal does not render while it is in the background, so AssetForge turns off "Use Less CPU when in Background" during the capture (in memory only, never saved) and then restores it.

## [0.14.0] - 2026-11-20

### Added
- **Terrain ("Arazi" node, `tpl_terrain` pipeline).** Generates terrain in Blender to match the biome:
  - Fractal heightmaps per biome (ridged mountains, asymmetric dunes, a volcano with a flat-floored crater, coastlines with sea level, terraced mesas and ruins, rolling hills, flat swamps) with thermal erosion.
  - Outputs a Nanite-ready terrain mesh (sea level at z = 0), a **16-bit PNG heightmap** for Unreal Landscape with the matching import values (resolution, X/Y and Z scale, Z location), an RGBA layer mask (grass / rock / sand / snow), a macro colour map, a detail normal map (only the relief the mesh cannot carry) and a shaded relief preview.
  - Unreal export imports it as a Nanite static mesh with complex collision and logs the Landscape import settings.
  - Every World region now suggests a terrain asset (P0).
- **Region scatter ("Unreal’da yerleştir", World page).**
  - Places a region's produced rocks, plants and props on its terrain in the open Unreal level as instanced meshes (HISM), plus the terrain mesh itself if it is not in the level yet.
  - Points come from the heightmap and layer mask with per-category rules (slope, water, mask, spacing, scale, normal alignment, sinking). Big rocks are sparser and small rocks denser; rocks favour rocky slopes but still appear sparsely elsewhere.
  - Unreal line-traces each point onto the terrain and re-checks the slope.
  - Runs as one undo step and does not save the level. Rebuilding replaces the region's previous scatter.
  - Deterministic: the same seed gives the same layout.

### Fixed
- **Unreal imports over MCP.** The MCP `ExecutePython` tool runs code in Unreal's ExecuteFile mode, which treats everything up to the first `.py` in the command as a file path. Large scripts that mention a `.py` file (such as the asset importer) failed with "Could not load Python file". Code sent over MCP is now wrapped in a base64 bootstrap that cannot contain `.py`.

## [0.13.0] - 2026-11-20

### Added
- **Provenance and licence ledger.** Every pipeline step now records its service, model, ComfyUI workflow and seed. The model is detected from the workflow's model files, e.g. FLUX.1 schnell/dev, SDXL, SD 3.5, Hunyuan3D 2.1, TRELLIS.2, ACE-Step, Stable Audio Open, Qwen-Image, Wan and HiDream. A built-in licence catalog gives each one a commercial status (yes / conditional / no / unknown) with a short note. Meshy and ElevenLabs depend on whether you have a paid plan. Older jobs without provenance are resolved from their pipeline.
- **Release page ("Yayın"):**
  - Per-asset ledger with service, model, licence, commercial status and notes, filterable to the assets that need attention.
  - Commercial-use summary.
  - **Steam AI content disclosure draft** (English, grouped by content type).
  - **"Defteri dışa aktar"** writes `release/ledger.md`, `ledger.csv`, `ledger.json` and `steam_ai_disclosure.txt`.
- **Commercial mode** (Settings or Release page): a pipeline that uses a service or model whose licence forbids commercial use does not start. Conditional licences, such as the Hunyuan3D region limits, Stability's revenue cap or Meshy's free-plan attribution, are written to the job as warnings.
- **Sales pack ("Satış paketi", Release page).** Pick produced assets and build a store-ready pack in `release/packs/<Name>/`:
  - `Source/<Category>/<Asset>/` holds the final engine-independent files: FBX / GLB, textures and PBR maps, audio, animation FBX.
  - `Unreal/<Name>/` is a clean Unreal project (`.uproject` plus `Content/`) copied from the open editor. Unreal only resolves the asset packages and their dependencies inside the forge folder, read-only; AssetForge copies the files. Dependencies outside the forge folder, unsaved changes and assets not yet imported are listed as warnings.
  - `Previews/` holds Blender preview renders and optional **turntable videos** (4 s MP4).
  - Buyer docs: `README.md` (contents with triangle counts, folders, AI note, attributions such as Meshy free-plan CC BY 4.0), `AI_DISCLOSURE.md` (tool / model / licence per asset), `CONTENTS.csv`.
  - Separate buyer ZIPs for Source and Unreal (built-in deflate writer).
  - `SATICI_NOTLARI.md`: a Turkish seller checklist with skipped assets and warnings.
  - Assets whose licence forbids commercial use are left out automatically; conditional licences become warnings.
- **Turntable rendering** in the icon renderer (`--turntable <frames>`): camera and lights orbit 360° as a seamless loop, written as H.264 MP4 or as a transparent PNG sequence. Unreal collision meshes (UCX_/UBX_/USP_/UCP_) are now hidden and ignored for framing in icons and previews.

## [0.12.0] - 2026-11-20

### Added
- **Game Data page ("Oyun Verisi")** with four tables: items, enemies, quests and branching dialogue.
  - **"Asset’lerden doldur"** fills the tables from the asset list and the world. Weapons and item models become items, and creatures and hostile characters become enemies with stats scaled by region. Each region gets a hunting quest chained to the previous one, with an offer / accept / decline / done conversation. Running it again only adds what is missing.
  - **AI writer ("✨ Yaz")** writes and rebalances the selected tables from the project bible, design, story, world and asset list, through the API or your Claude Code / Codex subscription. Existing rows are kept, and a row with the same id is updated.
  - **Consistency warnings** for broken links: unknown drops, quest targets, rewards, prerequisite quests, dialogue lines and assets, plus invalid or duplicate ids.
  - **CSV / JSON export** to `<project>/gamedata/`. Arrays use the Unreal DataTable CSV syntax.
  - **Export to Unreal:** one data class per table (a PrimaryDataAsset Blueprint), one Data Asset per row, and all dialogue lines and choices in a localizable StringTable (`ST_AF_Dialogue`). Mesh, icon and voice fields are linked by name to assets already imported by AssetForge. Running it again updates rows instead of duplicating fields.
- **Gameplay Blueprint templates**, built and compiled in the open editor through the Unreal 5.8 Editor Toolset Blueprint DSL:
  - `BP_AF_Pickup` spins, then plays a sound, shows a message and disappears when the player touches it.
  - `BP_AF_Door` opens smoothly when the player comes near and closes when they leave.
  - `BP_AF_Breakable` takes damage and breaks with a sound.
  - `BP_AF_DamageZone` damages anything that enters it.
  - `BP_AF_EnemyBase` chases the player on the NavMesh, attacks in range with a cooldown and dies.
  - The `ItemData` / `EnemyData` fields are typed to the game data classes, existing Blueprints are left untouched, and "Yeniden kur" rebuilds them.

### Changed
- The design writer's JSON generator is shared, so the game data writer uses the same API / CLI engines.

## [0.11.0] - 2026-11-20

### Added
- **World page ("Evren")** with factions and regions. A region has a biome (13 types: desert, forest, jungle, snow, swamp, grassland, mountain, coast, volcanic, cave, modern city, ancient ruins, sci-fi base), time of day, density, faction, architecture and a description.
  - **Suggested assets per region:** ground textures, rocks in three sizes, plants, props, a modular building kit, an ambience loop, sound effects, a VFX, an exploration music track and a creature. A region with a faction also gets the faction's banner icon and a guard character. Each asset goes to its own pipeline, carries the region context in its description, and is skipped when it is already in the list. "Add to list" puts them in the asset list, ready for batch production.
  - **"Unreal’da ortamı kur"** sets up the open level for the region: sun angle, intensity and colour temperature by time of day, sky atmosphere, real-time sky light, height fog density and colour by biome (volumetric when dense) and volumetric clouds when needed. Existing actors of these classes are updated; the level is not saved, so you can review it first.
- **Modular building kit** ("Modüler Yapı Kiti" node and pipeline): Blender builds grid-snapped pieces: wall, half wall, wall with door, wall with window, floor, corner pillar and stairs, with a 2 to 5 m module, floor height and wall thickness. The pivot sits on the grid corner and UVs come from world space, so neighbouring pieces tile without seams. Every piece has UCX collision built from its own boxes; the stairs get a ramp so characters walk up smoothly. Unreal Export imports each piece as a static mesh and gives all of them one material from the connected texture set.

## [0.10.0] - 2026-11-20

### Added
- **VFX flipbooks and Niagara** ("VFX Flipbook" node, new "VFX — Flipbook + Niagara" pipeline, now the default for VFX assets): one effect image becomes an animated flipbook atlas. AssetForge animates it (grow and fade, rise, flame flicker, pulse, spin, dissolve), slices a ready sprite sheet, or packs a frame sequence, and turns a black background into transparency. It runs locally in Blender and is free.
  - The asset name picks the behaviour: fire and auras loop in place, explosions and smoke burst once, sparks scatter, dust hangs in the air, rain and snow fall around the camera, blood and water spray in one direction. Additive or translucent blending is chosen the same way. Each can be overridden on the node.
  - **Unreal Export** imports the atlas, creates the shared particle materials `M_AF_FX_Additive` / `M_AF_FX_Translucent` (the frame advances with the particle's life, colour and alpha come from Niagara's Particle Color) and a material instance with the grid. It then creates `NS_<asset>`, adds the matching engine emitter template (SingleLoopingParticle, SimpleSpriteBurst, OmnidirectionalBurst, HangingParticulates, RecycleParticlesInView, DirectionalBurst) and sets its sprite material. This uses UE 5.8's Niagara Toolsets plugin; without it the log says which template to add and which material to set.
  - The Jobs page plays the flipbook.
- **New asset kinds: icon, UI element, 2D sprite, tileset**, each with its own prompt target and pipeline. Excel sheets named "İkon", "Arayüz/UI/HUD", "Sprite" and "Tileset" import as these kinds.
- **"UI / 2D Hazırlama" node:** removes a flat background, trims, pads, saves icons square at 512 / 256 / 128 px, finds the 9-slice borders of buttons and panels, and fits tilesets to an exact tile grid. Pixel art (from the project bible, or set on the node) scales with nearest neighbour.
  - **Unreal Export** sets UI textures up for UI (no mips, no streaming, UI compression) and creates a 9-slice Slate brush (`SB_<asset>`) for buttons and panels, a Paper2D sprite (`SPR_<asset>`) or a Paper2D tile set (`TS_<asset>`).
- **Icons from the 3D model** ("Modelden İkon" node and the new "Eşya — 3D model + ikon" pipeline, now the default for weapons): Blender renders every icon with the same camera angle and three-point light on a transparent background, so an inventory set looks consistent. The icon is exported next to the model.

### Changed
- The VFX sprite prompt now describes one frame; AssetForge animates it.

## [0.9.0] - 2026-11-20

### Added
- **Batch production** ("⚡ Toplu üret" on the Asset list): produce the whole list, the filtered rows or a selection in one go. Each asset runs its own pipeline (the one assigned to it, or the one suggested for its kind), or one pipeline for all.
  - **Estimate first:** expected and worst-case cost (Claude, Meshy credits and ElevenLabs characters, converted to dollars) and wall-clock time per pipeline. The estimate learns from this project's finished jobs after three runs of a step.
  - **Budget ceiling:** when the next job's expected cost would go over the ceiling, the remaining jobs do not start. They are listed as "not started" and can be produced later.
  - **Summary report** when the batch ends (Jobs page → 📄 Rapor, also saved as `batches/<id>.md`): finished jobs with time, cost, QA score and cached steps; jobs that passed with a QA warning; failed jobs with the failing step and error; skipped assets. A desktop notification says when it is done.
  - **"Başarısızları yeniden üret"** queues the failed and unstarted jobs again; finished steps come from the cache.
- **Node cache:** a step that runs again with the same inputs (same parameters, same upstream outputs, same input files) reuses its earlier result, so a restarted or retried job does not pay for Meshy, ElevenLabs or Claude again. Cached steps show "⚡ önbellek" on the Jobs page. Settings → Proje turns it off or clears it.
- **Parallel steps:** steps that do not depend on each other (for example the 3D model and its sound) now run at the same time inside one job (Settings → Proje → "Bir işte aynı anda çalışan adım", default 3). When one step fails, the steps running beside it stop.
- **Best of N candidates:** the QA Review node has a "candidates" setting. The generation steps before it run N times with different seeds, the QA scores each result and the best one goes on. The Jobs page shows every candidate's score.
- **Bundled ComfyUI workflow pack** (Settings → "Hazır workflow paketi"): FLUX.1 schnell image, Hunyuan3D 2.1 and TRELLIS.2 image to 3D, ACE-Step music and Stable Audio sound effects, next to the existing SDXL workflow. They are converted from the official ComfyUI workflow templates and need only core ComfyUI nodes. The card shows size, GPU memory and whether the models are on this computer, and downloads them in one click to the ComfyUI that AssetForge installed.
- **UI-format ComfyUI workflows:** workflows saved with the normal Save (not "Export (API)") can now be added to the library and used in pipelines. AssetForge converts them with a running server, including subgraphs, reroutes, primitive nodes, bypassed nodes and dynamic options.
- **Setup card** on the home page: shows which parts are ready (language model key, Blender, Unreal connection, 3D and audio providers, ComfyUI) and what each one is for. Hide it once you are done.
- Markdown tables in reports and assistant messages.

### Changed
- Job steps record their own time and cost, so the estimate and the batch report can show them per step.
- THIRD_PARTY_NOTICES lists the licenses of the bundled workflows and the models they download. Hunyuan3D 2.1 is not licensed for use in the EU, the UK and South Korea, and Stable Audio Open is free for commercial use only under 1 M USD annual revenue: check these before selling assets made with them.

## [0.8.0] - 2026-11-20

### Added
- **Game music** ("Müzik" node): music from a text description with ElevenLabs Music, or free on your own GPU with ComfyUI and the bundled ACE-Step workflow. The new "Oyun Müziği" prompt target writes the description from the project bible (genre, mood, instruments, tempo, key) and says whether the piece should loop.
  - **Adaptive music:** list game states such as "keşif, gerilim, savaş" and the node makes one loop per state with the same tempo and length. Unreal Export joins them in one MetaSound with a "State" input, so the game can fade between them with `SetFloatParameter("State", …)`.
- **Audio processing** ("Ses İşleme" node, local and free): converts any format to WAV, trims silence, finds the tempo of music and cuts a seamless loop on whole bars, fades one-shots and sets the loudness for in-game use (music −18, effects −16, voice −18, ambience −24 LUFS). The music, effect and voice templates now include it.
- **ElevenLabs speech** ("ElevenLabs Konuşma" node): reads a line with an ElevenLabs voice; multilingual models read Turkish too.
- **Voice cast** in the project bible: give each character a fixed voice (OpenAI-compatible voice name or ElevenLabs voice ID, optional model and delivery notes). A line is matched to its speaker by a "Karakter" / "Speaker" column or by the character it belongs to, so every line of a character uses the same voice.
- **Sound setup in Unreal:** every sound gets a sound class (`SC_Music`, `SC_SFX`, `SC_Voice`, `SC_Ambience`, `SC_UI` under one `SC_Master`) for the mixer, 3D attenuation for effects and voice, a concurrency limit for effects and UI, looping for music and ambience, and subtitles for voice lines. Several variations of one effect become a MetaSound that plays a random one each time with a small pitch change.
- New templates: "Müzik — ElevenLabs Music", "Müzik — Yerel ACE-Step (ComfyUI, ücretsiz)", "Müzik — Uyarlanabilir (keşif / gerilim / savaş)" and "Ses Satırı — Replik + ElevenLabs".
- Bundled ComfyUI workflows appear in the workflow list of every ComfyUI node ("builtin:…").
- Quality control shows the loudness (LUFS) of each sound and the tempo of music. The job view shows tempo, bars, loudness and the subtitle text.

### Changed
- Assets of kind "music" now use the music template instead of the sound-effect template; sounds whose role or category says voice or dialogue use the speech template.
- The sound-effect template makes 4 variations by default.

## [0.7.0] - 2026-11-20

### Added
- **Game-ready static meshes in Unreal.** Props now arrive with LODs, collision and a material, so they can be dropped into a level and work.
  - **Collision:** "Blender Temizlik" adds convex collision pieces (`UCX_`) to the FBX. A model made of separate parts (a chair, a table) gets one piece per part; a single-piece model is split into a few convex clusters only when that fits it better, so a crate keeps one box. Unreal imports them as simple collision.
  - Unreal Export has a new "Çarpışma" choice: from the project bible category, automatic (UCX pieces, otherwise Unreal's convex decomposition), box, convex decomposition, the mesh itself (complex), or none.
  - **Static mesh LODs:** the LOD ratios (default 50 / 25 / 10 %) now also apply to static meshes, not only to characters.
  - **Nanite:** turn it on per node or per category; LODs are skipped when Nanite is on.
  - **AssetForge master materials:** if the project bible has no master material, AssetForge builds `M_AF_Standard` (opaque) and `M_AF_Masked` (alpha cut-out, two-sided) once under `<content root>/_Forge`, with parameters for base colour × tint, normal, roughness, metallic, AO, emissive and tiling. Every model gets a material instance with its textures; characters (skeletal meshes) now get it too. Write `none` to keep the materials from the FBX.
- **PBR maps from one texture** ("PBR Haritaları" node, local and free with Blender): from an albedo it makes normal (DirectX, as Unreal expects), roughness, ambient occlusion, height and a packed ORM map. If the texture has a visible seam it is made tileable first. Unreal Export turns the set into textures plus a material instance.
  - The ComfyUI texture template now ends in a PBR material. New template "Doku — OpenAI Uyumlu Görsel → PBR Materyal" for users without a GPU.
- **Mesh quality measurements** in "Blender Temizlik": UV coverage, overlapping UVs, texel density (px/m), open and non-manifold edges. Quality control shows them to the visual reviewer and warns about overlapping UVs, wasted texture space, low texel density and broken geometry.
- **Project bible:** per-category collision, Nanite and LOD ratios, and a target texel density (default 512 px/m).
- **3D preview** in the job view: orbit a GLB, FBX or OBJ result, switch between textured, wireframe and normals, and show the collision pieces.

### Changed
- An empty master material in the project bible now means "use AssetForge's material" instead of "keep the FBX material". Write `none` for the old behaviour.

### Fixed
- Dependency update for a moderate advisory in `@hono/node-server` (used by the MCP SDK).

## [0.6.0] - 2026-11-10

### Added
- **Several ComfyUI servers:** Settings → Local tools → ComfyUI now holds a list of servers: this PC, other PCs on your network, or a rented GPU.
  - Change a server's name and address right in its row, test it, turn it on or off, and open its node editor.
  - Servers behind a password can take a token. It is stored encrypted and sent as `Authorization: Bearer`.
  - "Bu bilgisayarda ara" finds ComfyUI running on this PC (ports 8188, 8000, 8189, 8190, 8001) and adds it with one click.
  - Your old single address moves into the list on its own.
- **ComfyUI workflow library:** add API-format workflows from a file, by drag and drop, or by pasting the JSON.
  - AssetForge keeps its own copy, so moving the original file breaks nothing.
  - Each workflow shows what it makes (image, 3D, sound, motion) and which inputs AssetForge can fill.
  - Rename, replace with a new export, duplicate, show in folder, delete, and pick a default.
  - A workflow saved in ComfyUI's normal format is turned away with a note on how to export the API version.
  - Your old default workflow file moves into the library on its own.
- **Choosing where a workflow runs:** ComfyUI nodes now pick the workflow from the library and the server from a list: "Otomatik" or a specific server. A workflow can also have its own preferred server.
  - "Otomatik" skips servers that are off or missing a node or model the workflow needs, then picks the one with the shortest queue. Jobs that start at the same time spread across free servers.
  - The job log says which server was used and why the others were skipped.
  - "Sunucularda denetle" in the library shows, for each server, which nodes and models are missing.
- **OpenAI-compatible image and voice steps:** the image and sound jobs that ComfyUI can do now also have an OpenAI-compatible option. They work with OpenAI and with local or hosted servers that follow the same API, such as LocalAI, Kokoro TTS or a gateway.
  - "Görsel (OpenAI uyumlu)" makes images from text, or edits a reference image.
  - "Ses Satırı (TTS)" turns a line of dialogue into speech: pick the voice, speed, format and delivery notes.
  - Both use the OpenAI-compatible entries in Settings → AI models; new presets are OpenAI, Kokoro TTS and LocalAI.
  - New template: "Ses Satırı — Replik + TTS" (the AI writes the line, TTS speaks it, quality check, Unreal import).
- **Generic HTTP step** ("HTTP İsteği"): connect any generation service with an HTTP API without waiting for a built-in node.
  - Fill the request with the prompt, seed, image, audio or model (as a path, base64 or data URI).
  - Pick the result from the response (a URL, base64 or the raw file), and poll jobs that finish later.
  - The API key is only sent to the service's own address.
- **Web server: use AssetForge from a browser and share it with your team** (Settings → "Web ve paylaşım"). The browser shows the same app with the same project and jobs, and changes appear for everyone at once.
  - Accounts with roles. The owner can do everything. An editor can edit and start generation, but can't touch Settings, keys, installs or Unreal Python. A viewer can only look.
  - Invite links with a role, an expiry time and a number of uses. Passwords are stored as salted hashes.
  - When two people save at the same time, their changes are merged instead of overwriting each other.
  - Files dropped or picked in the browser are uploaded into the project folder. Editors can't make the app read files outside the project folder.
  - Server-only mode: close the window and keep serving from the tray icon, start with `--headless`, or choose "Açılışta pencere açılmasın".
  - By default it is reachable only from this PC. Turn on "Yerel ağa aç" for your network; Settings explains Tailscale and Cloudflare Tunnel for access from outside.
- **Gradio app node** ("Gradio Uygulaması"): runs any Gradio app through its API. That covers a demo installed from a git repo, an app opened by Pinokio, an app on another PC, or a Hugging Face Space.
  - AssetForge's inputs (prompt, negative, seed, duration, image, 3D model, sound) go to the app's fields by type and name. "Sabit değerler (JSON)" sets any other field.
  - Images, 3D models and sounds the app returns go on to the next nodes.
  - Works with Gradio 4 and 5. The saved Hugging Face token is used for Hugging Face Spaces.
- **Custom backends from a git repo:** add an AI project that has no ComfyUI node yet. Settings → Local tools → "Özel arka uçlar ve Gradio uygulamaları":
  - AssetForge downloads the repo and shows an install recipe. The recipe comes from the repo's own `assetforge.json`, or AssetForge drafts one from the repo's files (requirements, start file, Gradio or not).
  - You review and edit the recipe. AssetForge shows every command before anything runs, and installs only after you confirm.
  - Each project gets its own Python environment (uv) and folder. Hugging Face models go to one shared cache on the same disk.
  - AssetForge starts the project in the background when a node needs it, and shows its status, log, endpoints and how inputs will be mapped. You can start, stop, reinstall or remove it.
  - "İncele" shows the endpoints of any running Gradio app.

## [0.5.0] - 2026-11-10

### Added
- **Agent task node** ("Ajan Görevi"): an AI you choose does one pipeline step on its own with the tools you connect, and its files go on to the next nodes as a model, image or sound. Engines:
  - **API:** any LLM from Settings (Claude or an OpenAI-compatible model).
  - **Claude Code** or **Codex CLI:** uses your own subscription; must be installed and logged in.
- **Choosing the agent's tools:** pick which MCP server it uses (for example Blender MCP), or all or none, and optionally let it run terminal commands.
- **Quality-check feedback on agent steps:** when the quality check rejects the result, its feedback goes back to the agent and the step runs again.
- **New template:** "Ajan — Blender MCP ile Model (QA)". The agent builds the model in Blender with moving parts as separate objects and saves a GLB. Then Blender cleanup, quality check and Unreal import run as usual.
- **Local ComfyUI managed by AssetForge:** it installs ComfyUI (Python 3.12, CUDA PyTorch), starts it in the background when a ComfyUI node runs, and shows install and server status in Settings.
- **Assembly and motion rig node** ("Montaj ve Hareket Rigi"): measures the model in Blender, and an AI looks at measured views to cut out moving parts. It places bones at their pivots and adds effect points, dent zones and open/close clips:
  - Moving parts: wheels, doors, hood, trunk, lids, propellers and similar.
  - Effect points: exhaust, lights, dust.
  - Dent zones: morph targets plus a damage mask in the vertex colors.
  - Clips: open/close animations, with kit sounds assigned to them.
  - The AI checks its own result renders and fixes its plan. Engines: API, Claude Code or Codex CLI. You can also give a plan by hand (no AI).
- **Vehicles go into Unreal fully set up:** the Unreal Export node builds a rigged model as a vehicle:
  - Skeletal mesh with dent morph targets, clips, a physics asset and a vehicle Anim Blueprint.
  - A vehicle Blueprint copied from the project's vehicle template, with wheel sizes, doors, seats, lights and exhaust set from the rig.
  - The kit's door, trunk, horn and engine sounds are wired in. Export waits for kit sounds that are still being made.
- **New template:** "Araç — Konsept→3D + Rig → Unreal", now suggested for vehicles. The Brief director gives vehicle sounds standard role tags so they reach the right slot.
- **Engine MetaSound** gets an `RPMAlpha` input (0–1), for vehicles that send only a rev ratio. Games that send `RPM` work as before.
- **Unreal MCP fallback:** when Python Remote Execution is not on, AssetForge reaches the editor through the Unreal MCP server (Settings → Unreal Engine → Unreal MCP address). "Unreal’ı bul" shows both connections.
- **Game design page** ("Oyun Tasarımı"):
  - Core idea, design pillars and mechanics.
  - Gameplay and story loops as editable flowcharts.
  - Story with acts, beats and characters.
  - In-game UI screens with their elements, data bindings and screen flow.
  - Each section can be written or improved by AI (API, Claude Code or Codex).
  - The Brief director and the producer assistant now know the design.
  - Export a GDD in Markdown with mermaid flowcharts.
  - The `get_game_design` MCP tool gives the design to outside agents.
- **Agent CLI check in Settings:** Settings → AI models shows whether Claude Code and Codex CLI are installed, with their version and path, and links to the install page when one is missing. The diagnostics file lists them too. Thanks to the contributor who suggested this in PR #7.
- **Teach the Unreal AI:** sends the game design and AssetForge's asset rules into the Unreal project as Agent Skills, so any AI connected to Unreal follows them. The rules cover folders, naming, vehicle setup, dent targets and import optimization.

### Changed
- Dependency updates: Electron 45.2.3, Anthropic SDK 1.6.0, Vitest 5.1 and others.

### Not yet tested live
- The Unreal parts (vehicle setup in the editor, Unreal MCP fallback, sending Agent Skills) and planning a design with the API engine pass their automated tests but have not been tried in a live Unreal editor yet. Please report anything that goes wrong.

### Fixed
- On the game design page, long loop names no longer push the loop dropdown out of its column.
- The local ComfyUI install no longer stops while downloading ComfyUI. Windows PowerShell treated git's progress messages as errors. A half-finished download is now removed and started again.
- Starting the local ComfyUI no longer waits until ComfyUI is closed again. The background server kept the starter's output open, so a workflow that had to start ComfyUI never began.

## [0.4.8] - 2026-11-06

First step of the new direction: ComfyUI becomes AssetForge's production backend, so one integration opens local models and many paid services. AssetForge stays the producer (brief, project bible, prompts, quality checks, Blender, Unreal import). See [ROADMAP.md](ROADMAP.md).

### Added
- **ComfyUI workflow node** ("ComfyUI İş Akışı"): runs any ComfyUI workflow and passes its results on in the pipeline as images, 3D models, audio or animation. Optional inputs for prompt, image, model and audio; uploaded files go to ComfyUI's input folder (3D models under `3d/`). BVH output is turned into FBX with Blender for Unreal.
- AssetForge values reach the workflow through node titles: `AF:prompt`, `AF:negative`, `AF:seed`, `AF:seconds`, `AF:image`, `AF:model`, `AF:audio`. Without titles, the sampler's positive and negative text and a single Load Image / Load 3D / Load Audio node are found automatically. The old `{{PROMPT}}` placeholders still work. Output nodes titled `AF:anim` (or `AF:model` …) decide the output type; otherwise the file extension does.
- **Comfy account key** (Settings → Local tools → ComfyUI) for partner nodes such as Meshy, Tripo, Rodin, Hunyuan3D and ElevenLabs. Partner nodes are paid with Comfy credits.
- Live progress from ComfyUI while a workflow runs, and a **Test connection** button that shows the ComfyUI version and GPU. The diagnostics file includes whether ComfyUI is reachable.

### Changed
- The ComfyUI image node uses the same runner: clearer errors when a workflow is rejected (which node, which input, and a hint when a custom node is missing), a message when a UI-format file is chosen instead of the API format, seeds that change between quality-check retries, and canceling a job removes it from ComfyUI's queue without stopping other work there.

### Fixed
- The animation quality check no longer fails on clips that have only an FBX file; it notes that the motion could not be measured.

## [0.4.7] - 2026-11-03

### Fixed
- **Quick connect** no longer waits silently when the copied text is not recognized. If what you copied does not look like that service's key (for example a password copied while logging in), the tile says so and shows how the key should start. Keys copied together with other text, such as `MESHY_API_KEY="msy_…"` or with quotes and line breaks, are now found inside it.
- A key that failed only because of a network problem is tried again when you copy it again; before, it was ignored for the rest of the attempt. A key the service rejected now gets a clear message instead of being ignored.
- After a failed check the tile keeps showing that AssetForge is still waiting, instead of offering "Connect" again while the clipboard is still being watched.

### Added
- **"Panodakini dene"** button while quick connect is waiting: checks whatever is in the clipboard right away, even if its format is not recognized.
- Quick connect steps are written to the log file (never the key itself), so a diagnostics file shows where a connection got stuck.

## [0.4.6] - 2026-11-03

### Added
- **Animation quality check:** the Quality Check node now reads the generated BVH and measures foot sliding, feet sinking into the floor, jitter and single-frame pops, plus how closely the clip matches the requested speed, direction, turn angle and loop seam. Idle and aim clips must stay in place. Thresholds were tuned on NVIDIA Kimodo's own demo motions. Runs locally, no service cost.
- **Audio quality check:** for WAV output it measures silence, clipping, loudness, silence at the start, length against the requested duration, and for loops the seam (clicks and level jumps). Engine sound sets are judged by their weakest file.
- **Automatic retry for animation:** when a clip fails the check, Kimodo generates it again with a different seed and with the fix added to the motion text (for example "feet stay planted on the ground"). Sound effects get the fix through the prompt engine as before.
- The animation, sound effect and engine sound templates now include a Quality Check step (animation retries up to 2 times, sounds once). New projects get them automatically; existing pipelines can add the node by hand.
- Animation Studio shows a **Quality score** chip on each clip, with the problems in its tooltip and the measurements next to the existing ones.

### Fixed
- The Quality Check node gave animation and audio results a 10/10 pass without looking at them. They are now measured, and a bad result sends feedback for a retry.

## [0.4.5] - 2026-11-03

### Added
- **New installer design** in AssetForge's colors: a dark welcome and finish page with the logo and the app's orange gradient, a dark header strip on every page, and its own uninstaller artwork. The installer follows the Windows language (Turkish or English).
- **Setup options page:** choose whether to add a desktop shortcut (the Start menu entry is always added and shows up in Windows search). The page explains how to pin AssetForge to the taskbar; Windows does not let installers pin apps by themselves.
- **Taskbar integration:** right-clicking the pinned icon offers Workshop, Library, Animation Studio, Jobs and Settings, and opens that page directly (also when the app is already open). While pipelines run, the taskbar icon shows their overall progress (red when a job fails) and flashes when a job finishes in the background.
- Uninstalling asks whether to also delete settings, encrypted API keys and logs (default: keep them). Projects and generated assets are never deleted.
- **Version archive:** `versions/` keeps every release in its own folder with its installer, source code zip and release notes, so you can go back to any version. `npm run versions -- --download` fills it from GitHub Releases, and `npm run dist` archives each new build. See [versions/README.md](versions/README.md).
- `npm run installer:art` regenerates the installer images from `scripts/installer-art/art.html`.

## [0.4.4] - 2026-11-03

### Security
- The app window now runs in Chromium's sandbox, with a stricter Content Security Policy (no remote images, scripts or connections; no plugins, frames or forms). The app cannot be navigated away from its own page, cannot open other windows or embed web views, and denies camera, microphone, location and notification requests. Links open in the browser only when they are `https` or local.
- Opening files from the interface is limited to the project folder; programs and scripts (`.exe`, `.bat`, `.ps1`, `.lnk` …) are shown in Explorer instead of being run. The preview protocol's folder check no longer accepts sibling folders with the same name prefix.
- The installed app turns on Electron fuses: no `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` or inspector flags, code is loaded only from `app.asar`, and the archive's integrity is checked at startup.
- MCP server: the token is compared in constant time, request bodies are limited to 8 MB, and request text is decoded correctly when a multi-byte character is split across chunks.
- No known vulnerabilities left in shipped dependencies: `exceljs` and its old `archiver` / `minimatch` / `uuid` chain (9 moderate advisories) are replaced by a small built-in .xlsx reader. CI now runs `npm audit` on shipped packages. The app ships 125 npm packages instead of 288.

### Added
- Log file at `%APPDATA%\AssetForge\logs\main.log` (rotated at 2 MB). It records errors from the app and the interface, crashed or unresponsive windows and failed child processes. API keys, tokens, OAuth codes and your user name are masked.
- Settings → About → **Problem report**: "Tanılama dosyası kaydet" saves a diagnostics file to attach to a GitHub issue (versions, Windows, CPU, RAM, GPU, a settings summary without key values, Kimodo setup state and the latest log lines). "Günlük klasörünü aç" opens the log folder. The bug report form asks for this file.
- Only one AssetForge window runs at a time; opening it again brings the existing window to the front instead of starting a second copy that fights over the MCP port and settings file.

### Fixed
- Images pasted or dropped into the Brief and Producer chats now show their previews (the old Content Security Policy blocked `blob:` images).
- CSV import handles quoted fields with commas, semicolons, line breaks and `""` escapes, and detects the separator from the header row.
- Old `.xls` files get a clear message asking to save as `.xlsx`.
- Settings are saved atomically, so a crash while saving cannot leave a broken `settings.json`. If the file is ever unreadable, it is backed up as `settings.broken-<time>.json` instead of being silently replaced, so keys and paths can be recovered.

### Changed
- Updated three.js to 0.187, Vitest to 5, and the GitHub Actions to checkout v7, setup-node v7, setup-python v7 and action-gh-release v3.

## [0.4.3] - 2026-11-03

### Changed
- **License: AssetForge is now free and open-source software under the GNU AGPL-3.0** (`AGPL-3.0-only`), with a commercial license available for closed-source use of the code ([COMMERCIAL.md](COMMERCIAL.md)). Everyone, including studios, can use the app and its generated assets commercially. Versions up to 0.4.2 remain under the PolyForm Noncommercial License 1.0.0.
- Every source file carries an `SPDX-License-Identifier` header, checked by a test.
- The installer shows the AGPL-3.0 and installs `LICENSE.txt` and `THIRD_PARTY_NOTICES.md` next to the app. Settings → About links to the license, third-party notices and commercial license.

### Added
- `THIRD_PARTY_NOTICES.md`: terms of the AI services (Claude, Meshy, ElevenLabs, OpenRouter), licenses of the local models and tools (NVIDIA Kimodo and its model weights, Meta Llama 3, Blender, ComfyUI, Unreal Engine) and the 288 npm packages shipped with the app. It is generated from `package-lock.json` (`npm run notices`) and CI fails if it is out of date.
- Contributor docs: `CONTRIBUTING.md`, `CLA.md` (contributor license agreement for dual licensing), `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1) and `SECURITY.md` (private reporting and the app's security design).
- GitHub issue forms for bugs and feature requests (English / Turkish), a pull request template with the CLA checkbox, and Dependabot for npm and GitHub Actions.

## [0.4.2] - 2026-11-03

### Added
- Automated tests (Vitest, 92 tests): pipeline graph ordering and cycle detection, integrity of every built-in pipeline template (node types, ports, port types, required inputs), animation system catalogs and production order, Kimodo root paths (direction, speed, turns, stops, pivots), request building, WAV headers, image sniffing and quick-connect key detection.
- `npm run check` runs typecheck, lint, format check and tests in one go; CI and the release workflow run the same checks, plus `ruff` for the Blender / Unreal / Kimodo Python scripts.
- Code style is enforced: oxlint, Prettier, `.editorconfig` and `.gitattributes` (LF line endings).

### Fixed
- Error messages from Claude, OpenAI-compatible providers and pipeline nodes now keep the original error as `cause`, so logs show the real reason.
- Removed unused imports and dead code in the Python scripts and the assistant.

## [0.4.1] - 2026-11-03

### Added
- Quick connect in Settings: one click opens each service's sign-in / API key page (Claude, Meshy, ElevenLabs, Hugging Face). The copied key is picked up from the clipboard, verified against the service and stored encrypted; the clipboard is then cleared.
- OpenRouter sign-in: "Giriş yap ve bağlan" runs OpenRouter's OAuth (PKCE) flow, so you only approve in the browser and the provider is added with its key automatically.

### Changed
- Settings is split into categories (Accounts & API, AI models, Project, Local tools, Animation, Unreal Engine, MCP, About) with a searchable side menu. It remembers the last category and opens Accounts & API first when a key is missing.
- GitHub release notes now come from the matching CHANGELOG.md section, and `npm version` updates the version in the READMEs, ROADMAP and llms.txt automatically.

## [0.4.0] - 2026-11-02

First public alpha.

### Added
- Animation systems: Sequence, Anim Montage, Blend Space 1D/2D, jump state machine, Aim Offset and Motion Matching (26-clip dance card, Pose Search Schema and Database built automatically in UE5).
- Kimodo constraints: frame-by-frame root path and pose matching between neighbouring clips.
- Seamless loop extraction from foot contacts, measured speed/direction/turn, L/R sync markers.
- Version number shown in Settings.
- Release workflow: pushing a `v*` tag builds the Windows installer and publishes a GitHub Release.
- README in English, Turkish, Spanish and Simplified Chinese, plus ROADMAP and CHANGELOG.

### Changed
- License: PolyForm Noncommercial 1.0.0 (free for personal and educational use, no commercial use).
- Generic defaults for everyone: Kimodo models go to the app data folder by default, and examples no longer use personal paths.

### Fixed
- The `FORGE_PROJECT_DIR` development override is no longer written to the saved settings.

## [0.3.0] - 2026-11-01

### Added
- Producer agent (Ctrl+J) with 20 tools and confirmation for paid or irreversible actions.
- Provider layer: Claude, any OpenAI-compatible or Anthropic-compatible endpoint, with a model per role.
- MCP server (`http://127.0.0.1:9560/mcp`) and MCP client for external servers.

## [0.2.0] - 2026-11-01

### Added
- Launcher-style UI: Workshop, Library, Animation Studio.
- Brief chat with an AI director and production kits.
- NVIDIA Kimodo text-to-motion with native Windows and WSL2 backends, BVH preview, Manny bone naming and UE retargeting.
- Dynamic engine sound (ElevenLabs RPM layers into a MetaSound).

## [0.1.0] - 2026-11-01

### Added
- Node-based pipeline editor, runner and QA retry loop.
- Meshy, ElevenLabs, ComfyUI, Blender and Unreal Engine 5 integrations.
- Project bible, spreadsheet import and the prompt engine.

[Unreleased]: https://github.com/HErkanuzun/AssetForge/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/HErkanuzun/AssetForge/releases/tag/v0.4.0
