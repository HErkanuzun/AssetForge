# ComfyUI and other backends

[ComfyUI](https://www.comfy.org) runs image, texture, 3D, music and motion models on your own GPU for free,
and partner nodes (Meshy, Tripo, Rodin, ElevenLabs…) with a Comfy account. AssetForge uses it as a
production backend. Everything is under **Settings → Local tools**.

## A local ComfyUI managed by AssetForge

**Install** sets up ComfyUI in its own Python environment (next to the Kimodo folder, so it can live on a big
drive), then **Start** / **Stop** it. **Open node editor** opens ComfyUI in the browser. The server log is
shown in the card.

## Ready-made workflows

The workflow pack covers common jobs (for example FLUX images, Hunyuan3D and TRELLIS.2 image-to-3D,
ACE-Step and Stable Audio music). The card shows which models are present and downloads missing ones into
the ComfyUI on this computer.

## Several servers

Add ComfyUI servers on this PC, other PCs on your network or a rented GPU. Each ComfyUI node can use a
specific server or **Automatic**, which picks an enabled server that has the models the workflow needs.
Independent steps can run on different servers at the same time.

## Workflow library

Import any **API-format** workflow (ComfyUI → Export (API)). Mark the nodes AssetForge should fill by naming
them `AF:prompt`, `AF:image`, `AF:model`, `AF:audio`, `AF:seed`, or use `{{PROMPT}}` placeholders. The library
checks which servers can run each workflow. Pick a workflow in the **ComfyUI Workflow** node.

## Other backends

- **OpenAI-Compatible Image** and **Voice Line (TTS)** nodes call any compatible API (add providers under
  Settings → AI models).
- **HTTP Request** calls any HTTP API, with credentials kept in Settings.
- **Custom backends:** install an AI project from its git repository. AssetForge reads its install recipe
  (`assetforge.json`, or a draft it suggests), installs it into its own Python environment after you approve,
  and starts it when a node needs it. The **Gradio App** node also talks to apps started by Pinokio, on
  another PC, or on Hugging Face Spaces.

See the [node reference](../reference/nodes.md) for each node's settings.
