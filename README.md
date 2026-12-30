<p align="center">
  <img src="design/icon.png" width="112" height="112" alt="Quick Note app icon" />
</p>

<h1 align="center">Quick Note</h1>

<p align="center">
  本地优先的 Markdown 桌面笔记应用：三栏工作区、源码与实时预览分栏、标签导航，以及随处可唤起的 <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Space</kbd> 快速搜索。
</p>

<p align="center">
  <strong>当前版本：v0.2.0</strong> · Windows 10/11 x64 · Tauri 2 + React + TypeScript + SQLite
</p>

---

## 简介

Quick Note 是一个本地优先、从零搭建的桌面笔记项目，目标是把“记下一条笔记”和“马上找到它”做顺手：

- **三栏布局**：左侧栏（All notes + 标签树 + 设置）、中间笔记列表 + 搜索、右侧 Markdown 工作区。
- **Markdown 编辑**：不再有单独的标题输入框；直接在 CodeMirror 6 编辑器中写 Markdown，标题自动从第一行派生。默认**分栏**：左侧 Markdown 源码，右侧实时渲染预览，可切换 `Edit / Split / Preview`。
- **Joplin 风格标签**：独立标签输入框 + chips + 自动补全；侧栏显示标签树、计数，可多选标签做 AND 筛选；标签不从正文 `#tag` 解析。
- **快速搜索与预览**：`Ctrl + Alt + Space` 唤起悬浮搜索栏，结果展示派生标题、标签、时间和纯文本摘要；点击/回车在独立的 Markdown 预览窗口中查看。
- **桌面集成**：系统托盘、关闭到托盘、可配置全局快捷键、主题与关闭行为设置；数据保存在本地 SQLite，不联网、不需要账号。

## v0.2 改版要点

针对“布局不够成熟、编辑区像纯文本文档、没有 Markdown 体验、标签逻辑单薄”的反馈，v0.2 参考了成熟开源笔记应用的做法并做了一轮较大改版：

