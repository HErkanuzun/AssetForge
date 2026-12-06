<!-- source: 02027e54ae (guide/install.md) -->
# 安装与设置

## 系统要求 {#requirements}

| 组件 | 用途 | 说明 |
|---|---|---|
| Windows 10 / 11 x64 | 应用本身 | 约占 400 MB 磁盘空间 |
| 一个大语言模型：本机上的 Claude Code 或 Codex（无需密钥）、Anthropic API 密钥，或任意兼容 OpenAI 的接口 | 提示词、brief 对话、质量检查、Producer | 也可通过 Ollama 或 LM Studio 使用本地模型 |
| Blender 4.x / 5.x | 清理、LOD、碰撞、PBR 贴图、图标、地形 | 会在 `C:\Program Files\Blender Foundation` 中自动找到。已在 Blender 5.2 上测试 |
| Unreal Engine 5.x | 导入并在项目中搭建 | 见 [Unreal Engine](unreal.md)。已在 UE 5.8 上测试 |
| Meshy API 密钥（可选） | 3D 模型、重新贴图、绑定骨骼 | 或用 ComfyUI 在本地生成 3D |
| ElevenLabs API 密钥（可选） | 音效、引擎声、语音 | 或用 ComfyUI 在本地生成音频 |
| ComfyUI（可选） | 在你自己的 GPU 上生成图像、纹理、3D、音乐、动作 | AssetForge 可以替你安装并运行 |
| NVIDIA GPU 和约 25 GB 空间（可选） | Kimodo 文本生成动作 | 在 Animation 页面一键安装 |

只有大语言模型和 Blender 是必需的。Workshop 页面上的 **Setup** 面板会显示已连接的内容。

## 安装 {#install}

