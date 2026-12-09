# Make your first asset

## 1. Describe it in the Workshop

The **Workshop** asks "What shall we make?". Type an idea ("a rusty pickup driving through the desert"),
drop a reference image, or click a tile under **What kind of thing?**.

The director needs a language model. If none is connected yet, the button reads **Connect a language model
first** and opens **Settings → Accounts and API**; see [Connect services](install.md#connect-services).

The AI director replies with a few clickable questions: style, colours, polygon budget, size, game world.
Pick answers or type your own. While you talk, the **Brief card** on the right fills in (style, category,
size, material, polygon budget, colour palette) and a **Production kit** appears: the model plus everything
that belongs with it, for example engine sound, door and impact sounds, dust VFX, damage variants and
animations. Untick what you don't need.

Under the text box, **Guided** (the default) lets the director ask step by step. **Auto** is for when you have
written everything at once: the director fills the gaps itself and builds the kit without asking. The same switch is
at the top of the chat, and **You decide the rest** under a question lets the director finish. To have everything
match your game's look, use the **Introduce your game** card first; see [Your game's design language](game-style.md).

**Send to production** adds the kit to the Library and queues it. Briefs are saved; the Workshop lists them
as drafts, ready or sent to production, and you can reopen any of them.

## 2. Follow production

**Production** (the queue) shows every job with its pipeline steps, live log, outputs, triangle counts, a
3D preview, renders and the quality report. Jobs run in the background; you can keep working or close the
window if the web server keeps AssetForge in the tray.

When production starts, a small **production window** appears in the bottom-right corner on every page: how
many jobs are done, the running job and its steps as they follow one another, and what is up next. Click it
and it grows into the queue; the minimize button in the queue shrinks it back into the corner and returns to
the page you were on. Hiding it does not stop production.

How many jobs run at once and how many independent steps of one job run in parallel is set in **Settings →
General and project** (**Concurrent jobs**, **Parallel steps per job**). With **Node cache** on, a step that
runs again with the same input reuses its earlier result instead of paying for it again.

## 3. The Library

The **Library** keeps every asset with its preview, as a **Gallery** or a **Table** (the asset list). In the
table you can edit an asset's kind, category, size in metres, triangle budget, colour / material, priority
and design note, then:

- **Generate** runs the selected assets with their suggested pipeline (or one you pick).
- **Batch generate…** runs many assets as one batch, with an estimate of credits and time, an optional
  budget cap and a report at the end. If a pipeline in the run needs a service that is not set up (a Meshy
  or ElevenLabs key, Kimodo…), the window says so as soon as it opens, with a button to fix it.
  **Regenerate failed ones** retries what failed.
- **Import Excel / CSV** reads an existing asset list. Palette and material sheets go into the Project Bible.
- **New asset** adds an empty row; **Add with AI** writes new rows for you (see [Fill with AI](#fill-with-ai)).
  In an open asset, **Fill** improves its design note, size and budget, and **Remove from list** deletes the row
  (generated files stay on disk).

## 4. The Project Bible

Everything AssetForge writes follows the **Project Bible**: art direction, realism, mood words, forbidden
things, palette, material library, audio direction, voice cast, and **technical rules** (default triangle
budget, texture resolution, texel density, naming prefixes, Unreal content root, master material).

**Category rules** set per-category style notes, triangle budget, collision type, LOD ratios and material
(opaque, alpha-masked or foliage with wind). **Fill from PDFs** reads your GDD or world handbook and fills
the Bible with Claude.

### Fill with AI

The **✨ Fill with AI** buttons fill a form or add rows to a list from one sentence. They are on the Project
Bible (identity, technical rules, category rules, palette, material library), the Asset List (add rows, or
fill one asset) and the World page (factions, regions, the selected region).

1. Say what you want, e.g. "a vehicle-focused survival game in post-apocalyptic Anatolia". Leave it empty and
   the AI picks the best options itself from your Project Bible, design and lists.
2. If **Ask me questions first** is ticked, the AI may ask 1-4 short multiple-choice questions about decisions
   it can't settle alone. The recommended answer is selected; you can type your own, or press **You decide**.
3. A preview shows each suggested value next to the current one (or each new row). Only what you tick is
   applied, and nothing is saved until you save the project as usual.

The engine (Claude Code or Codex with your subscription, or the API set in Settings) is chosen at the bottom of
the window and remembered.

## 5. Into Unreal

Most pipelines end with an Unreal import step: with the Unreal Editor open and Python Remote Execution on,
assets land in your project under the content root from the Bible, with LODs, collision, material instances
and sounds set up. See [Unreal Engine](unreal.md).

Next: [Pipelines and quality checks](pipelines.md).
