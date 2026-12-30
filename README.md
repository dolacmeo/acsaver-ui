# acsaver-ui

AcFun Saver 资料库的本地只读浏览前端：**Vite + Vue 3 + TypeScript + Vue Router（history 模式）**，纯静态 SPA。

本版本在复刻原版 **acsaver 0.1.5** 离线模板的基础上，进一步与 **AcFun 线上原型**做了三方对照（线上 O ↔ 原版离线 S ↔ 本前端 U）：保留离线专属定位（本地链接、本地“最新保存”、离线蓝色反色识别链接与“看线上”入口），播放器提供三引擎切换（默认复刻线上 `#ACPlayer`，另含 DPlayer 1.27.1 与浏览器原生）并支持普通/高级弹幕渲染；同时把会员空间、评论区双模式/折叠、详情页统计/分享/简介折叠、动态互动栏顺序与首页卡片信息密度向线上原型对齐。完整对照表与证据见 [`docs/online-prototype-diff.md`](docs/online-prototype-diff.md)。

数据读取全部适配到 acfunsdk saver 的 **schema 1 JSON 契约**，并可选读取 `detail.raw` 还原平台展示字段。旧版自定义新设计（`main.css`、Vue 重写卡片/播放器/评论区）已移除。

- 参考原仓库（只读，不再改造）：`dolaCmeo/acsaver` `main @ d917311`（acsaver 0.1.5）、`assets @ 951b6e4`
- 数据契约：`acfunsdk.saver` schema 1（`contract/sdk/` vendor 官方 schema/fixture）
- 数据访问：同源只读 `/data/...`（JSON）与 `/media/...`（媒体/raw）；不发起下载、不写文件、不需要 token
- HTML 安全：SDK 消毒后的 HTML 通过单一 `src/components/SafeHtml.vue` 渲染；前端只追加白名单内的本地 UBB 表情替换；不直接注入 `raw.parts[].content`

## 快速开始

环境：Node.js ≥ 20.19（当前验证环境 Node v24 / npm 11）。

```bash
npm install
npm test               # 契约测试 + SDK vendor 契约测试 + 旧版模型/分页/解析单测
npm run build          # vue-tsc --noEmit && vite build，输出 dist/
npm run manifest       # 扫描 dist 生成 dist/manifest.json
npm run manifest:zip   # 额外生成 dist/ui-v1.0.0.zip 并写入 manifest.archive
npm run preview:fixture # http://127.0.0.1:4173/ 加载 contract/fixtures 示例保存库
```

本地开发：`npm run dev`（Vite 127.0.0.1:5173；需自行把 `/data`、`/media` 指向保存库或 SDK 服务）。

## 路由（同时兼容原版 `.html` 路径与简洁路径）

| 页面 | 简洁路径 | 原版兼容路径 |
| --- | --- | --- |
| 近期保存（视频+文章） | `/` | `/index.html` |
| 番剧列表 | `/anime` | `/anime.html` |
| 动态流（最近 9 条） | `/feed` | `/feed.html` |
| 视频详情 | `/video/:id` | `/video/:id/:id.html` |
| 番剧详情 | `/bangumi/:id` | `/bangumi/:id/:id.html` |
| 文章详情 | `/article/:id` | `/article/:id/:id.html` |
| 动态详情 | `/moment/:id` | `/moment/:id/:id.html` |
| 直播回放（新） | `/live/:id`（`?session=<场次id>`） | `/live/:id/:id.html` |
| 会员页（新） | `/member/:id` | `/member/:id/:id.html` |
| 错误页 | 其他路径 / 数据错误 | — |

> 原版 0.1.5 没有 `live.html` / `member.html` 模板：**会员页**按线上个人空间原型（`#ac-space`、`space.css`）实现；**直播回放页**没有对应的线上回放详情原型，复用原版 **video 详情** 构件与场次列表适配。

## 原版还原清单

### 壳层与全局
- 页面 CSS 按路由加载：原版 `index.css` / `anime.css` / `feed.css` / `video.css` / `bangumi.css` / `article.css` / `moment.css` / `error.css`（沿用它们的 `@import` 闭包与字体/图片路径），会员空间页加载本地整理的 `space.css`（`@import base.css` 后叠加作用域限定在 `#ac-space` 内的线上空间规则）。
- 主页面与动态页保持原版 `#app > .layout > header + main`；video/bangumi/article 详情页保持 `header#header + div#main` 直接相邻，以保留 `#header + #main` 响应式 CSS。
- 原版 header 两套结构：主页面 `main_header.html`（“去线上/视频文章/番剧/动态”）；详情页 `SAVER.html.header`（“看线上/近期保存内容/近期保存动态”、`CONFIG.navData` 三级导航下拉、按 raw/meta channel 生成面包屑、番剧显示“番剧”面包屑、动态 logo 指向 feed、bangumi logo 指向 anime）。
- 原版 footer 与两套 toolbar：主页面只有回顶；详情页包含隐藏 to-lab、评论区锚点 to-comm、回顶（2ms 步进 100px 的原版滚动效果）、上一页/下一页评论按钮。
- 原版错误页：更新 `document.title`、仅加载 `error.css`、渲染 `.page-404 > .img404 > .img-icon + .page-text` 与“去 AcFunSDK”链接；404 用旧默认文案，schema 不匹配等保留明确报错文案。

