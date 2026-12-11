# Game design and game data

## Game Design

The **Game Design** page holds your design document in five tabs:

- **Overview:** core idea (the game in one sentence), player fantasy, audience / platform, design pillars and
  mechanics.
- **Loops:** gameplay and story loops drawn as flowcharts (action → challenge → reward → progress).
- **Story:** premise, themes, acts and plot, characters with their arcs.
- **UI:** screens (HUD, full-screen menus, popups) with their elements (text, button, bar, image, icon,
  list, input), data bindings such as `Player.Health`, and transitions between screens.
- **Unreal:** builds the UI in Unreal and teaches Unreal's AI agent about your game (below).

**Create with AI** / **Improve with AI** writes or improves a section from the Project Bible and asset list,
through the API or your Claude Code / Codex subscription. **Export and open the GDD** writes a Markdown design
document.

### Genre starter templates

**Genre starter template** (Overview) starts a project as third-person action, FPS, top-down, survival or
racing: pillars, mechanics, a core loop, five UI screens shaped for the genre, 10–13 starter assets with
suggested pipelines, and sample items and enemies. Only empty fields are filled; applying it twice adds
nothing.

### UI in Unreal (UMG)

On the **Unreal** tab, **Build the UI in Unreal (UMG)** turns every screen into a Widget Blueprint (`WBP_AF_<Screen>`) under
`<content root>/UI` with Unreal's UMG tools (the UMG Toolset plugin on 5.8, built in on 5.9). Buttons are wired (continue, restart, quit, back, open a
linked screen), menus pause the game and show the cursor, and every widget is a variable you can drive from
Blueprints. It also creates `BP_AF_HUD` (opens the HUD and main menu, pause on Esc / P) and `BP_AF_GameMode`
(inherits your default GameMode and uses that HUD; pick it in World Settings → GameMode Override). Existing
widgets are left alone; **Rebuild** recreates them.

**Teach the AI in Unreal** sends the design and naming rules to Unreal's agent as skills.

## Game Data

The **Game Data** page has four tables: items, enemies, quests and branching dialogue.

- **Fill from assets** creates items from weapons and item models, enemies from creatures and hostile
  characters (stats scaled by region), and a hunting quest per region with a conversation. Running it again
  only adds what is missing.
- **Write / balance with AI** writes and rebalances the selected tables from the Bible, design, story, world
  and assets. Existing rows are kept; a row with the same id is updated.
- Warnings point out broken links (unknown drops, quest targets, rewards, dialogue lines, assets).
- **Export to Unreal** creates a data class per table, a Data Asset per row and a localizable StringTable for
  dialogue (`ST_AF_Dialogue`). Mesh, icon and voice fields link to assets AssetForge already imported. CSV /
  JSON copies go to `<project>/gamedata/`.

### Dialogue map

The **Dialogue** tab opens as a **Map** (switch to **List** for the rows). Each line is a card colored by its
speaker, with its text, quest, event and choices; arrows show where each choice and each plain "next" leads. Cards
marked **Start** begin a conversation (a quest's first line or a line nothing points to); **Unreachable** cards are
only reached from each other.

- Drag from the dot on the right of a card or a choice onto another card to link them. Drop it on an empty spot to
  open a new line that follows it, with the same speaker and quest.
- Select a card to edit it in the side panel: id (arrows and quests follow a new id), speaker, text, choices and
  where each leads, quest and event. **+ Choice** turns a plain "next" into the first choice.
- Select an arrow or a card and press Delete to remove it; arrows into a deleted line are cleared.
- **Tidy up** lays every conversation out left to right, one under another. Cards you move stay where you put them.
- **Play** (or **Play from here** with a card selected) runs the conversation as the player sees it: lines appear
  as speech bubbles, your choices as replies, and events are shown as they fire.

## Gameplay templates (Unreal)

**Build in Unreal** creates and compiles gameplay Blueprints in the open editor:

| Blueprint | Behaviour |
|---|---|
| `BP_AF_Pickup` | Spins; on touch plays a sound, shows a message and disappears |
| `BP_AF_Door` | Opens when the player comes near, closes when they leave |
| `BP_AF_Breakable` | Takes damage and breaks with a sound |
| `BP_AF_DamageZone` | Damages anything inside it |
| `BP_AF_EnemyBase` | Patrols, sees (view cone + line of sight) and hears the player, chases, attacks, searches where it last saw them, returns home, reacts to hits and dies with a montage. Reads health, damage, speed and behaviour from its `EnemyData` asset. Needs a NavMesh |

`ItemData` / `EnemyData` fields are typed to the game data classes. Existing Blueprints are not changed;
**Rebuild** replaces them.

## Test level (Unreal)

**Build the level** (below the gameplay templates) creates a playable vertical slice, `<content root>/Maps/L_AF_Slice`:

- A 40 × 24 m grey-box floor with walls, and a middle wall whose gate is closed by `BP_AF_Door`.
- Sun, sky atmosphere, sky light and fog, a player start and a navigation mesh, so the enemy patrols. AssetForge
  rebuilds the navigation and waits for it before saving.
- Three pickups, two breakables, a damage zone and an enemy from the gameplay templates. Static meshes you imported
  into the content root go along the walls. A mesh named like a crate or barrel becomes the breakable's look, and
  one named like a coin, gem or potion becomes the pickup's look.
- World Settings → GameMode is `BP_AF_GameMode` when the UI was built, so Play opens the main menu, the HUD and
  pause on Esc / P.

Every actor it places is tagged `AF_Slice`. Building again only replaces those actors and keeps anything you added.
If the open level has unsaved changes, nothing happens, so your work is never lost. Tick **Make it the game and
editor start map** to set Project Settings → Maps & Modes (it writes `Config/DefaultEngine.ini`); a packaged build
then opens this level.

AssetForge tests this whole chain in a temporary blank project: import, game data, templates, UMG, test level,
playing in the editor (menu button, pickup, door, breaking, damage, patrol) and a packaged Win64 build.
