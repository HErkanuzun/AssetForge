# Map Table

The **Map Table** (Design & Story → Map Table) is where you design the game map itself: the land, the water,
which region is where, which areas the player can enter at which point of the story, and where the story
moves on. When it is ready, one click builds it in the open Unreal level.

The Map Table runs in the desktop app; heightmaps are large files.

## Start a map

- **New map** starts a 2 km map (or **Large map**, 4 km). Change the edge length, the height range (from the
  lowest to the highest point), the resolution and the sea level in the **Map** tab.
- **Generate terrain** makes a starting landscape: hills, mountains, an island, a coast with the sea on one
  side, an archipelago, a basin with a lake in the middle, plains, a valley running through, or a canyon cut
  into a plateau. The seed gives the same land again; **Roughness** adds detail and **Erosion** lets rain
  carve the valleys and sharpen the ridges. With **Also make rivers and lakes** on, the rivers are found
  where the water gathers on the new land and the deep hollows on their way become lakes; this replaces the
  rivers and lakes the map had. The island, coast and archipelago shapes also set the sea level.
  **4 ideas** shows four small previews of the shape; click one to make the full map from it. **Ctrl+Z**
  undoes a generation together with its rivers, lakes and sea level.
- **Import** takes a map you already have:
  - a **grayscale or 16-bit heightmap** (PNG, R16 or RAW) becomes the terrain as it is. *Invert* turns dark
    into high; *Stretch to full range* uses the whole height range;
  - a **drawn colour map** (a sketch, a fantasy map, a map from your design document) is split into its
    colours. For each colour you pick a terrain type (water, lowland, hills, mountain, peak, or ignore for
    text and lines) and, if you like, a region. The heights are made from those classes with natural noise,
    water areas sink below the sea and the regions are painted for you.

The resolution is an Unreal Landscape size: 505, 1009, 2017 or 4033 points per side. The list shows how many
metres one point covers.

## Generate a planet

**Generate a planet** makes a whole world in one go: a map several kilometres wide with its own climate,
biomes, mountains, sea, rivers, lakes and caves. Use it for a large open world, or make one map per planet
in a space game.

1. Pick a **type**: living world, ocean world, desert world, ice world, crystal world, volcanic world,
   airless moon or heavy world (high gravity). The preview shows the world you are about to make.
2. Change the **seed** for another world of the same type. The same recipe always gives the same world.
3. Set the edge length (up to 24 km), the highest mountain, how much of it is sea, the warmth, the erosion
   and how many rivers, lakes and caves you want.
4. Choose the **sun**. *Rises and sets* makes the north cold and the south warm. *Always in the same place*
   is for worlds that never turn: click the preview to place the sun; it gets colder as you walk away from it.
5. Arrange the **biomes** on the climate table: right is hot, up is wet. Drag a dot to give a biome a
   different climate; a larger patch on the table takes more of the land. Rename, remove or add biomes
   (up to 12). The first biome is the starting area.
6. Choose **what fills the sea**: water, ice, lava, acid, liquid metal or cloud. It colours the sea, the lakes
   and the rivers on the map.
7. **Create as a new map**. Your other maps are not touched.

Every biome has its own landform, not only its own colour: meadows roll gently, canyons cut a high plateau,
stone pillars stand in hundreds, dunes line up with the wind, volcanoes have craters, glaciers have
crevasses. The new map comes with:

- the biomes painted on the map and added to **World** as regions, each with its own colour;
- a landing site in the first biome, a landmark spot and two resource spots in every biome, and the highest
  peak as a lookout;
- **cave entrances** where a mountain is thick enough to hold a hall. The note on the point gives the size
  of the hall, the rock above it and the tunnel to the next cave. A Landscape cannot have holes under a
  roof, so build the cave itself as a separate mesh or level and put its entrance there.

The **Map** tab shows the planet's gravity, day length and danger. They are notes for your game and are
written into the exported map data. **Open its recipe** brings the settings back, to make a variation.

## Edit the land

