# Quick Note 交接说明

> 更新时间：2026-12-30 · 当前版本：**v0.2.0** · 分支：`main`

## 一句话现状

Quick Note 是一个本地优先的 Windows 桌面 Markdown 笔记应用（Tauri 2 + React/TypeScript + SQLite），当前 v0.2.0 已完成发布，代码、测试、文档、GitHub Release 均同步；工作区干净。

- 仓库：<https://github.com/sleepinrain/quick_note>
- 本地项目：`E:\my_project\codex\quick_note`（注意：当前会话目录 `E:\my_project\dsh\quick_note` 只是开发期 scratch，不是仓库）
- 最新提交 / 远端 `main`：`298a4c5`；标签：`v0.2.0 -> 298a4c5`（另有 `v0.1.0 -> 620f9a5`）
- 最新 Release：<https://github.com/sleepinrain/quick_note/releases/tag/v0.2.0>（资产 `Quick-Note_0.2.0_x64-setup.exe`、`SHA256SUMS-v0.2.0.txt`）
- 用户机器上已安装并通常运行着 v0.2.0：`D:\a_myself\apps\tools\quick_note\Quick Note\quick-note.exe`
- 用户真实数据：`%APPDATA%\com.sleepinrain.quicknote\quick_note.db`（schema v2）、`settings.json`。**不要删除、覆盖或随意迁移用户数据，也不要未经允许结束用户正在运行的应用。**

## 先读这些

1. `README.md` —— 功能、安装/升级、快捷键、测试、构建、已知限制
2. `docs/design-notes-v0.2.md` —— 布局/Markdown 编辑器/标签的调研依据与设计取舍
3. `docs/learning-plan/99-进度记录.md` —— 完整阶段进展、决策、测试与 v0.2 记录（恢复上下文首选）
4. `docs/release-notes/v0.2.0.md` —— 最新发布说明与升级/迁移注意事项
5. 开发期 scratch 参考（不在仓库内，可能被清理）：`E:\my_project\dsh\quick_note\scratch-v2-layout\testids-v2.md`（详细 testid/行为）、`team-contract-v2.md`

## 用户已确认的决策（不要擅自推翻）

- **存储继续用 SQLite**，不改为每篇 `.md` 文件（用户明确选择；即使最初讨论过文件方案）。
- **标签保持独立输入框**（Joplin 风格），**不从正文 `#tag` 解析**；用户明确拒绝内联标签方案。旧标签保留在 `note_tags`。
- **Markdown 编辑器默认分栏**：左侧 CodeMirror 6 源码，右侧实时渲染预览，可切换 Edit / Split / Preview。
- **不要独立 title 输入框**：标题由 Markdown 首行派生；旧 title 迁移为开头 `# 标题`。
- 界面中文/English 混用：UI 文案目前为英文，文档为中文；用户使用中文反馈。
- 用户偏重视觉与交互质量，期望参考成熟开源项目并做实际桌面验证，而不是只跑浏览器测试。

## 常用命令

在 `E:\my_project\codex\quick_note` 执行：

```powershell
npm.cmd run build        # tsc + vite build
npm.cmd run test         # Vitest，当前 17 文件 / 568 项
npm.cmd run test:e2e     # Playwright Edge，33 项（改 src 后重跑）
$env:PW_BROWSER='chromium'; npm.cmd run test:e2e   # Playwright Chromium，33 项
npm.cmd run test:rust    # cargo test，36 项（需先设 NO_PROXY，见下）
npm.cmd run tauri dev    # 桌面开发模式
npm.cmd run tauri build  # 生产 exe + NSIS 安装包
```

- Windows 上用 `npm.cmd`；PowerShell 可能把 cargo/CLI 的 stderr 显示为红色/exit 1，以实际日志和 `$LASTEXITCODE` 为准。
- 当前基线：Vitest 568、Playwright 33+33、Rust 36、真实桌面集成 51、NSIS 安装/启动/卸载通过。
- E2E 用 Vite 4173；**E2E 运行期间不要修改 `src/**`**（HMR 会重载，且编辑器临时文件可能触发 Vite watcher EBUSY 崩溃）。需要边改边看界面时用 `npm.cmd run build` + `npx.cmd vite preview --host 127.0.0.1 --port 4182 --strictPort`。
- 浏览器回退模式（无 Tauri）用于 E2E/界面调试：数据存 `localStorage`（`quick-note.notes.v1`、`quick-note.notes.schema-version`、`quick-note.settings.v1`），弹窗用命名 `window.open` 模拟，无托盘/全局快捷键。

