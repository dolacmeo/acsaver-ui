# acsaver-ui 线上原型三方差异对照报告

> 日期：2026-12-30  
> 对照三方：**O = 线上 AcFun 当前页面**、**S = 原版 acsaver 0.1.5 离线模板与渲染逻辑**（`main @ d917311` + `assets @ 951b6e4` + PyPI 0.1.5 包源码）、**U = 本仓库 `acsaver-ui`（schema 1 前端）**。  
> 原始证据归档：`C:\.AgentWorkspace\data\snapshots\20261230\acfun-online-proto\`（线上 DOM/CSS/JSON/截图及本轮 U 验证截图）。

## 1. 结论摘要

1. **S 本身不是 O 的逐字快照**，而是历史抓取后做了大量离线改写的模板。上一轮 U 以 S 为基准 1:1 复刻，继承了 S 相对 O 的偏移。S 相对 O 的主要偏移包括：
   - 把线上多版本 header 替换为统一的离线导航（含蓝色反色 `AcSDK`/`AcSaver` 外链、“看线上”），把线上多列大 footer 缩成单行版权条；
   - 用 **DPlayer** 替代线上自研 `#ACPlayer`，去掉登录/投稿/广告/活动位；
   - 把线上“大家都在看 / 最新投稿”换成基于本地资料库的“最新保存”；
   - 在视频/文章统计区自行加了线上没有的 **`.cache` 缓存时间**、给标题加了 `#srcUrl` 链接、保留 `.originalLink`；
   - 评论沿用更早期/裁剪后的组件 DOM：没有评论总数、没有默认/盖楼模式切换、没有登录提示框、分页固定 cMax=3 且按 100 楼分桶、时间用 `toLocaleString` 完整日期时间、子评论全部展开。
2. **旧版没有 `member.html` 和 `live.html` 模板**。上一轮我们自行拼装的会员页（article 双栏 + 文字投稿列表）与线上会员空间原型差异最大，本轮已按线上 `#ac-space` 原型重做。
3. **线下蓝色（原色的反色）是刻意设计**：用户明确说明蓝色用于区分线下与线上。离线导航的蓝色链接/标识、`AcSDK`/`AcSaver` 蓝色文字等**全部保留，不当作差异 bug 修改**。
4. 本轮在保留线下识别、本地数据安全与离线可用的前提下，把**会员空间、评论区双模式与折叠、详情页统计/分享/简介折叠、动态互动栏顺序、首页卡片 extra** 等向线上原型靠拢。

## 2. 原型映射与线上可达性

| U 页面 | U 路由（同时支持 `.html`） | 对应线上原型 O | 原版离线模板 S | 原型可达性说明 |
| --- | --- | --- | --- | --- |
| 首页 | `/`、`/index.html` | `https://www.acfun.cn/rank/list/`（排行榜） | `templates/index.html` | 200 可匿名访问；线上是全网排行榜 + 筛选面板，离线语义是“近期保存” |
| 番剧列表 | `/anime`、`/anime.html` | `https://www.acfun.cn/bangumilist` | `templates/anime.html` | 200 可匿名访问 |
| 动态流 | `/feed`、`/feed.html` | `https://www.acfun.cn/member/feeds` | `templates/feed.html` | **未登录 302 跳转到首页 `/?returnUrl=...`**，抓到的首页不是 feed 流；无法匿名直接对照 |
| 视频详情 | `/video/:id` 等 | `https://www.acfun.cn/v/ac4741185`（单 P）<br>`https://www.acfun.cn/v/ac49102122`（3P） | `SAVER.html`（video） | 200 可匿名访问，DPlayer 播放、评论、分 P、右栏均已取样 |
| 番剧详情 | `/bangumi/:id` 等 | `https://www.acfun.cn/bangumi/aa6147910` | `SAVER.html`（bangumi） | 200 可匿名访问（来自 bangumilist 真实番剧） |
| 文章详情 | `/article/:id` 等 | `https://www.acfun.cn/a/ac37416587` | `article.html` | 200 可匿名访问（与本地真实保存同一篇） |
| 动态详情 | `/moment/:id` 等 | `https://www.acfun.cn/moment/am3325108` | `moment.html` | 200 可匿名访问（通过线上会员空间“动态”标签举报链接发现 `moment/am<id>` 详情地址） |
| 会员空间 | `/member/:id` 等 | `https://www.acfun.cn/u/39088` | **无模板** | 200 可匿名访问；投稿/动态/关注/粉丝 4 个 tab 均已线上点击取样 |
| 直播回放 | `/live/:id` 等 | 线上实时直播页 `live.acfun.cn/live/...`（不是回放详情） | **无模板**（0.1.5 只有保存逻辑无页面） | 没有对应的“直播回放详情”线上静态原型；U 沿用 video 详情布局 + 场次列表属于适配拼装 |
| 404 | 兜底路由 / 数据读取失败 | 线上错误页 | `errorLoader` / `error.css` | 保持 acsaver 离线错误页（AC 娘插画 + “去 AcFunSDK”） |

> 线上取证方式：ego 浏览器直接访问线上页面（系统代理对部分 HTTPS 域名 TLS 失败，直连 `www.acfun.cn` / `ali-imgs.acfun.cn` 正常），读取渲染后 DOM、计算样式、网络资源与截图；外链 CSS 与背景/图标用直连 `curl.exe --noproxy '*'` / `httpx(trust_env=False)` 下载。

## 3. 各页面 O ↔ S ↔ U 关键差异与本轮处理

### 3.1 壳层（Header / Footer / Toolbar）

| 项目 | O（线上） | S（原版离线） | 本轮后 U | 处理结论 |
| --- | --- | --- | --- | --- |
| Header 结构 | **各页不统一**：视频/文章/番剧用 `<div id="header">` + `newHeader`；会员空间用 `.header-top-con`（周边商城、面捕助手）；动态详情用 `<header id="header">`（nav-guide 完整频道树）；排行榜又用另一种 `<header>`。右侧均有 登录/注册、投稿、消息/收藏/历史等图标 | 统一离线 header；`SAVER.html.header` 右侧为 GitHub `AcSDK`/`AcSaver` 与红色“看线上”，主页面 header 入口不同 | 沿用 acsaver 离线 header，保留右侧蓝色 `AcSDK`/`AcSaver` 与“看线上” | **保留线下专属**：蓝色是刻意的线下识别色；不做线上登录/投稿假入口 |
| Header 搜索框 | placeholder `AC娘本体`，接线上搜索建议 API | 本地样式壳层 | 保留现有离线搜索框 | 搜索跳转仍按现有逻辑；不请求线上联想 API |
| Footer | 多列完整 footer（合作/官方/下载/友情链接/反馈/备案/许可证/AcFun 吉祥物/`Copyright © 2007-2022 AcFun`） | 精简单行 logo-gray + 动态年份版权 | 沿用精简 footer | **保留线下精简**：完整 footer 大量相对链接 `/about/...` 在离线会 404 |
| Toolbar | 右侧悬浮竖排（实验室/评论数/回顶） | 右侧竖排 + 主/详情两套（详情页含上一页/下一页） | 沿用 S 的 toolbar | 保留离线评论翻页联动 |

### 3.2 首页 `index.html` ↔ 线上排行榜 `/rank/list/`

