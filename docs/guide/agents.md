# AI agents and MCP

## The Producer (Ctrl+J)

The **Producer** is an assistant inside AssetForge. It knows which page you are on and which assets you
selected, and can look at the project, write and edit assets, read and update the Project Bible, start
pipelines, inspect jobs and previews, generate animations and run Python in Unreal. Anything that spends
credits, deletes data or changes Unreal shows **Approve / Deny** first. Chats are saved per project.

## Language models

Under **Settings → AI models**, choose the model for each role: the assistant, the prompt engine and image
checks. Besides Claude you can add any OpenAI-compatible provider (OpenRouter, Ollama, LM Studio, vLLM…),
including fully local models. Replies follow the interface language.

## Use AssetForge from Claude Code or Claude Desktop (MCP server)

AssetForge runs a token-protected MCP server at `http://127.0.0.1:9560/mcp`. **Settings → MCP and external
tools** shows the port and token and gives ready-to-paste setup for Claude Code and Claude Desktop. The tools
are listed in the [MCP tools reference](../reference/mcp.md); their names and parameters are frozen (see
[API stability](../FORMAT.md#mcp-api)).

For Claude Code the page shows a command like this one (with your token); for Claude Desktop it shows a
config snippet that connects through `mcp-remote`:

```sh
claude mcp add --transport http assetforge http://127.0.0.1:9560/mcp --header "Authorization: Bearer <token>"
```

## Use other MCP servers inside AssetForge (MCP client)

Add external MCP servers (Blender MCP, Unreal MCP, a filesystem server…) on the same settings page. Their
tools become available to the Producer and to **Agent Task** nodes.

## Agent Task node

The **Agent Task** node runs an agent as a pipeline step: through the API, or through your Claude Code or
Codex CLI subscription, with AssetForge's MCP tools and any external MCP servers you allow. Terminal access
for an agent step is off unless you turn it on; in a shared project only the owner can turn it on.

### Permission for external tools and the terminal {#agent-permission}

Inside a pipeline the agent uses external MCP tools and the terminal without asking each time. So an Agent
Task that would do this does not run until you allow it **on this computer, for this project**:

- When you start the pipeline or a batch on the desktop, AssetForge asks once and shows the tools, the terminal
  setting and the task text. **Allow and start** remembers the answer.
- For runs started by the Producer, from the web version or by someone on your team over the web, nothing is
  asked: allow it first by selecting the node in **Pipelines** and pressing **Allow**. Without permission the step stops before the agent
  starts and says why.
- The permission is tied to what you allowed: if the task text, the tools (or their settings, or a newly
  enabled server when the node uses all servers), the terminal setting, the engine or the pre-check change, you
  are asked again. **Remove permission** on the node takes it back.
- Permissions are kept on this computer, not in the project, so a project you receive from someone else
  brings none with it.

After the agent finishes, only files inside the step's output folder with a known model, image, audio or data
type are used; a link that points outside the folder stops the step. Feedback from the quality check reaches the
agent cleaned and shortened.

### Pre-check skill {#agent-precheck}

**Pre-check (skill)** → **Asset brief check** runs the [asset-intake skill](#skills) before the agent starts.
If something that blocks production is missing (for example a vehicle with no idea of its size), the agent does
not run and the step tells you what is missing with a suggested value. Otherwise the budget, style and
suggested values are added to the agent's task. It costs one small AI request.

## Skills {#skills}

Skills are small, versioned AI steps for one narrow job, shipped with AssetForge. Each has a fixed input and
output, a risk class and limits for time, reply length and cost. AssetForge checks every result before using it
and keeps a record of every run, accepted or refused, in `jobs/skill-runs.jsonl` in the project folder.

| Skill | What it does |
| --- | --- |
| `asset-intake` | Reads an asset's description with the Project Bible: kind, triangle budget, texture resolution, platform, style rules, what is missing (with suggested values), risks, and whether it is ready for production. |
| `pipeline-selection` | Recommends the best of the project's pipelines for an asset, with the reason and alternatives. The services it needs, and which of them are not connected, are worked out from the pipeline's steps. |

Both are read-only (risk class R0): they make, change and start nothing, have no tools, no files and no
terminal, and run without approval. Skills that would write, spend credits or use the terminal would need an
approval for every run; none ships yet. Skills only load from AssetForge itself, never from a project or the
internet. The Producer and MCP clients use them through the `list_skills` and `run_skill` tools.