### 列表与详情
- **首页**：`ac-rank-wrapper`、AcFun Cache 标题、`rlist` 内容/Up主双栏列表；card 含封面/角标/编号水印/描述与线上对齐的 3 项 `.extra`（播放、评论、发布日期/频道）、UP 签名与关注粉丝数；按保存时间倒序，分批加载，取数失败单卡跳过。
- **番剧列表**：`ac-bangumi-list / ac-mod-ul / ac-mod-li` 封面墙，追番数用 `stowCountShow`（raw）或 `stow_count` 回退，`<em>` 显示 `latestItem`；缺省不伪造文案。
- **动态流**：`ac-member / feeds-panel` 原壳层，最多最近 9 条；完整复刻认证图标、图片宫格、转发卡片（本地已保存的 video/article 改写为本地链接，否则保留原外链）、互动区与线上“更多”链接。
- **视频/番剧/直播**：
  - **三引擎播放器**（切换栏在播放器下方，偏好存 `localStorage['acsaver.playerEngine']`，支持 `?player=acplayer|dplayer|native` 仅本页覆盖；`file:` 强制原生）：
    - **复刻 ACPlayer（默认）**：原生 `<video>` + 线上同构 DOM/类名（`.container-player > .container-video > video + .danmaku-screen + .danmaku-g-rendered-stage + .container-plugins-inner`），复用 `public/assets/css/player.css`；工具栏/面板/图标与线上一致，含播放/下一P/时间/进度条 + scenes 雪碧图预览、只读清晰度（`parts[].video.quality`，直播显示“直播”）、倍速、音量、洗脑循环、设置（分P连播/自动播放，鬼畜变声/视频滤镜置灰）、观影模式（固定于 60px header 下方 + 模糊暗化背景 + 结束层）、网页全屏、桌面全屏、**画中画（新增）**、键盘快捷键；弹幕条为只读（弹幕数/开关/设置面板：显示区域、字体大小、弹幕速度、不透明度、恢复默认；只读提示、样式/表情/高级弹幕按钮点击 toast、发送禁用）。
    - **DPlayer（1.27.1）**：保留原版 DPlayer 结构与参数（截图、热键、0.7 音量、mutex、右键“去AcFun看原片”），弹幕通过自定义 `apiBackend` 由 schema 1 `danmaku.json` 本地喂入（不请求网络），只显示普通弹幕；发送弹幕提示只读。
    - **浏览器原生**：`<video controls>` + poster，不支持弹幕/缩略图；`file:` 下显示原版跨域提示文案。
  - **弹幕引擎**：普通弹幕（mode 1 滚动 / 4 底部 / 5 顶部 / 6 逆向 / 7 按滚动）用 rAF + `video.currentTime` 调度与轨道分配；高级弹幕（契约 `type: 1` + `advanced` 对象）用 CSS `@keyframes` 渲染（九宫格 anchor、rotate/scale、描边/阴影/发光/模糊、staticTime/moveTime 多帧、Base64 图片白名单）；暂停/seek/倍速/切 P 同步；开关、不透明度、字号、速度、显示区域即时生效并持久化（`acsaver.danmakuSettings`）。
  - 引擎切换保留 `currentTime/paused/volume/muted/playbackRate/loop`；DPlayer 缺失或初始化失败自动回退原生并提示。
  - 分 P / 分集 / 场次点击切换（DPlayer 使用 `dp.switchVideo`，复刻引擎重新加载 `<video>` 并重建弹幕）；缺失视频分 P 显示缺片提示；番剧同步更新 `.episode` 标题与 `current-priority`。
  - 右侧弹幕列表：原版折叠动画（`danmaku-fold/unfold`）、时间/内容/UID 图标、`data-*` 属性、点击按**整数秒**跳转且不自动播放、`共N条`。
  - 切 P 时恢复评分/选集/分段列表（video 首项 <2 时隐藏）、番剧季度列表（`relatedBangumis`）、右侧“最新保存”推荐（仅同类型、排除当前、最多 9 条）。
  - 有 `parts[].scenes` 时，前端读取本地 VTT+雪碧图合成 100 格横条作为进度预览图（还原原版 `thumbnails.png` 的悬停效果；DPlayer 与复刻引擎均支持）。
  - 标题与操作区向线上对齐：无旧离线加的 `.cache` 与 `#srcUrl` 锚点；分享显示“分享”，补“手机看”文案、`.more-action` 举报菜单、UP 区“鼓励”按钮（跳线上）、发布日期只到日；简介按线上 `.gheight`/`.fold` 折叠并带 `展开/收起` 交互。
  - 分享模块：补贴吧/微博/Qzone 真实外部分享链接；二维码用本地 `qrcode-generator` 生成（`data:` 图，需服务端 CSP 允许），复制按钮可用；弹层由 CSS hover 驱动。