| Tool | Key | What it does |
| --- | --- | --- |
| Select / move | V | Select and drag points, lakes and the corners of areas, roads and rivers |
| Raise, Lower | B, N | Push the ground up or down |
| Smooth | S | Soften steps and spikes |
| Flatten | F | Flatten to the height you first clicked (a plateau for a town) |
| Add roughness | J | Add natural unevenness |
| Paint region, Fill region | P, G | Paint a World region onto the map, or fill a closed area |

Size and strength are above the map. **Ctrl+Z / Ctrl+Y** undo and redo brush strokes. The wheel zooms,
right-drag or Space + drag pans. The map is saved two seconds after each stroke.

**Views:** *Terrain* (shaded relief with contour lines), *Regions*, *Height* and *Slope*. Slope shows where
the player can walk: anything steeper than 42° counts as a cliff.

## Water

- **Sea level** (Map tab): everything below it is sea.
- **River** (W) has two ways:
  - **Flow**: click high ground where the river should rise. The water runs downhill on its own, the
    deep hollows on its way fill up into lakes, and the river ends at the sea, a lake, another river or the
    map edge.
  - **Draw it myself**: click from the source to the mouth (Enter or double-click to finish), or hold and
    drag to draw it in one stroke.

  A river is drawn as a smooth curve through your points, with natural bends (**Meander** in the Selected
  tab; the source and the mouth stay put). It starts narrow and shallow at the source and widens towards
  the mouth: the width and depth you set are the values at the mouth. Its bed is carved into the land.
  Water deeper than 1.5 m cannot be walked through. **Reverse the flow** swaps the source and the mouth.
- **Lake** (L): click in a hollow. The lake fills everything below its water surface that is connected to
  that point.

**Roads** (R) are drawn the same way, by clicking or by dragging, and become smooth curves.

## Regions and biomes

Add the regions from the [World](world.md) page to the map and paint them. In Unreal the ground layers
(grass, forest floor, sand, snow, rock, mud, gravel, ash) are spread from them automatically: each biome has
its main layer, steep slopes become rock, shores become sand, river beds become mud and roads become gravel.

## Story stages and breaking points

The **Story** tab lists the stages of your story in order, for example *Awakening*, *After the break*,
*The north*. The first stage is open from the start.

A **breaking point** is the moment that moves the story on: put one on the map (O, then *Breaking point*)
and choose **the stage it opens when reached**. Every stage after the first needs one.

**Areas** (Z) are drawn as polygons and have:

- a **kind**: open, story-gated, level area, safe, dangerous or impassable;
- a **level range** (minimum and maximum player level);
- the **stage it opens at**, and whether it is **walled** until then (an invisible wall) or only warns.