| 项目 | O | S | 本轮前 U | 本轮后 U / 说明 |
| --- | --- | --- | --- | --- |
| 大标题 Banner | `AcFun` + `Rank` + `排行榜`，副标 `榜单 Rank` | `AcFun Cache` + `近期保存` + `内容 Shows` | 同 S | **保留 `AcFun Cache` / `近期保存` / `内容 Shows`**：本地列表是保存库，不是全网排名 |
| 顶部筛选器 | 有频道/子频道/时间 `.filter` 面板 | 模板中注释掉 | 无 | **不加假筛选器**：schema 1 没有排行榜频道筛选语义与线上数据 |
| 内容卡 `.extra` | **3 项**：播放数、评论数、`发布于<时间> / <频道名>频道` | 5 项（日期、播放、评论、收藏/弹幕、频道） | 5 项 | **改为 3 项**，对齐线上卡片信息密度；文章显示对应阅读/图标 |
| 卡片/UP 卡 | `.rlist__cards > .video-card + .up-card`，链接 `/v/ac...` `target="_Blank"` | 同骨架、链接改本地 | 本地 `.html` 链接 | 保留本地跳转（离线核心功能） |
| 列表内容 | 全网排行榜 API 数据（30 条） | 本地保存内容 | 本地 video+article 按 `saved_at` 倒序 | 不变（离线定位） |

### 3.3 番剧列表 `/anime` ↔ 线上 `/bangumilist`

| 项目 | O | S / 本轮前 U | 本轮后 U / 说明 |
| --- | --- | --- | --- |
| 顶部筛选面板 | 类型（全部/番剧/电视剧/真人短剧/漫剧/AI剧）、状态、排序、风格、年份完整筛选面板 | 模板没有筛选面板 | **仍不加**：schema 1 番剧分片不含类型/年份/风格/状态筛选字段，伪造面板会误导 |
| 卡片 DOM | `<li class="ac-mod-li" data-index data-aid data-show><a class="ac-mod-link" target="_blank">` | `<li>` 无这些属性，相对链接 | 卡片视觉（148×197 封面、追番角标、标题、`全N话`/latestItem）一致；本地链接保持可用 |
| 封面图比例 | 竖版海报（296×394 裁切源） | 使用保存的 `cover`（可能横图裁成竖框） | schema 1 不区分横竖封面（同已知限制） |

### 3.4 视频详情 `/video/:id`

| 项目 | O | S / 本轮前 U | 本轮后 U |
| --- | --- | --- | --- |
| 播放器 | 线上 `#ACPlayer`：在线弹幕发送条（`发送弹幕请先[登录]哟。`）、顶部滚动弹幕、清晰度/倍速、广告 | 替换为 **DPlayer** + “已使用DPlayer播放器”提示，只读 | **三引擎**（默认复刻 ACPlayer + DPlayer 1.27.1 + 原生）：复刻引擎复用 `player.css`，含工具栏/面板/进度预览/只读清晰度/观影/网页全屏/全屏/画中画/只读弹幕条与设置面板；支持普通弹幕与高级弹幕（CSS keyframes）；DPlayer/原生保留为可切换引擎 |
| `#movie-player` 占位节点 | `#main` 内有 `<div id="movie-player"></div>` | video 模板无（bangumi 有） | 未加（对视觉无影响，LegacyPlayer 自带挂载容器） |
| 标题 `h1.title` | `<span>标题</span>`（或条件 `.reco-tag`），**无 `#srcUrl` 锚点** | `<a id="srcUrl">` 包裹 | **纯 `<span>` 文本，去掉 `#srcUrl`** |
| 左侧统计 `.left-area` | 播放、弹幕、评论 3 项（弹幕 `2,308` 带逗号或原串），**无 `.cache`** | 多第 4 项 `.cache` 缓存时间；弹幕取 raw `danmakuCountShow`（`2308`） | **移除 `.cache`**；计数优先 raw Show 字段、缺失回退 meta/本地弹幕条数（逗号格式依赖 raw 保存值） |
| 右侧操作 `.right-area` | like、collection、banana、share（文字 **`分享`**）、mobile（**`手机看`**）、more-action（`⋮` 悬停举报） | like、collection、banana、share（显示分享**次数**）、mobile（无“手机看”文字）、无 more-action | **share 显示 `分享`**（次数放 `title`）、**补 `手机看`**、**补 `.more-action` 举报悬浮菜单**（链接打开线上原页） |
| 分享弹层 | 3 个社交图标（贴吧/微博/Qzone）+ 文案 `分享视频到博客或论坛` + `复制视频地址`，二维码走远程 API | `.share-type` 空，文案 `获取原视频地址` / `复制` | **补 3 个真实社交分享外链图标**（新窗口打开对应平台分享页）、文案改线上 `分享视频到博客或论坛` / `复制视频地址`，二维码仍本地生成 |
| UP 区 | `.up-interactive` 含 `关注 X` + **`鼓励`** 按钮（及 `.fly-peach` 动画节点）；发布时间 `发布于 2018-11-25` 只到日 | 只有 `关注`，无鼓励；发布时间为完整秒级时间 | **补 `鼓励` 按钮**（跳线上原视频页）+ 关注点击去线上空间；**发布时间只到 `YYYY-MM-DD`** |
| 简介折叠 | `.content-description.gheight` + `.description-container` + `.desc-operate.open`（`展开`/箭头），展开后 class 切换 | 完整平铺描述，多 `.originalLink` 块，无折叠 | **实现真实折叠/展开**：描述过长、含换行或标签超过 4 个时默认 `gheight` + `fold`（`max-height:44px`）收起，点 `展开` 切换 `close` 与文案 `收起`；**移除 `.originalLink`** |
| 右栏分 P 列表 | **单 P 视频页面没有 `#pagelet_partlist` 节点**；多 P 有 `共3P, 当前正在播放1P` + `.single-p` | 总渲染节点，单 P 用 `display:none` 隐藏 | 视觉一致（单 P 隐藏），多 P 点击切换已验证；DOM 节点保留以兼容旧 CSS |
| 右栏推荐 | `#pagelet_newrecommend` 标题 **`大家都在看`**，20 条 `<figure class="fl block-box block-video no-animate">`（全站热门） | “最新保存”，`<div class="block-box">` + `<figure class="block-title">` | **标签改为线上 `figure.block-box` / `figcaption.block-title`**（横向缩略图+标题+UP 行由类选择器驱动）；内容仍为本地“最新保存”（见 §4 保留差异） |
| 广告位 | `#pagelet_bottomrecommend`、`#pagelet_rightrecommend`、横幅广告 | 省略 | 保持省略（离线无广告） |

### 3.5 番剧详情 `/bangumi/:id`

| 项目 | O | 本轮前 U | 本轮后 U |
| --- | --- | --- | --- |
| 标题 | `h1.title#bangumiTitle` 纯文本 `剧名 ：第1集 01` | `<a id="srcUrl">` | 纯文本（保留 `.episode` span 随切集更新） |
| 弹幕数 | 真实弹幕数（如 `5`） | **硬编码 `0`**（旧模板 bug） | **改为真实值**：raw/meta 计数优先，否则已加载本地弹幕条数（fixture 实测显示 `6`） |
| 右侧操作 | like、banana、share(`分享`)、**mobile(`手机看`)**、**more-action(`⋮`)**、**`.collection`（粉色 `追番` 按钮）** | like、banana、share、灰白 `.collection.active`（`已追番`），缺 mobile/more-action | **补齐 mobile 手机看二维码弹层、more-action 举报、collection 线上 `icon-button_fast_zhuifan` + `追番`**（去 `.active`，实测背景 `rgb(253,76,93)` 粉红按钮）；分享图标接真实外链 |
| 右栏基本资料 | `.part-title` 剧名、`.update-status` `全42话`、`.follow-bangumi.icon-ks.icon-button_fast_zhuifan` 文案 `追番` | `.follow-bangumi.followed` 文案 `已追番` | 改为线上类名与 `追番` 文案（点击打开线上番剧页） |
| 剧集列表 | `ul.scroll-div.over-parts`（>20 话 `double-column`），li `data-href="/bangumi/aa..."`、`data-id`、`data-vid`、`data-title` | 结构基本相同，`data-href` 存本地 legacyHref | 保持本地点击切集（不跳转页面，使用 `dp.switchVideo`） |
| 简介折叠 | `.content-description.gheight` + `.desc-operate` | 无折叠 | 加入与视频一致的折叠/展开（按简介长度/标签数判断） |

