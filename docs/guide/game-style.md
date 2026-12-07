# Your game's design language

AssetForge can learn how your game looks before the director makes anything. After that, every new character,
effect, sound and piece of music follows the same style, and the director asks the questions that fit your kind of
game.

## Introduce your game

The **Introduce your game** card in the **Workshop** offers two ways in:

- **I have a game**: give the game's name, genre and a few sentences about it, then upload images of its designs.
- **Start from scratch**: give the same details, pick a few looks (stylized low poly, hand-painted, cartoon,
  anime, semi-realistic, realistic PBR, pixel art, voxel, dark and gritty, cute and pastel) and, if you like, add
  inspiration images.

The genre picks a **genre profile**. It is guessed from what you type, and you can choose another one (see
[Genre profiles](#genre-profiles)).

### How many images

A single image only gives a guess at the style. Several images of different kinds show what they have in common. The
upload page asks for images in five groups:

| Group | Minimum | Suggested |
| --- | --- | --- |
| Characters and creatures | 2 | 3 |
| Environment and scenes | 1 | 3 |
| Items and props | 1 | 2 |
| Interface | 0 | 1 |
| Effects | 0 | 1 |
| **Total** | **4** | **10** |

In-game screenshots, concept art and model renders all work. Drop images onto a group or click **+**; a meter shows
how close you are to the suggested count. Up to 16 images are studied together. With fewer than the minimum it still
works, but the result is less reliable.

The images are copied into `style_refs/` in the project folder. Images larger than 1568 pixels are scaled down first.

## Check what it understood

**Learn the design language** sends the images to the vision model (set under **Settings → Accounts and API**).
After a minute or two, **Here's what I understood** shows:

- a short summary in your language and how sure it is;
- the colours it found;
- what the images did not show (for example "a character from the side"), with **Add images**;
- the **style sentence**, in English, that is added to every generation prompt;
- notes on shapes, colours, materials, lighting, detail density, proportions, interface, effects, and sound and
  music;
- a **Never** list, for example "photoreal skin pores, neon colours".

Every field can be edited. If something is wrong, write it in plain words, for example "characters are shorter and
chubbier; colours are more muted", and click **Re-learn with this fix**. Your correction counts for more than the
images.

Before saving, choose what happens to the **Project Bible**:

- **Fill empty fields**: art direction, realism, mood words, audio direction and the palette are filled only where they
  are empty.
- **Refresh all**: those fields are replaced.
- **Design language only**: the Bible keeps its own values.

The **Never** list is always added to the Bible's forbidden things.

**That's right, save** stores the design language in the Project Bible. From then on:

- every prompt the pipelines write includes it;
- every quality review compares assets against it;
- the director keeps its options inside it, for example three silhouettes in the same style rather than three
  different styles.

Click **Edit** on the Workshop card to change it later.

## Make things in this style

After saving, the wizard asks **What shall we make?** and offers two modes.

**Guided**: the director asks one question at a time, with clickable options, and skips what you have already told it.
It follows a list of topics for each kind of asset:

| You ask for | The director covers |
| --- | --- |
| Character or creature | Look and proportions, abilities, how it runs and moves, the animation set, effects and sounds. Each ability becomes an animation, an effect and a sound in the kit. |
| Music | Where it plays, the atmosphere, tempo and energy, instruments, loop or adaptive layers. Drop an animation from the Library and the tempo and hit points come from it. Ask for samples and the kit gets 2 or 3 contrasting short variations to choose from. |
| Sound effects | The moment, material and weight, how many variations, sample sounds. With an attached animation, the kit gets one sound per event (foot plant, swing, hit). |
| Visual effect | When it appears, shape and colour, one-shot or loop, the matching sound. |
| Vehicle | Type and look, complexity tier, surfaces, engine sound, damage. |
| Prop, weapon or building | What it is for, look and size, interaction, sounds and effects. |
| Animation | Which character, movement style, the clip list, loops. |
| Texture | Surface, style, scale and wear. |
| Interface, icon or key art | Screen or element, style, size and states. |
| Sprite or tileset | Pixel size, view, animation states and frames, palette. |

**Auto**: write everything at once. The director fills the gaps from the design language and the genre profile. It
then says in a few sentences what it decided, builds the kit and finishes the brief without asking. In Auto, clicking
a kind gives a template with those topics to fill in.

The same **Guided / Auto** switch is under the Workshop text box and at the top of every brief chat. Under any open
question, **You decide the rest** switches to Auto and lets the director finish.

## Genre profiles

The profile sets the ranges the director offers:

- triangle budgets;
- texture size;
- the base animation set for a playable character;
- the base sound and effect sets;
- which ready-made pipeline each kind of asset uses.

| Profile | Hero character | Props | Textures | Notes |
| --- | --- | --- | --- | --- |
| 2D / pixel / platformer | — | — | 1K | Characters and props become 2D sprites, environments tilesets; no 3D models or triangle budgets |
| Racing / driving | 30k–50k | 500–8k | 4K | Vehicles 60k–120k; always a dynamic engine sound, skids and dust per surface |
| Mobile / casual | 3k–10k | 200–3k | 1K | Readable silhouettes, punchy reward sounds and effects |
| Horror / thriller | 30k–60k | 500–10k | 2K | Ambience layers and stingers; creatures readable in the dark |
| Shooter (FPS / TPS) | 30k–50k | 1k–30k | 2K | Weapons are hero props with fire, reload and impact sounds and a muzzle flash |
| Open world / survival | 30k–50k | 300–8k | 2K | Low prop budgets, modular and tileable assets, footsteps for every surface |
| Top-down / isometric / strategy | 10k–25k | 300–5k | 2K | Silhouette and colour coding over surface detail |
| Cozy / life sim | 8k–20k | 200–4k | 1K | Farming, town and life-sim games: tool actions (hoe, watering can, harvest, fishing) each get an animation, a small effect and a gentle sound; no gore or harsh impacts unless you ask |
| Third-person action / adventure | 40k–60k | 1k–15k | 2K | Each ability gets an animation, an effect and a sound |
| General 3D | 25k–50k | 1k–15k | 2K | Used when no genre is given |

LODs are made automatically, so the budgets are for the full-detail mesh.

## Tips

- Mix kinds of images: a character, a scene and an item teach more than five pictures of the same character.
- One project has one design language. For a different game, use a different project.
- Starting from scratch? Make a few assets, then run **I have a game** with them to tighten the style.