**Points** (O) mark the spawn, story beats, NPCs, quests, settlements, camps, dungeons, bosses, landmarks,
vistas, fast travel, resources and secrets. A point has a stage, an order within the stage, a level and, if
you use [Game Data](game.md#game-data), a quest. A point can be the scene of a chapter from the
[Story Room](story.md), and an NPC point stands for one of your characters.

### Where can the player go?

Pick a stage in the bar under the map and turn on **Reach**. The map darkens what the player cannot reach
from the spawn at that stage (because of cliffs, deep water, walled or impassable areas). Areas that are not
open yet but not walled are yellow. Type a player level to see in orange where they are under-levelled.
Points of later stages are faded.

## Lay the story on the map

The lower half of the **Story** tab brings in the story you wrote elsewhere: the acts and characters from
[Game Design](game.md#game-design), the chapters from the [Story Room](story.md), and the quests, quest givers and
dialogue speakers from [Game Data](game.md#game-data). It lists which chapters, characters and quests are on
the map and which are not. **Place** puts a missing one: click the map where it happens.
If your project has several maps, something already placed on another map shows that map's name and does not
count as missing.

To place them all at once:

- **Place with AI** sends the AI a summary of the map (a coarse grid of water, cliffs and regions, the areas
  and the points already there) and your story. It returns the stages (one per act), a story point per
  chapter, a breaking point at the end of each act, an NPC point where each character is first met and a
  quest point per quest. Write a wish in the box if you have one, such as *keep the north closed until the
  last act*.
- **Auto place** does the same without AI, instantly: chapters in order outward from the spawn, a breaking
  point after each act's last chapter, characters next to the first chapter that names them, quests next to
  their giver or in their region.

You see the proposal on the map first, faded; **Apply** adds it, **Discard** throws it away. Points are moved
onto walkable dry land, and nothing that is already on the map is added twice. **Turn the acts into stages**
only renames the stages after your acts.

The check also warns when a chapter comes later in the story but sits in an earlier stage on the map.

### Play the story

**Play the story** (under the map) walks the story route from the spawn: the camera follows a marker along
the route, and at each stop a card shows the chapter, its summary, the NPCs standing there and the quest.
At a breaking point the card turns red, the stage switches and the areas it opens come into reach. Space
pauses, → skips to the next stop, Esc stops.

## The check

The **Check** tab looks at the whole map and lists what will go wrong in the game; click an item to jump to
it:

- no spawn, or a point under water or on a cliff;
- a story point the player cannot reach at its stage, and why;
- a breaking point that opens nothing, or its own or an earlier stage; a stage that nothing opens;
- an area that can never be reached, or level jumps between neighbouring areas;
- enemies from [Game Data](game.md#game-data) whose level does not fit the area's range.

It also draws the **story route** (from the spawn through the story points in order, around cliffs and walls)
and gives each stage's length and running time.

## Send it to Unreal

First choose **where it should go**:

- **Its own level** (the default): AssetForge creates `L_<Map>` next to the map's assets, with light and sky,
  builds the map there and saves it. Next time it opens that level and updates it. The level you were working in
  is not touched. If that level has unsaved changes, AssetForge stops and asks you to save it first, because
  opening another level would lose them;
- **The open level**: the map is built inside the level that is open in the editor. The tab shows its name and asks
  before it builds. If you want another level, open it in the editor first. The level is not saved. Ctrl+Z does
  not undo the map; **Remove from the level** takes it out and leaves the rest of the level as it was.

This is what gets built:

- a **Landscape** with the 16-bit heights and the paint layers, a layer material made for you, and the right
  size and height: 1 unit on the map is the size you set, the lowest point and the sea level are where you
  put them. In a World Partition level it is split into streaming proxies;
- a **sea** plane, **lake** planes and **river** surfaces with a water material;
- **areas** as volumes that are invisible in the game, with tags (`AF.Zone.Kind`, `AF.Zone.MinLevel`,
  `AF.Zone.OpensAt`, `AF.Zone.Walled`). Walled and impassable areas stop the player; the others only report
  overlaps, so your game code can show a warning or open the wall when the stage is reached;
- **points** as Target Points with tags (`AF.POI.Kind`, `AF.POI.Stage`, `AF.POI.Unlocks`, `AF.POI.Order`,
  `AF.POI.Quest`, `AF.POI.Chapter`, and `AF.NPC` with the character's name), in folders per kind;
- **roads** and the **story route** as splines;
- a **world map texture** (`T_<Map>_WorldMap`) for your in-game map screen.

Maps are built around the centre of the level, so AssetForge refuses to build a map where another one already is.

Sending again updates the same Landscape (or rebuilds it if the resolution changed) and replaces the other
actors.

**Only write the files** puts the same files in `maps/<id>/ue/` in your project folder: the heightmap, one
weightmap per layer, the world map, the water and area meshes and a JSON plan.

### The AssetForge Editor Helper

On Unreal 5.9 and later, Unreal creates the Landscape itself and no plugin is needed: the Unreal tab says so.

On Unreal 5.8, Unreal's Python cannot create a Landscape, so AssetForge brings a small editor plugin. The Unreal
tab shows whether it is loaded. **Install the plugin into the project** copies it into the project's `Plugins`
folder; restart Unreal once. Without it, the terrain is placed as a Nanite mesh with the world map as its
texture.
