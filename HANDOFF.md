# Quick Note 交接说明

> 更新时间：2026-12-30 · 当前版本：**v0.3.0** · 分支：`main`

## 一句话现状

Quick Note 是一个本地优先的 Windows 桌面 Markdown 笔记应用（Tauri 2 + React/TypeScript + SQLite），**v0.3.0 已完成发布**，新增独立速记窗（Quick Capture）与 KaTeX 数学公式；代码、测试、文档、GitHub Release 均同步，工作区应保持干净。

- 仓库：<https://github.com/sleepinrain/quick_note>
- 本地项目：`E:\my_project\codex\quick_note`（注意：当前会话目录 `E:\my_project\dsh\quick_note` 只是开发期 scratch，不是仓库）
- 版本标签：`v0.3.0`（另有 `v0.2.0`、`v0.1.0`）；远端 `main` 与标签以 GitHub 为准（本机 Git 推送不可用，通过 Git Data API 重放）
- 最新 Release：<https://github.com/sleepinrain/quick_note/releases/tag/v0.3.0>（资产 `Quick-Note_0.3.0_x64-setup.exe`、`SHA256SUMS-v0.3.0.txt`）
- 用户机器上已安装的仍可能是 v0.2.0：`D:\a_myself\apps\tools\quick_note\Quick Note\quick-note.exe`。**本次发布未自动替换/安装到用户机器**；用户真实数据：`%APPDATA%\com.sleepinrain.quicknote\quick_note.db`（schema v2）、`settings.json`。**不要删除、覆盖或随意迁移用户数据，也不要未经允许结束用户正在运行的应用。**
- v0.3.0 安装包 4,547,411 字节（约 4.34 MiB），SHA-256 `0130099a376dd5f34489de57c6089ee85f5a98bfc5ce9329335021c092c22e47`。

## 先读这些

1. `README.md` —— 功能、安装/升级、快捷键、公式语法、测试、构建、已知限制
2. `docs/release-notes/v0.3.0.md` —— 最新发布说明、验证结果、升级/已知问题
3. `docs/learning-plan/99-进度记录.md` —— 完整阶段进展、v0.3.0 决策/测试记录（恢复上下文首选）
4. `docs/design-notes-v0.2.md` —— 三栏布局/Markdown 编辑器/标签的调研依据与设计取舍（v0.3 延续其基础）
5. 开发期 scratch 参考（不在仓库内，可能被清理）：`E:\my_project\dsh\quick_note\scratch-v0.3\capture-v030.mjs`（docs 截图）、`desktop-v030-test.mjs`（真实 WebView2 短测）、`scratch-quick-note\`、`desktop-quicknote-test.mjs`、`publish_github.py`、`tauri.v3test.conf.json`、`win-ctl.ps1`

## 用户已确认的决策（不要擅自推翻）

- **存储继续用 SQLite**，不改为每篇 `.md` 文件。
- **标签保持独立输入框**（Joplin 风格），**不从正文 `#tag` 解析**；旧标签保留在 `note_tags`。
- **Markdown 编辑器默认分栏**：左侧 CodeMirror 6 源码，右侧实时渲染预览，可切换 Edit / Split / Preview。
- **不要独立 title 输入框**：标题由 Markdown 首行派生；旧 title 迁移为开头 `# 标题`。
- **速记窗（v0.3）**：空查询按 Enter 打开**独立小窗**（不是把搜索浮窗原地变形）；**纯 Markdown 源码**；**首次输入非空白内容才落库**；空查询顶部 `＋ New note` 默认高亮，按 `↓` 进入最近笔记；关闭/Esc/原生关闭先保存再隐藏；窗口复用重置为空白。
- **数学公式（v0.3）**：选择“**编辑区源码按 Enter 后原位显示为公式，点击公式回源码编辑**”，而不是只在预览区渲染；主窗口、预览窗、速记窗都支持；范围是**常见数学公式**（KaTeX），未启用 mhchem/复杂宏包；行内公式单行，多行用 `$$...$$` 或 `\[...\]`。
- 界面中文/English 混用：UI 文案目前为英文，文档为中文；用户使用中文反馈。
- 用户偏重视觉与交互质量，期望参考成熟开源项目并做实际桌面验证，而不是只跑浏览器测试。

## 常用命令

在 `E:\my_project\codex\quick_note` 执行：

