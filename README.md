# acsaver-ui

AcFun Saver 资料库的本地只读浏览前端：**Vite + Vue 3 + TypeScript + Vue Router（history 模式）**，纯静态 SPA。界面还原旧 `acsaver` 的 **A 站风格**（旧版 AcFun header/footer、旧 CSS/图片/字体/UBB 表情、旧视频/文章/番剧/动态布局、DPlayer 播放器与旧式评论树/评论分页），只做数据层与交互适配。

- 数据契约：`acfunsdk.saver` schema 1（官方 schema/fixture 已 vendor 到 `contract/sdk/`；`contract/schemas/` 为本仓库示例数据的 draft-07 schema）
- 数据访问：只读同源 `/data/...` 与 `/media/...`；不发起下载、不写文件、不需要 token
- HTML 安全：只有 `src/components/ContractHtml.vue` 使用 `v-html`，且只接收契约中的 `html` 字段（SDK 消毒后的 HTML）
- 构建产物：`dist/index.html` + 带 hash 的 `dist/assets/*` + `favicon.svg`

## 快速开始

环境：Node.js ≥ 20.19（当前验证环境 Node v24 / npm 11）。

```bash
npm install
npm run test:contract   # 本仓库示例 fixture / schema 校验
npm run test:sdk-contract # 校验从 acfunsdk vendor 的官方 schema/fixture
npm test                # 以上两项
npm run build           # vue-tsc --noEmit && vite build，输出 dist/
npm run manifest        # 扫描 dist 生成 dist/manifest.json
npm run manifest:zip    # 额外生成 dist/ui-v1.0.0.zip，并写入 manifest.archive
```

本地预览构建产物（使用 `contract/fixtures` 作为示例保存根目录，模拟 SDK 服务的 `/data`、`/media` 与 SPA fallback）：

```bash
npm run preview:fixture # http://127.0.0.1:4173/
```

开发模式：`npm run dev`（Vite 默认 127.0.0.1:5173；需要自行把 `/data`、`/media` 指向一个保存库或代理到 SDK 服务）。

## 路由与页面

| 路由 | 页面 |
| --- | --- |
| `/` | 旧版「近期保存」首页：AcFun Cache 标题、`rlist` 内容/Up主双栏列表（读取 index + 各分片 + 详情） |
| `/anime` | 旧版番剧列表：`ac-grid`/`ac-mod-ul` 封面墙 |
| `/feed` | 旧版动态流：`ac-member`/`ac-member-feed` 卡片流 |
| `/video/:id`、`/bangumi/:id` | 旧版视频/番剧双栏布局：左侧播放器、视频信息、UP 主、简介与旧式评论树；右侧旧弹幕列表与分段/选集列表；DPlayer 播放 + 本地弹幕覆盖层 |
| `/article/:id`、`/moment/:id` | 旧版文章双栏/动态卡片布局：`content.html` 渲染、正文图片（Viewer 灯箱）、标签、UP 信息、旧式评论 |
| `/live/:id` | 旧版视频双栏样式：场次列表（`?session=<id>` 可深链）、录制回放、弹幕列表、失败场次提示 |
| `/member/:id` | 旧版 `up-card` 风格：资料/头像/签名、统计与首屏投稿快照 |
| 其他路径 | 404 页面 |

状态处理：旧式 loading、空数据文案、旧 `error.css` 404 页面、schema 不匹配/数据格式/网络错误页。

## 数据访问约束

- 首页：`GET /data/index.json`；分片固定为 `GET /data/index/<type>.json`。
- 详情：`GET /data/<type>/<id>.json`。
- 评论：只请求详情中的 `comments` 相对路径（`/data/...`）。
- 弹幕：只请求 `parts[].danmaku` 或 `sessions[].danmaku` 相对路径（`/data/...`）。
- 媒体：`/media/<relpath>`，路径按段 `encodeURIComponent`；前端拒绝 `..`、反斜杠、盘符/UNC、隐藏文件、冒号等非法路径。
- 不请求 `raw`、不请求 VTT、不请求任何 AcFun API、不发送 POST/PUT/DELETE、不携带 token。
- 每次 JSON 响应先检查 `schema === 1`，再校验本页面用到的字段/类型；未知字段忽略。

## 目录结构

```text
acsaver-ui/
├── index.html
├── package.json / package-lock.json
├── tsconfig.json / vite.config.ts
├── public/acassets/          # 旧 acsaver assets：css/img/font/DPlayer/viewer/favicon
├── scripts/
│   ├── make-manifest.mjs      # 扫描 dist 生成 manifest.json；--zip 用 Node 内置 zlib 生成 zip
│   ├── test-contract.mjs      # Ajv schema 校验 + index↔shard↔detail↔comments/danmaku 一致性检查
│   └── fixture-server.mjs     # 本地示例预览服务（开发辅助，不参与构建）
├── contract/
│   ├── sdk/                   # 从 acfunsdk vendor 的官方 schema/fixture（11 schemas + 15 fixtures）
│   ├── schemas/               # 本仓库示例 fixture 的 schema
│   └── fixtures/
│       ├── data/index.json、data/index/<type>.json、data/<type>/<id>.json ...
│       ├── video/ bangumi/ article/ moment/ live/ member/  # 示例媒体（SVG 图片 + 8 秒小 MP4）
│       └── invalid/           # 应被 schema 拒绝的非法样例
└── src/
    ├── main.ts / App.vue / env.d.ts
    ├── api/                   # types.ts、client.ts、paths.ts、errors.ts
    ├── router/index.ts        # createWebHistory，history 模式
    ├── composables/           # useDetail、useDocumentTitle
    ├── utils/format.ts
    ├── styles/main.css
    ├── components/            # 播放器、弹幕层、评论树、图片画廊、错误/空/加载状态、卡片等
    └── views/                 # HomeView、MediaDetailView、ArticleView、LiveView、MemberView、NotFoundView
```

