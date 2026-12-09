# Pipelines and quality checks

Every asset is produced by a **pipeline**: a graph of nodes such as *Asset → Prompt Engine → Meshy Text→3D →
Blender Cleanup → Quality Check → Unreal Export*. Open **Pipelines** to see and edit them.

## Ready-made pipelines

AssetForge comes with pipelines for characters, creatures, vehicles, weapons, props, PBR textures, sound
effects, dynamic engine sound, music, VFX sprites and flipbooks, icons and UI art, modular building kits,
terrain, key art and animation. Each asset kind has a suggested pipeline; the asset table shows it and you
can override it per asset. New ready-made pipelines added by an update appear in existing projects
automatically.

## Editing

- Drag nodes from the palette, connect an output to an input of the same kind (model → model, image →
  image…), and set each node's options in the side panel.
- **Copy this pipeline** before changing a ready-made one, or start from **+ New pipeline…** (empty or from a
  template).
- **Run** asks which assets to generate.

Every node type, with its inputs, outputs and settings, is listed in the [node reference](../reference/nodes.md).

## Before a run: what it needs

Each pipeline knows what its nodes need: a language model (prompts and the visual check), Meshy, ElevenLabs,
an OpenAI image or voice service, ComfyUI, Blender, Kimodo or a Hugging Face key. Before anything is queued,
AssetForge checks them. If something is missing, a window lists it with what it is for and a button that goes
to where it is set up (**Connect** highlights the service in Quick connect, **Install Kimodo** opens the
Kimodo box), so a job does not fail halfway through. **Start anyway** runs it regardless. The open pipeline
shows the same list in a strip above the canvas. Unreal is optional: without a project the files stay in the
output folder. The Producer, MCP clients and the web version get the same answer instead of a failed job.

The AI engine lists in the studios (Claude Code, Codex, API) mark an engine that is not installed or not
signed in, and a studio opens with one that works.

## How a run works

1. Nodes run in dependency order. Independent branches (for example the 3D model and its sounds) run at
   the same time, up to **Parallel steps per job**.
2. The **Prompt Engine** writes a service-specific prompt from the Project Bible, the asset's description and
   the target service's rules.
3. Generation nodes call the service (Meshy, ElevenLabs, ComfyUI, Kimodo, an OpenAI-compatible API, a custom
   backend or any HTTP API).
4. Processing nodes clean up in Blender: scale to the asset's real size, put the pivot on the ground, LODs,
   collision, PBR maps from the albedo, icons, flipbooks, audio loudness and loops.
5. The **Quality Check** scores the result. Technical checks (triangles, UVs, size, non-manifold edges, open
   edges), an AI vision review of rendered previews, animation checks (foot sliding, floor penetration,
   jitter, speed, direction) and audio checks (silence, clipping, loudness, loop seams).
6. If the score is too low, the prompt is rewritten with the feedback and the pipeline runs again
   (animation retries with a new seed), up to the node's retry limit. No retry is made when the reviewer
   says a better prompt cannot fix the issue (for example the hidden back of a single-image 3D model) or
   when a measured technical check fails (triangle budget, UVs): that would only spend credits.
7. The Unreal export imports the result.

Each step records which service, model, workflow and seed it used. That feeds the
[license ledger](release.md#license-ledger-and-commercial-mode).

## Quality settings and the model scorecard

**Settings → Quality** sets the quality rules for every pipeline at once, per production kind (3D model,
2D image, texture, sound, music, animation, VFX):

- **Failures in a row**: when jobs started together keep failing the quality check, the rest of that kind
  is not started. With the default of 3, if the first three of ten models fail, the other seven do not
  spend credits. A passing job resets the count. 0 turns it off.
- **Threshold**, **Retries** and **If not met** override the pipeline's Quality Check step. *Keep the best*
  finishes the job with the highest-scoring try and a warning instead of throwing the work away.
- **What the reviewer weighs**: strictness (lenient, balanced, strict), which criteria matter most or not
  at all (brief, palette, proportions, style, technical, cleanliness) and a free note.
- **Set it up with AI**: describe what you want ("be lenient with sounds, stop 3D after 2 failures") and
  Claude suggests the changes. You see the list of changes before applying them.

Every quality check is recorded in the **model scorecard**: each model's average score, pass rate, trend,
how it does per requested style (photoreal, stylized, pixel art, low poly) and the issues it runs into most.
A struggling model gets a suggestion: a model that did better on the same kind of work, or one you have not
tried yet. The **capability map** shows what each generator can make (2D, 3D, texture, audio, animation) and
its known limits; it is a starting point, and the scorecard from your own results is what counts.

For concept images that are turned into 3D, the image is drawn in the asset's own proportions (a 4 m × 3 m
wall at 4:3) on a background that contrasts with the object, so background removal does not cut holes in
light-colored surfaces.

## Closing while work runs

Closing AssetForge first saves your last change. If nothing is running, it closes at once. If jobs are running
or queued, a build or trailer is being made, or an AI, Unreal or ComfyUI task is still going, it asks first and
lists what would stop halfway:

- **Cancel** keeps AssetForge open.
- **Close when done** closes AssetForge by itself when the last job finishes. A note in the corner shows it is
  waiting; its **Cancel** button keeps AssetForge open.
- **Close anyway** closes now. The running jobs stop halfway.

A job that stopped because AssetForge closed shows as cancelled the next time you open it ("Stopped halfway
because AssetForge was closed"). Run it again from **Jobs**; finished steps come from the cache.

While the web server is on, closing the window does not stop anything: AssetForge keeps running in the
notification area. **Quit** in its menu asks the same question.

## Commercial mode

With **commercial mode** on (on the Release page), a pipeline that would use a service or model
whose license forbids commercial use does not start. Conditional licenses become warnings on the job.