- **文章**：原版双栏 `art-title / article-parent / census / article-up / article-content / article-operation / bd_tag / #up-info`；去掉线上没有的 `.cache`、分享显示“分享”、作者行头像用线上 `div` 背景图、日期不补零且不含秒、补线上 `.action-up`（回复/举报）、两处 `.sharehead` 带 3 个真实分享外链；“展开/Part”条因 schema 1 只提供合并后的 `content.html` 而不拆分，正文用单一 `#content-part1` 渲染。
- **动态详情**：原版 `ac-moment / member-feed-*`；认证图标（含阿普学院下拉）、转发卡片与本地链接改写；互动区顺序与线上对齐为 **分享（文字“分享”）→ 评论(active，点击滚到评论区) → 投蕉 → 点赞**；作者日期只到日；悬浮分享框+二维码+复制按钮、评论在 `.member-feed-interactive` 内；尾部 `feed-more` 无链接。
- **图片预览**：文章 `.article-content` 与动态 `.member-feed-moment-image` 挂载原版 Viewer 1.10.5，离开/切换详情时销毁重建。
- **评论**：按线上评论组件补齐节点与交互：标题显示评论总数（`comments.total`）、右侧有刷新与 **默认模式 / 盖楼模式** 切换下拉、登录提示框（登录按钮新窗口打开线上登录页）；默认模式 `.ac-comment-hot-list` + `.ac-comment-root-list`（保留同名 id 兼容），楼中楼默认预览前 2 条并支持“点击查看 / 收起”本地展开；盖楼模式渲染 `.fc-comment-list > .main-comment-item`（根楼引用链 `quote-area` + `引用/私信/举报` 工具栏，子回复按本地数据成链并按发布时间倒序）；条目带 `comment-item-*`、`sec`、`.editor-holder-*`、`<hr>` 在条目内（热评末条无 hr）、设备来源 `.deviceModel`；时间按线上规则显示（当年 `MM-DD HH:mm`、往年 `YYYY-MM-DD`）；分页窗口为线上样式的 `cMax=4`（首页 `1 2 3 4 ... N`）+ 严格跳页；默认模式仍按本地每 100 楼分桶（缺 floor 时每 100 条），盖楼按本地链 46 条/页；工具栏上一页/下一页同步。
- **直播（新）**：复用 video 详情布局：`player-box` + 场次列表 `.part / single-p` + 弹幕面板 + `?session=` 深链；失败/缺录制场次显示缺片提示；无评论数据时不伪造评论区。
- **会员页（新）**：按线上会员空间原型（`#ac-space` + `#ac-space-info` 资料卡 + 4 主 tab 投稿/动态/关注/粉丝 + 投稿子 tab 视频/文章/合辑与最新/最热排序）实现；视频用线上 208×130 封面宫格卡、文章用两列纯文字卡（标题、发布日期/评论/围观、摘要）；本地已保存条目补齐真实元数据并链本地，未保存条目如实标注“本地未保存/仅线上快照”并链线上；本地已保存的该 UP 动态在动态 tab 显示为 `.ac-dynamic-card`；关注/粉丝无名单数据时显示线上 `.nothing` 样式空态。

## 数据适配说明（schema 1 与原版字段）

- 读取：`/data/index.json`、`/data/index/<type>.json`、`/data/<type>/<id>.json`、详情内 `comments` / `parts[].danmaku` 的相对路径；所有 JSON 先校验 schema 与字段类型。
- 可选 raw：`detail.raw` 通过 `/media/<raw>` 读取同源 JSON（缺失/404 自动回退，不阻塞页面）。用于原版精确显示字符串与扩展字段：
  - 视频/番剧/文章：`*Show` / `format*` 计数、`createTime`、`tagList[].id`、`channel`/`realm`、`originalDeclare`、`staffContribute/staffInfos/upInfo`、`relatedBangumis`、`bangumiStyleList`、`bangumiIntro` 等；
  - 用户：`nameColor/nameStyle/verifiedTypes/verifiedText/signature/fanCount/fanCountValue`（member 目录下的 `data/raw.json` 也会尝试读取 `registerTime`）；
  - 动态：`repostSource`、`imgs`、`createTime` 等。
