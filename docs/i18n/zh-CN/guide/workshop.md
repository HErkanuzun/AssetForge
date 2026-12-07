<!-- source: 3fa5907d21 (guide/workshop.md) -->
# 制作第一个资产

## 1. 在 Workshop 中描述 {#1-describe-it-in-the-workshop}

**Workshop** 会问 "What shall we make?"。输入一个想法（“一辆在沙漠中行驶的生锈皮卡”），拖入一张参考图，或点击
**What kind of thing?** 下的一个格子。

导演需要一个语言模型。如果还没有连接，按钮会显示 **Connect a language model first**，并打开
**Settings → Accounts and API**；参见[连接服务](install.md#connect-services)。

AI 导演会用几个可点击的问题回应：风格、颜色、多边形预算、尺寸、游戏世界。选择答案或自己输入。随着对话进行，
右侧的 **Brief card** 会逐步填好（风格、类别、尺寸、材质、多边形预算、调色板），并出现一个 **Production kit**：
模型以及与它配套的一切，例如引擎声、车门和撞击声、扬尘 VFX、损坏变体和动画。取消勾选你不需要的项目。

输入框下方的 **Guided**（默认）让导演一步步提问。**Auto** 适合你一次写完所有内容的情况：导演会自行补全缺失的部分，
不提问就搭好 kit。对话顶部也有同样的切换，问题下方的 **You decide the rest** 让导演直接完成。想让所有内容符合你的
游戏外观，请先使用 **Introduce your game** 卡片；参见[你的游戏的设计语言](game-style.md)。

**Send to production** 会把这套内容加入 Library 并排入队列。brief 会被保存；Workshop 会把它们列为草稿、就绪或
已送去生产，你可以重新打开任意一个。

## 2. 跟踪生产 {#2-follow-production}

**Production**（队列）会显示每个任务的 pipeline 步骤、实时日志、输出、三角面数、3D 预览、渲染图和质量报告。
任务在后台运行；你可以继续工作，或者在 Web 服务器让 AssetForge 驻留托盘时关闭窗口。

生产开始后，每个页面的右下角都会出现一个小的**生产窗口**：已完成多少任务、正在运行的任务及其依次推进的步骤，
以及下一个任务。点击它会放大成队列；队列中的最小化按钮会把它收回角落，并回到你之前所在的页面。隐藏它不会停止生产。

同时运行多少个任务、一个任务中有多少独立步骤并行运行，可在 **Settings → General and project** 中设置
（**Concurrent jobs**、**Parallel steps per job**）。开启 **Node cache** 后，以相同输入再次运行的步骤会复用之前
的结果，而不必再次付费。

## 3. Library {#3-the-library}

**Library** 保存每个资产及其预览，可以用 **Gallery** 或 **Table**（资产列表）查看。在表格中可以编辑资产的类型、
类别、以米为单位的尺寸、三角面预算、颜色 / 材质、优先级和设计说明，然后：

- **Generate** 用建议的 pipeline（或你选择的 pipeline）运行所选资产。
- **Batch generate…** 把许多资产作为一个批次运行，提供积分和时间估算、可选的预算上限，并在结束时给出报告。
  **Regenerate failed ones** 会重试失败的项目。
- **Import Excel / CSV** 读取现有的资产列表。调色板和材质工作表会进入 Project Bible。
- **New asset** 添加一个空行；**Add with AI** 替你写出新行（见 [Fill with AI](#fill-with-ai)）。在打开的资产中，
  **Fill** 会完善其设计说明、尺寸和预算，**Remove from list** 删除该行（已生成的文件仍保留在磁盘上）。

## 4. Project Bible {#4-the-project-bible}

AssetForge 写出的一切都遵循 **Project Bible**：美术方向、写实程度、氛围词、禁止事项、调色板、材质库、音频方向、
配音阵容以及 **技术规则**（默认三角面预算、纹理分辨率、texel 密度、命名前缀、Unreal 内容根目录、主材质）。

**类别规则** 为每个类别设定风格说明、三角面预算、碰撞类型、LOD 比例和材质（不透明、Alpha 遮罩或随风摆动的植被）。
**Fill from PDFs** 会读取你的 GDD 或世界设定手册，并用 Claude 填写 Bible。

### Fill with AI {#fill-with-ai}

**✨ Fill with AI** 按钮可以根据一句话填写表单或向列表添加行。它们位于 Project Bible（身份、技术规则、类别规则、
调色板、材质库）、资产列表（添加行或填写单个资产）以及 World 页面（阵营、区域、所选区域）。

1. 说出你想要什么，例如“一款以载具为核心、设定在末日后安纳托利亚的生存游戏”。如果留空，AI 会根据你的
   Project Bible、设计和列表自行选择最合适的内容。
2. 如果勾选了 **Ask me questions first if needed**，AI 可能会就它无法独自决定的问题提出 1 到 4 个简短的选择题。
   推荐答案已预先选中；你可以输入自己的答案，或点击 **You decide**。
3. 预览会把每个建议值与当前值并排显示（或显示每个新行）。只有你勾选的内容会被应用，而且在你像平常一样保存
   项目之前，不会保存任何内容。

引擎（使用你订阅的 Claude Code 或 Codex，或在 Settings 中配置的 API）在窗口底部选择，并会被记住。

## 5. 导入 Unreal {#5-into-unreal}

大多数 pipeline 都以 Unreal 导入步骤结束：在 Unreal Editor 打开且启用 Python Remote Execution 时，资产会进入
你项目中 Bible 设定的内容根目录下，并已配置好 LOD、碰撞、材质实例和声音。见 [Unreal Engine](unreal.md)。

下一步：[Pipelines 与质量检查](pipelines.md)。
