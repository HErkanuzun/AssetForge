# Animation

AssetForge generates human motion from text with **NVIDIA Kimodo**, running locally on your GPU, and turns
clip sets into complete Unreal animation systems.

## Set up Kimodo

Open **Animation**. Until Kimodo is installed, a strip at the top of both tabs says so; press **Install
Kimodo** on it. The **NVIDIA Kimodo** box then checks this computer before anything downloads:

- **Graphics card:** Kimodo needs an NVIDIA card with CUDA (the box shows its name and memory).
- **Disk:** the install takes about 25 GB. If the install folder's drive has less than 30 GB free, a button
  moves the folder to the drive with the most free space (for example *Install on D:*) in one click.
- **Hugging Face:** Kimodo uses a Llama-3 text encoder, so it needs a Hugging Face key with the Llama-3
  license accepted once. **Connect** opens the key page; **License** opens the license page.
- **Blender:** the generated motion is converted to FBX for Unreal in Blender.

Then press **Install Kimodo**. One button installs Python and PyTorch, NVIDIA's Kimodo repository and its
dependencies, checks the Hugging Face access and starts the service; the output is shown below and it takes
15–40 minutes depending on your connection. The big downloads do not wait for the Hugging Face key: if it is
missing, the install stops at the last step and says what to do. If the install stops for any reason, the same
button reads **Continue setup** and picks up where it stopped. The single steps are still listed below the
button for advanced use, and on the WSL2 + Docker way (Settings → Animation) you install them one by one.

Nothing is queued until Kimodo is installed. Once it is, you do not need to press **Start**: a generation starts
the service itself and waits for it (the first start downloads models and can take a few minutes).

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
