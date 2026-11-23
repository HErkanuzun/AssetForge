# Unreal Engine

AssetForge drives the **open Unreal Editor** with Python. No plugin is installed into your project and your
`.uproject` is not changed; AssetForge only creates assets under its content folder. Project config is only
written when you ask (Game Data → Test level → start map).

## Connect

1. **Edit → Plugins → Python Editor Script Plugin**: enable it and restart the editor.
2. **Project Settings → Plugins → Python → Enable Remote Execution**: tick it.
3. Open your project, then press **Find Unreal** under **Settings → Unreal Engine**. The Workshop's Setup panel
   shows it as connected.

With several editors open, set **Settings → Unreal Engine → Target project** to the project name that **Find
Unreal** shows (for example `KirilmaProto`). Commands then go only to that editor, and AssetForge refuses to run
them anywhere else, including over MCP.

If Remote Execution cannot be reached, AssetForge can use Unreal's MCP server instead (address under
Settings → Unreal Engine). Features built on Unreal 5.8's toolsets (UMG widgets, gameplay Blueprints) need
those toolsets enabled in your project (Edit → Plugins).

## What gets created

Everything goes under the **UE content root** from the Project Bible (for example `/Game/AssetForge`):

- **Static meshes** with LODs, collision (simple, convex or complex per category), optional Nanite, pivot on
  the ground at real-world scale, and a material instance of an AssetForge master material
  (`M_AF_Standard`, `M_AF_Masked`, `M_AF_Foliage` with wind, `M_AF_FX` for effects) or your own master
  material from the Project Bible.
- **Skeletal meshes** with Manny bone names, LODs, IK Rig and retargeting.
- **Textures** with PBR maps (normal, ORM).
- **Sounds** with sound classes, attenuation and concurrency; MetaSounds for dynamic engine sound and
  adaptive music; subtitles.
- **Animations** and animation systems (Blend Spaces, Aim Offsets, Montages, Pose Search).
- **VFX** flipbooks with Niagara systems, **UI** textures and Paper2D sprites.
- **World**: terrain meshes, scattered instances and environment settings in the open level.
- **Game data**: Data Assets, a dialogue StringTable, gameplay Blueprints and UMG widgets.
- **Test level**: a playable grey-box map with the gameplay templates, a NavMesh and the AssetForge GameMode
  ([Test level](game.md#test-level-unreal)).

Scripts run in their own Python namespace, which is cleared afterwards, so AssetForge does not keep your
assets "in use". Level changes (environment, scatter) are not saved for you, so you can review and undo them. The test level
is AssetForge's own map and is saved.

## Tips

- Unreal renders slowly while it is in the background. For screenshots and trailer renders, AssetForge
  turns off "Use Less CPU when in Background" in memory and restores it afterwards.
- Packaging uses what is saved on disk; save all before **Release → Game build**.
