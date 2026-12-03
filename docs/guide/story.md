# Story Room

The **Story Room** is where you write your game's story: chapter by chapter on a **writing desk**, scene by
scene on a **cork board**, and as a shape on a **story loop**. The AI can draft, continue, expand and rewrite
with you; nothing changes until you pick how to apply a result, and **Undo** brings the previous text back.

The premise, themes, characters and acts from [Game Design](game.md#game-design) and the
[Project Bible](workshop.md#4-the-project-bible) go to the AI as context, so it keeps names and facts straight.

## Writing desk

The left column lists the chapters with their status (**Idea**, **Draft**, **Done**) and word count. The middle
is the page: a title, a short **plan** for the chapter (the AI writes from it) and the text. The right column
shows the cork board cards linked to this chapter: they are the scene plan.

The toolbar above the page:

| Button | What it does |
| --- | --- |
| **Write draft** | Writes the whole chapter from its plan, its cards and the end of the previous chapter. With text already there you choose **Append** or **Replace**. |
| **Continue** | Writes the next few paragraphs right after the last sentence. |
| **Expand** | Turns the chapter, or only the text you selected, into a richer scene: about twice as long, same events. |
| **Rewrite…** | Rewrites the chapter or the selection the way you ask ("darker", "first person", "shorter"). |
| **Summarize** | Writes the chapter's plan from its text. |
| **Focus** | Hides the side columns: only the page. |
| **Export** | Writes every chapter to `story/Story.md` in the project folder and opens it. |

Under the chapter list, **Generate next chapter** writes a whole new chapter that moves the story forward, and
**Plan chapters** proposes titles and plans for the next chapters. **Narrative voice** ("third person, past tense;
dry humour") is sent with every request.

Each request lets you add a wish ("end on a surprise", "600 words") and pick the AI: your Claude Code or Codex
subscription, or the API in Settings. You see the result before anything changes.

## Cork board

Pin index cards anywhere on a large cork board. Drag a card to move it, double-click to edit it. A selected card
shows a small menu: colour, the chapter it belongs to, edit, **tie a red string** to another card, delete. Click a
string to remove it.

Colours are a suggestion, not a rule: yellow scenes, pink character moments, blue setting and lore, green twists
and reveals, orange conflict, white open questions.

**Suggest cards with AI** proposes new cards (scenes, reveals, hard choices) that fit the story and don't repeat
the ones on the board. **Arrange by chapter** lines the cards up in one column per chapter. Use the zoom buttons
for an overview.

## Story loops

A story loop is the shape of your story as a ring of steps. Pick one:

- **Story circle**: eight steps; a character wants something, crosses into the unknown, pays for it and returns
  changed.
- **Hero's journey**: twelve stages, from the ordinary world to the return with the elixir.
- **Kishōtenketsu**: four parts, with a twist instead of a conflict.
- **Quest loop**: hook, goal, obstacle, choice, consequence, reward: good for side quests.

Click a step on the ring to write what happens there; filled steps light up and join. **Fill with AI** fills
every step for your story and keeps the good ones you wrote. **Turn into chapters** makes a chapter plan from the
loop and adds the chapters to the writing desk.

## In the browser

The Story Room also opens in the browser version: you can write, arrange cards and fill loops there. The AI and
export run in the desktop app.