1. 从[最新版本](https://github.com/HErkanuzun/AssetForge/releases/latest)下载 `AssetForge-Setup-x.y.z.exe`。
2. 运行它。在发行版完成代码签名之前，Windows SmartScreen 可能提示“Windows 已保护你的电脑”：点击
   **更多信息 → 仍要运行**。你可以选择安装文件夹、为所有用户还是仅为自己安装，以及是否创建桌面快捷方式。
3. 不想安装？`AssetForge-x.y.z-Portable.exe` 无需安装即可运行，并使用相同的设置。
4. 如果 AssetForge 打开后显示登录界面，请用你的邮箱创建一个免费账户：见[账户与隐私](accounts.md)。

要把 AssetForge 固定到任务栏，请在它打开时右键点击图标并选择 **固定到任务栏**。固定图标的右键菜单可以直接
跳转到 Workshop、Library、Animation Studio、Production Queue 或 Settings。

## 连接服务 {#connect-services}

### 最简单的方式：本机上的 AI（无需 API 密钥） {#the-easiest-way-ai-on-this-computer-no-api-key}

如果你的电脑上安装了 [Claude Code](https://claude.com/claude-code) 或 [Codex](https://developers.openai.com/codex)，
AssetForge 可以通过你的 Claude 或 ChatGPT 订阅把它用作语言模型，无需 API 密钥。

如果还没有连接任何语言模型，AssetForge 会在启动几秒后查找已登录的 Claude Code（没有则找 Codex）并自动选用，
选用时会弹出提示。手动设置的步骤：

1. 打开 **Settings → Accounts and API**。顶部的 **AI on this computer** 卡片会列出每个 CLI。
2. 如果显示 **Not signed in**，请点击 **Sign in**。会弹出一个小窗口，浏览器会要求你登录；完成后卡片会自动更新。
3. 点击 **Use**。AssetForge 会测试连接，并将其用于提示词引擎、brief 对话、质量检查、Project Bible、Producer
   助手和代理任务。

每次调用都在一个全新的、不保存的 CLI 会话中运行，并会关闭你自己的 CLAUDE.md、hooks、插件和 MCP 服务器。
在 **AI models** 中可以为它指定模型（例如 Claude Code 的 `sonnet` 或 `opus`；留空则使用 CLI 的默认模型），
也可以把不同任务分配给不同的提供商。

`claude setup-token` 输出的令牌（`sk-ant-oat…`）**不是** API 密钥，把它粘贴到 Claude 密钥栏会提示“密钥无效”。
请改用 **Use** 按钮。

### API 密钥 {#api-keys}

打开 **Settings → Accounts and API**。**Quick connect** 会打开各服务的密钥页面：登录、创建或复制密钥，
AssetForge 会从剪贴板读取、测试并保存它。你也可以手动粘贴密钥（Ctrl+V 或右键 → Paste）：**Check and save**
会先向服务验证，因此错误的密钥绝不会被保存，提示会说明被拒绝的原因。密钥在本机上用 Windows DPAPI 加密，绝不会
写入项目文件。

Claude API 密钥也可以直接粘贴到 **AI models** 下的 **Claude** 行。密钥被接受后，原本在 Claude Code / Codex 上
（或没有任何提供方）的任务会转到 Claude API；你自己配置的提供方（例如 Ollama）保留它们的任务。*Task
assignments* 旁的 **Pick automatically** 会为三项任务选择最佳连接：有 Claude API 密钥就用它，否则用 Claude
Code，再否则用 Codex。如果某项任务指向无法运行的提供方（例如没有密钥的 Claude），会由下一个可用的提供方接替，
页面会在该任务下方注明。

- **AI models**：选择由哪个大语言模型编写提示词、运行助手和检查图像。兼容 OpenAI 的提供商（OpenRouter、
  Ollama、LM Studio、vLLM 等）以及通过 **Use** 添加的 Claude Code / Codex 条目都在这里。
- **General and project**：界面语言、项目文件夹、同时运行的任务数、音频格式。
- **Local tools**：Blender 路径、ComfyUI（服务器、现成的工作流包、工作流库、由 AssetForge 管理的本地安装）
  以及自定义后端。
- **Animation**：Kimodo 安装和模型文件夹。
- **Unreal Engine**：Remote Execution 连接，以及用于重定向的 Manny IK Rig。

## 项目 {#projects}

一个项目就是一个文件夹，里面有 `forge-project.json`（Project Bible、资产列表、pipelines、世界、游戏数据）
和生成的文件。在 **Settings → General and project → Project folder** 中选择或创建项目。旧版本的项目会在
备份后自动升级；见[项目文件格式](../FORMAT.md)。

## 更新 {#updates}

已安装的应用会自动更新。启动后不久以及之后每隔几个小时，它会向 GitHub 查询是否有新版本。如果有，会在后台
下载并校验，顶部栏会先显示下载进度，然后显示 **ready to install**。更新会在你下次关闭应用时静默安装。要立即
安装，请点击顶部栏的按钮或 **Settings → About → Updates → Restart and install**：应用会关闭、更新并重新打开。
如果有任务正在运行，它会等到你关闭应用。设置、密钥和项目都会保留。要关闭自动更新，请使用同一张卡片上的开关；
之后你可以自己检查和下载。便携版只会提示有新版本。

**在已安装的副本上运行更新的安装程序。** 如果 AssetForge 已经安装，而你打开了更新的
`AssetForge-Setup-x.y.z.exe`，安装程序只显示一页，列出已安装版本和新版本，并提供 **Update** 按钮。它会跳过
许可、文件夹和快捷方式页面，保留安装文件夹和快捷方式，并就地更新。打开相同版本会提供 **Reinstall**（用于修复
应用文件）。打开更旧的版本会先询问，因为它会替换较新的版本。0.18 之前的版本无法自动更新，因此这也是把旧
副本一次性升级到最新的方法。

## 卸载 {#uninstall}

使用 Windows 的 **设置 → 应用**。卸载程序会询问是否删除设置、加密的密钥和日志（以及默认文件夹中的 Kimodo
模型）。你的项目文件夹永远不会被删除。
