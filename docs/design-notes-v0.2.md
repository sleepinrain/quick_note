# Quick Note v0.2 设计说明：布局、Markdown 编辑器与标签

本文记录 v0.2 改版的调研依据、设计取舍与数据迁移方式。对应反馈（2026-12-30）：

1. 主界面布局希望参考成熟开源笔记应用；
2. 希望编辑的是 Markdown 文本，去掉独立 title 输入，当前体验仍像纯文本文档；
3. 标签的交互逻辑希望参考优秀开源项目。

确认后的范围：**继续使用 SQLite 存储**（不改为 `.md` 文件）；**标签使用独立输入框**（Joplin 风格，不从正文 `#tag` 自动解析）；**默认分栏**：Markdown 源码编辑 + 实时渲染预览。

## 1. 开源项目调研

### 1.1 布局

- **Joplin** 使用经典三栏布局：左侧栏（笔记本与标签）、中间笔记列表、右侧笔记编辑器/预览。Markdown 编辑与预览可切换或并排；标签从独立入口添加并在侧栏筛选。
  - README / 官方描述：<https://github.com/laurent22/joplin>
  - 界面三栏说明（PCMag 评测）：<https://www.pcmag.com/reviews/joplin>
  - 布局切换说明（LCTT 译文）：<https://raw.githubusercontent.com/LCTT/TranslateProject/2b2288bd921d56fb9f569a9c44b3e657e72ae684/sources/tech/20231117%20Mastering%20Joplin%20Notes-%208%20Tips%20and%20Tweaks.md>
- **Memos v0.30** 重做了 Markdown 编辑器：基于 CodeMirror 6 的“decorated-source editor”，保留 Markdown 源码逐字不变，同时原地美化标题、格式、标签与提及；提供可切换的格式工具栏（标题、列表、任务列表、代码块、粗体、斜体、删除线、行内代码）、标签补全、列表缩进与键盘快捷键。
  - 发布说明：<https://usememos.com/changelog/0-30-0>
- **Obsidian / Bear / Zettlr** 都把“笔记列表 + 编辑区 + 侧栏标签导航”作为核心工作区；Obsidian 强调纯净的 Markdown 源码与实时预览；Bear 强调轻量的标签侧栏。
  - Obsidian 标签帮助：<https://obsidian.md/ru/help/tags>（中文：<https://github.com/obsidianmd/obsidian-help/blob/3b46c80938557e3bdda02f01eb24ef91c31c4071/zh/%E7%BC%96%E8%BE%91%E4%B8%8E%E6%A0%BC%E5%BC%8F%E5%8C%96/%E6%A0%87%E7%AD%BE.md>）
  - Bear 标签帮助：<https://bear.app/faq/how-to-use-tags-in-bear/>

### 1.2 标签逻辑

- **Joplin 核心**：标签是独立数据（不是正文文本），通过标签输入/“Add or remove tags”添加，输入时自动补全已有标签，点击侧栏标签筛选。其原生标签是单层的，嵌套标签/行内标签由插件（如 Inline Tag Navigator）补齐。
  - 插件说明：<https://joplinapp.org/plugins/plugin/joplin.plugin.alondmnt.tag-navigator/>
  - 嵌套标签讨论：<https://discourse.joplinapp.org/t/plugin-that-supports-tag-nesting-to-create-multiple-hierarchies-for-tags/39477>
- **Obsidian**：支持正文 `#tag` 与 YAML frontmatter 两种写法；标签由字母、数字、`_`、`-`、`/` 组成，必须以非数字字符为主；大小写不敏感；`a/b` 形成嵌套层级，`#a` 同时匹配 `#a/b`；侧栏标签列表可点击筛选；搜索中用 `tag:#x`。
  - 帮助文档：<https://obsidian.md/ru/help/tags>
- **Bear**：标签可写在笔记任意位置，输入时自动补全，侧栏点击筛选；支持 `#多词标签#` 与 `/` 嵌套。
  - 帮助：<https://bear.app/faq/how-to-use-tags-in-bear/>、<http://blog.bear-writer.com/zh/faq/how-to-use-tags-in-bear/>