```powershell
npm.cmd run build        # tsc + vite build
npm.cmd run test         # Vitest，当前 20 文件 / 588 项
npm.cmd run test:e2e     # Playwright Edge，45 项（本地 workers=4）
$env:PW_BROWSER='chromium'; npm.cmd run test:e2e   # Playwright Chromium，45 项
npm.cmd run test:rust    # cargo test，36 项（需先设 NO_PROXY，见下）
npm.cmd run tauri dev    # 桌面开发模式（使用生产 identifier，会接触真实 AppData，谨慎）
npm.cmd run tauri build  # 生产 exe + NSIS 安装包
```

- Windows 上用 `npm.cmd`；PowerShell 可能把 cargo/CLI 的 stderr 显示为红色/exit 1，以实际日志和 `$LASTEXITCODE` 为准。
- 当前基线：Vitest 588、Playwright 45+45、Rust 36、隔离 WebView2 v0.3 短测 8 项（另有开发阶段速记窗完整流程/重启/真实快捷键 34 项）。
- E2E 用 Vite 4173；**E2E 运行期间不要修改 `src/**` 或 docs**（Vite watcher 会 reload；开发期编辑器临时目录甚至可能触发 watcher EBUSY 崩溃，v0.3 截图时已遇到过，重跑即可）。需要边改边看界面时用 `npm.cmd run build` + `npx.cmd vite preview --host 127.0.0.1 --port 4182 --strictPort`。
- E2E 本地 workers 固定在 `playwright.config.ts`（4）；KaTeX 字体与多窗口测试在更高并发下容易让 actionability 超时变 flaky，不要随意调回 8。
- 浏览器回退模式（无 Tauri）用于 E2E/界面调试：数据存 `localStorage`，弹窗用命名 `window.open` + BroadcastChannel；无托盘/全局快捷键。
- `npm run tauri build` 前先设 `$env:NO_PROXY='*'; $env:no_proxy='*'`。生产构建前如需避免覆盖当前 release exe，可在 scratch 留备份（当前没有必须保留的旧 exe 备份）。

## 代码地图

```text
src/
  pages/            MainWindow、QuickSearchWindow、NotePreviewWindow、QuickNoteWindow（v0.3 速记窗）
  components/       AppSidebar、TagInput、NoteList、MarkdownWorkspace、MarkdownEditor（含 math widgets）、
                    MarkdownPreview、SettingsPanel/ShortcutSection/AppSettingsProvider、noteExcerpt
  markdown/         deriveTitle、plainText、legacyMigration、noteModel、formatMarkdown、renderMarkdown、
                    markdownMath（markdown-it 公式插件）、mathSyntax（共享扫描规则）、
                    mathRender（KaTeX 安全渲染+缓存）、mathWidgets（CodeMirror 原位公式 widget）、markdown.css
  data/             notes.ts（统一数据门面；v0.3 增加 updateNoteContent 只写正文）、newNote.ts
  db/               client、migrate、schema（CURRENT_SCHEMA_VERSION=2）、notes（含 updateNoteContent）、tags、transform
  tags/、search/、settings/、desktop/、platform/、tauri/、types/、utils/
src-tauri/src/      lib、commands（含 open_quick_note/hide_quick_note）、desktop（窗口/关闭握手）、
                    shortcuts、settings、state、tray
src-tauri/capabilities/ default.json（main，含 sql:allow-execute）、readonly-windows.json（search/preview，只读）、
                        quick-note-window.json（quick-note，写权限 + event emit/listen + drag）
tests/unit/         20 个文件（含 mathSyntax、renderMarkdown、capabilities、newNote）
tests/e2e/          smoke、main-window、tags-sidebar、quick-search、note-preview、migration、settings、
                    quick-note（7 项）、math（5 项）
```

## 关键机制（改代码前务必理解）