### 3.6 文章详情 `/article/:id`

| 项目 | O | 本轮前 U | 本轮后 U |
| --- | --- | --- | --- |
| `.census-left` | `阅读量: 8541`、`评论: 61`（**无 `.cache`**） | 多 `.cache` | **移除 `.cache`** |
| `.caption` | 纯文本标题 | `<a id="srcUrl">` | **纯文本** |
| 分享数 | `.sharecount` 显示 **`分享`** | 显示 `formatShareCount` 数字 | **两处（标题下和正文下）都显示 `分享`** |
| `.sharehead` 弹层 | 3 个社交图标、文案 `分享本文章给朋友吧`，二维码远程生成 | `.share-type` 空，文案 `获取原文章地址` / `复制` | **补 3 个真实分享外链图标**，文案改线上风格 `分享文章到博客或论坛` / `复制文章地址` |
| `#article-up` 作者行 | `.up-cover` 是 `div` 背景图；`.up-time` 日期 `2022-9-13`（月日不补零）；右侧 `.action-up` 有 **`回复` / `举报`** | `<img>` 标签；`.up-time` 含秒 `2022-09-13 22:18:19`；`.action-up` 被模板注释掉 | **改 `div` 背景图、非补零日期、`回复`（私信链接）/`举报`（线上原页）链接全部补齐**（离线 `article.css` 原本就有 `.action-up` 样式） |
| `#up-info` 侧栏名片 | `.upcover` 为 `div` 背景图；普通深色名字 | `<img class="upcover">` | **改为 `div.upcover` 背景图**，尺寸/圆角与线上 CSS 一致 |
| 正文 HTML | 完整富文本（`<font>`/内联 style 等），远程图片 | SDK 消毒后的 `content.html`（去远程图与危险属性），`SafeHtml` + 本地 UBB 表情替换 | 保持安全消毒（安全与离线原则优先，见 §5）；图片 Viewer 可用 |
| 右栏“最新投稿” | UP 的线上最新投稿（API 拉取），标题 `最新投稿` | 本地同类型“最新保存”（排除当前） | 保留本地“最新保存”（避免离线访问全站接口） |

### 3.7 动态详情 `/moment/:id`

| 项目 | O（`moment/am3325108`） | 本轮前 U | 本轮后 U |
| --- | --- | --- | --- |
| 主卡片骨架 | `main > .ac-moment > .ac-moment-wrap > .ac-moment-feed`（子项 `member-feed-user` / `feed-content` / `span#comment-anchor` / `member-feed-interactive` / `feed-more`） | 有 `.layout` 包裹 + 同类卡片骨架；缺独立 `span#comment-anchor` | 保留离线 `.layout` 与 `moment.css`（卡片视觉与线上基本一致）；补评论按钮平滑滚动到评论区 |
| 互动栏顺序与文案 | **1. `feed-interactive-repost`（`分享`）→ 2. `feed-interactive-comment.active`（评论数）→ 3. `feed-interactive-banana` → 4. `feed-interactive-like`** | 顺序为 评论 → 投蕉 → 点赞 → 分享（显示 `shareCount` 数字） | **改为线上顺序，分享文字改为 `分享`**（截图实测 `分享 0 / 评论 0 / 投蕉 5 / 点赞 56` 红下划线在评论下）；保留分享悬浮二维码弹层 |
| 作者时间 | 只显示日期 `2023-03-16` | `raw.createTime`（可能含时分秒） | 截取 `YYYY-MM-DD` 日期 |
| 页面 title | 线上通用默认标题 `AcFun弹幕视频网 - 认真你就输啦...` | `@user动态 - AcSaver` | 保留 `@user动态 - AcSaver`（离线多标签页可辨识） |

### 3.8 会员空间 `/member/:id`（本轮重做最大项）

线上 O 结构（已在浏览器点击 4 个主 tab 与视频/文章子 tab 取样）：`#pagelet_header`（会员版 header）+ **`div#ac-space`**（自身 `background-image` 为空间背景）`> .wp > #ac-space-info + .tab + 4×.tab-content`。

| 模块 | O（线上） | 本轮前 U（自拼 article 版） | 本轮后 U |
| --- | --- | --- | --- |
| 背景 | `#ac-space` 默认背景图 `space/static/img/bg.b05c...jpg`（原神风格插画全宽铺开，下方渐变） | 无背景，灰底 | **下载同一默认背景到 `/assets/img/space/` 并设在 `#ac-space` 上**（本地化，CSP self 合规） |
| 资料卡 `#ac-space-info` | `data-uid`；`.container-cover`（136 圆形容器 + 120 圆头像 div 背景）悬于卡上沿；`.name`；私信/举报/分享（下拉社交图标）；ACER 勋章、守护徽章；签名默认文案 `这个人很懒，神马都没有写…`；右侧 `+ 关注 N` 红按钮 + `鼓励` 按钮 | `<section class="art-title">` 大标题 + `#up-info` 小名片（横排三计数） | **完整重做 `#ac-space-info` DOM**（本地头像背景 div、`.name`、私信/举报/分享真实外链与悬停下拉、默认签名文案、`+ 关注`/`鼓励` 链接到线上空间）；不伪造 ACER 勋章与守护徽章数（见 §5） |
| 主 Tab | `.tab > ul.tab-list` 4 项：`投稿<span>N</span>`、`动态`、`关注<span>N</span>`、`粉丝<span>N</span>`，点击切换 `.tab-content[tab-index]` | `.parts-container` 4 项（全部/视频/文章/合辑） | **4 个线上主 tab**（投稿/动态/关注/粉丝），激活项红字 + 3px 红下划线，计数来自 `member.profile` |
| 投稿子 Tab | `.ac-space-contribute-list` 内 `ul.tags`：视频/文章/合辑（带 `data-index`、`data-count`）+ 最右 `最新` 下拉（`最新` / `最热`） | 无子 tab（混排成文字列表） | **完整子 tab + 最新/最热真实本地排序**（按已保存条目的 `publish_time` 或 `view_count` 排序，未知值排后；悬停/点击展开下拉） |
| 视频卡 | `#ac-space-video-list` 4 列宫格 `<a class="ac-space-video weblog-item" target="_blank"><figure class="video"><img width="208" height="130">...<p class="title line">...<p class="play-info">观看X • 弹幕Y<p class="date">YYYY/MM/DD` | 纯文字 `.contribution` 行（无封面） | **按线上 DOM 输出 208×130 封面卡**：本地已保存条目从 `detail.meta` 补齐真实观看/弹幕/日期并链接本地页面；未保存条目如实显示 `本地未保存此条详情 / 线上快照` 并链接线上 |
| 文章卡 | `#ac-space-article-list` 内 `<article class="ac-space-article weblog-item"><a class="title line">...<p class="info">发布于 YYYY/MM/DD / N条评论 / N人围观<p class="desc">`（两列纯文字卡，无封面图） | 纯文字行（显示类型和“本地已保存”字样） | **按线上纯文字卡 DOM 输出**：本地已保存文章显示真实 `发布于 2022/09/13 / 61条评论 / 8528人围观` 与正文摘要、链接本地；未保存的显示 `仅线上快照` 并链线上 |
| 合辑卡 | `.tag-content[data-index=album]`，空时 `.nothing > .img + span`（`TA还没有创建合辑`） | 合辑直接走外链混在列表 | 空时输出线上 `.nothing` 结构（本地 no-thing 插画）；有合辑快照时以文字卡呈现（线上合辑卡 DOM 因测试号合辑数为 0 未取样，标注为近似） |
| 动态 tab | `#ac-space-dynamic` 新版 `.ac-dynamic-card`（头像/名字/日期、举报 `details`、正文、资源卡、`分享/评论/投蕉/点赞` 按钮），数据来自 `/u/<uid>/dynamics?pcursor=` | 无动态 tab | 本地 moment 分片中属于该 UP 的已保存动态渲染为 `.ac-dynamic-card`（正文经 SafeHtml 消毒，点击跳本地动态详情）；无本地动态显示状态文案 |
| 关注/粉丝 tab | API 拉取用户列表 | 无这两个 tab | schema 1 无名单数据，输出线上 `.nothing` 空态样式并注明“未保存关注列表（共 N 人）/未保存粉丝名单（共 N 人）”，不编造名单 |
| CSS 方案 | 大量异步 chunk CSS + 内联计算样式 | 借用 `article.css` + `compat.css` 补丁 | 新增 `public/assets/css/space.css`（**作用域全部限定在 `#ac-space`**，静态/hover/active 规则 + 线上关键节点计算样式，容器高度在离线改为自适应防裁剪）；所有引用图标/背景（21 张，含分享图标雪碧 SVG）已下载到 `/assets/img/space/`；路由 `member` 的 `meta.css` 改为 `space`；`compat.css` 中旧会员筛选覆盖已删除 |

