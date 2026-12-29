<p align="center">
  <img src="design/icon.png" width="112" height="112" alt="Quick Note app icon" />
</p>

<h1 align="center">Quick Note</h1>

<p align="center">
  本地优先的轻量桌面笔记应用：随手记下，随处用 <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Space</kbd> 搜索。
</p>

<p align="center">
  <strong>当前版本：v0.1.0（MVP）</strong> · Windows 10/11 x64 · Tauri 2 + React + TypeScript + SQLite
</p>

---

## 简介

Quick Note 是一个从零搭建、用于学习和实践的桌面笔记项目。它把“记一条笔记”和“马上找到它”做成本地小工具：

- 数据保存在本机 SQLite，不联网、不需要账号。
- 全局快捷键唤起无边框搜索栏，输入即搜，回车/点击即可预览。
- 关闭主窗口默认收起到系统托盘，应用继续在后台待命。

项目按 `docs/learning-plan/` 中的 8 个阶段逐步完成；当前已补齐阶段 7（桌面特性）和阶段 8（测试、打包与发布准备），达到 MVP 验收状态。

## 功能特性

- **笔记管理**：新建、编辑、删除笔记；标题与正文失焦后立即保存；支持多标签（如 `work, idea, todo`），自动去除空格、`#` 前缀并转小写、去重。
- **本地搜索**：主窗口搜索框与悬浮搜索栏共用一套语法。
  - 空查询：显示最近更新的笔记；
  - `#work`：按标签精确匹配；
  - 普通文本：在标题和正文中做不区分大小写的子串搜索（`%`、`_` 按字面量处理）。
- **悬浮搜索栏（Quick Search）**：`Ctrl + Alt + Space` 或托盘/主窗口按钮唤起；空输入显示最近笔记；结果展示标题、标签、更新时间与内容摘要；支持 `↑`/`↓` 选择、`Enter` 打开、`Esc` 隐藏；再次唤起会复用窗口并聚焦输入框。
- **笔记预览（Note Preview）**：单窗口复用；展示标题、标签、更新时间、完整正文（保留换行）；支持“Edit in main window”跳回主窗口编辑；主窗口修改或删除笔记后预览自动刷新/提示；被删除的笔记会显示不可用状态。
- **系统托盘**：菜单包含 `Open Quick Note`、`Open Quick Search`、`New Note`、`Quit Quick Note`；左键单击托盘图标打开主窗口；关闭主窗口默认隐藏到托盘（可在设置改为直接退出）。
- **全局快捷键**：默认 `Ctrl + Alt + Space`，可在设置中录制新组合、恢复默认或禁用；快捷键被其他程序占用时应用不会崩溃，会保留旧组合、在界面显示错误提示，并继续可通过托盘/主窗口按钮打开搜索栏。
- **基础设置**：主题（跟随系统/浅色/深色）、关闭行为（隐藏到托盘/退出应用）、搜索栏位置（每次居中/记住上次位置）；快捷键修改后所有窗口即时同步主题与快捷键提示；设置持久化到本地 `settings.json`。
- **多窗口同步**：主窗口、搜索栏、预览窗口通过事件同步笔记变更、主题设置和跳转请求。
- **可访问性与体验**：语义化对话框、焦点管理、`Esc` 关闭、键盘操作、加载/错误/空状态、明暗主题对比度与响应式布局（主窗口 760×540 起可用）。

## 界面预览

> 以下截图在浏览器回退模式下截取（与桌面端共用同一套界面）。桌面端的状态胶囊会显示 `SQLite: ready`，并额外具备系统托盘与全局快捷键。

| 主窗口（浅色） | 主窗口（深色） |
| --- | --- |
| ![Main window light](docs/screenshots/main-light.png) | ![Main window dark](docs/screenshots/main-dark.png) |

| 悬浮搜索栏 | 笔记预览 |
| --- | --- |
| ![Quick Search](docs/screenshots/quick-search.png) | ![Note Preview](docs/screenshots/note-preview.png) |

