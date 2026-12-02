<p align="center">
  <img src="src/assets/seabird.svg" alt="Seabird Logo" width="160" />
</p>

# Seabird 工作台

Seabird 是一个本地内容工作台，用来收集素材、撰写多平台文章、管理排版风格，并与本机已安装的 AI Agent 协作。

Seabird 不内置模型，所有对话和辅助能力均调用本机已登录的 Agent CLI（支持 Codex、Claude Code、OpenCode、Antigravity、Grok 和 Gemini CLI）。桌面应用基于 Tauri 2、React 和 SQLite。

![Seabird 工作台首页](docs/images/article-agent.webp)

## 主要功能

界面支持简体中文和英文，默认跟随系统语言，可在「设置与工具 → 语言」切换。文章、素材和对话记录不会因切换语言而改变。

- **素材**：保存标题、来源、链接、标签、备注与图片/视频附件；支持搜索、标签筛选和备注查找替换。删除素材会移除文章关联，但保留本地附件文件。
- **文章与多平台版本**：编辑标题、正文和关联素材，支持查找替换、分级标题、插入本地媒体或直接粘贴截图（自动压缩并按文章信息命名）。除了原稿，还可按「风格平台」切换或由 Agent 生成不同平台的改写版本。已保存的文章有改动时每 15 秒自动保存。
- **文章封面**：支持本地选图、从本地媒体选择、粘贴图片、通过链接添加或由 Agent 生成封面。Agent 无内置生图能力时，可调用本机 Codex 配置的兼容生图服务（需支持 `gpt-image-2.5` 或 `gpt-image-2`）。
- **排版风格与公众号复制**：内置 12 套排版风格，在「文章」页右上角点击「排版风格」可进入展示页浏览效果、可视化自定义配色/字体/字号/行距/二级标题与代码块样式、设为默认或导出/导入 JSON。每篇文章会记住自己选中的风格；复制文章或 HTML 到微信公众号时通过内联样式保留排版效果，也支持复制为 Markdown。复制的本地文件链接仅本机有效，发布时需另行上传。

![Seabird 文章排版风格展示与预览](docs/images/article-styles.webp)

- **风格平台**：在「设置与工具」管理写作平台，提交单个平台链接即可由 Agent 自动补全名称、Logo 和写作风格说明，也支持手动编辑与拖动排序。启用的平台会显示在文章页中，用于切换和生成多平台版本。
- **本地媒体**：查看当前素材目录下的图片和视频及其引用关系，筛选并清理未关联的文件。删除前会重新校验已保存的引用。
- **发布日历**：手动记录和查看文章的发布时间。删除文章时会同步删除对应发布记录。
- **应用内 Agent 对话**：无需配置 MCP 即可直接在右侧栏与本机 Agent 对话，支持引用素材或文章。在文章页对话时默认关联当前文章，选中正文可点击「修改选中内容」（支持润色、精简、扩写、更自然等快捷操作），对照后一键应用或撤销。
- **热点发现**：输入关注方向，由 Agent 查找近期话题，可将结果一键保存为素材。
- **文件与数据库**：在「设置与工具」中可浏览、编辑工作目录内的文本文件，或在数据库工具中直接执行 SQL 查询。

### 目录与快捷键

- 首次启动默认使用系统文稿目录下的 `seabird` 文件夹（macOS 为 `~/Documents/seabird`），可在「设置与工具」切换。素材和文章按工作目录隔离，导入的图片与视频存放在该目录的 `seabird-media` 中（支持 PNG、JPEG、GIF、WebP、AVIF、MP4、MOV、M4V、WebM，单文件最大 1 GB）。
- 快捷键：`⌘/Ctrl + S` 保存当前内容；`⌘/Ctrl + 1 / 2 / 3` 切换工作台、素材和文章。

## 连接外部 Agent

如果想在外部的 Codex 或 Claude Code 会话中直接访问 Seabird：

1. 打开「设置与工具 → 本地 Agent → 外部 Agent 连接（MCP）」。
2. 点击「一键连接」自动注册，或点击「复制配置任务」粘贴给本机 Codex / Claude Code 由其完成配置。
3. 新建 Agent 会话并调用 `workspace_info`，确认返回当前工作目录。

已有的同名 `seabird` MCP 配置不会被覆盖；切换工作目录或移动应用位置后，请先移除旧连接再重新配置。

- **MCP**：读取当前工作目录、列出和读写目录内的 UTF-8 文本文件（通过本地 stdio 通信，不开放网络端口）。
- **CLI**：读写数据库中的素材和文章、导入媒体附件；外部 Agent 可先运行 `"SEABIRD" --help` 获取完整参数。
- **Skill**：[Seabird Skill](skills/seabird/SKILL.md) 帮助支持 Skills 的 Agent 正确调用 CLI。

## CLI

将下方 `SEABIRD` 替换为桌面端可执行文件的完整路径（路径含空格时保留引号）：

```sh
"SEABIRD" --help
"SEABIRD" status --json
"SEABIRD" workspace get --json
"SEABIRD" workspace set --path "/path/to/workspace" --json
"SEABIRD" agent list --json
"SEABIRD" content list --workspace "/path/to/workspace" --json
"SEABIRD" mcp info --workspace "/path/to/workspace" --json
"SEABIRD" mcp status codex --workspace "/path/to/workspace" --json
"SEABIRD" mcp install codex --workspace "/path/to/workspace" --dry-run --json
"SEABIRD" mcp install codex --workspace "/path/to/workspace" --json
"SEABIRD" mcp remove codex --json
```

将 `codex` 替换为 `claude` 可配置 Claude Code。内容写入使用 `content save-material`、`content save-article` 和 `content import-media`；修改已有记录时需传入读取到的原始对象作为 `expected` 以防并发覆盖，具体 JSON 结构以 `--help` 为准。

## 数据与备份

- **数据位置**：素材、文章、风格平台、自定义排版风格和对话记录保存在系统应用数据目录的 `workbench.sqlite3` 中（路径可在「设置与工具 → 数据库工具」查看）；媒体文件保存在素材目录的 `seabird-media` 中。数据未由 Seabird 额外加密。
- **自动备份**：数据库快照与连接配置备份保存在独立的 `com.seabird.workbench-backups` 目录。普通保存最多每 5 分钟更新一次最新快照；删除内容或执行修改数据库的 SQL 前会自动备份，删除前备份失败时会中止删除。
- **恢复与另行备份**：自动备份不包含 `seabird-media` 中的图片和视频，且位于同一台设备，重要文件请另行备份。手动恢复数据库时，先关闭 Seabird 并保留原数据目录副本，移走旧的 `-wal` 和 `-shm` 文件后，将选定快照复制为 `workbench.sqlite3`。

## 开发与打包

需要 Node.js、npm、Rust 及 [Tauri 2 系统依赖](https://v2.tauri.app/start/prerequisites/)。

```sh
git clone git@github.com:jyjyxt/seabird-work-desktop.git
cd seabird-work-desktop
npm install
npm run tauri dev
```

仅预览界面可运行 `npm run dev`；本地文件、Agent 与数据库功能需在桌面应用中运行。打包安装包执行：

```sh
npm run tauri build
```