- 无 raw 时所有页面仍可工作：计数用 `formatCountAcfun` 无空格风格（与原版 `335.0万` 一致），作者/频道/标签/描述/最新集数取自 schema meta；缺失的可选字段不编造。
- 头像：优先 `members[uid].avatar` / `member.avatar` 的本地路径；对详情 UP 主与首页前 60 张卡片，按 `/media/member/<uid>/avatar.{png,jpg,jpeg,webp,gif}` HEAD 探测本地头像（按 uid 缓存，最多 5 次 HEAD），否则用 `defaultAvatar.jpg`。头像按 uid 共用 `member/<uid>/avatar.<ext>`；默认只用本地头像（无头像或加载失败用 `defaultAvatar.jpg`），顶部导航“关联在线资源”开启后才临时用评论 `avatar_url` 在线加载（不落盘），详见下方“评论头像”。
- 旧库评论缺失 `floor` 时，按既有顺序每 100 条一页（不会出现第一页 1 条的退化）；有楼层时严格保持原版楼层分桶逻辑。
- 二维码：原版 `data/share_qrcode.png`/`mobile_qrcode.png` 不在 schema 1 中，改由 `/assets/js/qrcode.min.js`（qrcode-generator 1.4.4，MIT）按 `detail.url` 运行时生成 data URL；需服务端 CSP 的 `img-src` 含 `data:`。

## 表情（离线评论 / 文章 / 动态）

离线页面不请求 AcFun 表情接口；表情包数据与图片已随仓库打包，渲染规则与线上 `emotionsdk` 一致：

- **同步脚本**：`node scripts/sync-emotions.mjs`（需要网络；`--offline` 仅用本地已有文件重建映射）。请求线上评论 SDK 同款接口 `POST https://www.acfun.cn/rest/pc-direct/emotion/getUserEmotion`，当前返回 **23 个表情包 / 871 个表情**（如 AC娘、AC娘迷你版、蛇年AC娘、摸摸狗AC娘、彩娘、皮尔德、TD猫等）；缺失图片下载到 `public/assets/emot/big/<id>.gif|png`。脚本还会尝试从旧表情 CDN（`https://cdn.aixifan.com/dotnet/20130418/umeditor/dialogs/emotion/images/<alias>/<code>.gif`）恢复旧别名缺失图片。
- **渲染规则**（`src/legacy/emot.ts`）：
  - `[emot=acfun,<id>/]` → 查 `emotion_map.json` 的 `acfun` 表（当前 API 871 个 + 旧数据保留 55 个 = 926 个 id）→ `<img class="ubb-emotion" data-pkgname="<包名>" data-width="0" data-height="0" src="/assets/emot/big/<id>.<ext>" alt="">`；`data-pkgname` 让 `AC娘迷你版` 走原 CSS 的 26px 规则；未知 id → `[表情]`（与线上一致）。
  - `[emot=<alias>,<code>/]` → 查 `aliases` 表（ac/ac2/ac3/default/dog/acdog/brd/td/tsj/ais/zuohe/blizzard 等旧别名，共 468 条）；找不到时尝试补零编码（如 `ac2,1` → `ac2,01`）；仍无 → `[表情]`。
  - 已经转换成线上 CDN 地址的 `<img class="ubb-emotion" src="...">`（线上复制的 HTML 或后续 SDK 输出）会用 `remote` 表（871 条 URL → 本地文件）改写为本地路径并补 `data-pkgname`。
- **映射文件** `src/data/emotion_map.json`（`schema: 1`）：`packages`（线上包/表情名/本地文件）、`acfun`（id → `{ file, pkg? }`）、`aliases`（旧别名 → 相对文件）、`remote`（CDN URL → 本地文件）、`unavailable`（线上 CDN 也已 404 的 258 个旧表情，离线渲染为 `[表情]`）。
- **覆盖情况**（2026-12-30 同步，基于真实保存库 6463 条评论）：3797 个表情令牌 → 3752 张本地图片全部命中（0 缺失、0 残留 `[emot=...]` 文本），45 个已下架旧表情（如 `acdog,08`）降级为 `[表情]`。

## 评论头像（离线 / 共用 / 可选在线加载）

头像按 **uid** 统一存放在 `member/<uid>/avatar.<ext>`，评论、UP 主/作者、会员页、直播共用同一份文件：

