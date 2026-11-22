# Make your first asset

## 1. Describe it in the Workshop

The **Workshop** asks "What shall we make?". Type an idea ("a rusty pickup driving through the desert"),
drop a reference image, or click a tile under **What kind of thing?**.

The AI director replies with a few clickable questions: style, colours, polygon budget, size, game world.
Pick answers or type your own. While you talk, the **Brief card** on the right fills in (style, category,
size, material, polygon budget, colour palette) and a **Production kit** appears: the model plus everything
that belongs with it, for example engine sound, door and impact sounds, dust VFX, damage variants and
animations. Untick what you don't need.

**Send to production** adds the kit to the Library and queues it. Briefs are saved; the Workshop lists them
as drafts, ready or sent to production, and you can reopen any of them.

## 2. Follow production

**Production** (the queue) shows every job with its pipeline steps, live log, outputs, triangle counts, a
3D preview, renders and the quality report. Jobs run in the background; you can keep working or close the
window if the web server keeps AssetForge in the tray.

How many jobs run at once and how many independent steps of one job run in parallel is set in **Settings →
General and project** (**Concurrent jobs**, **Parallel steps per job**). With **Node cache** on, a step that
runs again with the same input reuses its earlier result instead of paying for it again.

## 3. The Library

The **Library** keeps every asset with its preview, as a **Gallery** or a **Table** (the asset list). In the
table you can edit an asset's kind, category, size in metres, triangle budget, colour / material, priority
and design note, then:

- **Generate** runs the selected assets with their suggested pipeline (or one you pick).
- **Batch generate…** runs many assets as one batch, with an estimate of credits and time, an optional
  budget cap and a report at the end. **Regenerate failed ones** retries what failed.
- **Import Excel / CSV** reads an existing asset list. Palette and material sheets go into the Project Bible.

## 4. The Project Bible

Everything AssetForge writes follows the **Project Bible**: art direction, realism, mood words, forbidden
things, palette, material library, audio direction, voice cast, and **technical rules** (default triangle
budget, texture resolution, texel density, naming prefixes, Unreal content root, master material).

**Category rules** set per-category style notes, triangle budget, collision type, LOD ratios and material
(opaque, alpha-masked or foliage with wind). **Fill from PDFs** reads your GDD or world handbook and fills
the Bible with Claude.

## 5. Into Unreal

Most pipelines end with an Unreal import step: with the Unreal Editor open and Python Remote Execution on,
assets land in your project under the content root from the Bible, with LODs, collision, material instances
and sounds set up. See [Unreal Engine](unreal.md).

Next: [Pipelines and quality checks](pipelines.md).