| 设置（浅色） | 设置（深色） |
| --- | --- |
| ![Settings light](docs/screenshots/settings-light.png) | ![Settings dark](docs/screenshots/settings-dark.png) |

## 技术栈

| 层 | 技术 |
| --- | --- |
| 桌面壳 / 原生能力 | Tauri 2.13（Rust 2021 edition）、`tauri-plugin-sql`（SQLite）、`tauri-plugin-global-shortcut`、内置托盘 API |
| 前端 | React 19、TypeScript 5.8（strict）、Vite 7 |
| 样式 | 原生 CSS 变量与明暗主题（无额外 UI 框架） |
| 本地数据 | SQLite（`notes`、`tags`、`note_tags`），设置存 JSON |
| 测试 | Vitest（纯函数与组件工具）、Playwright（浏览器回退模式的界面流程测试）、`cargo test`（Rust 单元测试） |
| 打包 | Tauri CLI + NSIS（`currentUser` 安装、中文/英文安装界面） |

## 环境要求

- Windows 10/11 x64
- [Node.js](https://nodejs.org/) 20+（本项目在 Node 24.16 上验证）
- npm 10+（在 npm 11.13 上验证）
- Rust stable（在 rustc 1.96.0、`x86_64-pc-windows-msvc` 上验证）
- Visual Studio 2022 Build Tools（C++ 桌面开发）
- Microsoft Edge WebView2 Runtime（Windows 11 通常已自带）
- 可选：Microsoft Edge 或 Playwright Chromium（运行 E2E 测试用）

## 安装与运行

### 方式一：使用 GitHub Release 安装包（推荐给最终用户）

1. 打开仓库的 [Releases](https://github.com/sleepinrain/quick_note/releases) 页面，下载 `v0.1.0` 的 Windows 安装包（`Quick-Note_0.1.0_x64-setup.exe`）。
2. 双击安装。安装程序为当前用户安装，无需管理员权限；安装完成后从开始菜单/桌面启动 **Quick Note**。
3. 首次启动会创建本地数据库；拖动鼠标到屏幕底部托盘区可找到 Quick Note 图标。

> 安装包当前未做代码签名，Windows SmartScreen 可能提示“已保护你的电脑”，选择“更多信息 → 仍要运行”即可。

### 方式二：从源码启动开发模式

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

### 方式三：在浏览器中预览前端（仅界面预览 / 调试）

```powershell
npm run dev
```

打开终端提示的地址（默认 `http://localhost:1420`）。没有 Tauri 运行时的情况下，应用自动切换到**浏览器回退模式**：数据存到 `localStorage`、用命名弹窗模拟多窗口、用 `BroadcastChannel` 同步状态。该模式不包含系统托盘与全局快捷键，仅用于界面开发与 Playwright 测试。

## 使用说明

### 快捷键与托盘

| 操作 | 行为 |
| --- | --- |
| `Ctrl + Alt + Space`（默认，可在设置修改） | 显示并聚焦悬浮搜索栏；再次按下会聚焦搜索栏并全选当前查询（不隐藏） |
| 搜索栏内 `↑` / `↓` | 切换选中的结果 |
| 搜索栏内 `Enter` | 打开选中结果的预览 |
| 搜索栏内 `Esc` 或右上角关闭按钮 | 隐藏搜索栏 |
| 主窗口关闭按钮（默认） | 隐藏到系统托盘，应用继续运行 |
| 托盘左键单击 | 打开主窗口 |
| 托盘右键菜单 | `Open Quick Note` / `Open Quick Search` / `New Note` / `Quit Quick Note` |
| 设置 → Close behavior → `Quit Quick Note` | 关闭主窗口时真正退出应用（隐藏的搜索/预览窗口不会阻止退出） |
| 预览窗口 `Edit in main window` | 打开主窗口并定位到该笔记 |
| 预览窗口 `Close` / 标题栏关闭按钮 | 隐藏预览窗口（窗口复用） |

### 搜索语法

- 空输入 → 最近更新的笔记；
- `#work` → 精确匹配规范化后的标签 `work`；
- 其他文本 → 在标题和正文中做不区分大小写的子串搜索。

> 搜索当前基于 SQLite `LIKE`，未启用 FTS5，未做中文分词；同时只能使用一个标签或一段文本，不支持 `#work #urgent` 这类组合查询（见后续规划）。

### 数据与设置位置

| 内容 | 路径 |
| --- | --- |
| 笔记数据库 | `%APPDATA%\com.sleepinrain.quicknote\quick_note.db`（另有 `-wal`/`-shm` 临时文件） |
| 用户设置 | `%APPDATA%\com.sleepinrain.quicknote\settings.json` |

- 设置包括快捷键、主题、关闭行为、搜索栏位置模式及搜索栏上次位置（物理像素）。删除 `settings.json` 会恢复默认设置。
- `settings.json` 缺失或损坏时应用会回退默认值并正常启动。
- 备份时建议退出应用后复制整个 `com.sleepinrain.quicknote` 目录。

## 测试

项目包含三类自动化测试：

```powershell
npm run test          # Vitest：纯函数单元测试
npm run test:rust     # Rust：cargo test
npm run test:e2e      # Playwright：浏览器回退模式的界面流程测试
npm run test:all      # 依次运行以上全部
```

- **Vitest**：覆盖标签规范化、查询解析、LIKE 转义、日期格式化、摘要生成、SQLite 行转换、设置归一化、快捷键录制与格式化等纯函数。测试位于 `tests/unit/`。
- **Rust**：覆盖设置默认值/序列化/损坏回退/持久化、快捷键解析与校验、搜索窗口定位与多显示器夹取、事件载荷字段等；`cargo test --manifest-path src-tauri/Cargo.toml`。测试内嵌在 `src-tauri/src/*.rs`。
- **Playwright**：主窗口新建/编辑/标签/搜索/删除/刷新持久化、悬浮搜索（弹窗打开、过滤、键盘操作、复用聚焦）、预览（打开、刷新、编辑跳转、删除提示、关闭）、设置（主题、关闭行为、位置、快捷键录制/重置/禁用、焦点管理）、跨窗口主题同步等。测试位于 `tests/e2e/`。

首次运行 E2E 前，如本机没有 Playwright 浏览器，可执行：

```powershell
npx playwright install chromium
```

默认使用本机 Microsoft Edge（`channel: "msedge"`），无需额外下载；也可以切换到 Playwright 自带的 Chromium：

```powershell
$env:PW_BROWSER = "chromium"
npm run test:e2e
```

> E2E 测试运行在浏览器回退模式，无法覆盖真实的系统托盘、全局快捷键和 SQLite 桌面端集成；这些能力的验证方式见 `docs/learning-plan/99-进度记录.md` 的阶段 7/8 记录（含手工/桌面实测项）。

### 当前验证结果（2026-12-29，v0.1.0）

| 验证项 | 结果 |
| --- | --- |
| Vitest 纯函数单测 | 8 个文件 / 278 项通过 |
| Rust 单测（含设置、快捷键、窗口定位） | 36 项通过（`cargo test --locked`） |
| Playwright 界面流程（Edge 159 / Chromium 161） | 各 21 项通过（共 42 项） |
| 真实桌面端集成测试（WebView2 CDP + Win32 窗口检查） | 56 项通过：真实 SQLite 读写、搜索窗口显示/聚焦、预览复用/同步、设置与主题跨窗口同步、快捷键冲突恢复、关闭到托盘与 Quit 退出 |
| 启动快捷键冲突场景（另一进程占用 `Ctrl+Alt+Space`） | 14 项通过：不崩溃、显示警告、保留旧状态、释放后可恢复 |
| Windows NSIS 安装包 | 静默安装、启动、卸载均通过（安装包 3.14 MiB） |

桌面端集成测试不替代人工点击托盘图标/实际按下全局快捷键的体验测试：自动化已验证快捷键在系统中的注册状态与冲突处理、托盘图标窗口的创建、关闭到托盘及重新显示主窗口的路径；建议安装后在真实桌面再确认一次个人习惯的按键组合与托盘操作。

## 构建与打包

```powershell
npm run tauri build
```

构建完成后可在 `src-tauri/target/release/` 找到独立可执行文件 `quick-note.exe`，安装包位于：

```text
src-tauri/target/release/bundle/nsis/Quick Note_0.1.0_x64-setup.exe
```

- 安装模式：`currentUser`（当前用户）；
- 安装语言：English / 简体中文；
- 本地构建文件名为 `Quick Note_0.1.0_x64-setup.exe`；上传到 GitHub Release 时资产名会规范化为 `Quick-Note_0.1.0_x64-setup.exe`；
- 版本号来源：`package.json` 与 `src-tauri/Cargo.toml`（均为 `0.1.0`），同时写入 `src-tauri/tauri.conf.json`；
- 应用图标由 `design/icon.png` 经 `npx tauri icon design/icon.png` 生成到 `src-tauri/icons/`；
- 发布新版本时，请同步更新 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 的版本号，并更新 `docs/release-notes/` 中的发布说明。

## 项目结构

```text
quick_note/
├─ design/                     # 应用图标源文件（1024×1024）与预览
├─ docs/
│  ├─ learning-plan/           # 8 个学习阶段文档 + 进度记录
│  ├─ screenshots/             # README 使用的界面截图
│  └─ release-notes/           # 版本发布说明
├─ src/                        # React + TypeScript 前端
│  ├─ components/              # 编辑器、列表、设置面板、快捷键录制等
│  ├─ data/                    # 统一的数据访问门面（Tauri SQLite / 浏览器 localStorage）
│  ├─ db/                      # SQLite 客户端、表结构、查询与行转换
│  ├─ desktop/                 # 桌面命令与事件（Tauri invoke / 浏览器回退）
│  ├─ pages/                   # 主窗口、悬浮搜索、笔记预览
│  ├─ platform/                # 运行时判定、浏览器回退实现
│  ├─ search/                  # 查询解析、LIKE 转义
│  ├─ settings/                # 快捷键辅助函数、主题应用
│  ├─ tags/                    # 标签规范化
│  ├─ tauri/                   # 应用信息等 Tauri 封装
│  ├─ types/                   # Note、设置、事件类型
│  └─ utils/                   # 日期格式化、摘要
├─ src-tauri/                  # Rust 桌面后端
│  ├─ src/
│  │  ├─ lib.rs                # 插件、状态、托盘、快捷键、窗口事件装配
│  │  ├─ commands.rs           # 前端可调用的 Tauri commands
│  │  ├─ desktop.rs            # 窗口显示/隐藏/定位、关闭到托盘/退出
│  │  ├─ shortcuts.rs          # 全局快捷键校验、注册、冲突恢复
│  │  ├─ settings.rs           # 设置模型与 settings.json 持久化
│  │  ├─ state.rs              # 线程安全内存状态
│  │  └─ tray.rs               # 系统托盘与菜单
│  ├─ capabilities/            # Tauri 权限（主窗口 / 只读窗口）
│  ├─ icons/                   # 应用图标（由设计源图生成）
│  ├─ tauri.conf.json          # 窗口、打包、NSIS 配置
│  └─ Cargo.toml / Cargo.lock
├─ tests/
│  ├─ unit/                    # Vitest 单元测试
│  └─ e2e/                     # Playwright 界面流程测试
├─ package.json / package-lock.json
├─ vite.config.ts / vitest.config.ts / playwright.config.ts
└─ README.md
```

## 前后端边界与实现说明

- **前端**负责界面状态、搜索解析、标签规范化、普通 SQLite 读写（通过 `@tauri-apps/plugin-sql`）以及浏览器回退模式。
- **Rust 后端**负责桌面系统能力：托盘、菜单、全局快捷键、窗口显示/隐藏/定位、关闭行为、设置持久化和跨窗口事件。窗口显示与隐藏统一走 Rust command，前端不再直接调用 `WebviewWindow.show()/hide()`，避免多窗口状态不一致。
- **设置数据归 Rust 管理**：搜索栏位置由 Rust 监听窗口移动事件跟踪，并在隐藏/更新设置/退出时落盘；前端设置面板只读展示。
- **多窗口同步**通过事件完成：主窗口写入后发 `notes-changed`；Rust 发出 `open-preview`、`edit-note`、`new-note`、`focus-search-input`、`settings-changed`。浏览器回退模式用同名事件 + `BroadcastChannel` 模拟。
- **浏览器回退模式**只用于开发与 E2E，不模拟托盘/全局快捷键；在该模式下设置面板会明确提示，数据落在 `localStorage`。

更详细的契约与阶段验收记录见 `docs/learning-plan/99-进度记录.md` 和 `docs/release-notes/v0.1.0.md`。

## 已知问题与限制

- 标题、正文与标签在**失焦时保存**（标签在失焦或按 Enter 时保存）；如果输入后立刻强制结束进程，最后一次未失焦的修改可能丢失。删除/新建等操作已做写入队列，避免失焦保存与删除并发导致的竞态。
- 搜索使用 SQLite `LIKE` 子串匹配，不支持多标签组合、FTS5、中文分词或相关性排序；结果按更新时间倒序。
- 预览窗口只展示纯文本，不支持 Markdown 渲染与直接编辑。
- 全局快捷键依赖操作系统注册：若组合已被其他程序占用，会显示错误并保留旧快捷键，不会崩溃；此时仍可通过托盘或主窗口按钮打开搜索栏。
- 默认快捷键 `Ctrl + Alt + Space` 在部分语言/输入法环境下可能被系统或其他软件占用，可在设置中更换或禁用。
- 未实现单实例限制：重复启动可能产生多个实例/托盘图标，编辑前请确认只运行一个实例。
- 未实现自动更新、开机自启动、云同步、导入/导出、数据库自动备份和 Markdown 预览（列入后续版本）。
- 安装包未代码签名，可能触发 SmartScreen 提示；当前仅构建/验证 Windows NSIS 安装包，macOS/Linux 未验证。
- 浏览器回退模式不是正式发行形态：没有托盘和全局快捷键，数据存于浏览器 `localStorage`，且关闭弹窗依赖脚本打开的窗口。
- 数据库为本地明文 SQLite 文件，未做加密；请勿在共享电脑上存放敏感信息。

## 后续规划

- Markdown 预览、自动保存草稿与更明显的保存状态
- 开机自启动、单实例、数据库自动备份
- 导入 / 导出 Markdown、批量导出
- 多标签组合搜索、FTS5 全文搜索、中文分词
- 主题自定义、搜索栏透明/毛玻璃等桌面外观优化
- GitHub Actions 自动测试与发布流水线
- 多设备同步

## 相关文档

- [学习与开发路线总览](docs/learning-plan/00-路线总览.md)
- [阶段 7：桌面特性](docs/learning-plan/07-桌面特性.md)
- [阶段 8：测试、打包与发布](docs/learning-plan/08-测试打包发布.md)
- [进度记录与验收结果](docs/learning-plan/99-进度记录.md)
- [v0.1.0 发布说明](docs/release-notes/v0.1.0.md)
- GitHub 仓库：<https://github.com/sleepinrain/quick_note>

## 作者

- 作者：sleepinrain
- 项目仓库：<https://github.com/sleepinrain/quick_note>