### 3.9 评论区（视频/番剧/文章/动态共用）

线上 O 评论组件在页面异步加载 `.ac-pc-comment-<时间戳>`，离线 CSS `comment.css`（原版 assets 自带）**本来就包含新版评论组件样式**（`.area-editor-login`、`.area-switch`、`.mode-container`、`.pager__*`、`.main-comment-item` 盖楼布局、`.quoted-comment-item`、`.area-sec-more` 等），只是 S 的旧 Jinja 模板没有输出这些节点。

| 项目 | O（线上） | S / 本轮前 U | 本轮后 U |
| --- | --- | --- | --- |
| 标题行 | `评论 <span class="area-comm-number">8109</span>`；右侧刷新按钮 + **默认/盖楼两个 `.area-switch` 切换按钮** + `.mode-container` 下拉（默认模式 / 盖楼模式） | `.area-comm-number` **为空**，右侧只有刷新图标（无点击行为） | **显示 `comments.total`（如 8109）**（无评论文件时回退 meta 评论数）；**两个模式按钮与下拉真实可点**：切图标显隐、菜单 `.active`、列表模式；刷新按钮回到第 1 页并重置折叠状态 |
| 登录提示框 | `.ac-comment-top-editor > .area-editor.area-editor-login`：`登录 后,才可以发表评论哟~` | 空 `.ac-comment-top-editor` | **补齐登录提示框**；`登录` 新窗口打开 `https://www.acfun.cn/login/`（已实测 200），本地不发评论 |
| 列表容器 | `.ac-comment-list` 内直接放 `.ac-comment-hot-list` 和 **`.ac-comment-root-list`（class，不是 id）**；盖楼模式改为 **`.fc-comment-list`** | 只有 `id="comment-hot-list"` / `id="comment-root-list"` | 类名与线上对齐（同时保留 id 兼容旧选择器）；盖楼模式渲染 `.fc-comment-list` |
| 默认/盖楼切换 | 默认模式平铺根楼；盖楼模式每条链用 `.main-comment-item`（头像 `.mci-avatar` + `.content` + 引用链 `#quote-area` 内 `.quoted-comment-item.first-level-floor`），条目工具栏是 **`引用 / 私信 / 举报`**（无私信时链接线上私信页） | 无模式切换 | **本地真实实现两种模式**：默认模式保留热评+普通楼；盖楼模式由 `buildFloorChains` 为无回复根楼生成独立链、为每个子回复生成 `[根楼引用, 子回复主体]` 链（schema `sub` 键即根 id、`parent_id` 均指向根 id），按主体评论**发布时间倒序**混排，避免子回复相对楼层序号干扰排序 |
| 分页窗口 | 首页显示 `上一页 1 2 3 4 ... N 下一页 跳至[ ]页`（cMax≈4）；线上总页数由服务端 API 决定（如默认 132 页、盖楼 163 页） | cMax=3（`1 2 3 ... N`），且只有 1 页时整个分页条不渲染；默认模式按 100 楼分桶（真实视频 69 页） | **窗口算法改 `cMax=4`**（首页 `1 2 3 4 ... 69`）；有评论即显示分页条（单页也显示 `上一页 1 下一页` 如线上组件形态）；跳页校验保留。**页数基数差异保留并写入文档**（见 §5）：默认仍按本地 100 楼分桶（不丢楼层覆盖），盖楼按本地链 46 条/页 |
| 评论时间 | 当年 `MM-DD HH:mm`（实测 `09-18 22:06`），往年 `YYYY-MM-DD`（实测 `2018-11-25`） | `pos2time` 用 `toLocaleString('zh-CN')` 输出 `2018/11/25 21:27:07` | **`pos2time` 改为线上格式**（当年 `MM-DD HH:mm`、往年 `YYYY-MM-DD`，已加单测） |
| 评论条目 DOM | `.area-comment-top.clearfix.comment-item-<uuid>.main-comment-item-<id>`（子项多 `.sec`），带 `data-commentid` / `data-uuid` / `id`；内部依次 `.area-comment-first`、`.editor-holder.editor-holder-main`（子项 `-sec`）、`#comment-sec-*`、**`<hr>` 在 `.area-comment-top` 内部**（子项无 `<hr>`） | 子项无 `.sec`、无 `.editor-holder`、`<hr>` 在 `.area-comment-top` 外面的 wrapper 里、`data-uuid` 无 | **全部按线上结构调整**（`data-uuid` 用本地稳定 id 填充）；`.area-comment-like`/`reply`/`more` 动态类补齐；设备来源 `.deviceModel` 链接（非“网页端”时）或 `网页端` 文本与线上一致；悬浮 `⋮` 展开 `.area-comm-more` 举报 |
| 子回复折叠 | 默认模式 `.area-comment-sec.area-sec-close` 预览少量回复 + `.area-sec-more`（`共 N 条回复, 点击查看`） | 所有本地子回复一次性全部展开，无“点击查看” | **默认预览前 2 条，超过 2 条显示 `共 N 条回复, 点击查看`，点击本地展开全部并变 `收起`，再点可收起**（真实数据实测 2→3 条切换正常）。注意 `N` 为本地已保存回复数，不等于线上总回复数（见 §5） |

## 4. 刻意保留的线下差异（不建议改成线上）

以下差异是**离线下载/资料库产品定位**或**用户明确指定的线下识别规范**决定的，不应为了追求线上像素一致而破坏：

