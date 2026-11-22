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
   (animation retries with a new seed), up to the node's retry limit.
7. The Unreal export imports the result.

Each step records which service, model, workflow and seed it used. That feeds the
[license ledger](release.md#license-ledger-and-commercial-mode).

## Commercial mode

With **commercial mode** on (on the Release page), a pipeline that would use a service or model
whose license forbids commercial use does not start. Conditional licenses become warnings on the job.