- **标题**：`notes.title` 只是查询缓存；`data/notes.ts` 写入前调用 `normalizeNote()`，`title = deriveTitle(content)`。`deriveTitle` 仍基于 `plainText`（公式在摘要/标题中按 TeX 源文本显示，未做 TeX→纯文本转换）。
- **标签**：独立数据。`TagInput` → `MainWindow.handleTagsChange` → `updateNote` → `replaceNoteTags`；`listTagUsages()` → `buildTagTree()` 驱动侧栏。`tagMatchesFilter`（`work` 匹配 `work` 与 `work/*`，不匹配 `workout`）；侧栏多选 AND 通过 `searchNotes(parseQuery(searchValue), selectedTags)` 第二参数传入。
- **自动保存（主窗口）**：内容/标签乐观更新 → 600ms debounce → 串行写队列；失焦、切换笔记/视图、改筛选、新建、打开 Quick Search、`edit-note` 都会 flush；保存失败保留草稿 + `database-error` + Retry。`MainWindow` 的写队列/版本合并复杂，改动后必须跑 E2E。
- **速记窗保存状态机（v0.3）**：`QuickNoteWindow.tsx` 独立实现单 note 保存：首次非空白输入才 `buildNewNote` + `insertNote`；之后 `updateNoteContent`（只写 title/content/updated_at，不覆盖 tags/created_at）；600ms debounce、串行 `saveLoopRef`、`dirtyRef`、`savedContentRef`、`sessionRef` 代级防止旧保存轮回写新会话；`flush()` 等待在途 loop，空草稿直接成功；`startNewSession()` 先 flush、重置时短暂 `inert` 锁定编辑器，并生成新的 `new-quick-note` 空白草稿；失败保留草稿与 Retry；`Open in main` 在 `edit_note_in_main` 成功后先 `resetSession` 再 hide，避免 hide 失败导致两处同时编辑。
- **速记窗关闭握手**：Rust 的 `handle_window_event` 对 `quick-note` 的 `CloseRequested` 只 `prevent_close()` 并向窗口发 `quick-note-close-requested`；前端 `handleClose` flush 成功后调用 `hide_quick_note`，失败保持窗口可见；只有前端不可达时 Rust 才 fallback hide。正常关闭按钮/Esc 也走同一 `handleClose`。
- **跨窗口同步**：`notes-changed` payload 增加可选 `source?: "quick-note"`；`QuickNoteWindow` 写入时带 `source: "quick-note"`；`MainWindow` 只对 `source === "quick-note"` 刷新（`invalidateQueries + bumpRefresh`），不会与自己的广播形成循环；Quick Search/Note Preview 继续监听所有 `notes-changed` 并刷新。
- **公式解析（v0.3）**：`mathSyntax.ts` 是共享扫描器：`$...$` / `\(...\)` 单行行内；`$$...$$` / `\[...\]` 块级（块级要求独立行/仅尾随空白，行内 `$$...$$` 作为 display inline）；支持反斜杠转义；单个 `$` 要求开闭边界非空白且闭合后不接数字（避免 `$5-$10` 误判）；公式内部忽略空的/纯空白内容。`markdownMath.ts` 用同一规则扩展 markdown-it（块规则注册在 fence 前并带 paragraph/reference/blockquote/list alt；行内规则注册在 escape 前）；`mathWidgets.ts` 以 StateField 生成 CodeMirror decorations（不能由 ViewPlugin 提供 block / 跨行替换），用 `ensureSyntaxTree` 排除 FencedCode/CodeBlock/InlineCode/HTMLBlock/CommentBlock/ProcessingInstructionBlock/URL/Autolink/Image/LinkReference。无 `$`/`\(`/`\[` 的普通笔记直接跳过语法树与 KaTeX。
- **公式编辑器交互**：光标满足 `span.from < pos <= span.to`（或非空选区与公式源码重叠）时显示源码；否则隐藏源码并用 `MathWidget` 替换。按 Enter 使光标落到范围外即渲染；点击 widget 把光标放到首个非空白 TeX token 并 `view.focus()`；块级 `$$` 用 `block:true` 替换整行（含尾随换行）；公式位于文档开头、初始光标为 0 时仍渲染。无效 TeX 在编辑器不生成 widget（保留可编辑源码）。
- **公式渲染与安全**：`mathRender.ts` 调 `katex.renderToString(..., { displayMode, throwOnError:true, trust:false, strict:"ignore" })` 并缓存 500 条；预览在 `renderMarkdownToHtml` 中先让正文走原有 `html:false` + DOMPurify 紧凑白名单（仍 `FORBID_ATTR: ["style"]`），再用不受用户输入的 PUA marker 槽位注入 KaTeX HTML；无效公式返回转义后的错误 fallback（class `md-math-error`）。**不要为了方便把 style/MathML 加入正文白名单**；KaTeX 输出必须保持 `trust:false`。
- **权限**：`quick-search`/`note-preview` 仍只有 `sql:default`（无 execute、无 emit）；`main` 有 `sql:allow-execute`+emit；`quick-note` 有 `sql:allow-execute`+`core:event:allow-emit/listen`+drag；没有给 quick-note 授予 opener。自定义 Tauri command 的窗口级 ACL manifest 未进一步收窄（既有状态）。
- **预览去重**：主窗口与预览窗的 `MarkdownPreview` 传 `hideLeadingTitle`；`stripLeadingTitleHeading()` 去掉与派生标题相同的首行 H1。
- **事件**：`notes-changed`、`open-preview`、`edit-note`、`new-note`、`new-quick-note`、`quick-note-close-requested`、`focus-search-input`、`settings-changed`。Rust 负责 open-preview/edit-note/new-note/new-quick-note/quick-note-close-requested/focus-search-input/settings-changed；`notes-changed` 由前端发。Quick Search 打开速记窗走 `open_quick_note`（隐藏搜索、显示/聚焦速记窗、发 `new-quick-note`）。
- **窗口/托盘/快捷键**：`tauri.conf.json` 窗口 main（1200×760 min 980×640）、quick-search（560×420 无边框置顶不可缩放）、note-preview（660×720）、quick-note（640×480 min 480×320 无边框置顶 skipTaskbar 可缩放 center，初始 hidden）。关闭主窗口默认隐藏到托盘；Quit 会 `app.exit(0)`；quick-search/note-preview/quick-note 关闭请求拦截为隐藏（quick-note 走前端 flush 握手）。窗口显示/隐藏统一走 Rust command，前端不要直接调 `WebviewWindow.show()/hide()`。
- **浏览器回退**：主窗口打开 Quick Search 时，浏览器模式在点击手势内先同步调用 `showQuickSearch()`（不先 await flush），否则高负载下弹窗可能被拦截；速记窗新弹窗同步 `window.open`，复用已有窗口则 BroadcastChannel 发 `new-quick-note`，并把搜索窗关闭延后 150ms 确保消息送达。
- **数据版本**：`CURRENT_SCHEMA_VERSION = 2`，v0.3.0 无 schema 变更；readonly 窗口等待 schema>=2；浏览器回退等价迁移。

