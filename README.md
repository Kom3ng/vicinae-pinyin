# Vicinae Pinyin Search (`vicinae-pinyin`)

为 [Vicinae](https://vicinae.com) 桌面启动器打造的中文拼音搜索扩展，使用 `@vicinae/api` 与 `pinyin-pro` 构建，支持通过**全拼、首字母、部分音节、多音字与空格多词联合查询**快速检索并操作本地资源。

## 功能特性

- **四类数据源统一检索**：
  - **已安装应用**：通过 `@vicinae/api` 的 `getApplications()` 获取应用列表，支持回车启动应用、启动新实例以及复制名称/路径。
  - **打开的窗口**：通过 `WindowManagement.getWindows()` 获取当前打开的窗口（含所属应用与工作区），支持回车切换并聚焦窗口。
  - **本地文件与目录**：内置纯 Node.js 广度优先扫描器（不依赖外部 `fd`），支持配置多个根目录、遍历深度、最大索引数与隐藏文件选项，并使用 60 秒 TTL 缓存提升二次打开速度。
  - **Vicinae 已加载命令**：通过 `vicinae cmd ls --json` 检索已加载命令（自动过滤本扩展自身命令）并使用 `vicinae cmd launch` 执行。
- **智能拼音匹配引擎**：
  - 支持**全拼**（如 `weixin` → `微信`）、**首字母**（如 `wx` → `微信`，`wyy` → `网易云音乐`）、**部分拼音/首字母混合**（如 `wangyy` → `网易云音乐`）。
  - 支持**多音字**任意读音匹配（如 `kuaiji` / `huiji` → `会计`，`chongqing` / `zhongqing` → `重庆`）。
  - 支持**中英数字混合**与**多字段空格分词**（如 `bxd cw` 同时匹配文件名与父目录路径）。
  - 匹配评分按「精确匹配 > 前缀匹配 > 子串匹配 > 连续拼音 > 非连续拼音 > ASCII 缩写」排序，并在「全部类别」视图下按最高得分动态排列分组，确保最佳命中位于第一行。
- **分类筛选与 Fallback 支持**：
  - 顶部下拉菜单可随时切换 `全部类别 / 已安装应用 / 打开的窗口 / 本地文件 / Vicinae 命令`。
  - 支持 `LaunchProps.fallbackText`，配置为 Vicinae 的 Fallback Command 后，在主搜索框输入拼音未直接命中时可一键带着查询词跳转至拼音搜索。

## 安装与本地开发

前置要求：Node.js `>= 20`、npm、已安装 Vicinae。

```bash
# 1. 安装依赖
npm install

# 2. 校验 Manifest 与类型、运行单元测试
npm run lint
npm run typecheck
npm test

# 3. 启动热重载开发模式（需先启动 Vicinae 服务）
npm run dev

# 4. 构建并安装到 Vicinae 默认扩展目录
npm run build

# 如需仅构建到当前仓库 dist/ 目录用于检查：
npx vici build -o dist
```

## 配置为 Fallback Command

1. 在 Vicinae 中打开 **Settings → Extensions → Fallback Commands**（或在配置文件 `~/.config/vicinae/settings.json` 中配置 Fallback 命令）。
2. 将 **Pinyin Search** 添加为 Fallback Command。
3. 之后直接在 Vicinae 根目录输入拼音（例如 `wx`、`wangyiyun`、`bxd`），当原生字符未命中时，直接选中 Fallback 中的 **Pinyin Search** 即可自动带入关键词并展示拼音匹配结果。

## 扩展偏好设置（Preferences）

| 设置项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `defaultScope` | 下拉选择 | `all` | 打开搜索时的默认分类范围（`all` / `app` / `window` / `file` / `command`） |
| `searchPaths` | 文本 | `~/Desktop, ~/Documents, ~/Downloads` | 本地文件扫描目录，支持逗号或换行分隔，支持 `~` |
| `maxFileDepth` | 文本 | `4` | 目录最大扫描深度（限制范围 `1`–`8`） |
| `maxFiles` | 文本 | `3000` | 最多索引的本地文件与目录数（限制范围 `100`–`20000`） |
| `includeHiddenFiles` | 复选框 | `false` | 是否索引以 `.` 开头的隐藏文件或目录 |
| `enableApps` | 复选框 | `true` | 是否启用已安装应用搜索 |
| `enableWindows` | 复选框 | `true` | 是否启用已打开窗口搜索 |
| `enableFiles` | 复选框 | `true` | 是否启用本地文件与目录搜索 |
| `enableCommands` | 复选框 | `true` | 是否启用 Vicinae 已加载命令搜索 |

> 注：本地文件扫描会自动跳过 `node_modules`、`.git`、`target`、`dist`、`.cache`、`__pycache__`、`.venv`、`venv`、`.next`、`.nuxt` 等目录以及符号链接。

## 快捷键说明

- `Enter`：执行主操作（启动应用 / 聚焦窗口 / 打开文件或目录 / 执行命令）
- `Shift + Enter`：启动应用的新实例（仅应用项）
- `Ctrl + Shift + O`：在文件管理器中显示并选中（仅文件项）
- `Ctrl + R`（或系统默认 Refresh 快捷键）：刷新全部数据源索引
- `Ctrl + Shift + R`：强制重新扫描本地文件（跳过 60 秒缓存）
- `Ctrl + ,`：打开扩展偏好设置

## 运行环境说明

- **窗口搜索（`WindowManagement`）**：窗口列表读取与窗口聚焦能力依赖当前桌面环境/合成器（例如 X11 或支持相应窗口管理协议的 Wayland 合成器）。若当前环境不支持聚焦，扩展会保留其余三类搜索功能并在触发聚焦时给出友好提示。
- **Vicinae 命令搜索**：依赖 `vicinae` CLI 与运行中的 Vicinae 服务端（`vicinae cmd ls --json` / `vicinae cmd launch`）；若服务未启动或 CLI 不可用，仅影响命令分类，不影响应用、窗口与本地文件搜索。