- **Zettlr**：内联 `#标签` 与 YAML front matter 标签并存；内联标签不能包含空格，front matter 可包含。
  - 文档：<https://docs.zettlr.com/en/syntax/inline-extensions.html>

### 1.3 调研结论

| 方面 | 采用 | 不采用 / 说明 |
| --- | --- | --- |
| 整体布局 | Joplin 三栏：左侧栏（All notes + 标签树 + 设置）、中间笔记列表、右侧工作区 | 不做多笔记本/文件夹层级（当前版本范围外） |
| Markdown 编辑 | Memos 0.30 的 CodeMirror 6 源码编辑 + 格式工具栏 | 不做 WYSIWYG 富文本；保留 Markdown 源码 |
| 预览 | 编辑区旁实时渲染（分栏），可切 Edit / Split / Preview | 不引入远程渲染服务；本地用 markdown-it + highlight.js + DOMPurify |
| 标题 | 与 Bear/Joplin 的“首行即标题”类似：从 Markdown 首行派生，不设独立输入框 | 不新增 frontmatter title；文件名/导出功能不在本版范围 |
| 标签来源 | 按用户选择：Joplin 风格独立标签输入框 + chips + 自动补全 | 不从正文解析 `#tag`；不迁移到 YAML frontmatter |
| 标签导航 | 借鉴 Obsidian/Bear：侧栏标签树、计数、`/` 嵌套、`a` 匹配 `a/b`；借鉴 Obsidian 多条件思路：侧栏可多选标签（AND） | 不实现标签重命名/全局删除/标签颜色（列入后续） |
| 存储 | 继续 SQLite（用户确认） | 不改为每篇 `.md` 文件；不引入文件监视/双向同步 |

## 2. 方案细节

### 2.1 三栏布局

- 主窗口默认 1200×760（最小 980×640）：
  - **左栏 `app-sidebar`**：品牌、`New note`、`All notes`、`Tags`（标签树、计数、多选筛选、空态）；底部 `Settings` 与数据库状态。
  - **中间 `note-column`**：侧栏折叠按钮、搜索框、活动标签筛选条、笔记列表（派生标题、纯文本摘要、更新时间、标签 chips、current 高亮）。
  - **右侧 `workspace-pane`**：派生标题、更新时间/字数、保存状态、`Edit / Split / Preview`、删除、标签输入、Markdown 编辑器/渲染预览。
- 侧栏可折叠（`toggle-sidebar`）；窄窗口下仍可切换标签筛选（展开侧栏）。快速搜索（560×420）与笔记预览（660×720）保持独立小窗口。

### 2.2 Markdown 编辑

- **源码编辑**：CodeMirror 6 + `@codemirror/lang-markdown`，保留 Markdown 逐字文本，语法高亮；无行号、自动换行、撤销/重做、`Mod-f` 搜索、列表/引用续行（`insertNewlineContinueMarkup`）、Backspace 删除标记（`deleteMarkupBackward`）、Tab 缩进。
- **工具栏**：H1/H2/H3、粗体、斜体、删除线、行内代码、代码块、引用、无序/有序/任务列表、链接；对选区或当前行生效（纯函数 `applyMarkdownFormat`）。
- **快捷键**：`Mod-b` 粗体、`Mod-i` 斜体、`Mod-k` 链接、`Mod-s` 立即保存。
- **实时预览**：markdown-it 15（`html:false`、`linkify`、`breaks:true`、GFM 表格/删除线、任务列表插件）、highlight.js 代码高亮、DOMPurify 消毒；默认分栏，可切 Edit / Preview。外链由 `openExternalUrl` 交给系统浏览器（Tauri `plugin-opener` / 浏览器 `window.open`），WebView 内不导航。
- **标题派生**：`deriveTitle(markdown)` 取 Markdown 转纯文本后的首行，最长 80 字符；空内容显示 `Untitled note`。列表/头部/快速搜索/预览标题都使用该派生值，数据库 `notes.title` 仅作为查询缓存。**不再有 title 输入框**。
- **自动保存**：内容或标签变化后乐观更新本地状态，约 600ms 防抖保存；失焦、切换笔记、新建、删除前先刷新保存队列；保存成功广播 `notes-changed` 让快速搜索/预览刷新。保存状态显示 `Saving…` / `Up to date` / 错误提示。