## 代码地图

```text
src/
  pages/            MainWindow（三栏外壳/选择/自动保存/事件）、QuickSearchWindow、NotePreviewWindow
  components/       AppSidebar（标签树）、TagInput（chips+补全）、NoteList、
                    MarkdownWorkspace（标题/视图切换/保存状态/TagInput/分栏）、
                    MarkdownEditor（CodeMirror 6+工具栏）、MarkdownPreview（markdown-it+DOMPurify）、
                    SettingsPanel/ShortcutSection/AppSettingsProvider（设置与主题）、noteExcerpt
  markdown/         deriveTitle（首行标题、stripLeadingTitleHeading）、plainText、legacyMigration、
                    noteModel（写入规范化）、formatMarkdown（纯格式命令）、renderMarkdown、markdown.css
  data/notes.ts     统一数据门面：insert/update 自动 normalize（派生 title、规范化 tags）
  db/               client（主窗口建表+迁移；只读窗口等待迁移完成）、migrate（v1→v2）、
                    schema（CURRENT_SCHEMA_VERSION=2，含 app_meta）、notes（SQL 搜索/标签前缀匹配）、tags、transform
  tags/             normalizeTags（normalizeTagName/List）、tagTree（buildTagTree/tagMatchesFilter/频率）
  search/           parseQuery（recent / #tag / text）、like（LIKE 转义）
  desktop/          commands（Tauri invoke / 浏览器回退统一门面）、events（listen/emit/notify）
  platform/         runtime（窗口判断/初始 noteId）、browserNotes（localStorage+迁移）、
                    browserDesktop（弹窗/设置回退）、browserEvents（BroadcastChannel）、openExternal
  settings/         applyTheme、shortcut（快捷键解析/格式化/录制纯函数）、useAppTheme
  tauri/            appInfo（版本信息）、windows（旧兼容封装）
src-tauri/src/      lib（装配）、commands、desktop（窗口显隐/定位/关闭行为）、shortcuts（注册/冲突恢复）、
                    settings（settings.json 持久化）、state、tray（托盘菜单）
src-tauri/capabilities/  default（main，含 sql:allow-execute）、readonly-windows（search/preview：
                        只能 sql:default 只读 + opener + drag）
tests/unit/         Vitest 纯函数测试
tests/e2e/          Playwright：smoke/main-window/tags-sidebar/quick-search/note-preview/migration/settings
```

### 关键机制（改代码前务必理解）

