# Animation

AssetForge generates human motion from text with **NVIDIA Kimodo**, running locally on your GPU, and turns
clip sets into complete Unreal animation systems.

## Set up Kimodo

Open **Animation**. The service panel installs Kimodo (native Windows with Python + CUDA by default, or WSL),
downloads the models (about 25 GB; move them to a big drive under Settings → Animation) and starts the
service. Kimodo uses a Llama-3 text encoder, so you need a Hugging Face token and must accept the Llama-3
license once (Settings → Accounts and API shows the link).

Until Kimodo is installed, the page says what is still missing: under **Generate** on *Single clips*, and in a
strip at the top of *Systems* with **Show setup**. Nothing is queued until the steps are done. If the install
folder's disk has less than 30 GB free, the panel warns you before you install, so move the folder first. Once
Kimodo is installed you do not need to press **Start**: a generation starts the service itself and waits for it
(the first start downloads models and can take a few minutes).

## Single clips

Pick a character (a rigged character asset), then **New clip**: describe the motion, choose **Loop**,
**In place** or **Raw** root motion, and **Generate**. **Split into segments with Claude** breaks a longer
action into 2–10 second segments. Clips are made on Kimodo's skeleton, renamed to UE5 Manny bones with root
motion in Blender, and retargeted to your character in Unreal.

## Animation systems

The **Systems** tab builds whole, synchronized clip sets:

| System | What you get in Unreal |
|---|---|
| Single sequence | One Anim Sequence |
| Anim Montage | Actions that start and end in the idle pose |
| Blend Space 1D | Speed blend with measured clip speeds |
| Blend Space 2D | Direction × speed |
| Jump state machine | Start → loop → land with matched poses |
| Aim Offset | Mesh-space additive poses |
| Motion Matching | A 26-clip dance card, a Pose Search Schema (trajectory + feet / pelvis) and a filled Pose Search Database |

Workflow: **1. Pick a system** (each card explains what it is, when to use it, how professionals do it, what
AssetForge automates and its limits). **2. Adapt**: give a style subject ("a tired soldier") and optionally
**Adapt with AI** to tune speeds, prompts and clips for your character. **3. Generate**: clips are produced in
pose-matching order (idle and loops first, then transitions). **4. Set up in Unreal**.

## What makes the clips usable

- **Seamless loops** are cut from left-foot plant to left-foot plant using Kimodo's foot contacts, and the
  remaining seam error is spread across the clip.
- **Measured motion:** real speed, direction and turn rate are measured and written into the Blend Space;
  L/R foot sync markers are added for blending.
- **Pose-matched transitions:** start, stop, turn and pivot clips are generated with their first and last
  frames locked to the neighbouring clip's pose, along a frame-by-frame root path.
- **Quality check:** foot sliding, floor penetration, jitter, speed and direction. A failing clip is
  regenerated with a new seed.

The Producer and MCP clients can do all of this too (`create_anim_system`, `produce_anim_system`,
`build_anim_system`); see [MCP tools](../reference/mcp.md).
