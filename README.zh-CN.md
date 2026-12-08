<div align="center">

<a href="https://github.com/HErkanuzun/AssetForge/releases/latest"><img src="docs/screenshots/banner.png" alt="AssetForge：描述你的游戏需要什么，其余交给 AssetForge" width="100%" /></a>

<br />

[![在浏览器中打开](https://img.shields.io/badge/%E5%9C%A8%E6%B5%8F%E8%A7%88%E5%99%A8%E4%B8%AD-%E6%89%93%E5%BC%80-ff9a5c?style=for-the-badge&logo=googlechrome&logoColor=white)](https://herkanuzun.github.io/AssetForge/app/) [![下载 Windows 版](https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Windows%20%E5%AE%89%E8%A3%85%E7%A8%8B%E5%BA%8F-ff6a3d?style=for-the-badge&logo=windows)](https://github.com/HErkanuzun/AssetForge/releases/latest) [![文档](https://img.shields.io/badge/%E6%96%87%E6%A1%A3-%E6%8C%87%E5%8D%97%E4%B8%8E%E5%8F%82%E8%80%83-2f2f2f?style=for-the-badge&logo=readthedocs)](https://herkanuzun.github.io/AssetForge/zh-CN/) [![更新内容](https://img.shields.io/badge/%E6%9B%B4%E6%96%B0-changelog-8a2be2?style=for-the-badge)](CHANGELOG.md)

[![许可证: AGPL-3.0](https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-AGPL--3.0-blue)](LICENSE)
![平台](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%2010%2F11-0078d4)
![Unreal Engine](https://img.shields.io/badge/Unreal%20Engine-5.x-313131?logo=unrealengine)
![MCP](https://img.shields.io/badge/MCP-server%20%2B%20client-8a2be2)
![版本](https://img.shields.io/badge/%E7%89%88%E6%9C%AC-0.59.1%20alpha-orange)
![1.0 进度](https://img.shields.io/badge/1.0%20%E8%BF%9B%E5%BA%A6-89%25-2ea44f)

[English](README.md) · [Türkçe](README.tr.md) · [Español](README.es.md) · **简体中文**

</div>

---

**AssetForge** 是一款免费开源的 Windows **AI 辅助游戏制作工作室**。用自然语言描述你的游戏需要什么：AssetForge 会把它变成计划，用你选择的工具（云服务、本地模型或应用内置的工作室）制作每个部分，按项目的风格和预算检查每个结果，并以**可直接用于游戏的形式交付到 Unreal Engine 5**。

<table>
<tr>
<td align="center" width="20%"><h3>17</h3>个工作室与工作区</td>
<td align="center" width="20%"><h3>27</h3>条现成流水线</td>
<td align="center" width="20%"><h3>任意 LLM</h3>Claude、OpenAI 兼容、本地模型或你的 Claude Code / Codex 订阅</td>
<td align="center" width="20%"><h3>MCP</h3>可由 Claude Code 或任意智能体控制</td>
<td align="center" width="20%"><h3>1,300+</h3>项自动化测试与 Unreal 实机检查</td>
</tr>
</table>

## 工作原理

```mermaid
flowchart LR
  A["描述<br/>工坊对话、图片、<br/>表格或你的 GDD"] --> B["规划<br/>项目圣经、制作套件、<br/>针对服务的提示词"]
  B --> C["生成<br/>Meshy · ComfyUI · ElevenLabs · Kimodo<br/>或应用内工作室"]
  C --> D{"检查<br/>技术检查 + AI 视觉、<br/>音频与动作检查"}
  D -- "低于阈值：<br/>改进提示词并重试" --> B
  D -- 通过 --> E["交付<br/>Blender 清理、LOD、<br/>导入 Unreal Engine 5"]
```

AssetForge **不绑定任何工具**：每个生成器都是可替换的连接器。它记录每个结果由哪个工具生成，为每个结果打分，并按工具在*你的*项目中的实际表现进行排名。

## 功能一览

### 工坊：描述它，工厂来制作

输入"一辆穿越沙漠的生锈皮卡"。AI 导演会提出几个可点选的问题（节奏、地形、风格、配色、多边形预算），并生成一个**制作套件**：模型、引擎声、车门与碰撞音效、尘土特效、损坏变体和动画。一键全部加入队列。

已经有游戏了？**Introduce your game** 会从你的 4–10 张图片中学习游戏的设计语言，让新的角色、特效、音效和音乐都与之一致；从零开始的话，只需几个选择就能定下来。一次写完了所有需求？切换到 **Auto**，导演会自行补全并直接搭好套件，不再提问。

<img src="docs/screenshots/home.webp" alt="AssetForge 工坊：描述游戏资产，AI 工厂生成整套内容" width="100%" />

### 制作队列：每一步都在时间线上

每个任务都以分步时间线显示状态、耗时、尝试次数、输出和成本。未通过质量检查的任务会说明原因，队列支持搜索、筛选和排序。

<img src="docs/screenshots/jobs.webp" alt="带有分步时间线的制作队列" width="100%" />

### 内置工作室

<table>
<tr>
<td width="50%"><img src="docs/screenshots/pixel.webp" alt="像素工作室" /><br /><b>像素工作室</b><br /><sub>调色板、抖动与明暗笔刷、像素完美线条、描边、逐帧时长和标签，制作精灵与动画。导出精灵表、Aseprite JSON 和 GIF。</sub></td>
<td width="50%"><img src="docs/screenshots/pixel-ai.webp" alt="AI 精灵" /><br /><b>AI 精灵</b><br /><sub>Claude 用你的调色板逐像素绘制并制作动画（待机、行走、攻击……），或由图像模型生成画面再通过抖动与描边技术像素化。</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/texture.webp" alt="纹理实验室" /><br /><b>纹理实验室</b><br /><sub>通过参数生成无缝 PBR 纹理，带 3D 预览和 Unreal 所需贴图。</sub></td>
<td><img src="docs/screenshots/vfx.webp" alt="特效实验室" /><br /><b>特效实验室</b><br /><sub>火焰、烟雾、火花、魔法等无缝序列帧图集；一键在 Unreal 中生成纹理、材质和 Niagara 系统。</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/music.webp" alt="音乐室" /><br /><b>音乐室</b><br /><sub>在应用内创作菜单、探索、战斗、首领和胜利音乐；自适应分层以单个 MetaSound 发送到 Unreal。</sub></td>
<td><img src="docs/screenshots/uistudio.webp" alt="UI 工作室" /><br /><b>UI 工作室</b><br /><sub>完整的游戏 UI 主题：配色、九宫格按钮和面板、动效、配套 UI 音效以及可交互的实时菜单。</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/beatmaker.webp" alt="节拍器" /><br /><b>节拍工坊</b><br /><sub>内置鼓组和合成器的步进音序器，音阶锁定旋律，并可获取 Claude 建议。</sub></td>
<td><img src="docs/screenshots/sfxlab.webp" alt="音效实验室" /><br /><b>音效实验室</b><br /><sub>通过参数生成复古游戏音效：每个类别一键生成，支持变体组和音效库。</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/ambience.webp" alt="环境音" /><br /><b>环境音</b><br /><sub>分层、无缝的背景循环（雨、风、火、鸟鸣、海浪……）。</sub></td>
<td><img src="docs/screenshots/anim.webp" alt="动画工作室" /><br /><b>动画工作室</b><br /><sub>NVIDIA Kimodo 文本生成动作，并在 Unreal 中搭建完整动画系统：Blend Space、Montage、Aim Offset 和 Motion Matching。</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/design.webp" alt="游戏设计" /><br /><b>游戏设计</b><br /><sub>核心概念、设计支柱、机制、游戏循环、剧情幕、角色和 UI 界面，附类型起步模板。</sub></td>
<td><img src="docs/screenshots/story.webp" alt="故事室" /><br /><b>故事室</b><br /><sub>AI 协作撰写章节、带卡片和红线的软木板，以及故事循环模型。</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/gamedata.webp" alt="对话地图" /><br /><b>游戏数据与对话地图</b><br /><sub>物品、敌人、任务和分支对话，以 Data Asset 和 String Table 导出到 Unreal。</sub></td>
<td><img src="docs/screenshots/quality.webp" alt="质量控制" /><br /><b>质量控制</b><br /><sub>按制作类型设置规则，模型成绩单和能力地图。</sub></td>
</tr>
</table>

## 可以制作什么

| 内容 | 工具 | 在 Unreal 中的形式 |
|---|---|---|
| 3D 道具、建筑、模块化套件 | Meshy、ComfyUI、Blender 清理 | 带 LOD 50/25/10 % 的静态网格、材质、碰撞 |
| 角色与生物 | Meshy 绑定、UE5 Manny/Quinn 命名 | 骨骼网格、IK Rig 与重定向器 |
| 纹理 | 纹理实验室、ComfyUI、OpenAI 兼容图像 API | PBR 材质实例 |
| 精灵、像素画、图块集、图标 | 像素工作室、2D 节点 | 纹理、序列帧、精灵表 |
| 特效 | 特效实验室、序列帧节点 | 纹理 + 序列帧材质 + Niagara 系统 |
| 音效与引擎声 | ElevenLabs、音效实验室 | 声波与按转速分层的 MetaSound |
| 音乐与环境音 | 音乐室、节拍工坊、环境音、ACE-Step | 无缝循环与自适应 MetaSound |
| 游戏 UI | UI 工作室 | 纹理、UI 音效和 Slate 样式 |
| 动画 | NVIDIA Kimodo、动画系统 | 动画片段、Blend Space、Montage、Pose Search 数据库 |
| 数据、剧情、对话 | 游戏设计、故事室、游戏数据 | Data Asset、String Table、玩法模板 |

任何步骤都可替换：OpenAI 兼容端点、从 git 仓库安装的自定义后端、Gradio 应用、任意 ComfyUI 工作流或普通 HTTP API。

## 最新更新

| 版本 | 亮点 |
|---|---|
| **0.58** | **免费试用：** 无需账号即可打开所有页面和工作室，可免费使用 10 次 AI 请求或生成；之后注册免费账号即可无限使用。网页版也展示所有工作室 |
| **0.57** | **浏览器中的 AssetForge：** GitHub Pages 上的主页和网页版（无需安装，任何设备，可免账号试用）；**在桌面端生成** 将网页上的任务发送到你的电脑，由它下载项目并把文件保存在本机 |
| **0.56** | **无需账号即可使用：** 选择“无账号继续”后所有功能可用；首次启动时四个可选问题；可关闭的匿名安装计数；温和提示账号可备份项目；管理员可查看安装与回答汇总 |
| **0.55** | **检查 Unreal：** 查看你的资产在打开的 Unreal 项目中是在原位、被移动、缺失还是残留，并一键定位；新增“治愈 / 生活模拟”类型档案；最小窗口下布局依然清晰；Electron 45.6.1，CI 动作固定到具体提交 |
| **0.54** | **你的游戏的设计语言：** 上传 4–10 张游戏图片（或从零开始），新内容都遵循它的风格；按类型设定的预算和基础动画 / 音效集；每种资产的提问清单；**Guided** 或 **Auto** 生产 |
| **0.53** | **AI 像素工作室：** 由 Claude 或图像模型绘制精灵与动画，像素化技术，像素密度预设，逐帧时长与标签 |
| **0.52** | 全新全窗口登录界面（公告与方案）、宽屏按内容排版、任务分步时间线、预发布通道 |
| **0.51** | 画中画制作窗口 |
| **0.50** | 按制作类型的质量设置、模型成绩单 |
| **0.49** | 自适应布局，队列搜索与筛选 |
| **0.48** | 更轻量：首屏 674 → 484 ms，安装体积 421 → 319 MB |

完整记录：[CHANGELOG.md](CHANGELOG.md)

## 当前进度

当前版本 **0.59.1（alpha）**，距离 1.0 约完成 89 %。核心流水线和所有内容类型都已在 Unreal 编辑器中实机测试。进行中：现成 ComfyUI 工作流与并行步骤、Unreal 车辆设置实机测试、Kimodo 实机验证和代码签名。之后：车辆绑定第 3 级、Niagara 模板、签名安装程序（beta，2027 年 4 月）以及稳定版 **1.0**（2027 年 5 月）。详情见 [ROADMAP.md](ROADMAP.md)。

## 下载与安装

1. 从 [最新版本](https://github.com/HErkanuzun/AssetForge/releases/latest) 下载 **`AssetForge-Setup-x.y.z.exe`**。
2. 运行安装程序。安装程序尚未签名，Windows SmartScreen 可能会提示：点击 **更多信息 → 仍要运行**。
3. 打开 **设置**，添加要使用的服务。电脑上已登录的 Claude Code 或 Codex 无需密钥；API 密钥使用 Windows DPAPI 加密保存。
4. 选择项目文件夹，从 **工坊** 开始。

界面提供 **英文** 和 **土耳其文**。内置工作室（像素、纹理、特效、声音、节拍、音效、环境音、音乐、UI）无需任何密钥即可使用。

### 系统要求

| 组件 | 用途 | 说明 |
|---|---|---|
| Windows 10/11 x64 | 应用本身 | |
| Unreal Engine 5.x | 导入与搭建 | 启用 *Python Editor Script Plugin* 和 *Enable Remote Execution*。已在 UE 5.8 测试。 |
| Blender 4.x / 5.x | 清理、LOD、FBX | 自动检测。 |
| Claude Code 或 Codex（无需密钥）**或** Anthropic 密钥 **或** OpenAI 兼容端点 | 提示词、对话、质量检查、智能体 | 也支持通过 Ollama 或 LM Studio 使用本地模型。 |
| Meshy / ElevenLabs 密钥（可选） | 3D、纹理、绑定 / 音效 | |
| ComfyUI（可选） | 图像、3D、音频、动作 | 任意 API 格式工作流，支持多台服务器。 |
| NVIDIA GPU + 约 25 GB 磁盘（可选） | Kimodo 文本生成动作 | 在动画页面一键安装。 |

## 从源码构建

```bash
git clone https://github.com/HErkanuzun/AssetForge.git
cd AssetForge
npm install
npm run dev     # 开发模式
npm run check   # 类型检查、lint、格式检查和测试（与 CI 相同）
npm run dist    # 在 dist/ 生成 Windows 安装程序
```

## 参与贡献

欢迎提交错误报告、想法、翻译和 pull request（英文或土耳其文）。请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，遵守 [行为准则](CODE_OF_CONDUCT.md)，并按 [SECURITY.md](SECURITY.md) 私下报告安全问题。每个 pull request 都由人工审核，不会自动合并。

## 许可证

AssetForge 是基于 [GNU Affero 通用公共许可证 v3.0](LICENSE)（AGPL-3.0-only）的 **免费开源软件**。具有约束力的是英文许可证原文，以下摘要仅供参考。

- ✅ 对所有人免费：个人、工作室、学校和公司，包括商业游戏项目
- ✅ 你生成的资产不受 AGPL 约束。可如何使用它们取决于生成它们的 AI 服务和模型的条款（见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)）
- ✅ 可以修改并分享修改版本，但须以 AGPL 公开修改后的源代码
- ⚠️ 如果通过网络向他人提供修改版本，必须向他们提供其源代码（AGPL 第 13 条）

**商业许可：** 如需在闭源产品或服务中使用 AssetForge 代码，或以 AGPL 以外的条款使用，请见 [COMMERCIAL.md](COMMERCIAL.md)。贡献须遵循 [CLA](CLA.md)，详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

0.4.2 及之前的版本以 PolyForm Noncommercial License 1.0.0 发布。自 0.4.3 起，AssetForge 采用 AGPL-3.0。

版权所有 © 2026 Hasan Erkan Uzun。Unreal Engine、Meshy、ElevenLabs、ComfyUI、Blender、Claude 和 NVIDIA Kimodo 均为其各自所有者的商标，AssetForge 与上述公司无关联。各服务均受其自身条款约束。截图展示的是为本页面准备的示例项目。