1. **线下蓝色（原色反色）识别**：离线导航链接（`AcSDK`、`AcSaver`）等使用蓝色标识线下属性，与线上红色/灰色区分。这是用户明确要求，保留。
2. **统一离线 header 与精简 footer**：线上各页 header 本身就不统一且包含登录/投稿/商城/面捕；离线保留带“看线上”入口的统一 header、离线频道导航和精简版权 footer。
3. **三引擎播放器（默认复刻线上 `#ACPlayer`）**：线上播放器依赖在线流鉴权、弹幕发送/在线人数 API 与广告；本地复刻引擎使用原生 `<video>` + 线上同构 DOM/类名复用 `player.css`，支持本地普通/高级弹幕、分 P 切换、进度条缩略图、观影/网页全屏/全屏/画中画；同时保留 DPlayer 1.27.1 与浏览器原生作为可切换引擎（`?player=`/localStorage 偏好）。线上弹幕发送条、登录/在线人数/JoySound/鬼畜变声/视频滤镜不做假控件（只读提示/置灰）。
4. **右栏与推荐内容使用本地“最新保存”**：线上“大家都在看 / 最新投稿”是全站或 UP 的实时 API 数据；离线只从本地分片取同类型已保存条目（排除当前、最多 9 条），断网可用。
5. **首页“近期保存”而非排行榜、无线上筛选器**：本地内容按保存时间组织，不冒充全网排行榜；番剧列表与首页不加入数据不支持的筛选面板。
6. **二维码本地生成**：线上用 `ksurl.cn` 远程二维码服务；离线用本地 `qrcode-generator` 按页面 URL 生成 data URL。社交图标 `.share-type` 保留并指向真实外部分享页。
7. **安全消毒 HTML 与 CSP**：线上文章含未消毒内联样式/远程图；U 只渲染 SDK 消毒后的 `content.html`（经 `SafeHtml` 统一出口），CSP 默认只允许本地图片（`'self' data:`）；顶部“关联在线资源”开启时允许 AcFun 头像 CDN 域名用于临时在线加载缺失头像。
8. **离线链接本地化**：本地已保存内容优先链接本地路由（`*.html` 与简洁路径均可），未保存内容才外链线上新窗口。

## 5. schema 1 数据契约限制导致的剩余差异（无法纯前端消除）

| 限制 | 具体表现 | 当前 U 的处理 |
| --- | --- | --- |
| 评论只保存了子集，无服务端分页接口 | 线上 `comments.total`（如 8109）与本地 root 数（6290）不一致；线上分页器页码由服务端 API 页大小决定（默认 132 页、盖楼 163 页），本地无法复现“线上第 N 页” | 标题总数显示 `comments.total`；页码按本地已保存 root 分页（默认 100 楼分桶 / 盖楼本地链分页），页数小于线上属预期 |
| `comments.sub` 只存部分回复 | 线上显示“共 1243 条回复”，本地可能只保存了其中几条 | 本地只渲染已保存回复，`共 N 条回复` 中的 N 是**本地已保存回复数**，不是线上总回复数（不拿线上未存回复编造空壳） |
| 子回复 `floor` 是相对序号 | schema 中子项 `floor` 常为 1，不是线上全局楼层号 | 默认模式子项不显示楼层号；盖楼模式子链主体不显示 `#floor`（避免满屏 `#1`），仅无父引用根楼链显示楼层 |
| 评论者头像（已解决） | 真实库评论 `user.avatar` 曾为 null，原 `avatar_url` 为远程地址 | 第四轮已解决：保存视频/文章/番剧/动态时自动保存作者头像，评论头像默认不存、可用 `include_comment_avatars=True`/`--comment-avatars` 开启；头像按 uid 共用 `member/<uid>/avatar.*`；无头像用默认头像；顶部“关联在线资源”开启时才临时在线加载缺失头像（见 §10） |
| 旧表情包图片线上已下架 | 355 条旧 `lost` 别名中仅 7 条还能从旧 CDN 恢复（brd/08、brd/25、td/02、td/07、td/13、td/26、td/29），其余 258 个（如全部 `acdog,*`、多数 dog/blizzard/ais/tsj）在 AcFun 旧 CDN 上同样 404 | 已打包当前线上 23 个表情包 871 个表情 + 可恢复旧别名（共 926 个 acfun id / 468 个旧别名）；不可恢复的旧表情降级显示 `[表情]`，不输出坏图或原始令牌（见 §9） |
| 会员 `contributions` 只有 `id/title/cover/url` | 没有每条投稿的发布时间、观看、弹幕、评论、摘要字段 | 本地已保存条目通过读本地 `detail.meta`/`content.text` 补齐真实数据；未保存条目显示 `—`/`本地未保存` 文案，**不编造数字** |
| 会员勋章/守护/关注粉丝名单不在 schema | 无 ACER 等级勋章、守护徽章数、关注与粉丝的 uid 列表 | 不伪造勋章与守护数；关注/粉丝 tab 显示计数与未保存空态 |
| 文章多 Part 合并且禁远程 HTML | schema 1 只有合并后的 `content.html` | 单 `#content-part1` 展示，不渲染含远程图的 `raw.parts[].content` |
| 横竖封面只有一张 `cover` | 番剧列表/详情竖封面槽位与番剧横封面同源 | 容器比例沿用 CSS，图片 `object-fit` 按原 CSS 显示 |
| 进度预览图仅在有 scenes 时可用 | schema 1 无旧 `thumbnails.png` | 有 `parts[].scenes` 时合成 100 格横条，无 scenes 分 P 无悬停预览 |

## 6. 未能完成线上直接比对的部分（如实声明）

1. **动态流 `feed.html` ↔ 线上 `/member/feeds`**：未登录访问被 302 到首页。线上登录后 feed 页是否仍是旧 `member-feed-*` 模板无法匿名验证；已知线上会员空间“动态”标签已换成新版 `.ac-dynamic-card` 结构（与旧 `moment.css` 的 `member-feed-*` 不是一套卡片）。因此 U 的 `/feed` 目前仍是 S 的旧卡片流，**可能落后于当前线上动态流 UI**，需要登录态取证后才能决定是否重构。
2. **直播回放 `/live/:id`**：线上没有“离线录制回放详情”这一页型（`live.acfun.cn` 是实时房间）。U 的直播页沿用 video 详情骨架 + 场次列表是合理拼装，不声称 1:1 对应某个线上页面。
3. **会员合辑卡片**：测试线上账号 `39088` 的合辑数为 0，只取到了 `.nothing` 空态 DOM，未取到有合辑时的卡片结构；U 对有合辑数据的处理用文字卡近似，有真实合辑样本后可再精调。

## 7. 本轮改动文件与验证

### 代码与资源改动
- `src/views/MemberView.vue`：重写为线上 `#ac-space` 会员空间（资料卡、4 主 tab、投稿子 tab + 最新/最热排序、视频宫格卡、文章纯文字卡、合辑空态、本地动态卡、关注/粉丝未保存空态）。
- `src/views/VideoView.vue`、`BangumiView.vue`、`ArticleView.vue`、`MomentView.vue`、`HomeView.vue`：按 §3 对齐统计项、标题、日期、分享、`手机看`、`more-action`、`鼓励`、简介折叠、番剧弹幕计数与追番按钮、动态互动栏顺序、首页 `.extra`。
- `src/components/LegacyComments.vue`、`LegacyCommentItem.vue`：评论总数、模式切换下拉、登录提示框、`cMax=4` 分页、楼中楼预览折叠、条目类与 `<hr>` 位置、时间格式。
- 新增 `src/components/LegacyFloorCard.vue`、`LegacyFloorItem.vue`：盖楼模式 `.fc-comment-list` 链渲染。
- `src/components/LegacyRecommend.vue`：`figure` / `figcaption` 标签对齐；`src/components/LegacyArticleShare.vue`：3 个真实分享外链图标与线上文案。
- `src/legacy/util.ts`：`pos2time` 线上时间格式、`slashDate`、`sharePlatformLinks`。
- `src/legacy/data.ts`：`buildMemberRows` 本地详情元数据补齐、`buildFloorChains` / `sliceFloorChains`。
- `src/router/index.ts`：member 路由 CSS 改 `space`；`src/styles/compat.css`：移除旧会员筛选覆盖。
- 新增 `public/assets/css/space.css`（约 126 KB，作用域限定 `#ac-space`）与 `public/assets/img/space/`（21 张本地图片）。
- `scripts/legacy-model-tests.ts`：新增当年/往年时间格式、`slashDate`、盖楼链排序与分页单测。