- **保存评论时默认不存头像**：`SaverConfig.include_comment_avatars` 默认 `False`；需要时显式传 `SaverConfig(include_comment_avatars=True)`，或 CLI `download --comment-avatars`。开启后 `save_comments` 收集 hot/root/sub 去重后的评论用户，给 AcFun 头像 URL 追加 `?imageView2/1/w/80/h/80` 缩略图参数（第三方头像原样），8 路并发保存到 `member/<uid>/avatar.<ext>` 并写回 `comments.json` 的 `user.avatar`（保留 `avatar_url`）；已有文件复用，单条失败只汇总一条 warning、不阻塞评论保存。
- **保存其他内容自动保存对应头像**：视频、文章、番剧、动态保存时从 raw 的 `user.headUrl` / `userHeadImgInfo` 取作者头像（`avatarImage` 是头像框，不使用），下载到 `member/<uid>/avatar.<ext>` 并写入 `members[uid].avatar`；会员与直播仍分别写入 `member.avatar` / `live.avatar`。同一 uid 已存在头像文件时直接复用（不重复下载）。
- **已有库回填（评论头像，可选）**：`python -m acfunsdk.saver backfill-avatars <root> [--dry-run] [--limit N] [--workers 8] [--json]`。扫描 `data/*/*.comments.json`，复用已有 `member/<uid>/avatar.*`，缺失且有 `avatar_url` 的下载缩略图并写回 `user.avatar`；幂等。真实库实测：6453 条评论 / 5805 个用户 / 4726 个不同头像 URL，回填 5794 个头像、0 失败、写回 6438 条评论，头像共 63.1MB（平均 11.1KB；原图平均 119–193KB、最大 1.4MB，因此不直接保存原图）。
- **已有库回填（弹幕，可选）**：`python -m acfunsdk.saver backfill-danmaku <root> [--dry-run] [--limit N] [--type all|video|bangumi] [--json]`（+ `--cookie-dir/--loading/--proxy/--timeout`）。用保存的 `parts[].id`（分 P 视频 id）重新拉取弹幕并写回 `data/<type>/<id>.<part>.danmaku.json`，保留 `type`（0 普通/1 高级）与 `advanced` 对象；接口返回 0 条或失败时保留原文件并汇总 warning；内容一致不写盘（幂等）。
- **没有头像时使用默认头像**：前端默认只用本地头像——`user.avatar` / `members[uid].avatar` / `member.avatar` / `live.avatar`，或按 uid 探测本地 `member/<uid>/avatar.{png,jpg,jpeg,webp,gif}`（结果按 uid 缓存，兼容旧 acsaver 迁移库）；找不到或加载失败回退 `defaultAvatar.jpg`（`src/legacy/avatar.ts` 的 `useCommentAvatar`，评论与楼中楼共用；`loading=lazy`、`decoding=async`、`@error` 逐级推进）。**默认不请求任何远程头像**。
- **“关联在线资源”按钮（顶部导航右侧）**：`SiteHeader.vue` 右侧新增开关（主页面与详情页 header 都有），默认关闭、状态存 `sessionStorage`（仅本会话临时生效，不写入本地库）。开启后，本地缺失的用户头像会临时用 `avatar_url` 从 AcFun CDN 在线加载；离线或加载失败仍回退默认头像；关闭后不发起远程请求。实现：`src/legacy/onlineResources.ts` 的 `onlineResourcesEnabled` / `toggleOnlineResources()`，`commentAvatarCandidates` 仅在开启且在线时加入远程候选。
- **CSP**：`img-src 'self' data: https://imgs.aixifan.com https://tx-free-imgs.acfun.cn https://tx-free-imgs2.acfun.cn https://ali-imgs.acfun.cn https://thirdqq.qlogo.cn`（头像 CDN 域名仅用于“关联在线资源”开启时的在线兜底；默认离线不触发）。
- **验证**：真实库视频评论 42 个头像 0 默认、0 坏图（本地 80px）；文章评论 41 个头像 0 默认。默认关闭时移走本地头像 → 回退 `defaultAvatar.jpg`；点击“关联在线资源”后 → 自动在线加载远程 `avatar_url`（加载成功）；再次关闭后不再使用远程。


## 头像框（共用资源）

AcFun 评论用户可能佩戴头像框：评论接口返回 `avatarFrame`（整数 id）与 `avatarFrameImgInfo`（框图片 URL，PC 版 `avatarFramePcImg`）。头像框是**按 id 共用的全局资源**，不是每个用户单独保存的图片：

