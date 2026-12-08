# TOC Updater（目录更新）

一个 Obsidian 插件：新增或删除笔记后，一键增量更新各文件夹的目录索引笔记（MOC），保留手写描述与分组。

## 功能

- **增量合并**：只新增/移除变化的条目，已有条目的手写描述、分组位置、别名链接原样保留。
- **自动归组**：新文件按「同子文件夹已有条目所在分组」归组；日期命名笔记（`YYYY-MM-DD`）自动归入/新建「工作日志 · X 年 X 月」分组；无法判断的放入「📥 待整理」。
- **自动描述**：新条目描述取自笔记 frontmatter 的 `description`，没有则只留链接。
- **断链清理**：文件被删除后，对应条目在更新时移除；空分组一并清理。
- **变更预览**：写回前弹出预览（新增/移除逐条列出），确认后才修改笔记，并更新 frontmatter 的 `date`。
- **README 总表同步**：「更新全部目录」时检查顶层文件夹增删，同步根目录 README.md 的目录说明表格。
- **收录范围**：md / PDF / Canvas / Excalidraw 画板；忽略文件夹可配置（默认忽略附件、模板等）。

## 使用

- 左侧 Ribbon 图标或命令「更新当前笔记所在目录」：更新当前笔记所属文件夹的 `*目录.md`；没有打开笔记时自动改为更新全部目录。
- 命令「更新全部目录」：扫描全库所有 `*目录.md` 并同步 README 总表。
- 目录笔记识别规则：文件名以「目录」结尾（可在设置中修改后缀）。

## 开发

```bash
pnpm install
pnpm dev      # 监听构建
pnpm build    # 类型检查 + 生产构建
pnpm lint     # ESLint 检查
```

构建产物为 `main.js`，连同 `manifest.json`、`styles.css` 复制到 vault 的 `.obsidian/plugins/toc-updater/` 目录后，在 Obsidian 设置 → 第三方插件中启用。

## 安装（手动）

1. 下载 Release 中的 `main.js`、`manifest.json`、`styles.css`。
2. 放入 `<vault>/.obsidian/plugins/toc-updater/`。
3. 在 Obsidian 设置 → 第三方插件中启用 TOC Updater。

现有集成测试依赖约定结构的测试库。准备相应的测试数据后，使用 `pnpm test <fixture-vault>` 传入测试库路径。