- **标题**：`notes.title` 只是查询缓存；`data/notes.ts` 写入前调用 `normalizeNote()`，`title = deriveTitle(content)`。UI 显示都从 content 派生。迁移/数据变更不要直接绕过 `normalizeNote`。
- **标签**：独立数据。`TagInput` → `MainWindow.handleTagsChange` → `updateNote` → `replaceNoteTags`；`listTagUsages()` → `buildTagTree()` 驱动侧栏。筛选语义：`tagMatchesFilter`（`work` 匹配 `work` 与 `work/*`，不匹配 `workout`）；侧栏多选 AND 通过 `searchNotes(parseQuery(searchValue), selectedTags)` 第二参数传入。SQL 用 `substr` 避免 LIKE 通配符误伤。
- **自动保存**：内容/标签变更 → 乐观更新 → 600ms debounce → 串行写队列；失焦、切换笔记/视图、改筛选、新建、打开 Quick Search、`edit-note` 都会 flush；保存失败保留草稿 + `database-error` + Retry。`MainWindow` 的写队列/版本合并/乐观更新较复杂，改动后务必跑 E2E 并补场景。
- **筛选/选择语义**：搜索或标签筛选变化 → 优先保留仍在结果中的当前笔记，否则选第一条/空态；保存后的刷新若当前笔记离开筛选，编辑器 **pinned** 留在当前笔记（列表可空但不出现 no-results 空态），清筛选/All notes 后回归。
- **预览去重**：主窗口与预览窗的 `MarkdownPreview` 都传 `hideLeadingTitle`，由 `stripLeadingTitleHeading()` 去掉与派生标题相同的首行 H1；列表/快速搜索摘要用 `buildNoteExcerpt()` 去掉标题行再取摘要。
- **事件**：`notes-changed`（主窗口写库后广播，含 reason）、`open-preview`、`edit-note`、`new-note`、`focus-search-input`、`settings-changed`；Tauri 用 `@tauri-apps/api/event`，浏览器用 `BroadcastChannel`。Rust 负责 `open-preview`/`edit-note`/`new-note`/`focus-search-input`/`settings-changed`；`notes-changed` 由前端发。
- **设置归 Rust**：`get_settings`/`update_settings`/`get_shortcut_status`；搜索栏位置由 Rust 跟踪（设置面板只读显示）。快捷键更新失败保留旧值，`shortcutStatus.error` 驱动警告。启动时前端短暂重试直到快捷键状态稳定（修过竞态）。
- **数据版本**：`CURRENT_SCHEMA_VERSION = 2`（`app_meta.schema_version`）。只读的 quick-search/preview 无 `sql:allow-execute`，`db/client.ts` 会轮询等待 `notes`+`app_meta` 且版本 ≥2 才查询。若做 v0.3 schema 变更：提升版本、加幂等迁移（主窗口）、只读等待自动适配、同步浏览器 `quick-note.notes.schema-version`、补迁移单测与 E2E。
- **Markdown**：编辑器保留源码，不 WYSIWYG；预览 `html:false` + DOMPurify 白名单，外链只允许 `http(s)/mailto` 经 `openExternalUrl`（Tauri plugin-opener / 浏览器 window.open），`#anchor` 预览内滚动。任务列表 Enter 续行为 `- `（CodeMirror 内置行为）。
- **窗口/托盘/快捷键**：配置在 `src-tauri/tauri.conf.json`（main 1200×760 min 980×640；quick-search 560×420 无边框置顶；note-preview 660×720）与 `lib.rs`/`desktop.rs`/`tray.rs`。关闭主窗口默认隐藏到托盘；Quit 会 `app.exit(0)`；quick-search/note-preview 关闭请求改为隐藏。窗口显示/隐藏统一走 Rust command，前端不要直接调 `WebviewWindow.show()/hide()`。
- **权限**：新窗口/新能力记得更新 capabilities；quick-search/note-preview 只读，不要给 `sql:allow-execute`。预览外链需要 `opener:default`（已给只读窗口）。

## 环境与发布坑（重要）

- **代理**：用户 Git 全局配置了失效代理 `127.0.0.1:7897`；Git smart-HTTP（`git push/fetch/ls-remote`）当前不可用，npm/crates.io 与 GitHub API/Release 资产可用。
- **Cargo**：任何 cargo/tauri 命令前设置 `$env:NO_PROXY='*'; $env:no_proxy='*'`，否则 Cargo 走失效代理超时。`Cargo.lock` 已 pin `cargo-platform 0.3.3`（本机 rustc 1.96 的 MSRV），**不要跑全量 `cargo update`**；用 `--locked` 验证。
- **Tauri 版本对齐**：Rust `tauri 2.13.1` / `@tauri-apps/api 2.13.0` / CLI `2.13.1` / npm 插件版本必须匹配，否则 `tauri build` 拒绝构建。升级任一 Tauri 包时一起对齐并重建 lock。
- **GitHub 推送/发布**：本机 git push 不通，之前均通过 REST API 完成。scratch 里的 `E:\my_project\dsh\quick_note\publish_github.py` 使用本机 git credential（不打印 token），功能：
  - `python publish_github.py push [--dry-run]`：把 `origin/main..HEAD` 的本地提交按原顺序通过 Git Data API 重放，并把 API 生成的新提交对象导回本地、更新 `main`/`origin/main` 与指向旧 HEAD 的标签（GitHub 会在 commit message 末尾多追加一个换行，故远端 SHA 与本地原始 SHA 不同，脚本已处理对齐）。
  - `python publish_github.py release --sha <远端 main SHA> --body docs/release-notes/vX.md --asset <安装包/校验文件>`：创建 tag（如不存在）+ Release + 上传资产。注意脚本顶部 `TAG` 目前写死为 `v0.2.0`，发新版本前先改这里并先 `push`（或自行用 `gh`/API）。
  - 使用时若脚本/网络异常，先检查 remote 状态，避免重复上传/误建 tag；不要泄露凭据。