### 2.3 标签（独立输入 + 侧栏树 + 多选筛选）

- **TagInput**：已选标签 chips（可点 × 移除）；输入框支持 Enter/逗号提交多个标签、Backspace 删除最后一个、失焦提交；输入时从已有标签按使用频率自动补全（键盘 ↑/↓/Enter 或点击，Esc 关闭）；没有匹配时可直接创建新标签。规范化：trim、去掉前导 `#`、转小写、去空、去重；允许中文、空格与 `/`。
- **标签树**：`listTagUsages()` → `buildTagTree()`；`work/urgent` 自动生成父节点 `work`，父节点计数为子树去重后的笔记数；标签列表只显示有笔记使用的标签。
- **筛选**：侧栏标签可多选（AND）；点击 `work` 会匹配 `work` 与 `work/*`（但不匹配 `workout`）；`All notes` 清空标签筛选与搜索；活动筛选条可逐个移除/全部清除。搜索框仍支持 `#tag` 语法，与侧栏标签筛选叠加。
- **搜索**：保持 v0.1 语法：空 → 最近；`#tag` → 标签（现支持嵌套前缀）；普通文本 → 标题/正文子串。多标签组合通过侧栏多选或 `searchNotes(query, tagFilters)` 实现。
- **已知限制**：本轮不做标签重命名/全局删除；标签输入框中的空格标签无法通过 `#tag` 搜索语法精确输入，但可在侧栏点击筛选。

### 2.4 数据迁移（SQLite v1 → v2）

- 表结构新增 `app_meta(key, value)`；`CURRENT_SCHEMA_VERSION = 2`。
- 主窗口初始化时执行 `runMigrations()`：
  1. 读取旧 `title`/`content`；若旧 title 非空且 content 首行尚未表达该标题（不是同名 H1、首行纯文本也不等于 title），则在 content 前插入 `# title`（空 content 则直接成为 `# title`）；content 与 title 相同或首行已等于 title 时保留原 content；保留其余内容与 `updated_at`。迁移对空标题/空内容场景也保持幂等。
  2. 重新用 `deriveTitle` 计算 `notes.title` 缓存。
  3. `note_tags` 与旧标签原样保留（不迁移为 inline/frontmatter，因为标签保持独立输入）。
  4. 写入 `app_meta.schema_version = 2`；迁移幂等，失败不写版本，下次启动重试。
- 只读窗口（quick-search / note-preview）没有 `sql:allow-execute` 权限，启动时轮询等待 `app_meta.schema_version >= 2`，确保不会读到迁移前的旧数据；等待超时给出错误态。
- 浏览器回退模式：localStorage 同样执行 v1→v2 迁移，并写 `quick-note.notes.schema-version = 2`；E2E seed 新格式笔记时需同时写入该版本号。
- 升级建议：先退出正在运行的旧版 Quick Note（托盘 → Quit Quick Note）再安装新版，避免旧进程占用文件；迁移只改应用数据库，不触碰用户其他文件。升级前可备份 `%APPDATA%\com.sleepinrain.quicknote\quick_note.db`。

### 2.5 安全与健壮性

- Markdown 渲染：`html:false`，不执行用户 HTML；DOMPurify 二次消毒；外链只允许 `http(s)`/`mailto`，其余忽略。
- 写入串行队列与本地草稿合并，避免自动保存与搜索刷新、切换笔记/删除互相覆盖。
- 标签/标题纯函数全部可单测；数据库迁移与只读等待有集成/桌面测试。
- 新增依赖仅为编辑器/渲染所需（CodeMirror 6、markdown-it、highlight.js、DOMPurify 等），生产依赖审计保持无已知漏洞。

## 3. 验证

见 `docs/learning-plan/99-进度记录.md` 的 v0.2 记录与 `README.md` 的“当前验证结果”；发布说明见 `docs/release-notes/v0.2.0.md`。