## 数据契约 fixture 与测试

`contract/fixtures/data/` 是一个完整的示例保存根目录（六种类型各 1 条），包含：

- `index.json` + 六个分片；
- video（`partial`，P1 可播放含弹幕/场景图，P2 `failed` 无视频）、bangumi（2 集，第 2 集无视频）、article（含 HTML 正文与 2 张本地图片、评论）、moment（空评论/空图片）、live（2 场，1 场录制失败）、member（首屏投稿快照 `complete=false`）；
- 2 个评论文件、3 个弹幕文件（video/bangumi/live，含 mode 1/4/5/6/7 与部分字段覆盖）；
- `invalid/` 下 6 个非法样例（schema=2、非法 type、failed 无 error、缺少 total、弹幕 mode/color 越界等）。

`npm run test:contract` 使用 Ajv 编译 `contract/schemas/*.schema.json`，校验全部合法 fixture，并检查：

- `counts` 与各分片条目数、`items` 按 `saved_at` 降序、id 不重复；
- `detail` 路径与详情文件存在，详情 type/id/title/status/saved_at 与分片一致；
- 评论/弹幕文件存在、type/id/part 对应（直播弹幕 `part` 为场次 id）；
- 6 个非法样例均被对应 schema 拒绝。

官方契约资产位于 `contract/sdk/`（从 acfunsdk 的 `docs/saver-contract/schemas/` 与 `tests/fixtures/saver_contract/` 同步），由 `npm run test:sdk-contract` 用 Ajv 2020-12 校验。更新契约时需同步这两处并在 acfunsdk 与 acsaver-ui 两边跑测试。

## 构建与分发 manifest

`npm run build` 输出：

```text
dist/
├── index.html
├── favicon.svg
├── assets/index-<hash>.js
└── assets/index-<hash>.css
```

`npm run manifest` 扫描 `dist/` 生成 `dist/manifest.json`：

```json
{
  "name": "acsaver-ui",
  "version": "1.0.0",
  "schema": 1,
  "entry": "index.html",
  "created_at": 1790000000,
  "files": [{ "path": "index.html", "sha256": "...", "size": 1234 }]
}
```

`npm run manifest:zip`（即 `node scripts/make-manifest.mjs --zip`）会额外生成 `dist/ui-v1.0.0.zip`，并在 manifest 中增加 `archive: { url, sha256, size }`。实现细节：

- 完全使用 Node 内置模块（`node:crypto`、`node:zlib`、`node:fs`），不调用外部命令、不依赖额外 npm 包；
- `files` 包含 `dist/` 中除 `manifest.json` 与根目录 zip 外的所有文件（按路径排序）；
- zip 包含同样的文件（不含 `manifest.json` 与 zip 自身，避免循环哈希）；
- `archive.url` 按计划模板指向 `https://github.com/dolaCmeo/acsaver-ui/releases/download/ui-v<version>/ui-v<version>.zip`；当前未创建 Release、未访问 GitHub、未提交/推送 git。

## 实现说明与已知限制

- 弹幕层是自绘 DOM 层（`DanmakuLayer.vue`），通过 `requestAnimationFrame` 读取 `<video>.currentTime` 驱动，暂停时冻结、拖动/跳转后自动按时间窗口重新同步；底部保留 56px 避免遮挡原生控件。mode 7（高级弹幕）按顶部固定样式渲染，不解析 AcFun 高级弹幕代码。
- 场景图目前只展示 SDK 生成的雪碧图（`scenes.sprite`），并在折叠面板显示 `interval_ms`；不请求 VTT、不做逐帧时间轴裁切。
- 视频使用原生 `<video controls>`，样式/控制条由浏览器决定；无视频文件或视频加载失败时显示占位说明，弹幕列表仍可查看（无视频时不可跳转）。
- 首页「全部」会加载所有非空分片以支持跨类型搜索与按保存时间排序；单类型筛选只加载该类型分片。5,000 条规模下前端使用分批显示（每批 60 条）。
- 正文 HTML 仅由 SDK 消毒后写入 `content.html`；前端不重新消毒、不拼接 HTML，依赖本地服务 CSP（`script-src 'self'; img-src 'self'; media-src 'self'` 等）与 SDK 白名单消毒共同防护。
- 历史路由需要服务端 SPA fallback（`python -m acfunsdk.saver serve` 或本仓库的开发用 `fixture-server.mjs`）；`/data/`、`/assets/`、`/media/` 的缺失资源必须返回 404，不能回退成 HTML。
- `fixture-server.mjs` 只是示例预览辅助，不是 SDK 服务的替代品（未实现完整 Host 校验、符号链接检查等生产细节）。
- 示例媒体中的 MP4 为 ffmpeg 生成的 8 秒测试画面（480×270，约 263 KB），SVG 图片为手绘占位示例，仅用于契约 fixture 与本地联调。
