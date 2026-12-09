# Troubleshooting

## Report a problem

**Settings → About → Reporting problems → Save diagnostics file** writes versions, system info, a settings
summary and the latest log lines. API keys, tokens and your user name are hidden automatically. Attach it to
a [bug report](https://github.com/HErkanuzun/AssetForge/issues/new?template=bug_report.yml). **Open log
folder** shows the raw logs.

## Common problems

**Windows protected your PC (SmartScreen).** Releases are not code-signed yet. Click **More info → Run
anyway**. Each version's notes say whether it is signed.

**"The Claude API key is invalid" after pasting a Claude Code token.** The token `claude setup-token` prints
(`sk-ant-oat…`) belongs to your Claude subscription and is not an API key, so the Claude API rejects it. Open
Settings → Accounts and API → **AI on this computer** and press **Use** next to Claude Code. AssetForge then
works through Claude Code with your subscription. See [Install and set up](install.md#connect-services).

**I enter a key but nothing happens.** Keys are checked with the service before they are saved; a refused key
shows a red message and is not stored. On a provider row under AI models the key is saved when you leave the
field or press Enter, and **Test** waits for it. If the tasks still run on another provider, press **Pick
automatically** under AI models or **Use for tasks** on the Claude row.

**"Claude Code / Codex is not signed in".** Press **Sign in** on the same card and finish the sign-in in the
browser. If the usage limit of your subscription is reached, wait for it to reset or assign the task to
another provider under AI models.

**"Could not open the project".** The project was saved by a newer AssetForge (a newer project format). The
file is left untouched. Update AssetForge (**Check for updates** on the same screen) or choose another
project folder. See [Project file format](../FORMAT.md).

**Unreal is not found.** The editor must be open with the Python Editor Script Plugin enabled and **Enable
Remote Execution** ticked (Project Settings → Plugins → Python). Then press **Find Unreal** in Settings →
Unreal Engine. A firewall that blocks local multicast can stop discovery; the Unreal MCP fallback can help.

**The packaged game closes right away ("Unable to load plugin").** An editor-only plugin is enabled for the
game but its dependency is not in the build (UE 5.8: EditorToolset / UMGToolSet → ToolsetRegistry, Fab's
Cargo → USDImporter). Release → Game build shows the chain and a **Fix the .uproject** button; see
[Game build](release.md#game-build-win64).

**Blender is not found.** Install Blender 4 or 5, or set its path under Settings → Local tools.

**Imports fail with "in use" errors in Unreal.** Fixed in 0.16: scripts now clean up after themselves. If you
see it with an older version, restart the editor.

**ComfyUI step fails with missing models.** Open Settings → Local tools: the workflow library shows which
servers have the models each workflow needs, and the ready-made pack can download them.

**A window says setup is missing before a run.** The pipeline uses something that is not connected or
installed yet; the window says what it is for. Press its button to set it up, or **Start anyway**. See
[Before a run](pipelines.md#before-a-run-what-it-needs).

**Kimodo does not start.** It needs an NVIDIA GPU with CUDA, about 25 GB of disk and a Hugging Face token
with the Llama-3 license accepted. On the Animation page press **Install Kimodo**: the **NVIDIA Kimodo** box
checks these first, then installs everything with one button and shows the output. If the Hugging Face step
stops, accept the license on the Llama-3 page with the same account (approval can take a few minutes) and press
**Continue setup**.

**An update does not appear.** The check runs 15 seconds after start and once a day; press **Check now** in
Settings → About → Updates. The portable version does not update itself.

**The interface is in the wrong language.** Settings → General and project → Interface language. Automatic
follows the Windows language.