## 环境与发布坑（重要）

- **代理**：用户 Git 全局配置了失效代理 `127.0.0.1:7897`；Git smart-HTTP（`git push/fetch/ls-remote`）不可用，npm/crates.io 与 GitHub API/Release 资产可用。
- **Cargo**：任何 cargo/tauri 命令前设置 `$env:NO_PROXY='*'; $env:no_proxy='*'`，否则 Cargo 走失效代理超时。`Cargo.lock` 已 pin `cargo-platform 0.3.3`（本机 rustc 1.96 的 MSRV），**不要跑全量 `cargo update`**；用 `--locked` 验证。
- **Tauri 版本对齐**：Rust `tauri 2.13.1` / `@tauri-apps/api 2.13.0` / CLI `2.13.1` / npm 插件版本必须匹配，否则 `tauri build` 拒绝构建。
- **GitHub 推送/发布**：脚本 `E:\my_project\dsh\quick_note\publish_github.py` 使用本机 git credential（不打印 token）：
  - `python publish_github.py push [--dry-run]`：把 `origin/main..HEAD` 的本地提交按顺序经 Git Data API 重放，并把 API 生成的新提交对象导回本地、更新 `main`/`origin/main` 与指向旧 HEAD 的标签（GitHub 在 commit message 末尾多追加一个换行，远端 SHA 与本地不同，脚本已处理）。**当前脚本顶部 `TAG` 已是 `v0.3.0`**；下一版本发布前先改它并先 push。
  - `python publish_github.py release --sha <远端 main SHA> --body docs/release-notes/vX.md --asset <安装包/校验文件>`：创建 tag（如不存在）+ Release + 上传资产。
  - 使用时先 `--dry-run` 或先核对 remote 状态，避免重复上传/误建 tag；不要泄露凭据。
