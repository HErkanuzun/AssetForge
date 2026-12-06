<div align="center">

<img src="build/icon.png" width="96" alt="AssetForge 图标" />

# AssetForge — AI 辅助游戏制作工作室

**描述你的游戏需要什么。AssetForge 会制定计划，用你选择的 AI 工具制作，检查质量，并以可直接用于游戏的形式交付到虚幻引擎。**

[![下载 Windows 版](https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Windows%20%E5%AE%89%E8%A3%85%E7%A8%8B%E5%BA%8F-ff6a3d?style=for-the-badge&logo=windows)](https://github.com/HErkanuzun/AssetForge/releases/latest) [![文档](https://img.shields.io/badge/%E6%96%87%E6%A1%A3-%E8%8B%B1%E6%96%87-2f2f2f?style=for-the-badge&logo=readthedocs)](https://herkanuzun.github.io/AssetForge/)

[![许可证: AGPL-3.0](https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-AGPL--3.0-blue)](LICENSE)
![平台](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%2010%2F11-0078d4)
![Unreal Engine](https://img.shields.io/badge/Unreal%20Engine-5.x-313131?logo=unrealengine)
![版本](https://img.shields.io/badge/%E7%89%88%E6%9C%AC-0.52.1%20alpha-orange)

[English](README.md) · [Türkçe](README.tr.md) · [Español](README.es.md) · **简体中文**

<img src="docs/screenshots/workshop.png" alt="AssetForge 工作台：描述一个游戏资产，AI 工厂负责生产" width="900" />

</div>

---

## AssetForge 是什么？

AssetForge 是一款免费开源的 **Windows 桌面工作室，帮助你用 AI 组织、加速并制作游戏的各个部分**。你描述需求，它把描述变成计划，把每个部分交给合适的生成器，按项目的 Project Bible 审查每个结果，并把可直接用于游戏的资产交付到你的引擎。

它**不绑定任何工具**：生成器是可替换的连接器，同一个项目今天可以用云端服务，明天可以换成本地模型或更新的服务。**虚幻引擎 5** 是它首个支持交付的引擎；项目格式和管线与引擎无关，以后可以支持更多引擎。

目标是帮助完成游戏制作的*每一个*环节。目前 AssetForge 覆盖制作中的资产部分（3D 模型、贴图、音效、音乐、动作、VFX、界面以及相关的游戏数据），每个版本都会再前进一步。目前可用的连接器：

| 步骤 | 服务 | 产出 |
|---|---|---|
| 提示词引擎、美术指导、视觉质检 | Claude，或任何兼容 OpenAI 的 / 本地大模型（Ollama、LM Studio、vLLM、OpenRouter） | 遵循项目风格圣经、针对各服务优化的提示词 |
| 文字/图片转 3D、重新贴图、绑定 | Meshy | GLB/FBX 网格、PBR 贴图、兼容 UE5 Manny 的骨骼 |
| 文字转动作 | NVIDIA Kimodo（本地，CUDA） | 可循环、带根运动的动画片段 |
| 音效与动态引擎声 | ElevenLabs | 音效，以及接入 MetaSound 的 RPM 分层 |
| 贴图与概念图 | ComfyUI（本地，任意工作流） | 可平铺 PBR 贴图和精灵图 |
| 清理与 LOD | Blender（后台运行） | 缩放、减面、规范命名的 FBX，LOD 50/25/10 % |
| 导入 | 虚幻引擎 5 Python 远程执行 | 资产进入正确目录，并生成材质实例、Blend Space、Montage 和 Pose Search 数据库 |

任何一步都可以替换：OpenAI 兼容端点、自定义后端、Gradio 应用、任意 ComfyUI workflow 或普通 HTTP API 都可以取代内置服务。AssetForge 会记录每个结果由哪个工具生成，为每个结果打分，并按工具在你的项目中的实际表现排名（Settings → Quality）。

它面向希望获得**风格统一、贴合项目的结果**、而不是零散生成结果的独立开发者、小型工作室、技术美术和学生。

## 功能

- **导演式需求对话。** 输入“一辆在沙漠中行驶的生锈皮卡”。AI 导演会提出可点击的问题（节奏、地形、风格、配色、多边形预算），并生成一套 **生产套件**：模型、引擎声、车门与碰撞音效、尘土 VFX、损坏变体和动画。一键全部加入队列。
- **动画系统，而不只是单个片段。** 生成相互衔接、同步的片段集，并在虚幻引擎中自动搭建：
  - 单个序列与 **Anim Montage**（从待机姿势开始并回到待机姿势的动作）
  - **Blend Space 1D**（速度）和 **Blend Space 2D**（方向 × 速度），使用实测速度
  - **跳跃状态机**（起跳 → 循环 → 落地，姿势相互匹配）
  - **Aim Offset**（网格空间叠加姿势）
  - **Motion Matching**：26 个片段的动作清单、Pose Search Schema（轨迹 + 脚/骨盆通道）以及自动填充的 Pose Search Database
- **无缝循环。** 根据 Kimodo 的脚部接触，从左脚落地到下一次左脚落地截取循环，接缝误差分摊到整个片段（在虚幻中实测为 0.00°）。同时测量真实速度、方向和转向，并添加左右脚同步标记。
- **姿势匹配的过渡。** 起步、停止、转身和急转片段的首尾帧锁定到相邻片段的姿势，并逐帧提供根骨骼路径。
- **项目圣经。** 美术方向、配色、材质库、分类规则与技术预算，可从 GDD PDF 自动填充。
- **质检循环。** 技术检测（三角面、UV、尺寸）加 AI 视觉评审；得分过低时自动改写提示词并重跑管线。
- **节点式管线编辑器**（React Flow），内置角色、载具、道具、贴图、音效、VFX 和动画模板。
- **表格导入。** 从 Excel 或 CSV 导入资产清单。
- **“制作人” AI 助手（Ctrl+J）。** 内置 20 多种工具：创建资产、运行管线、查看预览、生成动画、在虚幻中执行 Python。付费或不可撤销的操作始终需要确认。
- **MCP 服务端与客户端。** AssetForge 在 `http://127.0.0.1:9560/mcp` 提供带令牌保护的 [Model Context Protocol](https://modelcontextprotocol.io) 服务，Claude Code、Claude Desktop 或任何 MCP 客户端都能驱动你的管线；也可以接入外部 MCP 服务（Blender MCP、Unreal MCP、文件系统等）。
- **自选模型。** 可为助手、提示词引擎和视觉质检分别指定不同的大模型。
- **可直接用于游戏的角色。** UE5 Manny/Quinn 骨骼命名、LOD、IK Rig 与重定向器，共享 SOMA 骨架并自动重定向。

## 截图

| 与 AI 导演进行需求对话 | 资产库 |
|---|---|
| ![需求对话](docs/screenshots/brief-chat.png) | ![资产库](docs/screenshots/library.png) |
| **基于实测速度的 Blend Space 2D** | **Motion Matching 动作清单** |
| ![Blend Space 2D](docs/screenshots/blend-space-2d.png) | ![Motion Matching](docs/screenshots/motion-matching.png) |

## 下载与安装

1. 从 [最新版本](https://github.com/HErkanuzun/AssetForge/releases/latest) 下载 **`AssetForge-Setup-x.y.z.exe`**。
2. 运行安装程序。安装包暂未签名，Windows SmartScreen 可能会提示：点击 **更多信息 → 仍要运行**。之后，已安装的应用会自动检查新版本，并可在 Settings → About → Updates 中安装。
3. 打开 **设置（Ayarlar）**，填入需要使用的 API 密钥。密钥通过 Windows DPAPI 加密保存在本机。
4. 选择项目文件夹，从 **工作台（Atölye）** 开始。

> 界面支持 **英语** 和 **土耳其语**，默认跟随 Windows 语言；可在 Settings → General and project → Interface language 中更改。

### 系统要求

| 组件 | 用途 | 说明 |
|---|---|---|
| Windows 10/11 x64 | 应用本身 | |
| 虚幻引擎 5.x | 导入与搭建 | 启用 *Python Editor Script Plugin* 和 *Project Settings → Python → Enable Remote Execution*。已在 UE 5.8 测试。 |
| Blender 4.x / 5.x | 清理、LOD、FBX | 自动检测。已在 Blender 5.2 测试。 |
| 本机的 Claude Code 或 Codex（无需密钥）**或** Anthropic API 密钥 **或** 兼容 OpenAI 的接口 | 提示词、需求对话、质检、助手 | Claude Code / Codex 使用你的订阅。也支持通过 Ollama 或 LM Studio 运行本地模型。 |
| Meshy API 密钥 | 3D 模型、贴图、绑定 | |
| ElevenLabs API 密钥 | 音效、引擎声 | |
| ComfyUI（可选） | 本地贴图与图像 | 任意带 `{{PROMPT}}` 占位符的 API 格式工作流 |
| NVIDIA 显卡 + 约 25 GB 磁盘（可选） | Kimodo 文字转动作 | 在动画页面一键安装，需要 Hugging Face 令牌。 |

## 从源码构建

```bash
git clone https://github.com/HErkanuzun/AssetForge.git
cd AssetForge
npm install
npm run dev     # 开发模式
npm run dist    # 在 dist/ 生成 Windows 安装程序
npm run check   # 类型检查、lint、格式检查和测试（与 CI 相同）
```

## 版本与路线图

本项目采用 [语义化版本](https://semver.org/lang/zh-CN/)。当前版本 **0.52.1（alpha）**，预计约 6 个月后发布 1.0。详情见 [ROADMAP.md](ROADMAP.md)，更新记录见 [CHANGELOG.md](CHANGELOG.md)。

## 参与贡献

欢迎提交错误报告、想法、翻译和 pull request（英文或土耳其文）。请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，遵守 [行为准则](CODE_OF_CONDUCT.md)，并按 [SECURITY.md](SECURITY.md) 私下报告安全问题。

## 许可证

AssetForge 是基于 [GNU Affero 通用公共许可证 v3.0](LICENSE)（AGPL-3.0-only）的 **免费开源软件**。具有约束力的是英文许可证原文，以下摘要仅供参考。

- ✅ 对所有人免费：个人、工作室、学校和公司，包括商业游戏项目
- ✅ 你生成的资产不受 AGPL 约束。可如何使用它们取决于生成它们的 AI 服务和模型的条款（见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)）
- ✅ 可以修改并分享修改版本，但须以 AGPL 公开修改后的源代码
- ⚠️ 如果通过网络向他人提供修改版本，必须向他们提供其源代码（AGPL 第 13 条）

**商业许可：** 如需在闭源产品或服务中使用 AssetForge 代码，或以 AGPL 以外的条款使用，请见 [COMMERCIAL.md](COMMERCIAL.md)。贡献须遵循 [CLA](CLA.md)，详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

0.4.2 及之前的版本以 PolyForm Noncommercial License 1.0.0 发布。自 0.4.3 起，AssetForge 采用 AGPL-3.0。

版权所有 © 2026 Hasan Erkan Uzun。Unreal Engine、Meshy、ElevenLabs、ComfyUI、Blender、Claude 和 NVIDIA Kimodo 均为其各自所有者的商标，AssetForge 与上述公司无关联。各服务均受其自身条款约束。