- **SDK 保存**：`_comment_entry` 把 `avatar_frame`（id）与 `avatar_frame_url`（远程图片 URL）写进评论 `user`（与 `avatar_url` 一致）；没有框的评论不写这两个字段。
- **资源采集**：`node scripts/sync-avatar-frames.mjs [--offline] [--videos N] [--max-pages N]`。公开接口里**没有“列出全部头像框”的入口**（`avatarFrame/*` 候选均 404；商城 `shop/productList` 只返回当前在售 13 个，`sellType=2` 时 8 个；下架框 `shop/productDetail` 只回“商品已下线”；登录后的会员商城/用户中心匿名访问 302 跳首页），而框图片 URL 是随机 hash（如 `imgs.aixifan.com/aBV4B2QKFU-...jpg`）无法由 id 推导。因此脚本从公开评论接口批量采集：遍历首页热门视频/文章 + 本地保存库资源的评论分页（`comment/list`，每条评论自带 `avatarFrame` + `avatarFrameImgInfo`），并读取本地 raw 中的 UP/会员头像框字段，把收集到的框图片下载到 `public/assets/avatar-frame/<id>.<ext>`，生成 `src/data/avatar_frames.json`（当前 320 个框、约 9.76MB，来自 33 个视频 + 11 篇文章的 100 页评论）。线上新增/更新框后重跑脚本即可；`--offline` 仅用本地文件重建映射。
- **前端显示**（`src/legacy/avatarFrames.ts` 的 `useAvatarFrame`，用于 `LegacyCommentItem.vue` 默认模式与 `LegacyFloorItem.vue` 盖楼模式）：
  1. 按 `avatar_frame` id 查本地 `avatar_frames.json` → `/assets/avatar-frame/<id>.<ext>`，叠加为 `img.avatar-bg-2018062102`（默认模式复用原版 `comment.css` 的 `top:-15px; left:-14px`；盖楼模式 `.fc-avatar` 内单独定位）；
  2. 本地没有该框且“关联在线资源”开启时，用评论里保存的 `avatar_frame_url` 临时在线加载（不写入本地库）；
  3. 本地没有、在线资源未开启（或远程加载失败）时**不渲染头像框**（不显示破图）。
- **验证**：真实库视频评论首页 28 个头像框叠加层正常加载（本地 80×70 框，样本位置为头像 x-14、y-15，与线上一致）；线上专属框 id 240（用户“米大厚呀”）：开关关闭时不显示框，开启后自动在线加载远程框 URL（nw=80），关闭后消失。

## 静态资源

`public/assets/` 即原版 `assets @ 951b6e4` 分支内容（`css/ font/ img/ emot/ js/`、`favicon.ico`），构建时原样复制到 `dist/assets/`。其中：
- `js/DPlayer.min.js`（已升级到 1.27.1，sha256 `930AA94317D71F1459823CDA409DA8453078AF00FE405027C67932445EC997E8`）、`js/viewer.min.js` 为原版静态脚本，由 `index.html` 同步加载；
- `js/config.js`、`js/acsaver.js`、`js/lazyload*.js`、`js/html2canvas.min.js` 为原版资产留档（当前 Vue 实现只使用其中 `CONFIG.navData` 的转换副本 `src/data/navData.ts`，不执行原 `acsaver.js`）；
- 新增 `js/qrcode.min.js`（原版 assets 无二维码库，运行补生成二维码用）。
- 新增 `css/space.css` 与 `img/space/`（21 张背景/图标，全部本地文件，无远程 URL）：会员空间页专用，规则作用域限定在 `#ac-space`，不污染其他页。

`vite.config.ts` 的 `assetsDir` 仍是 `assets`：Vite 生成的 `dist/assets/index-<hash>.*` 与原版静态子目录（`css/js/img/...`）并存，不冲突。

## 服务端配合（acfunsdk）

本前端在原版 SDK 只读服务上可直接运行，配套的最小服务端改动已落在 `acfunsdk/saver/server.py`：
- CSP 的 `img-src` 放宽为 `'self' data: https://imgs.aixifan.com https://tx-free-imgs.acfun.cn https://tx-free-imgs2.acfun.cn https://ali-imgs.acfun.cn https://thirdqq.qlogo.cn`（`data:` 用于原版 CSS 内联 data 图标、Viewer/DPlayer 图标与运行时二维码；头像 CDN 域名仅用于顶部“关联在线资源”开启时临时在线加载缺失的用户头像，默认不触发，离线自动回退默认头像）；
- SPA fallback 允许 **以 `.html` 结尾但 web_dir 中不存在的导航请求**回退到 `index.html`（`/index.html` 命中真实文件；`/anime.html`、`/feed.html`、`/video/<id>/<id>.html` 等进入前端路由）；`/assets/`、`/data/`、`/media/` 下的缺失文件及非 `.html` 扩展名仍严格 404；
- `fixture-server.mjs` 同步了 CSP 与 `.html` fallback，并补齐字体/图标 MIME 类型。
- 静态资源缓存：仅 Vite 带内容哈希的根级 `/assets/index-<hash>.js|css` 返回一年 `immutable`；`/assets/css/space.css` 等手写 css、原版 js/图片/字体等非指纹文件改为 `no-cache`（依赖 ETag 做 304 重校验），避免更新前端资源后浏览器继续使用旧缓存。
- 另外修正各 Saver 的 `up` 计数：`fanCount`/`followingCount`/`contributeCount` 为 `28.6万` 这类格式串时，回退使用对应的 `*Value` 整数（否则真实视频的 `up.fan_count` 会缺失）。
- 迁移数据的 `member.profile = {}` 现在在前端 `parseMemberInfo` 里按 0 处理；danmaku `part` 按字符串比较（数字/字符串混用不报错）。

## 目录结构