| 方面 | 参考 | 本项目的落地 |
| --- | --- | --- |
| 整体布局 | [Joplin](https://github.com/laurent22/joplin) 的三栏（侧栏 / 笔记列表 / 编辑器+预览） | 左栏 All notes + 嵌套标签树 + 设置；中栏搜索 + 笔记列表；右栏 Markdown 工作区；侧栏可折叠 |
| Markdown 编辑 | [Memos v0.30](https://usememos.com/changelog/0-30-0) 的 CodeMirror 6 “decorated-source editor” + 格式工具栏 | CodeMirror 6 源码编辑 + 行内语法高亮 + 13 个格式按钮 + 快捷键 + 列表/引用续行 + 分栏实时预览 |
| 标题 | Bear / Joplin 的“首行即标题”习惯 | 去掉独立 title 输入；`deriveTitle()` 从 Markdown 首行派生标题（空内容为 `Untitled note`） |
| 标签 | [Joplin](https://joplinapp.org/plugins/plugin/joplin.plugin.alondmnt.tag-navigator/) 的独立标签输入/侧栏；[Obsidian](https://obsidian.md/ru/help/tags) / [Bear](https://bear.app/faq/how-to-use-tags-in-bear/) 的嵌套、计数、侧栏筛选与补全 | 独立 TagInput（chips、自动补全、新建标签、Enter/逗号/Backspace、blur 提交）；侧栏标签树（`work/urgent` 自动合成父节点、子树去重计数、父标签匹配子标签）；标签多选 AND 筛选；**不**从正文解析 `#tag` |
| 预览 | 本地 Markdown 渲染 | markdown-it + GFM 表格/任务列表 + highlight.js + DOMPurify；标题已在头部显示时预览隐藏重复的首行 H1 |
| 存储 | 用户确认继续使用 SQLite | SQLite（不改为 `.md` 文件）；v1→v2 自动迁移：旧 title 变 Markdown 开头 `# 标题`，旧标签原样保留 |

更完整的调研记录、来源与取舍见 [docs/design-notes-v0.2.md](docs/design-notes-v0.2.md)。

## 功能特性

### 布局与导航

- 主窗口默认 1200×760（最小 980×640）：
  - **左侧栏**：品牌、`New note`、`All notes`（总数）、`Tags` 标签树；底部 Quick search、Settings、数据库状态；可点击折叠按钮收起。
  - **中间笔记列**：搜索框、结果计数、活动标签筛选条、笔记列表（派生标题、纯文本摘要、更新时间、最多 3 个标签 + `+N`）。
  - **右侧工作区**：派生标题、更新时间、字数、保存状态、`Edit / Split / Preview` 切换、删除按钮、标签编辑器、Markdown 编辑器与预览。
- 输入即搜索，支持 `#tag` 与侧栏多标签筛选叠加；`All notes` 清空搜索与标签筛选。
- 空态区分：无笔记、无搜索结果、未选中、加载中、读取/保存错误。
- 响应式：1200×760 与 1000×680 均无横向溢出；侧栏可折叠，分栏比例固定 50/50。

### Markdown 编辑器（CodeMirror 6）

- **源码编辑**：保留 Markdown 文本；标题、粗体、斜体、删除线、引用、列表、代码、链接等语法高亮；无行号、自动换行。
- **格式工具栏**：H1 / H2 / H3、Bold、Italic、Strikethrough、Inline code、Code block、Quote、Bullet list、Numbered list、Task list、Link；对选区或当前行生效，支持撤销/重做。
- **快捷键**：`Ctrl+B` 粗体、`Ctrl+I` 斜体、`Ctrl+K` 链接、`Ctrl+S` 立即保存、`Ctrl+F` 编辑器内查找、`Ctrl+Z / Ctrl+Y`（及 `Ctrl+Shift+Z`）撤销/重做、`Tab / Shift+Tab` 缩进/反缩进；Enter 继续列表/引用，Backspace 删除标记。
- **分栏实时预览**：默认 Split（左源码、右预览）；`Edit` 仅源码，`Preview` 仅渲染预览。
- **标题派生**：`deriveTitle()` 取 Markdown 纯文本首行，最长 80 字符；空内容显示 `Untitled note`。数据库 `notes.title` 仅作查询缓存，由写入层自动派生。
- **预览渲染**：markdown-it（`html:false`、`linkify`、`breaks:true`、GFM 表格/删除线）、`markdown-it-task-lists`（只读复选框）、highlight.js 代码高亮、DOMPurify 消毒；标题自动生成锚点；外部 `http(s)`/`mailto` 链接交给系统浏览器（Tauri `plugin-opener` / 浏览器 `window.open`），应用内不导航。
- **自动保存**：内容或标签变化后立即更新界面，约 600ms 防抖写入；失焦、切换笔记/视图、筛选变化、新建、打开 Quick Search、外部 `edit-note` 会立即 flush；保存状态显示 `Saving…` / `Up to date` / `Couldn't save`。保存失败保留草稿并显示错误/Retry。
- **新笔记**：清空搜索与标签筛选、生成空笔记、选中并聚焦编辑器。

### 标签（Joplin 风格 + 嵌套/多选增强）

- **标签是独立数据**，由 `TagInput` 管理，不会从正文 `#tag` 自动创建标签；正文里的 `#tag` 只是普通文本（搜索框中的 `#tag` 仍用于按标签筛选）。
- **TagInput**：已选标签显示为可移除 chips；输入后 `Enter` / 逗号（`,` 或 `，`）提交，可一次输入多个逗号分隔标签；空输入按 `Backspace` 删除最后一个；失焦提交未完成输入；`Escape` 关闭建议。
- **自动补全**：根据已有标签按“前缀优先 → 匹配位置 → 使用次数”排序建议（最多 8 个，排除已选）；`↑/↓` + `Enter` 或鼠标点击选择；悬停仅视觉高亮，不会误选；没有匹配时显示创建提示，可直接新建标签。
- **规范化**：trim、去掉前导 `#`、转小写、去空、去重；保留中文、空格与 `/` 嵌套。
- **侧栏标签树**：`work/urgent` 自动生成父节点 `work` 与子节点 `urgent`；父节点计数为子树内去重后的笔记数；只显示有笔记使用的标签。
- **筛选**：点击标签切换选中（`aria-pressed`），可多选（AND）；点击 `work` 匹配 `work` 与 `work/*`，不匹配 `workout`；活动筛选 chips 可逐个移除或 `Clear`；`All notes` 清空标签筛选和搜索。
- **正在按某标签筛选时移除当前笔记的该标签**：列表会更新，但编辑器固定在当前笔记（pinned），避免自动保存刷新把正在编辑的笔记抽走；清除筛选后它回到列表。
- 已知限制：不支持标签重命名/全局删除/拖拽排序/标签颜色；带空格的标签可通过侧栏点击筛选，但无法用 `#tag` 搜索语法精确输入。

### 搜索

- 空查询：显示最近更新的笔记。
- `#work`：按标签筛选，支持嵌套前缀（`#work` 同时匹配 `work/urgent`，不匹配 `workout`）。
- 普通文本：在标题和正文中做不区分大小写的子串搜索（`%`、`_`、`!` 按字面量处理）。
- 侧栏多选标签与搜索条件叠加（AND）；`All notes` 清空所有筛选。
- 搜索基于 SQLite `LIKE`，未启用 FTS5/中文分词；不支持在搜索框里写多个 `#tag` 组合（用侧栏多选实现）。

### 悬浮搜索（Quick Search）与预览（Note Preview）

- **Quick Search**（`Ctrl + Alt + Space`、托盘或侧栏 `Quick search` 打开；560×420 无边框置顶）：
  - 输入即搜（100ms 防抖）；空输入显示最近更新；结果展示派生标题、标签 chips、更新时间与去标题纯文本摘要。
  - `↑/↓` 选择、`Enter` 打开、`Esc` 或关闭按钮隐藏；点击结果打开预览；再次唤起复用窗口、保留查询并聚焦/全选输入框。
- **Note Preview**（660×720 单窗口复用）：
  - 渲染 Markdown（标题、粗体、列表、任务列表、表格、引用、代码高亮、链接等）；头部显示派生标题、标签与更新时间；首个 H1 与派生标题相同时不重复渲染。
  - `Edit in main window` 跳回主窗口编辑（清空搜索与标签筛选）；主窗口修改/删除后自动刷新或显示不可用提示；`Close` 隐藏预览。

### 系统托盘、快捷键与设置

- **托盘**：`Open Quick Note`、`Open Quick Search`、`New Note`、`Quit Quick Note`；左键单击打开主窗口；关闭主窗口默认隐藏到托盘（设置可改为直接退出）；Quit 真正结束进程（包括隐藏窗口）。
- **全局快捷键**：默认 `Ctrl + Alt + Space`，可在设置中录制新组合、恢复默认或禁用；被占用时不崩溃、保留旧快捷键、显示错误警告，托盘/按钮仍可打开搜索栏；释放冲突后点击 Reset/重试可恢复。
- **设置**：主题（跟随系统/浅色/深色，全部窗口即时同步）、关闭行为（隐藏到托盘/退出）、搜索栏位置（每次居中/记住上次位置，Rust 跟踪并钳制到可见显示器）、快捷键录制/Reset/Disable；设置自动保存并持久化到 `settings.json`。
- 浏览器回退模式会明确提示：全局快捷键与托盘仅在桌面应用中生效。

## 界面预览

> 以下截图在浏览器回退模式下截取（与桌面端共用同一套界面）。桌面端状态胶囊会显示 `SQLite: ready`，并额外具备系统托盘与全局快捷键。

| 主窗口（浅色，分栏编辑） | 主窗口（深色） |
| --- | --- |
| ![Main window light](docs/screenshots/main-light.png) | ![Main window dark](docs/screenshots/main-dark.png) |

| 标签筛选（嵌套 + 多选 AND） | 设置（浅色） |
| --- | --- |
| ![Tag filters](docs/screenshots/tags-filter.png) | ![Settings light](docs/screenshots/settings-light.png) |

| 悬浮搜索栏 | 笔记预览（Markdown 渲染） |
| --- | --- |
| ![Quick Search](docs/screenshots/quick-search.png) | ![Note Preview](docs/screenshots/note-preview.png) |

更多截图见 `docs/screenshots/`（含深色设置、1000×680 窄窗口）。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 桌面壳 / 原生能力 | Tauri 2.13.1（Rust 2021 edition）、`tauri-plugin-sql`（SQLite）、`tauri-plugin-global-shortcut`、`tauri-plugin-opener`、内置托盘/菜单 API |
| 前端 | React 19、TypeScript 5.8（strict）、Vite 7 |
| Markdown 编辑 | CodeMirror 6 + `@codemirror/lang-markdown`、`@codemirror/search`、自定义格式引擎与主题 |
| Markdown 预览 | markdown-it 15、markdown-it-task-lists、highlight.js 11、DOMPurify 3 |
| 样式 | 原生 CSS 变量与 `data-theme` 明暗主题（无 UI 框架） |
| 本地数据 | SQLite（`notes`、`tags`、`note_tags`、`app_meta`），设置存 JSON |
| 测试 | Vitest、Playwright（浏览器回退模式）、`cargo test`、WebView2 CDP + Win32 桌面集成测试（开发期 scratch 脚本） |
| 打包 | Tauri CLI + NSIS（`currentUser`、English/简体中文） |

## 环境要求

- Windows 10/11 x64
- [Node.js](https://nodejs.org/) 20+（本项目在 Node 24.16 上验证）
- npm 10+（在 npm 11.13 上验证）
- Rust stable（在 rustc 1.96.0、`x86_64-pc-windows-msvc` 上验证）
- Visual Studio 2022 Build Tools（C++ 桌面开发）
- Microsoft Edge WebView2 Runtime
- 可选：Microsoft Edge 或 Playwright Chromium（运行 E2E 测试）

## 安装与运行

### 从 GitHub Release 安装（推荐给最终用户）

1. 打开 [Releases](https://github.com/sleepinrain/quick_note/releases) 页面，下载 `v0.2.0` 的 Windows 安装包 `Quick-Note_0.2.0_x64-setup.exe`（SHA-256 `e1033d82830ce46969f6e972d95402c9b4b29253b7875852bdfe109e4adb00d7`，约 3.42 MiB）。
2. 双击安装（当前用户安装，无需管理员权限；安装界面支持 English / 简体中文）。
3. 从开始菜单启动 **Quick Note**。

> 安装包未做代码签名，Windows SmartScreen 可能提示“已保护你的电脑”；选择“更多信息 → 仍要运行”即可。

### 从 v0.1.x 升级

1. 先通过托盘菜单 `Quit Quick Note` 退出旧版应用，避免数据库/可执行文件被占用。
2. （推荐）备份 `%APPDATA%\com.sleepinrain.quicknote\` 目录，尤其是 `quick_note.db` 与 `settings.json`。
3. 安装 v0.2.0。如果你之前把 v0.1 安装到了自定义目录（例如 `D:\...\Quick Note`），可以在安装时选择同一目录，或先卸载 v0.1 再安装 v0.2，避免同时存在两个版本。
4. 首次启动 v0.2 时会自动执行数据迁移（见下文）：旧笔记标题变成 Markdown 首行 `# 标题`，旧标签原样保留；一次迁移后数据库版本记为 2，不会重复执行。

> 迁移会改写应用数据中的笔记内容，旧版 v0.1 仍能打开迁移后的数据库，但会把 `# 标题` 也当作正文显示；确认不需要回退后再长期使用 v0.2。

### 从源码启动开发模式

```powershell
cd E:\my_project\codex\quick_note
npm install
npm run tauri dev
```

如果 PowerShell 执行策略拦截 `npm.ps1`，请使用 `npm.cmd`：

```powershell
npm.cmd install
npm.cmd run tauri dev
```

> 本机若配置了不可用的 HTTP 代理，Cargo 下载依赖可能失败；可先设置 `$env:NO_PROXY='*'; $env:no_proxy='*'` 再运行 Tauri 命令。

### 浏览器中预览前端（界面预览 / 调试 / E2E）

```powershell
npm run dev
```

没有 Tauri 运行时时，应用自动切换到**浏览器回退模式**：笔记存 `localStorage`（同样执行 v1→v2 迁移，使用 `quick-note.notes.schema-version` 标记）、命名弹窗模拟多窗口、`BroadcastChannel` 同步事件。该模式不包含托盘与全局快捷键，仅用于界面开发与 Playwright。

## 使用说明

### 标题与保存

- **标题不是单独字段**：第一行就是标题。推荐以 `# 我的标题` 开头；若第一行是普通文本，则标题取该行文本（最长 80 字符，超出显示 `…`）。
- 旧版笔记迁移时：若旧 title 非空且原 content 首行尚未表达该标题，会在最前面插入 `# 旧标题`（内容为空则直接成为 `# 旧标题`）；若旧 title 与 content 相同或首行已等于 title，则保留原内容。
- 修改内容/标签约 600ms 后自动保存；失焦、切换笔记、切换筛选、新建、打开快速搜索时立即保存。保存状态在头部右侧显示；保存失败会保留草稿并提供 Retry。
- 编辑中可随时按 `Ctrl+S` 立即保存。

### 快捷键

| 位置 | 操作 | 行为 |
| --- | --- | --- |
| 全局（桌面端） | `Ctrl + Alt + Space`（可修改） | 显示并聚焦悬浮搜索栏；已显示时聚焦并全选查询 |
| Markdown 编辑器 | `Ctrl+B` / `Ctrl+I` / `Ctrl+K` | 粗体 / 斜体 / 链接 |
| Markdown 编辑器 | `Ctrl+S` | 立即保存（阻止浏览器保存对话框） |
| Markdown 编辑器 | `Ctrl+F` / `Esc` | 编辑器内查找 / 关闭查找面板 |
| Markdown 编辑器 | `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` | 撤销 / 重做 |
| Markdown 编辑器 | `Tab` / `Shift+Tab` | 缩进 / 反缩进 2 空格 |
| Markdown 编辑器 | `Enter` / `Backspace` | 继续列表或引用 / 删除 Markdown 标记 |
| 搜索栏 | `↑` / `↓` / `Enter` / `Esc` | 选择结果 / 打开预览 / 隐藏 |
| 主窗口 | 托盘左键 / 右键菜单 | 打开主窗口 / 打开搜索栏、新建笔记、退出等 |
| 预览窗口 | `Edit in main window` / `Close` | 跳回主窗口编辑 / 隐藏预览 |

> 全局快捷键被其他程序占用时，应用会在顶部显示警告、设置面板显示错误，并保留旧快捷键；仍可通过侧栏 `Quick search` 或托盘打开搜索栏。

### 标签

- 在笔记头部 `Tags` 输入框添加标签，`Enter` 或逗号提交，可一次输入 `work, idea, todo`；输入时会出现已有标签建议，可用方向键或鼠标选择。
- 标签支持中文、空格与 `/` 嵌套（如 `work/urgent`）；全部规范化为小写。
- 侧栏 `Tags` 展示嵌套树与笔记计数；点击一个或多个标签筛选（AND）；点击 `All notes` 清除筛选和搜索。
- 标签独立于正文；在 Markdown 中写 `#work` 不会自动成为标签，需要在 Tags 输入框中添加。

### 搜索

- 空输入：最近更新；
- `#work`：按标签筛选（匹配 `work` 及其嵌套子标签，不匹配 `workout`）；
- 其他文本：标题/正文不区分大小写子串搜索；
- 侧栏标签可多选，与搜索条件同时生效。

### 数据与设置位置

| 内容 | 路径 |
| --- | --- |
| 笔记数据库 | `%APPDATA%\com.sleepinrain.quicknote\quick_note.db`（另有 `-wal`/`-shm`） |
| 用户设置 | `%APPDATA%\com.sleepinrain.quicknote\settings.json` |

- 数据库结构版本记录在 `app_meta`（`schema_version = 2`）；迁移幂等，失败不会写版本，下次启动重试。
- 删除 `settings.json` 会恢复默认设置；备份时建议退出应用后复制整个 `com.sleepinrain.quicknote` 目录。
- 卸载应用不会自动删除以上数据；如需彻底清理，手动删除该目录（会丢失笔记）。

## 数据迁移（v0.1 → v0.2）

- 旧版 `notes.title` + `content` → 迁移为 Markdown `content`（旧标题变成开头 `# 标题`），`notes.title` 改为由内容派生的缓存。
- 旧 `note_tags` 与标签不变（因为标签保持独立输入，不迁移为 inline/frontmatter）。
- 主窗口启动时创建 `app_meta` 并执行迁移；只读的搜索/预览窗口等待 `schema_version >= 2` 后才读库，避免读到半迁移状态。
- 浏览器回退模式执行等价迁移并写 `quick-note.notes.schema-version`。
- 迁移逻辑为纯函数（`src/markdown/legacyMigration.ts`）+ 版本门控（`src/db/migrate.ts`），有 25 项单元测试、浏览器迁移 E2E、真实桌面端旧库副本迁移验证。

## 测试

```powershell
npm run test          # Vitest：纯函数单元测试
npm run test:rust     # Rust：cargo test
npm run test:e2e      # Playwright：浏览器回退模式界面流程
npm run test:all      # 顺序运行以上全部
```

- **Vitest**：17 个文件 / **568** 项。覆盖标签规范化、查询解析、LIKE 转义、日期、摘要、SQLite 行转换、设置归一化、快捷键、Markdown 纯文本/标题派生/H1 去重、旧数据迁移、标签树、格式命令引擎、Markdown 渲染语义/安全等。测试位于 `tests/unit/`。
- **Playwright**：**33** 项，Edge 159 与 Chromium 161 均全绿。覆盖三栏/折叠、无 title 输入、Markdown 编辑/工具栏/快捷键/分栏实时预览、自动保存与保存失败重试、标签输入/补全/新建/移除、侧栏标签树嵌套计数与多选 AND、搜索+筛选组合、切换 flush、删除、快速搜索、Markdown 预览窗口、设置与主题、旧格式迁移（含幂等）。测试位于 `tests/e2e/`。
- **Rust**：`cargo test --locked` **36** 项，覆盖设置/快捷键/窗口定位/事件载荷等，测试内嵌在 `src-tauri/src/*.rs`。
- **真实桌面端集成**（开发期脚本，不在仓库内）：在隔离测试标识与旧数据库副本上安装真实 v0.2 安装包并启动 WebView2，通过 CDP + Win32 窗口检查验证 **51** 项断言：旧库迁移、真实 SQLite、Markdown 编辑/预览、标签、搜索、快速搜索/预览窗口、主题跨窗口、关闭到托盘、重新显示、Quit 真正退出；并完成测试安装包的静默安装/启动/卸载。
- 首次运行 E2E 需要 Playwright 浏览器；默认使用本机 Edge（`channel: "msedge"`），也可切换为 Chromium：

```powershell
npx playwright install chromium
$env:PW_BROWSER = "chromium"; npm run test:e2e
```

> Playwright 只覆盖浏览器回退模式；托盘、真实快捷键注册、SQLite 迁移等桌面能力由 Rust 测试与开发期桌面集成测试覆盖。

## 构建与打包

```powershell
npm run tauri build
```

产物：

- 独立可执行文件：`src-tauri/target/release/quick-note.exe`
- NSIS 安装包：`src-tauri/target/release/bundle/nsis/Quick Note_0.2.0_x64-setup.exe`（本地文件名；上传 GitHub Release 时使用资产名 `Quick-Note_0.2.0_x64-setup.exe`）

构建配置：

- 安装模式 `currentUser`；安装语言 English / 简体中文；WebView2 使用默认策略。
- 版本号来源：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json`（均为 `0.2.0`）。
- 应用图标：`design/icon.png` → `npx tauri icon design/icon.png`；favicon 位于 `public/favicon.png`。
- 发布新版本时请同步更新三处版本号、`docs/release-notes/`、`99-进度记录.md` 并重新构建。

## 项目结构

```text
quick_note/
├─ design/                     # 应用图标源文件（1024×1024）与预览
├─ docs/
│  ├─ design-notes-v0.2.md     # v0.2 调研依据与设计说明
│  ├─ learning-plan/           # 阶段文档 + 进度记录（含 v0.2 记录）
│  ├─ screenshots/             # README 截图
│  └─ release-notes/           # v0.1.0 / v0.2.0 发布说明
├─ public/favicon.png
├─ src/
│  ├─ components/
│  │  ├─ AppSidebar.tsx        # 左侧栏 + 嵌套标签树
│  │  ├─ TagInput.tsx          # Joplin 风格标签输入 + 自动补全
│  │  ├─ MarkdownEditor.tsx    # CodeMirror 6 + 格式工具栏
│  │  ├─ MarkdownPreview.tsx   # 安全 Markdown 渲染
│  │  ├─ MarkdownWorkspace.tsx # 派生标题/视图切换/保存状态/标签/编辑器/预览
│  │  ├─ NoteList.tsx、EmptyState.tsx、noteExcerpt.ts
│  │  ├─ SettingsPanel.tsx、ShortcutSection.tsx、AppSettingsProvider.tsx
│  │  └─ BrandMark.tsx、LayoutIcons.tsx、icons.tsx
│  ├─ pages/                   # 主窗口、悬浮搜索、笔记预览
│  ├─ markdown/                # deriveTitle、plainText、legacyMigration、noteModel、formatMarkdown、renderMarkdown、markdown.css
│  ├─ data/notes.ts            # 统一数据门面（SQLite / localStorage 回退）
│  ├─ db/                      # SQLite 客户端、schema、migrate、notes、tags、transform
│  ├─ tags/                    # 标签规范化、tagTree（嵌套/计数/匹配）
│  ├─ search/                  # parseQuery、LIKE 转义
│  ├─ settings/                # 快捷键辅助、主题应用
│  ├─ desktop/、platform/、tauri/、types/、utils/
├─ src-tauri/                  # Rust 桌面后端（托盘/快捷键/窗口/设置）
├─ tests/unit/、tests/e2e/     # Vitest / Playwright
├─ package.json、vite.config.ts、vitest.config.ts、playwright.config.ts
└─ README.md
```

## 前后端边界与实现说明

- **前端**：三栏界面、Markdown 编辑与预览、标签输入与筛选、搜索解析、Markdown 纯函数与迁移纯函数、自动保存与多窗口事件；普通 SQLite 读写通过 `@tauri-apps/plugin-sql`。
- **Rust 后端**：托盘/菜单、全局快捷键、窗口显示/隐藏/定位、关闭到托盘/退出、设置与搜索栏位置持久化、跨窗口事件。窗口显示隐藏统一走 Rust command，避免多窗口状态不一致。
- **设置归 Rust 管理**：搜索栏位置由 Rust 跟踪并在隐藏/更新设置/退出时落盘；前端设置面板只读展示。
- **数据版本**：`CURRENT_SCHEMA_VERSION = 2`；只读窗口无 `sql:allow-execute`，启动时等待主窗口建表、迁移完成后再查询。
- **安全**：Markdown `html:false` + DOMPurify 白名单；外链仅允许 `http(s)`/`mailto`，经系统浏览器打开；预览不执行脚本。
- **测试用隔离**：v0.2 桌面实测使用独立 identifier 的测试构建与用户数据库副本，完成后卸载并清理；未改动用户真实数据与已安装的 v0.1。

更详细的阶段记录见 `docs/learning-plan/99-进度记录.md`，v0.2 调研与取舍见 `docs/design-notes-v0.2.md`。

## 已知问题与限制

- **存储仍为 SQLite，不是 `.md` 文件**（用户确认）：无法直接用 Obsidian / VS Code 打开；后续可增加 Markdown 导入/导出或文件存储模式。
- **标签独立于正文**（Joplin 风格）：正文中的 `#tag` 不会被识别为标签；需在 Tags 输入框添加。带空格的标签无法用 `#tag` 搜索语法精确输入，可在侧栏点击筛选。
- 本轮不做标签重命名/删除、批量管理、标签树折叠、拖拽排序、标签颜色；标签树按名称排序（自动补全按使用频率）。
- 搜索基于 SQLite `LIKE` 子串；不支持 FTS5、中文分词、相关性排序；多标签组合需通过侧栏多选，搜索框只支持单个 `#tag` + 文本。
- 自动保存约 600ms 防抖；在浏览器中恰好于防抖窗口内直接刷新可能丢失最后几个字符（Tauri 关闭主窗口是隐藏到托盘，计时器继续；失焦/切换/新建等都会 flush）。未加 `beforeunload` 强制写入。
- 视图模式（Edit/Split/Preview）、侧栏折叠状态、分栏比例不持久化（每次启动默认 Split、侧栏展开、50/50），不支持拖拽分隔条。
- Markdown 渲染支持常用 GFM 子集（标题/强调/删除线/列表/任务/引用/表格/代码高亮/链接/图片/HR）；不支持数学公式、图表、Wikilink、嵌入、自定义容器；原始 HTML 被禁用；本地图片上传/管理未实现（远程图片/数据 URL 可显示）。
- 任务列表项的 `Enter` 续行是 `- `（CodeMirror 内置 `insertNewlineContinueMarkup` 行为，不自动补 `[ ] `），可用 Task list 工具栏转换。
- 标签重命名/删除、删除确认/撤销、单实例限制、开机自启动、自动更新、导入/导出、数据库自动备份/加密、云同步均未实现。
- 安装包未代码签名，可能触发 SmartScreen；仅构建/验证 Windows NSIS 安装包，macOS/Linux 未验证。
- 浏览器回退模式不是发行形态：无托盘/全局快捷键，数据存 `localStorage`，关闭弹窗依赖脚本打开的窗口。
- v0.2 未重复模拟“启动时全局快捷键被占用”的桌面 UI 场景（v0.1 已验证，v0.2 后端与设置 Provider 未变，Rust 单测覆盖解析/回滚）；建议安装后如遇冲突留意顶部警告并可用托盘打开搜索栏。
- 打包 JS 约 1.19MB（gzip 404KB，含 CodeMirror + highlight.js），有 Vite chunk-size 提示，不影响本地运行。

## 后续规划

- Markdown 文件导出/导入（可选每篇 `.md` + frontmatter），以及可选的本地文件夹模式
- Markdown 增强：数学公式、Mermaid、图片粘贴/附件、Wikilink/反向链接、脚注
- 标签管理：重命名、删除、颜色、折叠/排序、多标签搜索语法
- 视图偏好持久化、可拖拽分栏、侧栏/笔记列表宽度记忆
- 自动保存草稿增强（`beforeunload`/关闭前 flush）、已失败保存的自动重试提示
- 开机自启动、单实例、数据库自动备份、Markdown 导出
- FTS5、中文分词、多标签组合搜索
- GitHub Actions 自动测试/构建/发布、自动更新
- 多设备同步

## 相关文档

- [交接说明（接手开发先读）](HANDOFF.md)
- [v0.2 设计说明：布局、Markdown 编辑器与标签](docs/design-notes-v0.2.md)
- [v0.2.0 发布说明](docs/release-notes/v0.2.0.md)
- [学习与开发路线总览](docs/learning-plan/00-路线总览.md)
- [进度记录与验收结果](docs/learning-plan/99-进度记录.md)
- [v0.1.0 发布说明](docs/release-notes/v0.1.0.md)
- GitHub 仓库：<https://github.com/sleepinrain/quick_note>

## 调研参考

- Joplin：<https://github.com/laurent22/joplin>（三栏布局、Markdown 编辑器/预览）；PCMag 评测：<https://www.pcmag.com/reviews/joplin>；标签插件说明：<https://joplinapp.org/plugins/plugin/joplin.plugin.alondmnt.tag-navigator/>
- Memos v0.30 发布说明（CodeMirror 6 编辑器、格式工具栏、标签补全）：<https://usememos.com/changelog/0-30-0>
- Obsidian 标签帮助（内联/嵌套/标签视图/格式规则）：<https://obsidian.md/ru/help/tags>
- Bear 标签帮助（任意位置、自动补全、嵌套、多词）：<https://bear.app/faq/how-to-use-tags-in-bear/>
- Zettlr 内联标签与 YAML front matter：<https://docs.zettlr.com/en/syntax/inline-extensions.html>

## 作者

- 作者：sleepinrain
- 项目仓库：<https://github.com/sleepinrain/quick_note>
