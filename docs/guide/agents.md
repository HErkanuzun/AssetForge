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