```text
acsaver-ui/
├── index.html                     # 入口：加载原版 DPlayer/Viewer/qrcode 脚本 + Vite bundle
├── package.json / package-lock.json / tsconfig.json / vite.config.ts
├── public/assets/                 # 原版 assets 静态资源（css/font/img/emot/js）
├── scripts/
│   ├── make-manifest.mjs          # 扫描 dist 生成 manifest.json；--zip 生成 zip
│   ├── test-contract.mjs          # 示例 fixture/schema 一致性
│   ├── test-sdk-contract.mjs      # vendor 的官方 SDK 契约校验
│   ├── run-legacy-tests.mjs       # 用 esbuild 运行 legacy-model-tests.ts
│   ├── legacy-model-tests.ts      # 旧版模型/格式/表情/评论分页/弹幕/API 边界测试
│   ├── sync-emotions.mjs          # 同步线上表情包/下载缺失图片/生成 emotion_map.json（需网络，可选 --offline）
│   ├── sync-avatar-frames.mjs     # 采集线上头像框资源到 public/assets/avatar-frame/ 与 src/data/avatar_frames.json
│   └── fixture-server.mjs         # 本地示例预览服务（不参与构建）
├── contract/                      # schema/fixture（含 vendor 官方契约）
├── src/
│   ├── main.ts / App.vue / env.d.ts
│   ├── api/                       # schema 1 解析与错误类型
│   ├── router/index.ts            # 简洁路径 + 原版 *.html 路径
│   ├── legacy/
│   │   ├── data.ts                # 详情/raw 适配、列表/推荐/会员投稿元数据/评论分块与盖楼链/弹幕模型
│   │   ├── util.ts                # 原版计数/时间/复制/二维码工具
│   │   ├── emot.ts                # UBB 表情 / 线上 CDN 表情 → 本地 /assets/emot（含 data-pkgname）
│   │   ├── avatar.ts              # 评论头像多级回退（本地 → 本地探测 → 可选在线兜底 → 默认）
│   │   ├── onlineResources.ts     # 顶部“关联在线资源”开关（默认关；开启后临时在线加载缺失头像）
│   │   ├── avatarFrames.ts        # 头像框：本地资源 → 可选在线加载 → 都没有则不显示
│   │   ├── player/                # 播放器纯逻辑：types/引擎偏好/设置/普通弹幕/高级弹幕/关键帧
│   │   ├── thumbs.ts              # scenes VTT/雪碧图 → 进度预览横条
│   │   ├── qr.ts                  # 二维码填充
│   │   └── pageStyle.ts           # 按路由切换原版页面 CSS / referer meta
│   ├── components/                # 原版壳层/双模式评论区（含盖楼组件）/播放器（LegacyPlayer + players/）/推荐/错误页等
│   ├── views/                     # Home/Anime/Feed/Video/Bangumi/Article/Moment/Live/Member(线上空间)/NotFound
│   ├── data/navData.ts            # 原版 config.js 的 CONFIG.navData 转换副本
│   ├── data/emotion_map.json      # 表情映射（packages/acfun/aliases/remote/unavailable）
│   ├── data/avatar_frames.json    # 头像框映射（id → avatar-frame/<id>.<ext>，采集自公开评论/用户数据）
│   └── styles/compat.css + player-extra.css  # 兼容样式（播放器缺片提示/player.css 覆盖/新增按钮与观影模式）
├── docs/online-prototype-diff.md  # 线上 O / 原版离线 S / 当前 U 三方差异报告
└── dist/                          # 构建产物（assets 下同时包含 Vite bundle 与原版静态资源）
```

## 测试

- `npm test`：
  1. `test:contract`：示例 fixture + draft-07 schema 校验（shards/details/comments/danmaku/scenes/invalid）；
  2. `test:sdk-contract`：vendor 的官方 SDK 契约（11 schemas / 15 fixtures / 2 invalid）；
  3. `test:legacy`：原版显示格式、`unix2datestr` 与线上评论时间格式、`slashDate`、表情替换、评论分页（有/无 floor）与盖楼链构建/排序/分页、弹幕/DPlayer 转换（含 `type/advanced` 保留与过滤）、引擎偏好/回退、播放器设置、普通弹幕分类/轨道/位置、高级弹幕归一化/关键帧/文本样式、视频/番剧/文章/动态模型回退、迁移 member 空 profile、danmaku part 兼容、schema 不匹配错误。
- 构建后已用 ego 浏览器在 fixture 预览与 SDK 真实只读服务（`.preview-real`）逐页验证：首页、视频、番剧、文章、动态流、动态详情、直播、会员空间、404；验证过 DPlayer 播放与弹幕叠加、分 P 切换、场景缩略图悬停、评论分页/跳页/工具栏翻页、默认/盖楼模式切换、楼中楼展开收起、简介展开收起、图片 Viewer、分享弹窗悬停、二维码生成、会员 4 主 tab 与子 tab/排序切换、旧 `.html` 直达。
- 真实素材上仅观察到 schema 1 契约本身的限制（见下）。