### 自动化与浏览器验证结果
- `npm run build`（`vue-tsc --noEmit && vite build`）通过；`npm test`（契约、SDK vendor 契约、legacy 模型/解析单测）全过。
- ego 浏览器在 fixture（4174）与真实保存库 `.preview-real`（4175，SDK `serve_directory`）双环境实测通过：
  - 会员：4 主 tab 切换与激活样式正确（仅激活项红字红下划线）、视频/文章/合辑子 tab 与排序菜单可用、4 张真实封面卡单行排列且图片加载成功、文章卡 5 张两列显示且已保存条目显示真实计数/日期与本地链接、动态/关注/粉丝空态正常。
  - 评论：默认模式 `评论 8109`、`上一页 1 2 3 4 ... 69 下一页`、登录框、当年/往年时间格式正确；切盖楼模式渲染 `.fc-comment-list`（46 条链、含根楼引用链与引用/私信/举报工具栏）并可切回；真实文章 3 条回复从预览 2 条展开为 3 条再收起。
  - 详情：视频/文章无 `.cache`、无 `#srcUrl`、分享显示 `分享`、`手机看`/`鼓励`/简介展开收起可用；番剧弹幕数显示真实值、`追番` 粉红按钮正常；动态互动栏顺序为分享→评论→投蕉→点赞。
- 验证用截图：仓库 `screenshots/`（git 忽略目录）及归档快照目录下的 `u-verification-screenshots/`。代表图：
  - 会员视频 tab 最终版：`u-verification-screenshots/real-online-member-clean2.png`（对应线上 `member-contribute-live.png`）
  - 会员文章 tab：`u-verification-screenshots/real-online-member-article-final.png`
  - 视频顶部（含简介折叠/鼓励/分享）：`u-verification-screenshots/real-online-video-top-final.png`
  - 默认评论与楼中楼：`u-verification-screenshots/real-online-video-comments.png`
  - 盖楼模式：`u-verification-screenshots/real-online-floor-final.png`
  - 文章顶部：`u-verification-screenshots/real-online-article-top-final.png`
  - 番剧/动态顶部：`u-verification-screenshots/online-align-bangumi-top.png`、`online-align-moment-top.png`


## 8. 第二轮核对（页面错误修复，2026-12-30 晚）

用户反馈页面仍有错误（如元素重叠），并强调要保留此前做的本地化功能与跳转。本轮在 1024/1280/1366/1440/1536/1920/2013 宽度下对全部页面做了裁剪感知（考虑 overflow 裁剪祖先与固定 header 浮层）的全页滚动扫描和交互态检查；**保留全部线下蓝色标识、离线导航、本地链接与“去线上/看线上”等跳转**，修复以下问题：

| 问题 | 原因 | 修复 |
| --- | --- | --- |
| 视频右栏“弹幕列表”退化成顶部一行文字，紧贴“分段列表”看起来像重叠 | `LegacyDanmakuPanel.vue` 把 `.danmaku-fold` 放在 `.danmaku-wrapper` 外，离线 CSS 的 `#danmaku .danmaku-wrapper .danmaku-fold`（left:-29px、27×88 竖排标签）不生效；原版 acsaver.js 模板中 fold 在 wrapper 内 | 移入 `.danmaku-wrapper` 内；折叠态恢复为右栏左侧竖排“弹幕列表”标签页，与线上一致，展开/收起正常 |
| 番剧列表封面上下留白（画面只占 148×197 框中间约 83px） | 封面框 148×197，fixture 封面为 16:9 SVG（默认 preserveAspectRatio=meet 等比留白） | `.ac-mod-cover { object-fit: cover }`，SVG/横图/竖图都铺满裁切；追番角标保持封面底部浮层 |
| 视频简介折叠时标签被切掉一半 | 离线 `video.css` 缺少线上 `#main .introduction .content-description.gheight .tag { display:none }`；折叠判断用字数猜测 | 补上折叠隐藏标签规则；改为测量实际渲染高度：视频按 `.content-description`（简介+标签）>44px 折叠，番剧按简介正文 >44px 折叠；展开后 `white-space: pre-wrap` 保留原文换行；展开/收起与线上一致 |
| 评论区标题“评论8109”缺空格 | Vue 模板压缩了 span 之间的空白 | 补空格，实测“评论 8109”“评论 6”“评论 3” |
| 会员页长用户名被截断（“AcFun 示例UP主”显示成“AcFun...”） | `space.css` 按线上实测宽度把 `.name` 内部 span 锁死为 96px | 覆盖为 `width:auto; max-width:260px`，完整显示 |
| 会员投稿卡视频弹幕显示“弹幕—” | fixture/部分详情 meta 没有 `danmaku_count` | 回退读取分片 item 的 `summary.danmaku`（实测显示“弹幕16”） |
| 首页卡片频道文字重复（“综合 / 动画频道”） | 之前把 channel.name + channel.parentName 拼接后又加“频道” | 视频卡片只用 `channel.name + 频道`（线上同款）；文章卡保留 realm/channel |
| 标题里的 ❀ 等符号在 Windows 显示为方框 | body 字体栈缺少符号回退字体 | 兼容样式追加 `Segoe UI Symbol / Apple Color Emoji / Segoe UI Emoji` 回退（保留 AcFun Symbol 原栈）；实测标题正常显示 |
| 更新 `space.css` 后浏览器仍使用旧样式 | SDK `server.py` 与 `fixture-server.mjs` 对所有 `/assets/*` 返回 `public, max-age=31536000, immutable`，而 `space.css` 等非哈希文件每次构建都会变化 | 仅 Vite 带内容哈希的根级 `index-<hash>.js/css` 保持 immutable；其余 `/assets/*`（含 `space.css` 与原版静态资源）改 `no-cache`，依赖已有 ETag 做 304 重校验；`test_saver_server.py` 新增对应断言 |

本轮验证：裁剪感知全页滚动扫描在 1366/2013 宽度下无真实元素重叠（之前 300+ 条为 `height:0; overflow:hidden` 的导航下拉子节点与固定 header 的误报）；1024/1280/1536/1920 同样通过。会员 tab/子 tab/排序/分享悬停、视频简介展开收起、评论默认/盖楼模式与楼中楼折叠、番剧/文章/动态/首页/feed/live 均回归通过。

**保留的本地化功能与跳转**（本轮未改动）：线下蓝色反色链接与标识（`AcSDK`/`AcSaver`、“去线上”/“看线上”）、本地 `.html` 路由与 `legacyHref` 跳转、已保存内容优先本地链接、原版离线导航与 footer、三引擎本地播放、本地“最新保存”推荐、动态流卡片 `feed-more` 跳线上原动态、直播场次本地切换。

## 9. 第三轮：离线表情完整化（2026-12-30）

**问题**：AcFun 当前表情体系已扩展为多表情包（如 AC娘迷你版、蛇年AC娘、摸摸狗AC娘、彩娘、哥布林、皮尔德、TD猫、摸摸狗精灵娘等），旧离线 `emotion_map.json` 只覆盖旧数据，`[emot=acfun,2741/]`、`[emot=acdog,08/]` 等令牌在离线评论里显示为原文。

