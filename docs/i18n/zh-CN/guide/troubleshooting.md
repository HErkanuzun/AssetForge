<!-- source: 2b25ea9f1e (guide/troubleshooting.md) -->
# 故障排除

## 报告问题 {#report-a-problem}

**Settings → About → Reporting problems → Save diagnostics file** 会写出版本信息、系统信息、设置摘要和最近的
日志行。API 密钥、令牌和你的用户名会被自动隐藏。把它附加到一个
[错误报告](https://github.com/HErkanuzun/AssetForge/issues/new?template=bug_report.yml)中。**Open log folder**
会显示原始日志。

## 常见问题 {#common-problems}

**Windows 已保护你的电脑（SmartScreen）。** 发行版尚未进行代码签名。点击 **更多信息 → 仍要运行**。每个版本的
发布说明都会注明是否已签名。

**粘贴 Claude Code 令牌后提示 "The Claude API key is invalid"。** `claude setup-token` 输出的令牌
（`sk-ant-oat…`）属于你的 Claude 订阅，不是 API 密钥，因此 Claude API 会拒绝它。打开 Settings → Accounts and
API → **AI on this computer**，然后点击 Claude Code 旁边的 **Use**。之后 AssetForge 会通过 Claude Code 使用你的
订阅工作。见[安装与设置](install.md#connect-services)。

**输入了密钥却没有反应。** 密钥在保存前会先向服务验证；被拒绝的密钥会显示红色提示且不会保存。在 AI models
的提供方行中，密钥在离开输入框或按 Enter 时保存，**Test** 会等待保存完成。如果任务仍在其他提供方上运行，请在
AI models 中点击 **Pick automatically**，或在 Claude 行点击 **Use for tasks**。

**"Claude Code / Codex is not signed in"。** 在同一张卡片上点击 **Sign in**，并在浏览器中完成登录。如果已达到
订阅的使用上限，请等待其重置，或在 AI models 中把该任务交给其他提供商。

**"Could not open the project"。** 该项目由更新版本的 AssetForge（更新的项目格式）保存。文件不会被改动。请更新
AssetForge（同一界面上的 **Check for updates**）或选择其他项目文件夹。见[项目文件格式](../FORMAT.md)。

**找不到 Unreal。** 编辑器必须处于打开状态，启用 Python Editor Script Plugin，并勾选 **Enable Remote
Execution**（Project Settings → Plugins → Python）。然后在 Settings → Unreal Engine 中点击 **Find Unreal**。
阻止本地组播的防火墙可能会妨碍发现；Unreal MCP 备用方式可能有帮助。

**打包后的游戏立即退出（"Unable to load plugin"）。** 某个仅限编辑器的插件对游戏启用了，但它的依赖不在构建中
（UE 5.8：EditorToolset / UMGToolSet → ToolsetRegistry，Fab 的 Cargo → USDImporter）。Release → Game build 会
显示依赖链和一个 **Fix the .uproject** 按钮；见[游戏构建](release.md#game-build-win64)。

**找不到 Blender。** 安装 Blender 4 或 5，或在 Settings → Local tools 中设置其路径。

**在 Unreal 中导入失败并提示 "in use"。** 已在 0.16 中修复：脚本现在会清理自身留下的内容。如果在更早的版本中
遇到，请重启编辑器。

**ComfyUI 步骤因缺少模型而失败。** 打开 Settings → Local tools：工作流库会显示哪些服务器拥有每个工作流所需的
模型，现成的工作流包可以下载它们。

**Kimodo 无法启动。** 它需要支持 CUDA 的 NVIDIA GPU、约 25 GB 磁盘空间，以及已接受 Llama-3 许可的 Hugging Face
令牌。Animation 页面会显示每个安装步骤和服务日志。

**看不到更新。** 检查会在启动 15 秒后运行，之后每天一次；在 Settings → About → Updates 中点击 **Check now**。
便携版不会自动更新。

**界面语言不对。** Settings → General and project → Interface language。Automatic 会跟随 Windows 的语言。