- **发布流程**：更新 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json` 版本 → 写 `docs/release-notes/vX.Y.Z.md`、更新 README/进度记录/截图 → `npm run test`、`cargo test --locked`、E2E → `npm run tauri build` → 安装包改名为连字符资产名并生成 `SHA256SUMS-vX.Y.Z.txt` → `publish_github.py push` → `release` → 校验 GitHub Release 资产 digest。
- **桌面实测必须隔离**：用户真实数据/安装不要动。参考 scratch：`tauri.v2test.conf.json` 覆盖 `identifier`/`productName` 做测试构建；安装测试 NSIS 到独立目录；把真实 DB 复制到 `%APPDATA%\com.sleepinrain.quicknote.v2test\quick_note.db`；用 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333` 启动测试 exe，`desktop-cdp-v2-test.mjs` 通过 CDP + `win-ctl.ps1` 验证并清理。测试后卸载测试包、删除 `com.sleepinrain.quicknote.v2test`（AppData 与 LocalAppData）。**不要把测试标识写进生产 `tauri.conf.json`**。
- **用户当前机器**：已安装 v0.2.0 到 `D:\a_myself\apps\tools\quick_note\Quick Note`，可能正在运行；数据已迁移到 v2。做桌面改动/测试前先确认是否关闭应用（或只做浏览器/隔离测试），不要未经同意重启/结束用户应用。
- **历史 scratch**：`E:\my_project\dsh\quick_note` 下有很多开发脚本/日志（`publish_github.py`、`desktop-cdp-v2-test.mjs`、`win-ctl.ps1`、`tauri.v2test.conf.json`、`scratch-v2-layout/`、`scratch-v2-editor/`、`user-db-inspect/` 等），不属于仓库；部分文件（pid、旧测试构建）可能已失效，使用前先确认。`team-contract*.md` 与 `testids-v2.md` 是内部参考，不是产品文档。

## 测试覆盖与已知限制

- 已覆盖：三栏/折叠、无 title、Markdown 输入/工具栏/快捷键/分栏预览、自动保存与失败恢复、标签输入/补全/新建/移除、侧栏标签树嵌套计数/多选 AND/搜索组合、pinned 行为、切换 flush、删除、快速搜索、Markdown 预览窗口、设置/主题、v1→v2 迁移（幂等/版本门控），以及真实桌面端迁移+核心流程+托盘/退出（隔离测试构建 + 旧库副本，51 断言）。
- 未覆盖/已知限制：v0.2 未重新模拟“启动时快捷键被占用”的桌面 UI（v0.1 验证过，后端与 Provider 未变）；浏览器 E2E 无法覆盖托盘/真实快捷键/系统浏览器打开；标签重命名/删除/颜色、标签树折叠、Markdown 导出/导入、`.md` 文件模式、公式/Mermaid/Wikilink/图片附件均未做；搜索仍 LIKE；自动保存 600ms 防抖；视图模式/侧栏折叠/分栏比例不持久化；任务项 Enter 续行不自动补 `[ ] `；安装包未签名；包体 >500KB 警告（gzip 404KB）。
- 用户此前反馈过的点（布局、Markdown、标签）已在 v0.2 处理；如果再次收到 UI/体验反馈，先按 `docs/design-notes-v0.2.md` 的调研口径评估，再动 `src/pages`、`src/components`、`src/App.css` 并同步 `tests/e2e` 与截图。

## 接手后第一步

```powershell
cd E:\my_project\codex\quick_note
git status --short
npm.cmd run test
$env:NO_PROXY='*'; $env:no_proxy='*'; npm.cmd run test:rust
npm.cmd run test:e2e
```

若用户提出新需求：先明确是否改变已确认决策（SQLite/标签独立/分栏等），再决定是否升版本；改代码前备份并避开用户数据；改后按“测试 → 桌面隔离验证 → 更新版本号/文档/截图 → 构建 → 发布”的流程走。

## 待办候选（优先级自定）

1. Markdown 导入/导出、可选 `.md` 文件夹模式（用户最初希望过 Markdown 文件，目前按确认留在 SQLite）
2. 标签管理：重命名、删除、颜色、标签树折叠/排序、多标签搜索语法
3. 视图模式/侧栏折叠/分栏比例持久化，可拖拽分栏
4. 图片粘贴/附件、数学公式、Mermaid、Wikilink/反向链接
5. 关闭/刷新前强制 flush、保存失败自动重试提示、`beforeunload`
6. 单实例、开机自启动、数据库自动备份、自动更新
7. FTS5/中文分词/组合搜索
8. GitHub Actions 自动测试/构建/发布；清理 scratch 与历史 issues
