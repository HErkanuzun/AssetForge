<!-- source: 33235331ac (guide/index.md) -->
# AssetForge 文档

AssetForge 是一款免费、开源的 Windows 应用，可以把一段简短的描述变成可直接用于 Unreal Engine 5 的游戏资产：
带 LOD、碰撞和材质的 3D 模型、PBR 纹理、音效和音乐、VFX、界面美术、动画系统、地形、游戏数据以及玩法
Blueprint。它还能帮你发布游戏：许可证台账、Steam AI 披露、商店美术、预告片以及打包好的游戏版本。

你描述想要的东西；AssetForge 根据你的 Project Bible 编写提示词，调用你连接的服务（Claude 或其他大语言模型、
Meshy、ElevenLabs、ComfyUI、NVIDIA Kimodo），检查结果，在 Blender 中清理，再导入已打开的 Unreal Editor。

应用界面提供英文和土耳其文；本文档中的按钮和菜单名称保留英文，与你在屏幕上看到的一致。

## 找到方向 {#finding-your-way}

左侧菜单按组排列：

| 组 | 页面 |
|---|---|
| （顶部） | **Workshop**：大多数工作开始的 brief 对话 |
| Production | **Queue**（进行中和已完成的任务）、**Pipelines**（每类资产的制作方式）、**Library**（项目中的所有资产） |
| Studios | **Animation**、**Sound Studio**（混音器、Beat Maker、SFX Lab、Ambience）、**Texture Lab**、**Pixel** |
| Design & Story | **Game Design**、**Story Room**、**World**、**Project Bible** |
| Game & Release | **Game Data**、**Release** |

点击组标题即可折叠或展开；折叠的组会显示包含多少页面，如果当前页面或正在运行的任务在组内，还会显示一个圆点。
底部的按钮（或 **Ctrl+B**）可把菜单缩成图标；把鼠标移到图标上可查看名称。Settings 和当前项目位于底部。
菜单会记住这些选择。

### 命令面板 {#command-palette}

按 **Ctrl+K**，或点击顶部栏中间的搜索框，然后输入要去的地方：一个页面（"library"）、页面中的一个标签页
（"ambience"、"beat maker"、"store art"）、一个 Settings 分区（"api"、"mcp"）或某个资产的名称（Library 会打开
并筛选到该资产）。它还能执行几个操作：新建 brief、打开或关闭 Producer、折叠菜单、打开当前页面的帮助、打开
项目文件夹。重音符号不影响搜索，词语可以任意顺序输入，缩写也能用："sst" 能找到 Sound Studio。用方向键和
Enter 选择；最近使用的命令排在最前面。

Project Bible 和 Game Design 等较长的表单被拆分成卡片。点击卡片标题即可折叠或展开：折叠的卡片会显示一行
预览，标题旁的圆环显示已填写的字段数量。每张卡片都会记住你上次是否展开。

## 从这里开始 {#start-here}

1. [安装与设置](install.md)：系统要求、API 密钥、Blender、Unreal、更新。
2. [制作第一个资产](workshop.md)：Workshop 的 brief 对话、Library 和生产队列。
3. [你的游戏的设计语言](game-style.md)：上传你的游戏设计图（或从零开始），让新内容都符合它的风格；引导式或自动生产。
4. [键盘快捷键](shortcuts.md)：命令面板、菜单以及各个工作室的按键。
5. [Pipelines 与质量检查](pipelines.md)：生产如何运作以及如何修改。

## 制作游戏 {#build-a-game}

- [Animation](animation.md)：文本生成动作片段，以及完整的动画系统（Blend Space、Motion Matching）。
- [Sound Studio](sound.md)：多轨混音器、Beat Maker、SFX Lab 和 Ambience，导出为供 Unreal 使用的 WAV。
- [Texture Lab](texture-lab.md)：根据参数生成的无缝 PBR 纹理，带 3D 预览。
- [VFX Lab](vfx-lab.md)：以翻页图集绘制的粒子特效，可作为 Niagara 系统发送到 Unreal。
- [Music Room](music-room.md)：在应用内作曲的开场、菜单、探索、战斗和首领音乐，并可为 Unreal 生成自适应分层。
- [UI Studio](ui-studio.md)：游戏界面主题（颜色、按钮、动效）与配套的界面音效，可在实时菜单中试用，并以纹理、声音和样式发送到 Unreal。
- [Pixel Studio](pixel-studio.md)：像素画精灵与动画、调色板、精灵图集和 GIF。
- [Blender 与其他工具](external-tools.md)：在 Blender 中编辑模型，保存后自动回到应用；在 Krita、GIMP、Aseprite、Audacity 或 Inkscape 中打开文件。
- [World](world.md)：阵营与区域、地形、岩石和植物散布、天空与光照。
- [游戏设计与游戏数据](game.md)：GDD、按类型的起始模板、物品、敌人、任务、对话、玩法 Blueprint 和 UMG 界面。
- [Story Room](story.md)：用 AI 写作的章节、软木板和故事循环。
- [Release](release.md)：许可证台账、商业模式、Steam AI 披露、销售包、商店美术、预告片和游戏版本。

## 连接工具 {#connect-tools}

- [Unreal Engine](unreal.md)：需要启用什么，以及 AssetForge 会在你的项目中创建什么。
- [ComfyUI 与其他后端](comfyui.md)：本地模型、多台服务器、工作流库、自定义后端。
- [AI 代理与 MCP](agents.md)：Producer 助手、通过 MCP 使用 Claude Code / Desktop、大语言模型提供商。
- [团队协作](team.md)：在浏览器中打开应用，邀请编辑者或查看者。
- [账户与隐私](accounts.md)：免费账户、保存哪些内容以及如何删除。

## 参考 {#reference}

- [节点参考](../reference/nodes.md)：每个 pipeline 节点及其输入、输出和设置。
- [MCP 工具](../reference/mcp.md)：AssetForge 向 MCP 客户端提供的工具。
- [项目文件格式与 API 稳定性](../FORMAT.md)
- [故障排除](troubleshooting.md)
- [更新日志](../../CHANGELOG.md)：每个版本的变化。
- [发布 AssetForge](../RELEASING.md)（面向维护者）

## 关于本文档 {#about-these-docs}

AssetForge 中的 **Help** 按钮会以你的界面语言打开你所安装版本的对应页面。每页顶部的列表可以切换到其他版本的
文档：旧版本的页面会注明这一点，并链接到最新文档和[更新日志](../../CHANGELOG.md)，其中列出了每个版本的变化。

文档提供 English、Türkçe、Español 和 简体中文。尚未翻译的页面以英文显示，并在菜单中标注 **EN**。应用界面
本身为英文和土耳其文（Settings → General and project → Interface language）。