**线上机制调研**（AcFun 评论表情 SDK `static/@ac/emotionsdk.f5639d1794d0bf53a694.js`）：
- 接口：`POST //www.acfun.cn/rest/pc-direct/emotion/getUserEmotion`，返回 `emotionPackageList`（2026-12-30 实测 23 个包、871 个表情；每个表情含全局数字 `id`、`name`、`bigImageInfo.thumbnailImage.cdnUrls[0].url` 等）。
- 转换规则（`convertEmotionCodeToHtml`）：
  1. `[emot=acfun,<id>/]` → `<img data-width="0" data-height="0" data-pkgname="<包名>" class="ubb-emotion" src="<CDN 图>"/>`（未知 id 变 `[表情]`）；
  2. 其余 `[emot=<alias>,<code>/]` → `<img class="ubb-emotion" src="//cdn.aixifan.com/dotnet/20130418/umeditor/dialogs/emotion/images/<alias>/<code>.gif" />`。

**离线实现**：
- 新增 `scripts/sync-emotions.mjs`：拉取上述接口、下载本地缺失图片到 `public/assets/emot/big/<id>.gif|png`（本次补齐 87 张新 id 图，约 3.8MB），并对旧 `lost` 别名再探测一次旧 CDN（恢复 7 张：brd/08、brd/25、td/02、td/07、td/13、td/26、td/29），生成新结构 `src/data/emotion_map.json`（`packages` / `acfun` 926 个 id / `aliases` 468 条 / `remote` 871 条 URL→文件 / `unavailable` 258 条）。支持 `--offline` 仅用本地文件重建映射。
- 重写 `src/legacy/emot.ts`：`[emot=acfun,<id>/]` 查 `acfun` 表并输出 `data-pkgname`（让 `AC娘迷你版` 按原 CSS 显示 26px、其余 48px）；旧别名查 `aliases`（精确键优先，保留 `ac,1` 与 `ac,01` 两个不同文件；缺失时尝试补零）；未知/已下架令牌统一输出 `[表情]`；已转换为线上 CDN 的 `<img class="ubb-emotion" src="...">` 用 `remote` 表改写为本地文件并补 `data-pkgname`。
- 覆盖评论、文章正文、动态、会员动态等所有经 `SafeHtml`（`emoticons=true`）的输出。

**验证**：
- 真实保存库 6463 条评论、3797 个表情令牌 → 3752 张图片全部命中本地文件（0 缺失、0 残留 `[emot=...]` 文本）；45 个线上 CDN 也已 404 的旧表情（如 `acdog,08`）降级为 `[表情]`。
- 浏览器实测：视频评论首页 12 张表情 0 坏图（含 蛇年AC娘 / 摸摸狗AC娘 / AC娘迷你版 / AlloyDomeAC娘2 / AC娘 与旧别名）；文章评论 20 张表情 0 坏图，迷你包实测渲染 26×26、其余 48×48。
- 新增 `legacy-model-tests.ts` 断言覆盖：新包 id（2741）、迷你包 data-pkgname（1651）、旧别名（ac,25 / ac2,1 补零 / td,26）、未知与已下架令牌降级、线上 CDN `<img>` 本地化。

## 10. 第四轮：评论头像离线化与“关联在线资源”（2026-12-30）

**问题**：真实保存库评论的 `user.avatar` 全为 `null`，只有远程 `avatar_url`（视频 6410 条 / 5768 个用户，文章 43 条 / 38 个用户）；前端此前只用本地 `user.avatar`，导致离线评论全部显示默认头像。旧版 acsaver 0.1.5 保存时会逐用户请求 `user/userInfo` 并下载 `member/<uid>_avatar`，评论 `<img data-src>` 指向本地文件、失败回退默认头像。

**最终设计（按用户反馈修正）**：
1. **评论头像默认不保存**，通过参数显式开启：`SaverConfig.include_comment_avatars` 默认 `False`；传 `True` 或 CLI `download --comment-avatars` 才下载评论用户头像（80×80 缩略图 → `member/<uid>/avatar.<ext>`，写回 `comments.json` 的 `user.avatar`，保留 `avatar_url`）。
2. **保存其他内容自动保存对应作者头像**：视频、文章、番剧、动态保存时从 raw 的 `user.headUrl` / `userHeadImgInfo` 取作者头像（`avatarImage` 是头像框，排除），下载到 `member/<uid>/avatar.<ext>` 并写入 `members[uid].avatar`；会员/直播已有逻辑写入 `member.avatar` / `live.avatar`。
3. **头像按 uid 跨页面共用**：评论、UP/作者、会员页、直播统一使用 `member/<uid>/avatar.<ext>`，同一 uid 已存在则复用、不重复下载。
4. **没有头像时用默认头像**：前端默认只用本地头像（`user.avatar`/`members[uid].avatar`/`member.avatar`/`live.avatar` 或按 uid 探测本地 `member/<uid>/avatar.*`），缺失或加载失败回退 `defaultAvatar.jpg`，默认不请求远程。
5. **顶部导航右侧“关联在线资源”按钮**：默认关闭、仅本会话临时生效（`sessionStorage`，不写入本地库）；开启后本地缺失的评论头像临时用 `avatar_url` 从 AcFun CDN 在线加载，离线或失败仍回退默认头像；关闭后不再请求远程。服务端 CSP `img-src` 相应允许 AcFun 头像 CDN 域名。

**实现**：
- SDK：`acfunsdk/saver/avatars.py`（`comment_avatar_thumb_url`、`find_member_avatar`、`backfill_comment_avatars`）；`base.py` 新增 `_save_comment_avatars`（仅 `include_comment_avatars=True` 时调用）、`_raw_user_avatar_url`、`_save_up_avatar`；`video.py`/`article.py`/`bangumi.py`/`moment.py` 的 `save_all` 改为 `add_member(..., self._save_up_avatar(up))`；`core.py` 配置默认值 `False`；`cli.py` 新增 `--comment-avatars` 与 `backfill-avatars` 命令；`acfunsdk/base.py`（Acer）对无法解析的 `NO_PROXY` 条目回退 `trust_env=False`。
- 前端：`src/legacy/avatar.ts`（`commentAvatarCandidates` / `useCommentAvatar`：本地 `user.avatar` → 本地 `member/<uid>/avatar.{png,jpg,jpeg,webp,gif}` 探测 → 仅当“关联在线资源”开启且在线时远程 `avatar_url`（`http→https`、`referrerpolicy=no-referrer`）→ `defaultAvatar.jpg`；`@error` 逐级推进、`loading=lazy`）；`src/legacy/onlineResources.ts`（`onlineResourcesEnabled` / `setOnlineResources` / `toggleOnlineResources`，sessionStorage）；`SiteHeader.vue` 主/详情 header 右侧新增按钮（“关联在线资源” ↔ “已关联在线资源”，active 红色样式，`aria-pressed`）；`compat.css` 按钮样式；`LegacyCommentItem.vue`、`LegacyFloorItem.vue` 接入。
- CSP：`server.py` 与 `fixture-server.mjs` 的 `img-src` 增加 `https://imgs.aixifan.com https://tx-free-imgs.acfun.cn https://tx-free-imgs2.acfun.cn https://ali-imgs.acfun.cn https://thirdqq.qlogo.cn`。