## 已知限制（契约/原版事实）

- 原版 0.1.5 只有 7 个模板（index/anime/feed/video/bangumi/article/moment），**没有 live/member 模板**：`member` 已按线上个人空间原型重做，`live` 复用 video 布局拼装（线上没有离线录制回放详情原型）。详见 [`docs/online-prototype-diff.md`](docs/online-prototype-diff.md)。
- 线下蓝色（原色反色）链接/标识与离线导航是有意保留的线下识别设计；线上 header/footer 各页不统一且含登录/投稿/广告，未照搬。
- `/member/feeds` 线上匿名访问 302 跳首页，无法匿名对照；U 的 `/feed` 仍是旧 `member-feed-*` 卡片流，可能落后于当前线上动态卡（线上会员空间动态已升级为 `.ac-dynamic-card`）。
- 文章多 Part：schema 1 只暴露合并后的 `content.html` 与 `images`，无分 Part 标题/HTML 数组；原版 `RAW.parts` 内容含远程图片且未经消毒，前端不会直接渲染。因此文章显示单一 `#content-part1`，无多 Part 切换条（目录标题仍来自 raw）。
- 弹幕：契约条目为 `time_ms/mode/color/size/text`，可选 `type`（0 普通/1 高级）与 `advanced` 对象；原版 `userId` 丢失，弹幕列表的 `data-user/title` 为空；DPlayer 播放映射中 mode→type 采用语义对应（2/5 顶部、3/4 底部、其余滚动）且过滤高级弹幕（高级弹幕仅在复刻 ACPlayer 渲染）。旧库无 `type` 字段按普通弹幕处理，可用 `backfill-danmaku` 回填（部分视频接口返回 0 条时保留原文件）。
- 封面：原版番剧竖版 `coverV._` 在 schema 1 中不存在，统一使用 `detail.cover`；卡片按原版 148×197 容器显示。
- 进度条预览：仅当 `parts[].scenes` 存在（有 VTT + 雪碧图）时生成；无 scenes 且 schema 1 未提供旧 `thumbnails.png`，因此该分 P 无预览图（原版会在保存时用 ffmpeg 生成 100 帧横条，新 SDK 暂未生成）。
- 评论：`comments.total` 可能大于本地实际保存的 hot/root/sub 数量（如 8109 vs 6410），默认模式分页基于本地 root 的 100 楼分桶、盖楼模式基于本地链分页，页数会少于线上服务端分页；“共 N 条回复”的 N 是本地已保存回复数而非线上总回复数；schema 中子回复 `floor` 是楼内序号（常为 1），因此盖楼模式只在无父引用根楼上显示楼层号。头像只用本地路径，真实库常见 `avatar: null` + 远程 `avatar_url` 时会显示默认头像。评论/文章/动态里的 UBB 表情由前端按打包的线上表情包（23 包 871 个 + 旧别名 468 条）替换为本地图片；未知或线上已下架的旧表情（如 `acdog,*`）显示为 `[表情]`（不会输出坏图或原始令牌）。线上新增表情后可重跑 `node scripts/sync-emotions.mjs` 更新。
- 会员：ACER 勋章等级、守护徽章数、关注/粉丝 uid 名单不在 schema 1 中，会员页不伪造这些值；`contributions` 不含未保存投稿的观看/弹幕/日期/摘要，只有本地已保存的投稿才能显示真实元数据。
- 二维码：旧原版 `data/share_qrcode.png`、`data/mobile_qrcode.png` 未随 schema 1 保存；现按 `detail.url` 生成统一二维码（分享码/移动码不再区分二维码内容），这是数据缺失下的可用替代。若部署方 CSP 未加 `img-src data:`，二维码不会显示（需使用含本仓库 server 改动的 SDK）。
- 原版静态 HTML 里的内联 `onclick`/`onerror` 在 CSP `script-src 'self'` 下会被拦，现已全部改为 Vue 事件绑定；外部分享图标（贴吧/微博/Qzone）直接链接到各平台公开分享页（新窗口打开，不加载第三方分享 SDK），复制按钮与本地二维码可离线工作。
- `public/assets/js/acsaver.js`、`config.js`、`lazyload.js` 仅作为原版静态资产留档，当前应用不会加载或执行它们；原版旧格式 `.js` 数据文件（`data.js`、`LOADED.*`、`cover._`、旧 `.comment.<n>.js`）不支持运行时读取。
- 历史 `*.html` 与简洁路径都需要服务端 SPA fallback（SDK 的 `python -m acfunsdk.saver serve` 或本仓库 `scripts/fixture-server.mjs`）；静态资源仍走 `/assets/`，不再使用旧的 `/acassets/` 前缀。