- **发布流程**：更新 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/tauri.conf.json`、`package-lock.json` 版本 → 写 `docs/release-notes/vX.Y.Z.md`、更新 README/进度记录/HANDOFF/截图 → `npm run test`、`cargo test --locked`、`cargo fmt --check`、E2E Edge+Chromium → `npm run tauri build` → 安装包改名为连字符资产名并生成 `SHA256SUMS-vX.Y.Z.txt` → `publish_github.py push` → `release` → 校验 GitHub Release 资产 digest。
- **桌面实测必须隔离**：用户真实数据/安装不要动。参考 scratch：`tauri.v3test.conf.json`（identifier `com.sleepinrain.quicknote.v3test`、productName `Quick Note V3 Test`）；`desktop-v030-test.mjs` 用 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333` 启动测试 exe（release no-bundle 测试构建），通过 CDP 验证速记窗+公式。测试后必须停止测试进程、删除 `%APPDATA%\com.sleepinrain.quicknote.v3test` 与 `%LOCALAPPDATA%\com.sleepinrain.quicknote.v3test`；`tauri.v2test.conf.json`/旧脚本为历史参考。**不要把测试标识写进生产 `tauri.conf.json`**。
- **用户当前机器**：已安装 v0.2.0 到 `D:\a_myself\apps\tools\quick_note\Quick Note`；v0.3.0 发布时未自动安装到该机器。用户数据仍是 schema v2，v0.3.0 安装可直接复用；任何桌面测试先确认/避免影响用户运行中的实例。
- **历史 scratch**：`E:\my_project\dsh\quick_note` 有大量开发脚本/日志（`publish_github.py`、`desktop-*.mjs`、`scratch-v0.3/`、`scratch-math/`、`scratch-quick-note/`、`acl-recovery-quick-note/` 等），不属于仓库；部分 pid/日志可能失效，使用前确认。早期因 Windows ACL 修复产生的 `acl-recovery-quick-note/` 可忽略/清理，不属产品文件。

## 测试覆盖与已知限制

- 已覆盖：v0.2 全部能力（三栏/折叠、Markdown 编辑/格式/预览/失败恢复、标签与筛选、pinned、删除、快速搜索、Note Preview、设置/主题、v1→v2 迁移、桌面托盘/退出）；v0.3 速记窗（入口、首次输入落库、空白不落库、自动保存、二次编辑/标签保留、失败 Retry、关闭/Esc/原生关闭 flush、窗口复用、Open in main、重启持久化、真实全局快捷键）与公式（语法扫描、行内/块级、Enter 渲染、点击回源码、代码/金额排除、无效回退、安全、主窗口/预览窗/速记窗）。
- 未覆盖/已知限制：速记窗不编辑已有笔记、不管理标签；已创建后清空会留下空笔记；托盘 Quit 仍可能在 600ms 防抖窗口丢最后字符；公式为 KaTeX 常见子集（无 mhchem/宏包/自定义宏，行内单行，多行需块级，列表/摘要仍显示 TeX 源，引用块内多行公式在编辑区暂不原位渲染）；标签重命名/删除/颜色/折叠、Markdown 导入/导出、`.md` 文件模式、图片附件、公式/Mermaid/Wikilink 部分、分栏偏好持久化、FTS5/中文分词、单实例、自动更新、安装包签名等未做。
- 生产包未在用户机器安装；NSIS 安装/卸载流程未在本轮重新执行；安装包构建由 Tauri/NSIS 完成，运行时由隔离 `.v3test` 构建验证。JS 约 1.47MB（gzip 488.7KB），另有 KaTeX 字体资源，Vite >500KB 提示可忽略。
- 旧测试标注仍含 `(v0.2)` 字样，表示 v0.2 起的功能回归，不代表版本号。

## 接手后第一步

```powershell
cd E:\my_project\codex\quick_note
git status --short
npm.cmd run test
$env:NO_PROXY='*'; $env:no_proxy='*'; npm.cmd run test:rust
npm.cmd run test:e2e
$env:PW_BROWSER='chromium'; npm.cmd run test:e2e
```

若用户提出新需求：先明确是否改变已确认决策（SQLite/标签独立/分栏/速记窗独立/公式原位渲染等），再决定是否升版本；改代码前备份并避开用户数据；改后按“测试 → 隔离桌面验证 → 更新版本号/文档/截图 → 构建 → 发布”的流程走。

## 待办候选（优先级自定）

1. 公式增强：mhchem 化学式、可选宏包、公式复制/导出、引用块内多行公式的编辑区原位渲染、公式工具栏
2. Markdown 导入/导出、可选 `.md` 文件夹模式
3. 标签管理：重命名、删除、颜色、标签树折叠/排序
4. 视图模式/侧栏折叠/分栏比例持久化，可拖拽分栏
5. 图片粘贴/附件、Mermaid、Wikilink/反向链接
6. 关闭/刷新前强制 flush、保存失败自动重试提示、托盘 Quit 前 flush 握手
7. 单实例、开机自启动、数据库自动备份、自动更新
8. FTS5/中文分词/组合搜索；GitHub Actions 自动测试/构建/发布