**调研数据与验证**：
- 远程 `avatar_url` 4726 个不同 URL（4725 个 `imgs.aixifan.com` + 1 个 `thirdqq.qlogo.cn`）；原图平均 119–193KB、最大 1.4MB，全量约 1.1GB；CDN `?imageView2/1/w/80/h/80` 缩略后真实库 5805 个头像共 63.1MB（平均 11.1KB）。
- 真实库回填（显式执行 `backfill-avatars`）：`users=5805, existing=11, downloaded=5794, failed=0, updated_entries=6438`；浏览器实测视频评论 42 个头像 0 默认、0 坏图（本地 80px），文章评论 41 个头像 0 默认。
- 开关与回退实测：默认关闭 + 移走 `member/13215999/avatar.jpg` → 头像回退 `defaultAvatar.jpg`；点击“关联在线资源”后 → 该头像自动在线加载远程 `avatar_url`（nw=180，不落盘）；关闭后不再使用远程；4174 首页与 4175 详情页 header 均有按钮，状态经 sessionStorage 保持，点击可切换。
- 测试：SDK 离线 pytest **300 passed**（新增/更新头像测试：评论头像默认不下载、开启后下载缩略图、内容保存保存作者头像并按 uid 复用、raw 头像 URL 提取排除头像框）；ruff/mypy 通过；前端 `npm test`、`npm run build`、`npm run manifest:zip` 通过（2479 文件，zip SHA256 `9587967d4c83e90af8a9f99bedcc4de67e91d1bd1ee9a5b0d6c1ff345f892bca`）。

**头像框（共用资源，2026-12-30 补充）**：
- 线上机制：评论接口每条评论带 `avatarFrame`（整数 id）与 `avatarFrameImgInfo`（框图片 URL；PC 端字段为 `avatarFramePcImg`）；线上评论渲染为 `<img class="avatar" src="headUrl"> <img class="avatar-bg-2018062102" src="avatarFramePcImg">`（无框不输出）。原版 `comment.css` 已有 `.avatar-bg-2018062102` 定位（`top:-15px; left:-14px`，50px 头像 → 80×70 框）。
- 资源采集：公开接口没有“列出全部头像框”的入口（`avatarFrame/*` 404、商城 `productList` 仅当前在售 13 个、`productDetail` 对下架框只回“商品已下线”、登录后会员中心/商城匿名 302 跳首页），框图片 URL 为随机 hash 不能由 id 推导。新增 `scripts/sync-avatar-frames.mjs` 从公开评论接口批量采集（首页热门视频/文章 + 本地保存库资源，评论对象自带 `avatarFrame` + `avatarFrameImgInfo`），并读取本地 raw 的 UP/会员框字段，下载框图片到 `public/assets/avatar-frame/<id>.<ext>`、生成 `src/data/avatar_frames.json`（当前 **320 个框 / 9.76MB**，33 视频 + 11 文章共 100 页评论）。
- SDK：`_comment_entry` 在评论 `user` 中保存 `avatar_frame`（id）与 `avatar_frame_url`（远程框 URL，供在线加载）；前端 `src/api/client.ts` 的 `parseCommentUser` 同步保留这两个字段（此前会过滤未知字段）。
- 前端：`src/legacy/avatarFrames.ts` 的 `useAvatarFrame`（`LegacyCommentItem.vue` 默认模式 + `LegacyFloorItem.vue` 盖楼模式）按框 id 查本地包叠加 `img.avatar-bg-2018062102`；本地没有且“关联在线资源”开启时用保存的远程 URL 临时在线加载；都没有（或加载失败）则不渲染框。
- 验证：真实库视频评论首页 28 个头像框叠加层（样本 80×70，位置=头像 x-14、y-15，与线上一致；懒加载下可见的 13 个全部加载成功）；线上专属框 id 240（用户“米大厚呀”，第 15 页）：开关关闭时不显示框，开启后自动在线加载 `https://imgs.aixifan.com/cms/2018_10_31/1540957784557.png`（nw=80），关闭后消失。`.preview-real` 的评论已从线上评论接口补入框字段用于验证（新保存的评论会由 SDK 自动写入）。

## 10. 第四轮：三引擎播放器与高级弹幕（2026-12-31）

**背景**：线上 `#ACPlayer` 已被 DPlayer 替代，缺失线上播放器外观、观影模式、网页全屏、画中画与高级弹幕。本轮按 `docs/player-plan.md`（v2 详细版）实施 Phase 0–5。

**实现**：
- 前端：`src/legacy/player/`（`types.ts`、`enginePreference.ts`、`playerSettings.ts`、`danmakuNormal.ts`、`danmakuKeyframes.ts`、`danmakuAdvanced.ts`）；`src/components/players/`（`AcPlayerEngine.vue`、`DPlayerEngine.vue`、`NativeEngine.vue`）；`LegacyPlayer.vue` 改为三引擎宿主 + 切换栏 + 状态迁移；`src/styles/player-extra.css` 补齐 `player.css` 缺失规则（`.container-controls { bottom:40px }`、`.container-player { z-index:2; overflow:visible }`、`.video-status` bottom 60px）与高级弹幕/普通弹幕/PiP/观影模式/切换栏样式；`VideoView/BangumiView/LiveView` 接线 `qualityLabel/nextLabel/@next/isLive`，视频页 `#main.single-part` 改为按分 P 数动态添加（多 P 显示下一 P 按钮）。
- 数据：SDK `danmaku_to_contract` 保留 `type`（`danmakuType` 0/1）与 `advanced`（解析 `advancedDanmakuExtData`），新增 `backfill-danmaku` 命令（按 `parts[].id` 重拉弹幕、0 条保留原文件、幂等、dry-run）；SDK/前端/vendor 三份 `danmaku.schema.json` 与 fixture 同步；前端 `parseDanmakuItem`/`LegacyDanmakuItem`/`toLegacyDanmaku` 保留字段，`toDplayerDanmaku` 过滤高级弹幕；`createParts`/番剧/live 增加 `videoQuality`。
- 资源：DPlayer 升级 1.27.1（sha256 `930AA94317D71F1459823CDA409DA8453078AF00FE405027C67932445EC997E8`）；fixture 弹幕新增 4 条高级样例（多帧、静态+移动、旋转/缩放/阴影/发光、Base64 图片、缺 advanced 的降级项）。

**验证**：
- 单测：前端 `npm test`（contract / sdk-contract / legacy 含播放器纯逻辑）；SDK `pytest -m 'not integration'` 308 passed、ruff/mypy（变更文件）通过。
- 浏览器（ego + fixture 4174 + `.preview-real` 4175）：1340×794 下 `#player` 1340×794、video 1340×754、控制条 40px、底部弹幕条 40px 与线上截图一致；普通弹幕 20 条/真实库 577 条正常；高级弹幕多帧/静态停留/旋转/发光/图片均按时间渲染；暂停冻结、恢复继续；进度条拖动 seek 后高级弹幕按新时间重建；scenes 雪碧图预览（160×90，100 格索引）；倍速/音量/循环/设置面板与 localStorage 持久化；弹幕开关/不透明度/字号/速度/区域；只读按钮 toast 与发送禁用；引擎切换保留 `currentTime/paused/volume/muted/playbackRate/loop`、刷新记住、`?player=dplayer` 仅本页覆盖；下一 P → P2 缺片提示 → 返回 P1；直播 `LIVE`/“直播”/隐藏进度与倍速循环；1024 宽度布局无重叠；控制台 0 error/warning。
- 桌面全屏：ego 无头环境 `requestFullscreen()` 被拒（按钮提示“当前环境不支持桌面全屏”），逻辑与 `fullscreenchange` 同步已实现，需真实浏览器手势人工复核；画中画实测可进入/退出。
- 回填实测（测试账号 + `.preview-real` 临时副本）：`ac6430725` 拉取 577 条（type 0:577），dry-run → 实际写回 updated=1 → 再次运行 unchanged=1。
