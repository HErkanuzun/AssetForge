# World

The **World** page describes your game's universe as **factions** and **regions**, and turns each region into
assets and an Unreal level setup.

## Factions

A faction has a name, colours, a style and a short "who are they?". Regions owned by a faction get its
banner icon and a guard character among their suggested assets. **Suggest with AI** proposes factions that fit
the project ([Fill with AI](workshop.md#fill-with-ai)); the same button is on **Regions**, and **Fill this
region** completes the selected one.

## Regions

A region has a **biome** (desert, forest, jungle, snow, swamp, grassland, mountain, coast, volcanic, cave,
modern city, ancient ruins, sci-fi base), **time / weather**, **density**, faction, architecture and a
description.

**Suggested assets** for a region: ground textures, rocks in three sizes, plants, props, a modular building
kit, terrain, an ambience loop, sound effects, a VFX, an exploration music track and a creature. Each goes to
its own pipeline and carries the region context in its description. Add them to the **Asset List** and
produce them with a batch run.

## Terrain

The **Terrain** node generates a heightmap that fits the biome (ridged mountains, dunes, a volcano with a
crater, coastlines, terraced mesas, rolling hills, flat swamps) with erosion, in Blender. You get:

- a Nanite-ready terrain mesh (sea level at z = 0), imported into Unreal with complex collision;
- a **16-bit PNG heightmap** for Unreal Landscape plus the matching import values (resolution, X/Y/Z scale,
  Z location) in the job log;
- an RGBA layer mask (grass / rock / sand / snow), a colour map, a detail normal map and a relief preview.

## Set up the environment in Unreal

Sets the open level's sun angle, intensity and colour temperature for the time of day, sky atmosphere, sky
light, height fog by biome and volumetric clouds when needed. Existing actors are updated. The level is not
saved, so you can review the result first.

## Place in Unreal

Scatters the region's produced rocks, plants and props onto its terrain in the open level as instanced
meshes (HISM), and adds the terrain mesh if it is missing. Placement follows per-category rules (slope,
water, layer mask, spacing, scale, alignment to the ground, sinking); big rocks are sparse and small rocks
dense. Unreal traces each point onto the terrain. It runs as one undo step, does not save the level, and the
same seed always gives the same layout. Running it again replaces the region's previous scatter.

Plants use the `M_AF_Foliage` material, which sways in the wind (`WindIntensity`, `WindSpeed`, `WindWeight`)
and keeps leaves in the distance with Nanite's area preservation.
