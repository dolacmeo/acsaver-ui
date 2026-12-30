# 本地播放器三引擎与高级弹幕实施计划（详细版）

日期：2026-12-30　状态：**已实施完成（2026-12-31）**　版本：v2（代码级调查 + 细化设计）

## 0. 调查结论摘要（先看这里）

- **样式资产基本可复用，但有 3 条关键差异必须先补**：本地 `public/assets/css/player.css` 覆盖线上捕获 CSS 的全部 764 条规则（线上独有 0 条），另有 124 条旧 acsaver 附加规则；规则体只有 5 处不同。其中最关键的是本地 `.container-controls` 的 `bottom: 40px` 被注释掉了（线上存在），`.container-player` 缺少线上的 `z-index: 2; overflow: visible`，`.video-status` 的 `bottom` 本地 100px / 线上 60px。不补的话复刻控制栏会整体错位。
- **本地页面 CSS 在运行时才追加**：`src/legacy/pageStyle.ts` 在路由切换时把 `video.css`/`bangumi.css`（`@import player.css`）append 到 `<head>` 末尾，晚于 Vite 打包注入的 `compat.css`。因此覆盖规则必须用 `#ACPlayer ...` 提升特异性（或少量 `!important`），不能只靠加载顺序。
- **控制栏结构/状态约定已从线上 DOM 与 CSS 取证**：`.container-controls`（absolute、高 40、bottom 40）内是 `.control-bar-top`（高 40、默认 `opacity: 0`，hover 或 `data-bind-attr="true"` 才显示）与 `.control-bar-bottom`（高 40、白底，溢出到容器底部 40px 条内）。`.control-bar-top` 的 `.box-right` 顺序、`.wrap-progress` 内部结构、`.danmaku-setting.show-panel` 等类名全部有线上样本。
- **线上 `#ACPlayer` 的画中画入口确实不存在**：`player.css` 无 `.pip` 规则；3MB 的 `asyncPlayerPlugins.c420c3.js` 无 `requestPictureInPicture`。PiP 图标/样式需要新增（内联 SVG data URI 可用，CSP 已允许 `img-src data:`）。
- **高级弹幕协议已核实**：`danmakuType`（0 NORMAL / 1 ADVANCED）+ `advancedDanmakuExtData`（JSON 字符串）。扩展数据字段、九宫格 anchor、transform-origin、keyframes 生成公式、text-shadow/filter 样式、`staticTime` 语义都已从线上 `asyncPlayerPlugins.c420c3.js` 提取。线上 DOM 渲染器只处理 `contentType=0`（Text），未发现 Base64Img 分支；本地是否支持图片弹幕需单独决定（默认做安全白名单支持）。
- **线上 DOM 渲染与 Canvas 渲染的差异**：`staticTime` 在 Canvas 渲染里是「每帧先停在 from 状态，再在 moveTime 内移动到 to」。线上 CSS 路径用 `animation-delay` 累计 `(staticTime+moveTime)/speed`，但没有 `animation-fill-mode`；本地实现应使用 `both` + 关键帧 hold 段，语义与 Canvas 一致且更稳定（详见 §5.9）。
- **SDK 接口实测（2026-12-30）**：`ac6430725` 是 `.preview-real` 中 `ac4741185` 的 P1 `part.id`（不是 detail id 4741185）。`new-danmaku/list?resourceId=6430725&enableAdvanced=true` 返回 `totalCount=592`、第 1 页 196 条、`danmakuType=1` 0 条；普通条目的键为 `likeCount,color,danmakuId,danmakuType,mode,roleId,danmakuStyle,danmakuAvatarUrl,isLike,createTime,rank,body,danmakuImgUrl,position,userId,size`，**没有 `advancedDanmakuExtData` 键**（不是 `"{}"`）。`ac4741185`、`ac49102122`、`ac49127198` 的该接口返回 0 条。回填必须用 `parts[].id` 作为 resourceId，且 0 条时不能覆盖现有文件。
- **样本数据**：`.preview-real` 的 ac4741185：视频 8 秒、480×270、`quality=480P`、弹幕 577 条（mode 1:531、4:8、5:38），时间轴最远到 131937ms；平均约 4.4 条/秒、最密 12 条/秒，前 8 秒只有约 53 条。**旧计划「577 条/8s 的密集样本」不准确**；压力测试需另造 2000 条/60s 合成 fixture。
- **契约缺口**：SDK `danmaku_to_contract`、前端 `parseDanmakuItem`、`LegacyDanmakuItem`、`toLegacyDanmaku` 都只保留 5 个字段；`toDplayerDanmaku` 把所有条目都喂给 DPlayer（未过滤高级弹幕）。契约 schema 实际有 3 份副本（SDK `docs/saver-contract/schemas/`、前端 `contract/schemas/`、前端 `contract/sdk/schemas/`，后者目前与 SDK 仅行尾不同），改动要同步。SDK schema 目前允许任意 mode 且未显式声明 `type/advanced`（JSON Schema 默认允许额外字段）；前端 schema 限定 `mode ∈ {1,4,5,6,7}`，可保留。
- **DPlayer**：本地 `public/assets/js/DPlayer.min.js` 为 1.27.0（296KB，另 614KB map）；npm 最新 1.27.1（tarball shasum `2d7bb67b515b29a68edaec906a2904acd277dfd4`），jsdelivr 可访问。1.27.0→1.27.1 仅补丁，无新功能。
- **现有测试缺口**：`scripts/legacy-model-tests.ts` 只测 `toLegacyDanmaku`/`toDplayerDanmaku` 的旧 5 字段；SDK 没有 `danmaku_to_contract` 的专门测试；前端契约 fixture 仅 16 条普通弹幕（含 1 条 mode 7 文本示例），SDK fixture 仅 2 条；没有高级弹幕 fixture。

## 1. 目标与范围

### 1.1 目标

- **三套可切换的播放器引擎**：
  1. `acplayer` —— 复刻线上 `#ACPlayer`（原生 `<video>` + 线上同构 DOM/类名 + 复用 `public/assets/css/player.css`），默认引擎；
  2. `dplayer` —— 现有 DPlayer（升级到 1.27.1），保留默认控制栏；
  3. `native` —— 浏览器原生 `<video controls>`。
- **清晰度只读显示**：本地不提供清晰度切换；复刻播放器 `.quality` 显示当前视频清晰度（`parts[].video.quality`，如 `480P`），不渲染下拉面板；直播显示“直播”；DPlayer/原生在共享切换栏显示当前清晰度。
- **高级弹幕**：SDK → 契约 → 前端解析 → 渲染全链路保留 `danmakuType` 与 `advancedDanmakuExtData`，在复刻播放器里用 CSS `@keyframes` 渲染；“高级弹幕”按钮保留在弹幕条原位置，点击提示只读（不实现发送编辑器）。
- **只读原则**：不实现发送弹幕、登录、在线人数；线上 JoySound、鬼畜变声、视频滤镜、清晰度切换不做（设置面板中省略或置灰说明）。
- **兼容**：分 P 切换、`seek(seconds)`（弹幕列表点击跳转）、scenes 缩略图预览、直播、`file:` 原生回退、离线默认不发远程请求、CSP 不变。

### 1.2 非目标

- 不实现弹幕发送/登录/在线人数/角色/弹幕点赞举报；不请求任何线上 API（回填命令是 SDK 侧的显式运维命令，不随前端运行）。
- 不实现 JoySound、鬼畜变声、视频滤镜、清晰度切换、弹幕发送编辑器、推荐结束页（结束层仅重播 + 下一 P）。
- 不改变 DPlayer/原生引擎已有的弹幕只读能力（DPlayer 仍只显示普通弹幕）。
- 不新增运行时依赖（高级弹幕用原生 DOM + CSS keyframes；DPlayer 升级只替换静态文件）。

### 1.3 默认取值（待确认项见 §4A）

| 项目 | 默认取值 |
| --- | --- |
| 默认引擎 | `acplayer` |
| 引擎切换栏 | 播放器下方（`#player` 之后、`.player-box` 内），三引擎都可见 |
| 高级弹幕按钮 | 保留位置、点击只读提示；不做发送编辑器 |
| 清晰度 | `part.video.quality`（如 `480P`）；直播“直播”；无则 `宽×高` → “本地” |
| DPlayer | 升级到 1.27.1 并保留为第二引擎；复刻引擎不依赖 DPlayer 脚本 |
| 弹幕设置一期 | 开关、不透明度、字体大小、弹幕速度、显示区域；屏蔽/防挡字幕/合并重复二期或置灰 |
| 下一 P | 视图提供 `nextLabel`/`@next` 时显示；无下一 P 时隐藏 |
| 自动播放 | 默认关闭（避免浏览器策略拦截）；可在设置面板开启并持久化 |
| 分P连播 | 默认开启（播完且存在下一 P 时 emit `next`） |
| 设置持久化 | `localStorage`：`acsaver.playerEngine`、`acsaver.danmakuSettings`、`acsaver.playerSettings` |
| Base64 图片弹幕 | 默认仅允许 `data:image/(png/jpeg/jpg/gif/webp);base64,` 且长度受限；非法跳过 |
| 回填范围 | 仅 `data/video/*.json` 与 `data/bangumi/*.json` 的 parts；live 跳过（直播弹幕无高级类型） |

## 2. 现状调查（代码级）

### 2.1 前端调用链

| 位置 | 现状 | 对计划的影响 |
| --- | --- | --- |
| `src/components/LegacyPlayer.vue` L7-28 | props：`videoUrl/posterUrl/danmaku/sourceUrl/errorText/scenes/videoWidth/videoHeight` | 需新增 `qualityLabel/nextLabel/isLive`，新增 emit `next` |
| 同 L30 | `isLocal = location.protocol === "file:"`，setup 时求值一次 | 保留；`file:` 强制 native |
| 同 L45-54 | `danmakuBackend`：`read` 直接返回 `activeDan` 副本，`send` 报只读错误 | DPlayerEngine 沿用 |
| 同 L56-68 / L92-142 | `destroyPlayer()` 调 `dp.destroy()`；`createPlayer()` 用 `new DPlayer({... autoplay:false, theme:"#618cd2", loop:false, lang:"zh-cn", screenshot:true, hotkey:true, preload:"auto", volume:0.7, mutex:true, contextmenu:[去AcFun看原片], video:{url,pic,thumbnails}, danmaku:{id:"0",api:"local",user:"DIYgod",addition:[]}, apiBackend })` | DPlayerEngine 原样抽离；切换引擎时需先取状态再 destroy |
| 同 L70-81 | `syncDanmaku()` 直接改 `dp.danmaku.dan/danIndex` 后 `clear()/seek()` | 抽离时过滤 `type===1`；保留该同步方式或改用 `dp.danmaku.draw`（需实测） |
| 同 L83-90 | `updateThumbnails()` 调 `buildScenesThumbnails()`，写入 `.dplayer-bar-preview` 的 `background-image` | ACPlayer 复用 `buildScenesThumbnails` 的 data URL 条 |
| 同 L144-169 | `syncVideo()`：url 变化时 `dp.switchVideo({url,pic,type:"auto"})` + `syncDanmaku()` + `updateThumbnails()` | 分 P 切换不重建 DPlayer；ACPlayer 需自行处理 url 变化 |
| 同 L171-182 / L208 | `seek(seconds)` 暴露给视图（弹幕列表点击调用）；`defineExpose({seek})` | 新宿主保持 `seek` 暴露不变 |
| 同 L211-273 | DOM：`.player-box#player-box > #player > #ACPlayer > .container-player > .container-video > (#localPlayer 或 video) + .legacy-player-missing + .container-plugins-inner > .container-controls > .control-bar-bottom + .video-status` | 新宿主保留 `.player-box > #player > #ACPlayer`；引擎各自渲染 `.container-player` 子树 |
| `src/views/VideoView.vue` L37、L169-171、L185-195 | `playerRef`；`seekFromDanmaku` 调 `playerRef.seek(seconds)`；`<LegacyPlayer ... :danmaku="danmakuItems">` | 新增 `:quality-label`、`:next-label`、`@next` |
| `src/views/BangumiView.vue` L38、L152-154、L169-179 | 同上；`selectPart(indexValue)` | 同上 |
| `src/views/LiveView.vue` L24、L102-104、L119-129 | 同上；`selectSession(indexValue)` 写 `?session=` | 传 `:is-live="true"`；可选 `:next-label`/`@next` |
| `src/components/LegacyDanmakuPanel.vue` | 只用 `item.danmakuId/userId/position/body`，`position` 为毫秒，`jump()` 取整秒 emit `seek` | 新增字段不影响该组件 |
| `src/legacy/data.ts` L647-666 | `LegacyDanmakuItem { danmakuId, userId, position, body, mode, color }`；`toLegacyDanmaku` 丢弃 size/type/advanced | 扩展字段（见 §4.4） |
| 同 L187-214 / L281-310 / L462-485 | `createParts` / 番剧 parts / live sessions 均未输出 `videoQuality` | 增加 `videoQuality: part.video?.quality ?? null`；live 为 null |
| `src/api/client.ts` L472-481 | `parseDanmakuItem` 只取 `time_ms/mode/color/size/text`，丢弃其余 | 增加 `type`/`advanced` 容错解析 |
| `src/api/types.ts` L255-261 | `DanmakuItem` 仅 5 字段；`VideoStream.quality` 已存在（L91）；`VideoPart` L102-112 | 增加类型字段 |
| `src/legacy/pageStyle.ts` L6-17 | 路由切换时动态 append `<link data-acsaver-page>` | 覆盖样式需更高特异性（`#ACPlayer` 前缀） |
| `index.html` | 同步加载 `DPlayer.min.js` / `viewer.min.js` / `qrcode.min.js` | DPlayer 升级只替换文件；ACPlayer/native 不依赖 DPlayer 全局 |

### 2.2 样式资产核对（player.css 与线上差异）

对比对象：本地 `public/assets/css/player.css`（7348 行、525KB）vs 线上捕获 `screenshots/online-player-style-19.css`（414KB）。归一化空白后：

| 指标 | 结果 |
| --- | --- |
| 本地规则数 / 线上规则数 | 888 / 764 |
| 线上独有规则 | 0（本地已覆盖全部线上规则） |
| 本地独有规则 | 124（旧 acsaver 附加：`.container-player` 基础布局块、`.container-video`、`.preloader`、`.left-bottom-tip`、`.vipPop`、`.container-develop-mode` 等） |
| 规则体不同 | 5 条（见下表） |

| 选择器 | 本地 | 线上 | 处理 |
| --- | --- | --- | --- |
| `.container-player` | 基础布局块（position:relative; width/height:100%; background:white; font…），无 z-index/overflow | `z-index:2; overflow:visible` | `player-extra.css` 用 `#ACPlayer .container-player { z-index:2; overflow:visible; }` 补齐（保留本地基础块） |
| `.container-controls` | `position:absolute; height:40px; width:100%; …`（L368-376，**`bottom: 40px` 被注释掉**，L371） | `… bottom:40px …` | **必须补**：`#ACPlayer .container-player .container-controls { bottom:40px; }` |
| `.container-controls .video-status` | `bottom:100px` | `bottom:60px` | `#ACPlayer .container-controls .video-status { bottom:60px; }` |
| `.container-player.mini:not(...)` | `z-index:2` | `z-index:10` | 不使用 mini 模式，可忽略（或顺带对齐） |
| `.container-player .container-mini-btns` | `z-index:2` | `z-index:12` | 同上 |

**布局推导（已按 CSS 核实）**：`#player { padding-bottom: calc(56.25% + 40px); max-width:1340px }`（`video.css` L517-523）；`#ACPlayer` 绝对定位填满 `#player`（L591-599）；`.container-player` 100% 高；`video { height: calc(100% - 40px) }`（`player.css` L57）；`.container-controls` 高 40、`bottom:40px`，所以它覆盖视频底部上方 40px（`.control-bar-top` 所在），而 `.control-bar-bottom`（高 40、相对定位）溢出到最底部 40px 白条内。这就是线上截图的「视频底部渐变工具条 + 下方白色弹幕条」布局。

**其它已核实的样式约定**：

- `.control-bar-top` 默认 `opacity:0`，`:hover` 或 `[data-bind-attr="true"]` 时 `opacity:1`（L451-487）；`.container-controls:hover .control-bar-top { opacity:1 }`（L3752）。
- 网页全屏/桌面全屏/观影模式下：`.control-bar-top` 高 60；`.control-bar-bottom` 绝对定位在 `top:40px; left/right:360px; max-width:488px; background:transparent`（L594-600）；且 `.control-bar-top[data-bind-attr="false"] ~ .control-bar-bottom { opacity:0 }`（L562）——即全屏模式空闲时必须把 `.control-bar-top` 设为 `data-bind-attr="true"`，否则上下两条都隐藏。
- `.container-player[data-bind-attr="web"] .container-video { position:fixed; width:100%; height:100%; left:0; top:0; z-index:1000; background:black }`（L515-523）；`#header` 是 `position:fixed; height:60px; z-index:10`（`header.css` L1-13）。
- `.danmaku-screen { position:absolute; width:100%; top:0; left:0; bottom:40px; pointer-events:none; overflow:hidden; z-index:0 }`（L4264-4273）。
- `.container-player.live` 隐藏 `.progress`、`.time-label`、`.speed`、`.loop`（L3570），隐藏设置面板第 2/3 行（L3574），隐藏 `.danmaku-info > span:first-child`（L3578）。
- 面板显示状态：`.setting.show-panel .setting-panel`（L1679）、`.danmaku-setting.show-panel .danmaku-setting-panel`（L2736-2746）、`.danmaku-style.show-panel .style-panel`（L2921-2925）、`.face-text.show-panel .face-text-panel`（L3399-3403）；`.quality:hover .quality-panel`、`.speed:hover .speed-panel`、`.volume:hover .volume-panel` 仅 hover 显示（触摸设备需另加 `.show-panel` 规则）。
- 播放按钮图标：`.btn-play span` 默认是播放图标（SVG title `bfq_bf`），`span[data-bind-attr="play"]` 是暂停图标（`bfq_zt`）；`.video-status[data-bind-attr="play"]` 和 `[data-bind-attr="stopped"]` 时 `opacity:0`，默认（暂停）显示大播放图标。
- 弹幕设置面板类名：`.danmaku-setting-panel > .danmaku-setting-panel-content > .setting-panel-tab-title > div×2` + `.setting-panel-tabs > .setting-panel-tab.setting-panel-tab-danmaku`（含 `.setting-area`、`.setting-font-scale`、`.setting-speed-scale`、`.danmaku-alpha`，每个是 `label + .content > ul > li`，选中态 `.selected`，底部 `.btn-reset-danmaku-setting`）与 `.setting-panel-tab.setting-panel-tab-filter`。
- `.advanced-danmaku` 的图标/按钮样式已在 `player.css`；`.advanced-danmaku-hide { display:none }`（L3517）——本地不要加这个类，保持按钮可见。
- `.danmaku-setting .danmaku-setting-panel` 宽 400px、内容高 360px（L2795 起）；`.danmaku-enabled` 两个 span 分别是开/关图标（CSS 控制可见性），需要两个空 `<span>`。
- 本地 `player.css` 没有 `.pip` 任何规则；没有 `.danmaku-g` 基础规则（线上由 JS 注入，见 §2.5）。

### 2.3 数据链缺口

| 环节 | 现状 | 缺口 |
| --- | --- | --- |
| SDK 接口对象 `acfunsdk/page/danmaku.py` L27-60 | `AcDanmaku._get_data` 已带 `enableAdvanced: True`、`resourceType=9`；`_get_all_danmaku` 分页 `limit=200`、`totalCount` 算页数 | 无（但 `Danmaku` 类未暴露 `danmakuType` 属性） |
| SDK 写盘 `acfunsdk/saver/download.py` L185-208 | `danmaku_to_contract` 只输出 `time_ms/mode/color/size/text` | 丢 `danmakuType`/`advancedDanmakuExtData` |
| SDK 保存流程 `saver/base.py` L381-401、L503-586 | `load_danmaku(video_item)` 取 `danmaku.danmaku_data` → 转换 → `save_danmaku(items, index)`；视频 part 的 `quality` 来自 `get_video_stream`（L547-564） | `danmaku_to_contract` 需扩展；回填需新增独立命令 |
| SDK 直播弹幕 `saver/live_jobs.py` L42-66 | `log_to_danmaku` 固定输出 `mode:1, color:16777215, size:25, text` | 无需高级字段；回填跳过 live |
| SDK 契约 `docs/saver-contract/schemas/danmaku.schema.json` | items 只声明 5 字段；无 `type/advanced` 定义；`additionalProperties` 未设（默认允许额外字段） | 显式声明 `type`/`advanced`；同步 3 份副本 |
| SDK fixture `tests/fixtures/saver_contract/danmaku.json` | 2 条普通弹幕 | 增加普通（带 `type:0`）与高级样例 |
| 前端 `contract/schemas/danmaku.schema.json` | items 要求 5 字段；`mode` 枚举 1/4/5/6/7；`color` 0..16777215；`additionalProperties: true` | 增加可选 `type`/`advanced`；保留 mode 枚举（非法 mode 99 仍需被 `invalid/danmaku-bad-mode.json` 拒绝） |
| 前端 `contract/sdk/schemas` + `fixtures` | 与 SDK 内容一致（行尾不同） | 从 SDK 重新同步 |
| 前端 `src/api/client.ts` L472-481 | `parseDanmakuItem` 丢弃额外字段 | 保留 `type`（0/1，默认 0）与 `advanced`（对象；字符串容错 parse；非法 → null） |
| 前端 `src/legacy/data.ts` L647-690 | `LegacyDanmakuItem` 无 `size/type/advanced`；`toDplayerDanmaku` 不过滤高级 | 扩展映射；DPlayer 过滤 `type===1` |
| 前端模型 `createParts` / 番剧 parts / live sessions | 未输出 `videoQuality` | 增加 `videoQuality` |
| 前端 fixture `contract/fixtures/data/video/4741185.0.danmaku.json` | 16 条普通弹幕（mode 1/4/5/6/7），fixture 视频 8s、有 scenes、2 个 part（P2 缺片） | 追加高级弹幕样例（时间在 0–8s 内）用于 fixture-server 验证 |
| `.preview-real` 数据 | 视频 8s、480×270、480P、part.id=6430725；弹幕 577 条（mode 1/4/5），最大 time_ms=131937 | 用于真实数据验证；需说明视频短于弹幕时间轴 |

### 2.4 线上播放器 DOM 与状态约定（已捕获）

捕获文件：`screenshots/online-control-bar-top.html`（75 行）、`screenshots/online-control-bar-bottom.html`（85 行）、`screenshots/online-advanced-stage.html`（41 行）。

```text
#ACPlayer
  .container-player[data-bind-attr="web|screen"][.film-mode][.live]
    .container-video
      video
      .danmaku-screen                       (普通弹幕层)
      .danmaku-g-rendered-stage             (高级弹幕层，online 由 JS 创建并设 inline width/height)
      .container-plugins-inner
        .container-controls
          .control-bar-top[data-bind-key="showTopBar"][data-bind-attr="false|true"]
            .wrap-progress[data-bind-attr="false|true"]
              .progress
                .back
                .loaded[style="width:100%"]
                .pro-bar
                  .pro-current[style="width:…"]
                  .container-pro-handle > .pro-handle[style="left:…px"]
                  .sign[style="left:…"]
                  .time-tip[.has-sprite] > span(时间) + .sprite(可选) + .loading-sprite
            .box-left
              .btn-play.control-btn > span.btn-span[data-bind-key="playStatus"][data-bind-attr="stopped|play|pause"]
              .btn-next-part[.disabled] > .control-btn + .info-next-part > div(img) + div(.title + .subtitle > .text)
              .time-label > span(currentTime) + " / " + span(duration)
            .box-right
              .control-btn.quality > span(currentBitrateName) + .quality-panel(本地不渲染)
              .control-btn.speed > span + .speed-panel > ul > li[data-val][.selected]
              .control-btn.volume[data-bind-attr="large|small|muted"] > span.volume-icon + .volume-panel > .volume-panel-content > span + .volume-slider > .volume-slider-content > .volume-slider-track + .volume-slider-handle
              .control-btn.loop > .btn-loop > .btn-span[data-bind-attr="true|false"] + .tip-loop
              .control-btn.setting[.show-panel] > .btn-setting > .btn-span + .tip-setting + .setting-panel > .setting-panel-content > div(label + control)
              .control-btn.film-model > .btn-film-model > .btn-span[data-bind-attr="true|false"] + .tip-film-model
              .control-btn.fullscreen.fullscreen-web > .btn-fullscreen > .btn-span[data-bind-attr="web"] + .tip-fullscreen
              .control-btn.fullscreen.fullscreen-screen > .btn-fullscreen > .btn-span + .tip-fullscreen
              .control-btn.pip（本地新增） > span.pip-icon + .tip-pip
          .control-bar-bottom
            .wrap-danmaku-setting
              .danmaku-info > span
              .danmaku-enabled[data-bind-key="danmaku_enabled"][data-bind-attr="true|false"] > span + span + .tip-danmaku-enabled
              .control-btn.danmaku-setting[.show-panel] > .wrap-btn-setting > .setting-panel-icon + .tip-setting ; .danmaku-setting-panel > .danmaku-setting-panel-content > .setting-panel-tab-title > div×2 + .setting-panel-tabs > .setting-panel-tab.setting-panel-tab-danmaku + .setting-panel-tab.setting-panel-tab-filter
            .input-area
              .wrap-go2login (只读提示)
              .danmaku-input-wrap > .role-name + input.danmaku-input[disabled]
              .input-limit
              .options-group > .control-btn.danmaku-style > span ; .control-btn.face-text > span ; .control-btn.advanced-danmaku > span
            .send-btn[disabled]
          .video-status[data-bind-key="playStatus"][data-bind-attr="pause|play|stopped"]
```

说明：线上 `.box-right` 还有 `.joysound`（位于 `.speed` 与 `.volume` 之间，本地省略）；线上 `.quality` 宽度 54px，web/film/screen 模式 56px；`.fullscreen` 宽 38px、高 20px；`.volume` 宽 36px；`.speed` 56px；`.control-btn` 默认 38×100%。

### 2.5 高级弹幕协议与线上渲染算法（从 asyncPlayerPlugins.c420c3.js 提取）

**扩展数据字段**（`advancedDanmakuExtData` 解析后的对象）：

| 字段 | 类型 | 语义 / 线上行为 |
| --- | --- | --- |
| `id` | string | 弹幕 id；线上直接拼进 keyframes 名/class（本地改用 hash，防注入） |
| `content` | string | 文本或 Base64 图片数据 |
| `contentType` | 0 \| 1 | 0=Text，1=Base64Img；线上 DOM 渲染器只实现 Text 分支 |
| `startTime` | number(ms) | 相对视频起点；活跃区间 `[startTime, startTime+durationTime]` |
| `durationTime` | number(ms) | 总时长（发送器取各帧 `moveTime+staticTime` 之和，并裁剪到 `video.maxTime - startTime`） |
| `zIndex` | number | 1–99（发送器校验）；线上默认 50 |
| `anchor` | 0–8 | 九宫格锚点（见下表） |
| `wordStyle` | object | `font`（字体名，追加 `,PingFangSC,Microsoft Yahei,sans-serif`）、`size`（px）、`bold`、`stroke`、`color`、`blur`、`shadow{x,y,color,blur}`、`shine{color,blur,size}` |
| `animationFrames[]` | array | 每帧 `{ from, to, timingFunction, staticTime, moveTime }`；`from/to` 为 `{pos:{x,y,z}, rotate:{x,y,z}, scale:{x,y,z}}`（均可缺省部分字段）；最多 20 个动作（发送器限制） |
| `rotate` | `{x,y,z}` | 文字初始旋转（度），作用于 `.danmaku-g-text` 的 transform |
| `scale` | `{x,y,z}` | 文字初始缩放，作用于 `.danmaku-g-text` 的 transform |

**九宫格 anchor**（0 左上 → 8 右下，行优先）：

| anchor | 名称 | anchorOffset (left, top) | transform-origin |
| --- | --- | --- | --- |
| 0 | LeftTop | (0%, 0%) | left top |
| 1 | CenterTop | (-50%, 0%) | center top |
| 2 | RightTop | (-100%, 0%) | right top |
| 3 | LeftCenter | (0%, -50%) | left center |
| 4 | Center | (-50%, -50%) | center center |
| 5 | RightCenter | (-100%, -50%) | right center |
| 6 | LeftBottom | (0%, -100%) | left bottom |
| 7 | CenterBottom | (-50%, -100%) | center bottom |
| 8 | RightBottom | (-100%, -100%) | right bottom |

**线上 transform 公式**（`setDanmakuAnimationsStyle`）：

- 每个关键帧：`translate3d(x/100*stageW px, y/100*stageH px, 0) translate(anchorLeft, anchorTop) rotateX(rx deg) rotateY(ry deg) rotateZ(rz deg) scaleX(sx) scaleY(sy)`；`z` 未进入 transform（固定 0）。
- 缺省值：`pos` 默认 `{x:50,y:50,z:50}`；`rotate` 默认 `{0,0,0}`；`scale` 默认 `{1,1,1}`。若某帧缺 `to.rotate`/`to.scale`，下一帧的缺省 `from` 沿用上一帧的 `to`（累积状态）；`to.pos` 无累积。
- 每帧生成 `@keyframes <name>_<i>`；动画列表：`<name>_0 <moveTime0/speed>ms <timingFunction0>, <name>_1 <moveTime1/speed>ms ...`；`animation-delay` 列表从 0 开始，每帧累加 `(staticTime+moveTime)/speed`。
- 样式：`.danmaku-g-animation-<id> { animation: …; z-index: …; transform-origin: …; animation-delay: … }`；`zIndex` 默认 50。
- **`staticTime` 语义**（Canvas 渲染路径 `render`/`getAction` 可证）：每帧先停在 `from` 状态 `staticTime`，再在 `moveTime` 内移动到 `to`；帧结束后进入下一帧。`durationTime` 覆盖所有帧。
- **easing**：枚举含 `none, linear, quad/cubic/quart/quint/sine/expo/circ/elastic/back/bounce` 的 EaseIn/Out/InOut。线上 CSS 路径把字符串直接拼进 `animation`，但除 CSS 关键字外大多不是合法 CSS timing-function；本地应做映射表（例如 `quadEaseIn → cubic-bezier(0.55,0.085,0.68,0.53)` 等），未知/非法 → `linear`，并接受 `linear/ease/ease-in/ease-out/ease-in-out/cubic-bezier(...)/steps(...)`。
- **文字样式**（`initDanmakuTextStyle`）：`font-size: size px`；`font-family: font, PingFangSC, Microsoft Yahei, sans-serif`；`bold → font-weight: bold`；`stroke → text-shadow` 追加四条 `rgb(0,0,0) 1px 0 1px` / `0 1px 1px` / `0 -1px 1px` / `-1px 0 1px`；`shadow → "x px y px blur px color"`；`shine → 4 条 "0px 0px (blur+k*size)px color"`（k=0..3）；`blur → filter: blur(Npx)`；`color`；`rotate/scale → transform`；`transform-origin` 按 anchor。
- **DOM 结构**（捕获的 `online-advanced-stage.html`）：`.danmaku-g-rendered-stage` 内每个弹幕是 `<div class="danmaku-g" data-id="…"><style>@keyframes… .danmaku-g-animation-…{…}</style><pre class="danmaku-g-text" style="…">文本</pre></div>`；`<style>` 放在元素内部（CSP `style-src "self" "unsafe-inline"` 已允许内联 style）。线上用 buffer 复用 DOM 节点（默认 20），暂停/播放靠 stage 上的 `.danmaku-g-paused` / `.danmaku-g-running` 切换 `animation-play-state`。
- **基础 CSS（线上由 JS 注入，本地 player.css 没有）**：

```css
.danmaku-g { line-height:1; position:absolute; display:inline-block; transform-style:preserve-3d; will-change:transform }
.danmaku-g-preview { animation-play-state:running !important }
.danmaku-g-rendered-stage { overflow:hidden; font-family:Microsoft Yahei,STHeiti,Helvetica Neue,Helvetica,Arial,sans-serif; perspective:1000px; -moz-perspective:1000px }
.danmaku-g-paused .danmaku-g { animation-play-state:paused }
.danmaku-g-invisible { visibility:hidden }
.danmaku-g-running .danmaku-g { animation-play-state:running }
.danmaku-g .danmaku-g-text { position:relative; display:inline-block; line-height:1; margin:0; padding:0 }
```

### 2.6 普通弹幕与设置面板（已核实）

- 普通弹幕层直接用 `.danmaku-screen`（absolute、bottom 40px、pointer-events none、overflow hidden、z-index 0）；本地新增 `.danmaku-item` 样式（线上该项由 JS 内联设置，player.css 只有 `.hightlight` 规则）。
- 设置面板结构/类名见 §2.2；`setting-panel-tab-danmaku` 的四个设置块：`.setting-area`、`.setting-font-scale`、`.setting-speed-scale`、`.danmaku-alpha`，每块 `label + .content > ul > li`；`ul li.selected` 红色。
- `.wrap-danmaku-setting .danmaku-info` 宽 120px、左内边距 12px；`.danmaku-setting` 宽 18px、左右 margin 12px；`.danmaku-enabled` 34×18 开关。
- `.input-area` 高 26px、圆角 5、浅灰底；`.wrap-go2login` 默认 `display:none`（线上用内联 `display:block` 显示）；`.danmaku-input-wrap` 默认 `display:none`；`.options-group` 绝对定位在右侧，三个按钮 18×18、margin-right 8px；`.send-btn` 72×26、禁用态灰底 `pointer-events:none`。
- 直播模式（`.container-player.live`）CSS 已隐藏进度/时间/倍速/循环与设置面板部分行；本地若想显示“LIVE”，需在 `player-extra.css` 用 `#ACPlayer .container-player.live .container-controls .time-label { display:inline-flex; align-items:center }` 覆盖。

### 2.7 样本与接口实测

| 项 | 结果 |
| --- | --- |
| `.preview-real` 视频 | `video/4741185/4741185_480p.mp4`，8s（本地播放器显示 0:00/0:08），480×270，quality=480P；part.id=6430725；无 scenes |
| `.preview-real` 弹幕 | 577 条：mode 1:531、4:8、5:38；无 type 字段；time_ms 0..131937；每秒最多 12 条（约 17s），前 8s 约 53 条 |
| API `resourceId=4741185` | result=0，totalCount=0（不能用于回填） |
| API `resourceId=6430725` | result=0，totalCount=592，第 1 页（count=200）196 条，danmakuType=1 为 0 条；普通条目无 `advancedDanmakuExtData` 键 |
| API `resourceId=49102122` / `49127198` | 0 条 |
| 契约 fixture 视频 | `contract/fixtures/data/video/4741185.json`：P1 id=4741185、8s、480P、480×270、有 scenes（VTT+SVG 雪碧图，10s 间隔）；P2 id=4741186、48s、无 video（缺片场景） |
| 契约 fixture 弹幕 | 16 条：mode 1:9、4:2、5:2、6:2、7:1；max time_ms=6400 |
| DPlayer | 本地 1.27.0；npm latest 1.27.1；1.27.1 tarball shasum `2d7bb67b515b29a68edaec906a2904acd277dfd4`；jsdelivr HEAD 200 |
| 线上 DOM 截图 | `online-player-top.png` 2013×1296；`online-player-film-mode.png` 中 `#ACPlayer` 位于 `[0,60,1998,1146]`（顶部导航 60px）；`local-player-current.png` 为当前 DPlayer 状态 |

### 2.8 测试与验证现状

- `npm test` = `test:contract` + `test:sdk-contract` + `test:legacy`；`test:legacy` 用 esbuild 打包 `scripts/legacy-model-tests.ts` 后 node 执行。
- `scripts/test-sdk-contract.mjs` 校验 11 个 schema / 15 个 fixture / 2 个 invalid；`scripts/test-contract.mjs` 校验 `contract/fixtures`（含跨文件一致性）与 6 个 invalid。
- 现有 legacy 测试中弹幕相关只覆盖 `toLegacyDanmaku`/`toDplayerDanmaku` 旧 5 字段（L159-172）；API mock 覆盖 danmaku 空 items 与 schema 不匹配（L264-300）。
- 浏览器验证工具：`node scripts/fixture-server.mjs [port]`（托管 `dist/` + `contract/fixtures`，CSP 同 SDK，含 `.html` fallback 与 Range）；SDK `python -m acfunsdk.saver serve <root> --port 4175`。

## 3. 架构设计

### 3.1 模块划分与职责

```text
src/legacy/player/
  types.ts              # PlayerEngine、PlayerState、PlayerPartProps、PlayerHandle、AdvancedDanmaku、NormalizedAdvancedDanmaku、DanmakuSettings
  enginePreference.ts   # localStorage 偏好 + ?player= 覆盖 + 回退解析（纯函数）
  playerSettings.ts     # 弹幕/播放器设置默认值、读取/保存、校验（纯逻辑）
  danmakuNormal.ts      # 普通弹幕调度/轨道/设置（纯逻辑 + 层控制器）
  danmakuKeyframes.ts   # 高级弹幕 anchor/origin/easing/关键帧生成/文字样式（纯函数）
  danmakuAdvanced.ts    # 高级弹幕校验归一化 + 渲染层控制器（DOM 挂载/同步）
src/components/players/
  NativeEngine.vue      # 原生 <video controls>（含 file: CORS 提示）
  DPlayerEngine.vue     # DPlayer 逻辑抽离（升级 1.27.1）
  AcPlayerEngine.vue    # 复刻 ACPlayer（.container-player 整棵子树：工具栏/面板/弹幕条/弹幕层）
src/components/LegacyPlayer.vue  # 宿主：引擎选择/切换栏/状态迁移/seek 暴露/引擎注册
src/styles/player-extra.css      # 由 compat.css @import；所有覆盖/新增样式（#ACPlayer 前缀）
```

| 模块 | 职责 | 不做什么 |
| --- | --- | --- |
| `types.ts` | 共享类型与接口契约 | 无运行时逻辑 |
| `enginePreference.ts` | `readEnginePreference()`/`writeEnginePreference()`/`resolvePlayerEngine()`；`?player=` 只读不落盘 | 不碰 DOM/组件 |
| `playerSettings.ts` | 默认值、localStorage 读写、数值 clamp、损坏数据回退 | 不直接改播放器 |
| `danmakuNormal.ts` | 普通弹幕筛选、时间索引、轨道分配、rAF 渲染、seek 重建、设置应用 | 不处理高级弹幕 |
| `danmakuKeyframes.ts` | `anchorOffset`、`transformOrigin`、`normalizeEasing`、`buildKeyframes`、`advancedTextStyle` | 不碰 DOM（除纯字符串） |
| `danmakuAdvanced.ts` | `normalizeAdvancedDanmaku`（对象/JSON 字符串）、`AdvancedDanmakuLayer`（挂载/活跃窗口/暂停/seek/倍速/销毁/设置） | 不解析普通弹幕 |
| `AcPlayerEngine.vue` | DOM 结构、工具栏/面板/快捷键/全屏/观影/PiP、弹幕层接入、状态暴露 | 不负责引擎选择（宿主做） |
| `DPlayerEngine.vue` | 封装 DPlayer（apiBackend、switchVideo、scenes 预览、seek、getState/applyState） | 不渲染 ACPlayer 控制栏 |
| `NativeEngine.vue` | `<video controls>` + poster + source + file: 提示 | 不支持弹幕/缩略图 |
| `LegacyPlayer.vue` | 引擎解析、切换栏、状态迁移、`seek`、`next` 转发 | 不直接实现播放器 UI |

### 3.2 类型与接口（草案）

```ts
// src/legacy/player/types.ts
export type PlayerEngine = "acplayer" | "dplayer" | "native";

export interface PlayerState {
  currentTime: number;
  paused: boolean;
  volume: number;
  muted: boolean;
  playbackRate: number;
  loop: boolean;
}

export interface AdvancedPoint {
  pos?: { x?: number; y?: number; z?: number };
  rotate?: { x?: number; y?: number; z?: number };
  scale?: { x?: number; y?: number; z?: number };
}
export interface AdvancedFrame {
  from: AdvancedPoint;
  to: AdvancedPoint;
  timingFunction?: string;
  staticTime?: number;
  moveTime?: number;
}
export interface AdvancedWordStyle {
  font?: string; size?: number; bold?: boolean; stroke?: boolean; color?: string;
  blur?: number;
  shadow?: { x?: number; y?: number; color?: string; blur?: number } | null;
  shine?: { color?: string; blur?: number; size?: number } | null;
}
export interface AdvancedDanmaku {
  id?: string; content: string; contentType?: 0 | 1;
  startTime?: number; durationTime?: number; zIndex?: number; anchor?: number;
  wordStyle?: AdvancedWordStyle; animationFrames?: AdvancedFrame[];
  rotate?: { x?: number; y?: number; z?: number };
  scale?: { x?: number; y?: number; z?: number };
}

export interface NormalizedAdvancedDanmaku {
  id: string; content: string; contentType: 0 | 1;
  startTime: number; durationTime: number; zIndex: number; anchor: number;
  wordStyle: Required<Pick<AdvancedWordStyle, "font" | "size" | "bold" | "stroke" | "color">> & {
    blur: number; shadow: { x: number; y: number; color: string; blur: number } | null;
    shine: { color: string; blur: number; size: number } | null;
  };
  animationFrames: NormalizedFrame[];
  rotate: { x: number; y: number; z: number };
  scale: { x: number; y: number };
}

export interface DanmakuSettings {
  enabled: boolean; opacity: number; fontScale: number; speedScale: number;
  area: 25 | 50 | 75 | 100;
}
export interface PlayerSettings { autoPlay: boolean; autoNext: boolean }

export interface PlayerHandle {
  seek(seconds: number): void;
  getState(): PlayerState;
  applyState(state: PlayerState): void;
  getVideo(): HTMLVideoElement | null;
}

export interface PlayerPartProps {
  videoUrl: string | null; posterUrl: string | null;
  danmaku: LegacyDanmakuItem[] | null; scenes: ScenesLike | null;
  videoWidth: number | null; videoHeight: number | null;
  sourceUrl: string; errorText: string;
  qualityLabel: string | null; nextLabel: string | null; isLive: boolean;
  autoplay: boolean; autoNext: boolean;
}
```

`LegacyDanmakuItem` 扩展为：`danmakuId: string; userId: string; position: number; body: string; mode: number; color: number; size: number; type: number; advanced: AdvancedDanmaku | null`（`type` 默认 0）。

### 3.3 数据流

```text
SDK AcDanmaku.danmaku_data
  → danmaku_to_contract()  [保留 type=danmakuType(0/1) + advanced=parse(advancedDanmakuExtData)]
  → data/<type>/<id>.<part>.danmaku.json
  → client.parseDanmakuItem()  [保留 type/advanced，非法降级]
  → data.toLegacyDanmaku()     [LegacyDanmakuItem[]]
  → LegacyPlayer(props.danmaku)
      ├─ AcPlayerEngine:
      │    ├─ type===1 → danmakuAdvanced.normalize → AdvancedDanmakuLayer（CSS keyframes）
      │    └─ type!==1 → danmakuNormal.NormalDanmakuLayer（rAF + video.currentTime）
      ├─ DPlayerEngine: toDplayerDanmaku(filter type===1) → DPlayer 弹幕
      └─ NativeEngine: 不显示弹幕
```

### 3.4 引擎偏好与回退矩阵

`resolvePlayerEngine({ preferred, isFile, hasVideo, dplayerAvailable })`：

| 条件 | 结果 | 提示 |
| --- | --- | --- |
| `isFile === true` | `native` | 切换栏禁用；保留 CORS 提示（无法 fetch 弹幕） |
| `hasVideo === false` | `null`（不渲染引擎） | 显示缺片提示 `该分段暂无可播放的视频文件…` |
| `preferred === "dplayer"` 且 `dplayerAvailable === false` | `native` | 状态文字“DPlayer 脚本不可用，已回退浏览器原生” |
| `preferred` 为非法值/存储损坏 | `acplayer` | 无 |
| `?player=acplayer/dplayer/native` | 合法时本页覆盖（不写 localStorage） | 无；非法值忽略 |
| 默认 | `acplayer` | 无 |

`readEnginePreference()` 读 `localStorage["acsaver.playerEngine"]`（try/catch，SSR/隐私模式安全）；`writeEnginePreference()` 写；查询参数只由宿主解析后传入 `preferred`。

## 4. 数据契约与 SDK（Phase 1 细化）

### 4.1 契约字段（3 份 schema 同步）

需要同步的文件：

1. `acfunsdk/docs/saver-contract/schemas/danmaku.schema.json`（SDK 源）；
2. `acsaver-ui/contract/sdk/schemas/danmaku.schema.json`（vendor 副本）；
3. `acsaver-ui/contract/schemas/danmaku.schema.json`（前端 fixture 校验，draft-07）。

`items[].properties` 增加（保持可选、向后兼容）：

```json
{
  "type": { "enum": [0, 1], "default": 0 },
  "advanced": { "type": "object" }
}
```

- 普通弹幕：SDK 输出 `type: 0`，不写 `advanced`（或省略）。旧文件无 `type` → 前端默认 0。
- 高级弹幕：`type: 1`，`advanced` 为解析后的对象（仅当 `danmakuType==1` 且 `advancedDanmakuExtData` 可解析为 dict 时写入；否则前端跳过该条）。
- `mode`：SDK schema 保持 integer；前端 schema 保留枚举 `[1,4,5,6,7]`（`invalid/danmaku-bad-mode.json` 的 mode 99 仍应被拒绝）。
- `text` 仍必填（高级弹幕可为空字符串）；`color`/`size` 保持必填并沿用默认值。
- 同步 fixture：SDK `tests/fixtures/saver_contract/danmaku.json` 增加一条普通（显式 `type:0`）与一条高级样例；前端 `contract/sdk/fixtures/danmaku.json` 同步；前端 `contract/fixtures/data/video/4741185.0.danmaku.json` 追加高级样例（见 §4.5）。
- 更新 `acfunsdk/docs/saver-data-contract.md` L38 的弹幕条目说明。

### 4.2 `danmaku_to_contract` 规范（`acfunsdk/saver/download.py` L185-208）

伪代码：

```python
def danmaku_to_contract(raw_list: list | None) -> list[dict]:
    out = []
    for item in raw_list or []:
        if not isinstance(item, dict):
            continue
        try:
            time_ms = int(item.get("position", item.get("time_ms", 0)) or 0)
            mode = int(item.get("mode", 1) or 1)
            color = int(item.get("color", 16777215) or 16777215)
            size = int(item.get("size", 25) or 25)
            dm_type = int(item.get("danmakuType", 0) or 0)
        except (TypeError, ValueError):
            continue
        if dm_type not in (0, 1):
            dm_type = 0
        text = item.get("body", item.get("text", ""))
        text = "" if text is None else str(text)
        entry = {"time_ms": time_ms, "mode": mode, "color": color, "size": size, "text": text, "type": dm_type}
        if dm_type == 1:
            raw = item.get("advancedDanmakuExtData")
            adv = None
            if isinstance(raw, str) and raw.strip():
                try:
                    adv = json.loads(raw)
                except (ValueError, TypeError):
                    adv = None
            elif isinstance(raw, dict):
                adv = raw
            if isinstance(adv, dict):
                entry["advanced"] = adv
        out.append(entry)
    return out
```

边界：`advancedDanmakuExtData` 缺失/None/`"{}"`/非法 JSON → 不写 `advanced`；普通条目即使带 `advancedDanmakuExtData` 也不保留；`danmakuType` 非 0/1 → 按 0；`time_ms` 为负时保持原值（前端 clamp ≥ 0）；不做内容清洗（前端渲染时校验/转义）。

### 4.3 回填命令 `backfill-danmaku`（SDK，独立于内容下载）

CLI：`python -m acfunsdk.saver backfill-danmaku <root> [--dry-run] [--limit N] [--json] [--type video|bangumi|all]` + `_add_acer_args(p)`（`--cookie-dir/--loading/--proxy/--timeout`）。默认 `--type all` = video+bangumi。

实现位置：`acfunsdk/saver/danmaku_backfill.py`（仿 `avatars.py` 的 `backfill_comment_avatars`），CLI 接入 `cli.py`（`_cmd_backfill_danmaku` + parser，`main()` 捕获异常返回 1）。

算法：

1. 遍历 `root/data/{video,bangumi}/*.json`（排除 `*.comments.json`/`*.danmaku.json`）；`library.read_json` 读取，非法/非 dict 记 warning 跳过。
2. 对每个 detail 的 `parts[]`：要求 `part.get("danmaku")` 非空且 `part.get("id")` 可转 int（视频 part id 是分 P 视频 id，例如 6430725；不是 detail id）。校验 `danmaku` 是安全的相对路径（`data/` 开头、`.danmaku.json` 结尾、无 `..`/`\`），解析目标路径。
3. 收集任务 `(detail_type, detail_id, part_index, part_id, danmaku_rel, old_items)`；`--limit N` 取排序后的前 N 个。
4. `--dry-run`：不创建 `Acer`；报告 `files_to_process / items_before / missing_part_id / zero?`。
5. 实际运行：`acer = _make_acer(args)`；对每个任务 `AcDanmaku(acer, int(part_id), parent=None)` → 取 `danmaku_data` → `danmaku_to_contract`。
6. 结果为空列表 → 记 `zero_result` + warning（保留原文件，不覆盖）；结果非空 → 构造 `{schema:1, type, id, part: part_index, items}`；与旧 `items` 深度相等则跳过写盘（`unchanged`），否则 `library.atomic_write_json` 原子写（`updated`）。
7. 报告字段：`ok, dry_run, root, files, updated, unchanged, zero_result, failed, items_before, items_after, advanced_items, warnings`；`ok = failed == 0`；退出码 0/1。
8. 串行执行（不并发），避免触发接口限流；`--timeout` 透传 Acer。

**为什么不用页面对象**：`AcDanmaku(acer, video_id, parent)` 的 `_get_all_danmaku` 只依赖 `acer` 与 `video_id`，`parent` 仅在发送时用；保存的 `part.id` 即分 P 视频 id，无需重新抓详情页（更快、更少请求）。

**测试**：mock `AcDanmaku`（monkeypatch 模块内引用）→ dry-run 不实例化 Acer；正常写回并保留 `part`/`type`/`id`；返回 0 条时旧文件不变；`--limit`；live 文件被忽略；`part.id` 非数字跳过；写回文件通过 schema 校验。

### 4.4 前端解析层

- `src/api/types.ts`：`DanmakuItem` 增加 `type?: number; advanced?: AdvancedDanmaku | null`（`AdvancedDanmaku` 定义见 §3.2；可放 `types.ts` 或 `legacy/player/types.ts`，避免 API 层依赖 legacy，建议放 `api/types.ts` 并从 player types re-export）。
- `src/api/client.ts::parseDanmakuItem`：`type = Number(obj.type) === 1 ? 1 : 0`；`advanced`：对象直接用；字符串则 `JSON.parse`（try/catch）；否则 null；不抛错。
- `src/legacy/data.ts::toLegacyDanmaku`：映射 `danmakuId: String(i)`（契约暂无弹幕 id 字段，沿用索引）、`userId: ""`、`position: item.time_ms`、`body: item.text`、`mode: item.mode`、`color: item.color`、`size: item.size`、`type: item.type ?? 0`、`advanced: item.advanced ?? null`。
- `toDplayerDanmaku`：先 `filter(item => item.type !== 1)`；其余映射保持现状（2/5→1 顶部，3/4→2 底部，其余 0 滚动）。
- `createParts` / 番剧 parts 增加 `videoQuality: part.video?.quality ?? null`；`buildLiveView` sessions 增加 `videoQuality: null`。

### 4.5 Phase 1 测试用例与验收

| 用例 | 位置 | 期望 |
| --- | --- | --- |
| 普通条目转换 | `tests/test_saver_core.py` | 输出含 `type:0`，无 `advanced`；默认值/非法数值行为与旧版一致 |
| 高级条目转换（JSON 字符串） | 同上 | `type:1` + `advanced` dict 原样保留 |
| 高级条目 `advancedDanmakuExtData` 缺失/非法 JSON/`"{}"`/非 dict | 同上 | 不写 `advanced`；不抛异常 |
| `danmakuType=2` / 字符串数字 | 同上 | 0/1 的字符串数字可接受；其它值按 0 处理 |
| 回填 dry-run / 写回 / 0 条保留 / limit / live 跳过 / 非法 part.id | 同上或新文件 | 见 §4.3 |
| schema 校验新 fixture（SDK + 前端 + vendor） | `pytest tests/test_saver_contract.py`、`npm run test:contract`、`npm run test:sdk-contract` | 全部通过；`invalid/danmaku-bad-mode.json` 仍被拒绝 |
| 前端解析保留 type/advanced、字符串容错、非法降级 | `scripts/legacy-model-tests.ts`（mock fetch） | 通过 |
| `toDplayerDanmaku` 过滤高级弹幕 | 同上 | 输出条数减少且 type 映射不变 |
| `videoQuality` 映射（video/bangumi/live） | 同上 | 480P / 480P / null |
| 旧弹幕文件（无 type/advanced） | 同上 | 视为普通弹幕，正常渲染 |

## 4A. 待确认项（影响后续实现，请先确认或接受默认值）

| # | 问题 | 默认建议 | 若改变的影响 |
| --- | --- | --- | --- |
| 1 | 默认引擎用复刻 `acplayer`？ | 是 | 若默认 DPlayer，复刻引擎入口/测试优先级调整 |
| 2 | DPlayer 保留并升级 1.27.1？ | 是 | 不保留则 Phase 2 少一个引擎，但需移除 index.html 脚本 |
| 3 | 画中画作为复刻引擎新增按钮？ | 是 | 不做则省一个按钮/样式 |
| 4 | `contentType=1` Base64 图片弹幕是否支持？ | 支持安全白名单（`data:image/(png/jpeg/jpg/gif/webp);base64,`，≤1MB），非法跳过 | 若只支持文本，图片弹幕跳过（与线上 DOM 渲染器现状一致） |
| 5 | 回填是否只处理 video/bangumi？ | 是（live 无高级弹幕） | 若包含 live，需要按 session 映射 resourceId，接口不适用 |
| 6 | 弹幕设置一期范围（开关/不透明度/字号/速度/显示区域）？ | 是；屏蔽设置 tab 置灰说明 | 若一期不做屏蔽 tab，可只渲染弹幕设置 tab |
| 7 | 自动播放默认值？ | 关闭（浏览器策略更稳），设置面板可开 | 若默认开启，切 P 后可能被浏览器拦截需提示 |
| 8 | 分P连播默认开启？ | 是 | 关闭则播完只显示重播 |

## 5. 前端播放器（Phase 2–4 细化）

### 5.1 宿主 `LegacyPlayer.vue`

**props（保留现有 + 新增）**：`videoUrl, posterUrl, danmaku, sourceUrl, errorText, scenes, videoWidth, videoHeight` + `qualityLabel?: string | null`、`nextLabel?: string | null`、`isLive?: boolean`（默认 false）。

**emits**：`next`（无参）。**expose**：`seek(seconds)` 保持；额外暴露 `getEngine(): PlayerEngine`、`getVideo(): HTMLVideoElement | null`（便于验证/调试，不要求视图使用）。

**模板骨架**：

```html
<div class="player-box" id="player-box" :class="{ 'single-part': !nextLabel }">
  <div id="player">
    <div id="ACPlayer">
      <!-- 引擎组件根节点均为 .container-player > .container-video -->
      <AcPlayerEngine v-if="engine === 'acplayer' && videoUrl" :key="'ac'" ... />
      <DPlayerEngine  v-else-if="engine === 'dplayer' && videoUrl" :key="'dp'" ... />
      <NativeEngine   v-else-if="videoUrl" :key="'native'" ... />
      <div v-if="!videoUrl" class="legacy-player-missing">该分段暂无可播放的视频文件<span v-if="errorText">：{{ errorText }}</span></div>
    </div>
  </div>
  <div class="player-engine-bar">…</div>
</div>
```

- 保留 `.player-box > #player > #ACPlayer` 外层（页面 CSS 依赖 `#player` 的 padding-bottom 与 `#ACPlayer` 的绝对定位）。
- 引擎组件渲染完整 `.container-player`（含 `.container-video`）子树；这样 ACPlayer 可以把 `data-bind-attr`、`.film-mode`、`.live` 加在自己的根节点上。
- `.player-engine-bar` 放在 `#player` 之后、`.player-box` 内（`#player` 高度为 0 + padding-bottom，所以切换栏紧跟播放器下方）。
- `videoUrl` 为空时渲染缺片提示（沿用 `.legacy-player-missing`）；`file:` 时强制 native，切换栏禁用并显示 CORS 提示。

**引擎解析**：

```ts
const isFile = typeof window !== "undefined" && window.location.protocol === "file:";
const queryEngine = new URLSearchParams(window.location.search).get("player"); // 合法才用，不写 localStorage
const dplayerAvailable = () => typeof (globalThis as any).DPlayer === "function";
const engine = ref<PlayerEngine>(resolvePlayerEngine({ preferred: queryEngine || readEnginePreference(), isFile, hasVideo: !!props.videoUrl, dplayerAvailable: dplayerAvailable() }));
```

注意：`dplayerAvailable` 在解析时求值；若脚本在之后才可用（同步脚本已在 index.html 加载，正常不会），在 `DPlayerEngine` 创建失败时由宿主回退 native 并提示。

**切换引擎（点击切换栏）**：

1. 目标 === 当前引擎 → 忽略。
2. 从当前引擎组件 ref 取 `getState()`（`currentTime/paused/volume/muted/playbackRate/loop`）；无 ref 时从 `getVideo()` 读取。
3. `writeEnginePreference(target)`；`engine.value = target`（只写 localStorage，`?player=` 覆盖不持久化）。
4. `await nextTick()`；新引擎挂载（Vue `:key` 保证旧组件先卸载：DPlayer `dp.destroy()`；ACPlayer 清理 rAF/监听/全屏/PiP/body class/backdrop；原生移除 video）。

## 12. 实施结果（2026-12-31）

**完成范围（Phase 0–5 全部落地）**：

- **Phase 1 数据与契约**：`acfunsdk/saver/download.py::danmaku_to_contract` 保留 `type`（`danmakuType` 0/1）与 `advanced`（`advancedDanmakuExtData` 解析）；新增 `acfunsdk/saver/danmaku_backfill.py` 与 `backfill-danmaku` CLI（dry-run / limit / type / json / 0 条保留 / 幂等 / 使用 `parts[].id`）；SDK、前端 `contract/schemas` 与 `contract/sdk` 三份 schema + fixture 同步（新增高级弹幕样例与 Base64 图片样例）；前端 `DanmakuItem`/`parseDanmakuItem`/`LegacyDanmakuItem`/`toLegacyDanmaku` 保留字段，`toDplayerDanmaku` 过滤 `type===1`；`createParts`/番剧 parts/live sessions 增加 `videoQuality`。
- **Phase 2 三引擎框架**：新增 `src/legacy/player/{types,enginePreference,playerSettings}.ts`；`LegacyPlayer.vue` 改为宿主（引擎解析/`?player=`/localStorage、切换栏、状态迁移、`seek`/`next`、DPlayer 失败回退 native）；新增 `NativeEngine.vue`、`DPlayerEngine.vue`（DPlayer 升级 1.27.1，sha256 `930AA94317D71F1459823CDA409DA8453078AF00FE405027C67932445EC997E8`）；`VideoView/BangumiView/LiveView` 接线 `qualityLabel/nextLabel/@next/isLive`，视频页 `#main.single-part` 按分 P 数动态添加。
- **Phase 3 复刻播放器**：`AcPlayerEngine.vue` 完整 DOM（`.container-player > .container-video > video + .danmaku-screen + .danmaku-g-rendered-stage + .container-plugins-inner > .container-controls > .control-bar-top + .control-bar-bottom + .video-status`）；播放/下一P/时间/进度条 + scenes 雪碧图预览/只读清晰度/倍速/音量/循环/设置（连播+自动播放，变声与滤镜置灰）/观影模式（top 60px、backdrop、body 锁滚动、结束层）/网页全屏/桌面全屏/画中画/键盘快捷键/只读弹幕条与设置面板/toast；`player-extra.css` 补齐 `player.css` 三条布局差异（`bottom:40px` 等）、高级/普通弹幕样式、PiP 图标、观影模式页面级样式、切换栏样式。
- **Phase 4 弹幕引擎**：`danmakuNormal.ts`（rAF + `video.currentTime` 调度、轨道分配、mode 1/4/5/6/7、seek 重建、设置即时生效）；`danmakuKeyframes.ts`（九宫格 anchor/origin、easing 白名单与映射、staticTime+moveTime 关键帧、文本样式）；`danmakuAdvanced.ts`（归一化/clamp/安全限制/Base64 图片白名单、活跃窗口、暂停/seek/倍速同步、CSS 长属性避免暂停被 inline 覆盖）；`player-extra.css` 补 `.danmaku-g*` 基础样式。
- **Phase 5 验证与文档**：前端 `npm test`（contract/sdk-contract/legacy 全过）、`npm run typecheck`、`npm run build`、`npm run manifest:zip`；SDK `pytest -m 'not integration'`（308 passed）、ruff（All checks passed）、mypy（变更文件无错误；仓库其它文件存在既有历史告警）；ego 浏览器验证 fixture 4174 与 `.preview-real` 4175（布局/弹幕/高级弹幕/暂停/seek/设置/全屏/观影/PiP/引擎切换/下一P/直播/1024 宽度/控制台 0 error）；测试账号回填 `.preview-real` 临时副本（577 条，updated=1 → 再次 unchanged=1）；README、`docs/online-prototype-diff.md` §10、`docs/player-research.md`、SDK README/CHANGELOG 更新。

**实现备注 / 已知限制**：

- 桌面全屏在 ego 无头环境被 `requestFullscreen()` 拒绝（按钮提示“当前环境不支持桌面全屏”），代码路径与 `fullscreenchange` 同步已实现，需真实浏览器手势人工复核；画中画实测可进入/退出。
- 高级弹幕 `contentType=1` 按默认安全白名单支持（线上 DOM 渲染器未实现该分支）；如要求严格一致可改为跳过（§4A #4）。
- 旧资料库（无 `type`/`advanced`）按普通弹幕处理；回填命令对接口返回 0 条的视频保留原文件并记 warning。
- 测试文件：`acfunsdk/tests/test_saver_danmaku.py`；前端 `scripts/legacy-model-tests.ts` 新增播放器/弹幕纯逻辑用例。

5. 等新引擎 `ready`（video `loadedmetadata` 或 `nextTick` 后一帧）→ `applyState(state)`：设置 `currentTime`（clamp 到 duration）、`volume/muted/playbackRate/loop`；若 `!state.paused` 调 `video.play().catch(() => toast("浏览器阻止自动播放，请点击播放"))`。
6. 切换过程中不自动发远程请求（视频同源 `videoUrl`，由浏览器缓存/重新加载）。

**分 P / 换源（同一引擎内 `videoUrl` 变化）**：

- 宿主把新 `videoUrl` 传给当前引擎；引擎负责切换（ACPlayer 重新 `load()` + 清空弹幕并重建；DPlayer `switchVideo`；native 改 `<source>`/`src` 并 `load()`）。
- 切 P 后 `currentTime` 归 0；若 `playerSettings.autoPlay` 为 true 且用户之前处于播放状态 → 尝试 `play()`（失败 toast）；否则保持暂停。
- 若新 part 没有视频（`videoUrl=null`）→ 显示缺片提示，卸载引擎；再切回有视频的 part 时按当前引擎重建（状态重置）。

**清理（onBeforeUnmount）**：移除 window 键盘监听；若 `document.pictureInPictureElement === video` → `document.exitPictureInPicture().catch(()=>{})`；若 `document.fullscreenElement === containerEl` → `document.exitFullscreen().catch(()=>{})`；移除 `body` 上的 `film-mode-lock`/`web-fullscreen-lock` 与 backdrop 元素；`cancelAnimationFrame`；清空 `video.src`/`load()`（防止继续播放）。

**切换栏 `.player-engine-bar` 规格**：

```html
<div class="player-engine-bar" role="group" aria-label="播放器引擎">
  <span class="pe-label">播放器：</span>
  <button v-for="e in ENGINES" :key="e" type="button" class="pe-btn" :class="{ active: engine === e }"
          :aria-pressed="engine === e" :disabled="barDisabled" @click="switchEngine(e)">{{ ENGINE_LABELS[e] }}</button>
  <span class="pe-quality">清晰度：{{ qualityText }}</span>
  <span class="pe-hint">{{ hintText }}</span>
</div>
```

- 标签：`复刻 ACPlayer` / `DPlayer` / `浏览器原生`；`qualityText`：`isLive ? "直播" : qualityLabel || (videoWidth && videoHeight ? `${videoWidth}×${videoHeight}` : "本地")`。
- `hintText`：`file:` → “file:// 模式仅支持原生播放（跨域限制无法加载弹幕）”；DPlayer 缺失回退 → “DPlayer 脚本不可用，已回退浏览器原生”；否则空。
- `barDisabled = isFile`；样式见 §5.10。

### 5.2 NativeEngine / DPlayerEngine

**NativeEngine.vue**：

- 根 `.container-player.native-engine > .container-video > video[controls][playsinline][preload=auto][poster][src]`；`@play/@pause/@ended` 同步宿主状态（可选）；`defineExpose({ seek, getState, applyState, getVideo })`。
- `file:` 时在视频下方/底部显示 CORS 提示（保留现有文案与链接），非 `file:` 不显示；不支持弹幕/缩略图。
- `player-extra.css`：`#ACPlayer .container-player.native-engine .container-video video { height: 100%; }`（原生铺满整个 #player 区域，不留 40px 空条）。

**DPlayerEngine.vue**：

- 从 `LegacyPlayer.vue` 抽离：`apiBackend`（read 返回普通弹幕副本，send 报只读）、`new DPlayer` 参数同现状（见 §2.1）、`switchVideo`、`syncDanmaku`（`toDplayerDanmaku` 已过滤高级）、`updateThumbnails`（`buildScenesThumbnails` → `.dplayer-bar-preview` 背景图）、`seek`、`getState/applyState`。
- 根 `.container-player.dplayer-engine > .container-video > div#localPlayer` + `.container-plugins-inner > .container-controls > .control-bar-bottom` 提示条（“DPlayer 引擎 · 本地只读弹幕”；`file:` 时显示 CORS 提示）。提示条沿用 `player.css` 的 `.control-bar-bottom`（需 `#ACPlayer` 的 `bottom:40px` 修复）。
- `#localPlayer.dplayer { height: calc(100% - 40px) }` 与 `.dplayer video { height:100%!important }` 已在 `video.css` L3029-3035，保留。
- 注意：`.container-player` 本地基础样式有 `background:white; font-size:12px; user-select:none` 等，对 DPlayer 无副作用；`#localPlayer` 仍作为 DPlayer 容器 id（现有 CSS/脚本依赖）。
- 构造失败（`typeof DPlayer !== "function"` 或抛错）→ `emit("engine-failed")`，宿主回退 native 并提示。
- DPlayer 1.27.1 升级：替换 `public/assets/js/DPlayer.min.js` 与 `.map`（若保留 map），记录文件 sha256；`index.html` 引用不变；`README.md` 版本说明更新。

### 5.3 AcPlayerEngine.vue DOM 结构

根节点：`<div class="container-player" :class="{ live: isLive, 'film-mode': filmMode }" :data-bind-attr="fullscreenAttr">`，其中 `fullscreenAttr` 为 `"web"`/`"screen"`/`null`（`filmMode` 时不设）。内部：

```html
<div class="container-video" ref="videoBox">
  <video ref="video" playsinline preload="auto" :poster="posterUrl || undefined" :src="videoUrl || undefined"
         @click="togglePlay" @dblclick="toggleFullscreen" @play="onPlay" @pause="onPause" @ended="onEnded"
         @timeupdate="onTime" @progress="onProgress" @loadedmetadata="onMeta" @durationchange="onMeta"
         @ratechange="onRate" @volumechange="onVolume" @enterpictureinpicture="onPipEnter" @leavepictureinpicture="onPipLeave">
  </video>
  <div class="danmaku-screen" ref="normalLayer"></div>
  <div class="danmaku-g-rendered-stage danmaku-g-paused" ref="advancedStage"></div>
  <div class="container-plugins-inner">
    <div class="container-controls">
      <!-- .control-bar-top：完整结构见 §2.4，按需加入 .tip-* 与 .pip -->
      <!-- .control-bar-bottom：完整结构见 §2.4 -->
      <div class="video-status" data-bind-key="playStatus" :data-bind-attr="statusAttr"></div>
    </div>
  </div>
  <div class="player-toast" v-if="toastText">{{ toastText }}</div>
  <div class="film-end" v-if="ended && filmMode"> … 重播 / 下一P … </div>
</div>
```

- `.danmaku-g-rendered-stage` 的 CSS 需要本地补 `position:absolute; top:0; left:0; right:0; bottom:40px; pointer-events:none; z-index:1`（线上 JS 只设了宽高；本地以 CSS 定位并用 `clientWidth/clientHeight` 作为 stageSize）。
- `.video-status` 放在 `.container-controls` 内（线上结构），`data-bind-attr` 取 `play|pause|stopped`。
- 所有 `.tip-*` 文案元素都要存在（CSS hover 才显示）：`.tip-loop`、`.tip-setting`、`.tip-film-model`、`.tip-fullscreen`、`.tip-danmaku-enabled`、`.tip-pip`；内容随状态切换。
- `data-bind-attr` 汇总：`.container-player`（web/screen）、`.control-bar-top`（showTopBar true/false）、`.wrap-progress`（focusProgress true/false）、`.btn-play .btn-span`（play/其它）、`.volume`（large/small/muted）、`.loop .btn-span`（true/false）、`.film-model .btn-span`（true/false）、`.fullscreen-web .btn-span`（web）、`.fullscreen-screen .btn-span`（screen）、`.setting`/`.danmaku-setting`/`.danmaku-style`/`.face-text`（show-panel class）、`.danmaku-enabled`（true/false）、`.video-status`（play/pause/stopped）。

### 5.4 工具栏、面板与快捷键规格

| 功能 | DOM / 交互 | 状态与边界 |
| --- | --- | --- |
| 播放/暂停 | 点击 `.btn-play` 或视频单击；`video.play()/pause()` | `.btn-play .btn-span[data-bind-attr]`：播放中 `play`，暂停/结束 `pause`/`stopped`；`video-status`：播放中 `play`，暂停 `pause`，结束 `stopped`；`play()` 被拒 → toast |
| 下一 P | 传入 `nextLabel` 时显示 `.btn-next-part`；点击 emit `next`；`.info-next-part` 显示 `nextLabel`（图片可选 poster） | 无 `nextLabel` 时 `v-if` 不渲染；`disabled` 类 + `pointer-events` 禁用（CSS `.disabled .control-btn` 已有）；播放中悬停显示 `.info-next-part` |
| 时间 | `.time-label`：`mm:ss / mm:ss`；直播：`LIVE` | `duration` 非有限/NaN → `00:00`；`timeupdate` + rAF 更新；`live` 时额外 CSS 显示 time-label |
| 进度条 | `.wrap-progress` 点击/拖动 seek；hover/拖动显示 `.time-tip`、`.sign`、`.pro-handle`；`pointerdown` 捕获 + `pointermove/up`；`pro-current` 宽度、`loaded` 宽度（buffered end / duration） | 直播隐藏（CSS）；拖动时 `wrap-progress[data-bind-attr="true"]`，松手 seek；拖动中不跟随 timeupdate 覆盖；`duration=0` 不除零 |
| 清晰度 `.quality` | 只读文本；不渲染 `.quality-panel`；`title="当前视频清晰度（本地仅保存一种清晰度，不支持切换）"`；直播 `title="直播"` | 文本：`qualityText`（见 §5.1）；`cursor: default`；`user-select: none` |
| 倍速 `.speed` | 点击/悬停展开 `.speed-panel`；`li[data-val]`：2.0/1.5/1.25/1.0/0.75/0.5；点击设 `video.playbackRate`；`ratechange` 同步选中项与文本（1.0x 显示“倍速”，其它显示 `1.5x` 等） | 面板互斥；`.selected` 类；`playbackRate` 变化同时触发弹幕层重建（普通 rAF 自动适配；高级层按新倍速重建） |
| 音量 `.volume` | hover/点击显示 `.volume-panel`；`.volume-icon` 点击静音/恢复；竖向滑块 `pointerdown/move/up` 计算 0–100；`volumechange` 同步 `data-bind-attr`（muted/small/large）与滑块位置/百分比 | `volume=0` 视为 muted 图标（但保留 muted 状态）；滑块 `bottom` 与轨道 `height` 按百分比内联 |
| 循环 `.loop` | 点击切换 `video.loop`；`.btn-span[data-bind-attr]` true/false；`tip-loop`：“打开洗脑循环”/“关闭洗脑循环” | 切 P 保持 loop 值（同一 video 元素属性不重置） |
| 设置 `.setting` | 点击切换 `.setting.show-panel`；面板 `.setting-panel-content` 行：分P连播（`.control-checkbox[data-bind-attr]`）、自动播放（同）；鬼畜变声/视频滤镜：置灰文本“本地资料库不支持” | 仅一个面板同时打开；`show-panel` 时隐藏 `.tip-setting`（CSS 已有）；设置变化 emit/持久化（`playerSettings`） |
| 观影模式 `.film-model` | 切换 `filmMode`；加 `body.film-mode-lock` + `<Teleport to="body">` 的 `.film-mode-backdrop`；`.container-player.film-mode` 固定定位（top 60px）；`tip`“进入观影模式/退出观影模式”；Esc 退出；进入时退出网页全屏/桌面全屏 | 播完显示 `.film-end` 层（重播 + 下一 P，可选）；退出时移除 body class/backdrop；卸载时清理；header 高 60px、z-index 10 |
| 网页全屏 `.fullscreen.fullscreen-web` | 切换 `data-bind-attr="web"`（`container-video` fixed 全屏 z-index 1000）；`tip`“进入网页全屏/退出网页全屏”；Esc/再点退出；进入时退出观影/全屏；`body.web-fullscreen-lock` 锁滚动 | `data-bind-attr` 仅一个值（web/screen 互斥）；退出全屏元素时同步 |
| 桌面全屏 `.fullscreen.fullscreen-screen` | `containerEl.requestFullscreen()`；`fullscreenchange` 同步 `data-bind-attr="screen"`；Esc 由浏览器处理；进入时退出观影/网页全屏；`tip`“进入桌面全屏/退出桌面全屏” | `requestFullscreen` 失败（不支持/无手势）→ toast；`document.fullscreenElement` 比较用根 `.container-player` |
| 画中画 `.pip` | `video.requestPictureInPicture()` / `document.exitPictureInPicture()`；监听 `enterpictureinpicture`/`leavepictureinpicture` 更新 `.active` 与 tip“画中画/退出画中画”；不支持（`!document.pictureInPictureEnabled`）时隐藏按钮 | PiP 小窗只显示视频画面，不显示弹幕层（说明写进 tip/title） |
| 面板互斥 | `openPanel: "speed" / "volume" / "setting" / "danmaku-setting" / "style" / "face-text" / null`；点击外部/其它按钮/视频区域关闭；Esc 优先关面板再退全屏/观影 | 点击面板内部不关闭（`@click.stop`）；hover 面板（CSS）与点击 class 并存 |
| 控制栏显隐 | `.control-bar-top` 默认 `opacity:0`；在视频区域 `pointermove`/点击/暂停/打开面板时设 `data-bind-attr="true"` 并重置 2.5s 空闲定时器；`mouseleave` 清除 | web/screen/film 模式：`data-bind-attr="false"` 会同时隐藏 bottom bar（CSS L562），空闲时按 false 处理；普通模式 bottom bar 始终显示 |
| 键盘（仅 acplayer） | 输入框聚焦或 `e.target` 为 input/textarea/select/contenteditable 或带 Ctrl/Meta/Alt 时忽略；Space/K 播放暂停；←/→ ±5s；↑/↓ ±0.05 音量；M 静音；F 桌面全屏；W 网页全屏；T 观影；Esc 关面板→退观影/网页全屏 | `preventDefault()`；DPlayer 自带 hotkey 不叠加（仅 acplayer 注册） |
| Toast | `.player-toast` 显示 2s；用于只读按钮点击、自动播放被拒、全屏/PiP 失败、切换引擎回退提示 | `pointer-events:none`；同一时间只显示一条 |

### 5.5 进度条、scenes 预览与交互

- 进度计算：`ratio = duration > 0 ? clamp(currentTime/duration, 0, 1) : 0`；`.pro-current` 宽度 `${ratio*100}%`；`.pro-handle` 的 `left` 用像素：`ratio * proBar.clientWidth`（线上捕获为 px）；`.sign` 同理（hover 时）。
- `loaded`：`video.buffered.length ? video.buffered.end(video.buffered.length-1) / duration : 0`（夹紧 0..1），宽度百分比。
- 拖动：`.wrap-progress` `pointerdown` → `setPointerCapture`，记录 rect；`pointermove` 计算 `x/width` 更新预览（时间 + 位置），`pointerup` 时 `video.currentTime = ratio * duration`；拖动中 `wrap-progress[data-bind-attr="true"]`；键盘可达性：加 `tabindex="0"` + `aria-valuemin/max/now`（可选）。
- 时间提示：`.time-tip > span` 文本 `formatTime(seconds)`；`.time-tip` 的 `left` 内联 px（`transform: translateX(-50%)` 由 CSS 处理）。
- scenes 预览：复用 `buildScenesThumbnails(scenes, videoWidth, videoHeight)`（返回 160px × 100 格横条 data URL）；成功时给 `.time-tip` 加 `has-sprite`，创建 `.sprite`（若不存在）：`style.width="160px"; style.height="${tileH}px"; style.backgroundImage=url(strip); style.backgroundSize="${160*100}px ${tileH}px"; style.backgroundPosition="-${idx*160}px 0"`，其中 `idx = clamp(floor(ratio*100), 0, 99)`，`tileH` 由 `videoHeight/videoWidth` 计算（与 `buildScenesThumbnails` 内部一致：`max(40, round(160*h/w))`）。无 scenes/生成失败 → 不加 `has-sprite`、不渲染 `.sprite`。
- 注意：`.time-tip.has-sprite` 的 CSS 固定 `width:160px; height:90px; left:80px`——需用内联 `left` 覆盖位置、内联 `height` 覆盖高度（若 tileH≠90）；`.sprite` 需要 `display:block; width:160px`。

### 5.6 观影模式 / 网页全屏 / 桌面全屏 / 画中画

**观影模式**：

- 进入：`filmMode = true`；`document.body.classList.add("film-mode-lock")`；创建 `<div class="film-mode-backdrop">` 挂到 `body`（`background-image: url(posterUrl)`，无 poster 用纯黑）；若当前是网页全屏/桌面全屏先退出。
- 定位：`#ACPlayer .container-player.film-mode { position: fixed; top: 60px; left: 0; right: 0; bottom: 0; width: 100% !important; height: auto !important; z-index: 5; background: #000; }`；backdrop `position: fixed; inset: 60px 0 0 0; z-index: 4; background: #000 center/cover no-repeat; filter: blur(40px) brightness(.45); transform: scale(1.08); pointer-events: none;`。header `z-index: 10` 仍在最上（实测线上 `#ACPlayer` 在 `top:60px`，2013×1296 视口下高度 1146）。
- `.container-player.film-mode .container-video video { height: 100% }` 与 `.container-controls` 高 60、`.control-bar-bottom` 居中浮动由 `player.css` 已有规则处理（L525-745）；`.danmaku-screen`/`.danmaku-g-rendered-stage` 保持 `bottom:40px`。
- 退出：移除 body class、backdrop；`filmMode=false`。Esc 监听。
- 结束层 `.film-end`：绝对覆盖 `.container-video`（z-index 6），深色半透明底；按钮“重播”（`video.currentTime=0; play()`）与“下一 P”（有 `nextLabel` 时 emit `next`）；进入时若视频已 ended 直接显示。

**网页全屏**：`data-bind-attr="web"`；CSS（player.css L515-523）使 `.container-video` fixed 全屏 z-index 1000（盖住 header）；`body.web-fullscreen-lock { overflow:hidden }`；Esc 退出；与观影/桌面全屏互斥。

**桌面全屏**：`containerEl.requestFullscreen()`（根 `.container-player`）；`fullscreenchange`：`document.fullscreenElement === containerEl ? attr="screen" : attr=null`；`player.css` 在 `[data-bind-attr="screen"]` 下处理 video 100% 高、控制栏 60、底部条居中；补 `#ACPlayer .container-player:fullscreen { width:100vw; height:100vh; background:#000; }`。

**画中画**：能力检测 `document.pictureInPictureEnabled && typeof video.requestPictureInPicture === "function"`；不支持则 `v-if` 隐藏 `.pip`；点击切换；`enterpictureinpicture`/`leavepictureinpicture` 更新 `.pip.active` 与 `title`；卸载时退出 PiP。

### 5.7 弹幕条只读 UI 与设置面板

- `.danmaku-info`：`<span>弹幕 {{ danmakuCount }}</span>`（本地弹幕条数；不显示在线人数）。
- `.danmaku-enabled`：两个空 `<span>` + `.tip-danmaku-enabled`（“关闭弹幕”/“打开弹幕”）；`data-bind-attr` true/false 控制开关；点击切换 `danmakuSettings.enabled`，同时隐藏/暂停普通与高级两层（普通层清空 DOM，高级层清空 stage）。
- `.danmaku-setting`：`.wrap-btn-setting > .setting-panel-icon + .tip-setting`；`.danmaku-setting-panel` 结构按 §2.2 类名：`setting-panel-tab-title` 两个 div（“弹幕设置”/“屏蔽设置”），`setting-panel-tabs` 两个 `.setting-panel-tab`：
  - `.setting-panel-tab-danmaku`：
    - `.setting-area`：`label` + `.content > ul > li`（4 项：25% / 50% / 75% / 100%），选中 `.selected`；
    - `.setting-font-scale`：50% / 75% / 100% / 125% / 150%（或 5 档），值映射 `fontScale 0.5–1.5`；
    - `.setting-speed-scale`：0.5x / 0.75x / 1.0x / 1.25x / 1.5x / 2.0x，值映射 `speedScale`；
    - `.danmaku-alpha`：0% / 25% / 50% / 75% / 100%（或 5 档），值映射 `opacity 0–1`；
    - `.btn-reset-danmaku-setting`：重置为默认值。
  - `.setting-panel-tab-filter`：一期渲染占位说明“本地资料库只读，屏蔽设置暂不可用”（或置灰），不实现屏蔽逻辑。
- `.input-area`：显示 `.wrap-go2login`（内联 `style="display:block"`，文本“本地资料库为只读，不能发送弹幕”）；`.danmaku-input-wrap` 隐藏（或额外显示 disabled input，二选一，默认隐藏以贴合线上未登录态）；`.options-group` 三个按钮保留：`.danmaku-style`、`.face-text`、`.advanced-danmaku`；`.send-btn` 加 disabled 样式（不加 `.enable`）。
- 三个只读按钮点击 → toast “本地资料库为只读，不能发送弹幕”，不打开任何面板（`danmaku-style`/`face-text` 不添加 `.show-panel`；`advanced-danmaku` 不打开编辑器）。
- 设置持久化：`acsaver.danmakuSettings`（JSON）；读取时逐字段校验/clamp；损坏回退默认；设置变化即时应用到两个弹幕层（普通层重建/高级层按新参数重建）。

### 5.8 普通弹幕引擎（`danmakuNormal.ts`）

**输入与分类**：

- `NormalDanmakuItem = { id, timeMs, mode, color, size, text }`；`normalizeNormalDanmaku(items)`：过滤 `type === 1`、空文本、`timeMs < 0` 归 0；文本截断 200 字符；按 `timeMs` 稳定排序。
- `classifyMode(mode)`：1/7/未知 → `scroll`；6 → `reverse`；5/2 → `top`；4/3 → `bottom`。
- 颜色：`#${(color >>> 0).toString(16).padStart(6, "0").slice(-6)}`（越界 clamp 0..16777215）。

**层控制器 `NormalDanmakuLayer`**（构造参数：`stage: HTMLElement`、`video: HTMLVideoElement`）：

- 字段：`items`（排序后）、`index`（下一个待入场）、`active: Map<number, ActiveItem>`、`tracksScroll: TrackState[]`、`tracksTop/Bottom`、`lastVideoTime`、`rafId`、`settings`。
- 轨道高度：`trackHeight = ceil(25 * fontScale * 1.3)`（基准字号 25px，可用 item.size 的众数/默认 25）；滚动轨道数 = `floor(stageHeight * area/100 / trackHeight)`，顶部/底部分别同样计算。
- 滚动寿命：`ROLL_DURATION = 8000 / speedScale`（ms，视频时间）；顶部/底部：`STATIC_DURATION = 4000 / speedScale`。
- 轨道分配（滚动）：维护每轨 `availableAt`（上一弹尾部完全进入屏幕 + 间隙 24px 的时刻，视频时间 ms）；新弹在 `t0` 入场时选择首个 `availableAt <= t0` 的轨道；若无 → 丢弃并 `dropped++`（不重叠）。计算：上一弹 `prev` 的 `availableAt = prev.t0 + prev.lifetime * (prev.width + gap) / (stageWidth + prev.width)`。反向同理。顶部/底部：`availableAt = prev.t0 + prev.lifetime`；顶部从上往下找、底部从下往上找。
- 位置：`elapsed = now - t0`；滚动 `x = stageWidth - (stageWidth + width) * elapsed / lifetime`（从右到左），反向 `x = -width + (stageWidth + width) * elapsed / lifetime`；顶部/底部 `x = (stageWidth - width) / 2`，`y = trackIndex * trackHeight`（底部从 `stageHeight - trackHeight * (idx+1)` 起）。
- DOM：每个活动弹 `<div class="danmaku-item" style="...">textContent</div>`（`textContent`，不解析 HTML）；`position:absolute; left:0; top:0; white-space:nowrap; will-change:transform; font-size:${size*fontScale}px; color; text-shadow`；用 `transform: translate3d(x px, y px, 0)` 更新。
- 时钟：`requestAnimationFrame` 循环；`now = video.currentTime * 1000`；若 `now` 相对 `lastVideoTime` 回退超过 200ms 或前进超过 2000ms → 视为 seek，调用 `resync(now)`；正常时：入场 `while (index < items.length && items[index].timeMs <= now)`（只处理 `timeMs >= now - 50` 的，避免补放旧弹）；更新 active 位置；移除 `elapsed > lifetime`。暂停时仍可运行 rAF 但跳过更新（或停止循环，由 play/seek 重启）；推荐仅在 `!video.paused` 时更新，`pause` 时 cancelAnimationFrame，`play`/`seeked` 重启。
- `resync(nowMs)`：清空所有活动 DOM 与轨道；重置 `index = lowerBound(items, nowMs - maxLifetime)`；按顺序对 `t0 <= nowMs < t0 + lifetime` 的条目以 `elapsed = nowMs - t0` 直接入场（标记轨道 availableAt 状态近似）；跳过已过期条目。
- 设置：`enabled=false` → 清空并暂停；`opacity` → `stage.style.opacity`；`fontScale/speedScale/area` 变化 → `resync(video.currentTime*1000)`；`danmaku` prop 变化 → `setItems()` 清空后 `resync`。
- 性能：`MAX_ACTIVE = 300`；超出丢弃并计数；`measureText` 用离屏 canvas 缓存 `font|text → width`；每帧只更新活动节点 transform；无每帧 DOM 查询。

**纯函数（可单测）**：`normalizeNormalDanmaku`、`classifyMode`、`colorToCss`、`formatTime(seconds)`、`allocateTrack(...)`（或 `TrackAllocator` 类）、`computeRollingX(...)`、`selectActiveAt(items, now, lifetime)`。

### 5.9 高级弹幕引擎（`danmakuAdvanced.ts` + `danmakuKeyframes.ts`）

**归一化 `normalizeAdvancedDanmaku(input: unknown)`**（输入可为对象或 JSON 字符串）：

- 字符串先 `JSON.parse`（失败 → null）；非对象 → null；`content` 必须是非空字符串（文本 trim 后非空；图片需白名单前缀）。
- `contentType`：0 文本 / 1 图片；其它 → 0。文本截断 4096 字符；图片：必须匹配 `^data:image/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$` 且长度 ≤ 1,000,000 字符，否则跳过。
- `startTime = clamp(num, 0, 24h)`；`animationFrames` 数组 1..20 帧（空/非法 → null）；每帧 `from/to` 至少含 `pos`（缺省 `pos` 用上一帧 `to.pos` 或 `{50,50}`）；`staticTime/moveTime` clamp 0..600000 且不能同时为 0（该帧丢弃；全部丢弃 → null）；`durationTime = clamp(num, 0, 600000)`，若缺省或 0 → 取各帧 `staticTime+moveTime` 之和；若 `durationTime` 与帧总和不一致，以帧总和为准（与线上发送器一致），但限制 ≤ 600000。
- `zIndex = clamp(int, 1, 99)` 默认 50；`anchor = int 0..8` 默认 0；`pos.x/y` clamp 0..100（`z` 保留但渲染不用）；`rotate` 各分量 clamp -3600..3600；`scale` 各分量 clamp 0.01..100 默认 1。
- `wordStyle`：`font` 去危险字符（去掉 `;{}<>` 与引号，截断 64，缺省 `Microsoft Yahei`）；`size` clamp 1..500 默认 25；`bold/stroke` boolean；`color` 仅接受 `#rgb/#rrggbb/#rrggbbaa/rgb()/rgba()`，否则默认 `#ffffff`；`blur` 0..100；`shadow{x,y∈[-100,100], blur∈[0,100], color}`；`shine{color, blur∈[0,100], size∈[0,100]}`。
- `id`：字符串截断 64；缺失/非法 → 用 `dm-${index}`（由层在归一化后补）。
- 返回 `NormalizedAdvancedDanmaku`；任何关键字段非法 → 返回 null（该条跳过，不抛错）。

**`danmakuKeyframes.ts` 纯函数**：

- `anchorOffset(anchor)` / `transformOrigin(anchor)`：返回 §2.5 表；
- `normalizeEasing(name)`：白名单/映射表 → CSS timing-function 字符串；未知 → `linear`；
- `buildFrameKeyframes(item, stageSize)`：返回 `{ css: string, className: string, frameCount: number, frameDurations: number[] }`；关键帧名 `dg_${instanceId}_${hash(id)}_${i}`（hash 为 FNV-1a 32 位 hex；instanceId 为层实例序号，防跨实例冲突）；
- 每帧关键帧（实现 `staticTime` 语义）：

```text
0%        { transform: T(from); animation-timing-function: linear; }
p%        { transform: T(from); animation-timing-function: <easing>; }   // p = staticTime / (staticTime+moveTime) * 100
100%      { transform: T(to); }
```

  - 当 `staticTime = 0` 时只生成 `0%`（带 easing）与 `100%`；当 `moveTime = 0` 时只生成 `0%` 与 `100%`（同一 transform，等价于停留）。
  - `T(point)` = `translate3d(${x/100*stageW}px, ${y/100*stageH}px, 0) translate(${anchorLeft}, ${anchorTop}) rotateX(...) rotateY(...) rotateZ(...) scaleX(...) scaleY(...)`；缺省值按 §2.5 累积规则补全（`to.rotate/to.scale` 作为下一帧 `from` 的缺省；`to.pos` 不累积，缺省用 `from.pos` 或 50/50）。
- `advancedTextStyle(item)`：返回 `{ fontSize, fontFamily, fontWeight, color, textShadow, filter, transform, transformOrigin }`（按 §2.5 公式）；`transform` 用 `item.rotate/scale`（缺省 0/1）；文本用 `textContent`（图片则创建 `<img>`，`src` 经白名单校验，`draggable=false`）。
- 缓动映射示例（建议内置表，覆盖枚举全部名称；以下是 CSS cubic-bezier 近似）：`quadEaseIn → cubic-bezier(0.55,0.085,0.68,0.53)`、`quadEaseOut → cubic-bezier(0.25,0.46,0.45,0.94)`、`quadEaseInOut → cubic-bezier(0.455,0.03,0.515,0.955)`、`cubicEaseIn → cubic-bezier(0.55,0.055,0.675,0.19)`、`cubicEaseOut → cubic-bezier(0.215,0.61,0.355,1)`、`sineEaseIn → cubic-bezier(0.47,0,0.745,0.715)`、`expoEaseIn → cubic-bezier(0.95,0.05,0.795,0.035)`、`circEaseIn → cubic-bezier(0.6,0.04,0.98,0.335)`、`backEaseOut → cubic-bezier(0.175,0.885,0.32,1.275)`、`bounceEaseOut → cubic-bezier(0.34,1.56,0.64,1)`；`elastic*` 可用近似 bezier 或退化为 `ease-out`；未知 → `linear`。

**`AdvancedDanmakuLayer` 控制器**（构造：`stage: HTMLElement`、`video: HTMLVideoElement`）：

- `setItems(items: LegacyDanmakuItem[])`：过滤 `type === 1`，逐条 `normalizeAdvancedDanmaku(item.advanced)`（`item.advanced` 可为对象或字符串），补 id，按 `startTime` 排序；建索引；清空 stage 与共享 `<style>`。
- 活跃窗口：`nowMs = video.currentTime * 1000`；活跃条件 `startTime <= nowMs <= startTime + durationTime`；`MAX_ACTIVE = 50`，超出跳过。
- `sync(nowMs, { force })`：每个 rAF/时间更新调用（可 100ms 节流，但 seek/pause/ratechange 立即）：
  - 对不在窗口/已过期的活动项 → 移除 DOM 并释放；
  - 对进入窗口且未挂载的项 → 创建 `.danmaku-g`（`data-id`、`style.zIndex`、`style.animation` 列表、`style.animationDelay` 列表、`style.transformOrigin`），内嵌 `.danmaku-g-text`（`<pre>`）或 `<img>`，`textContent`；
  - 挂载/重建时计算已播放偏移：`elapsed = nowMs - startTime`；找到当前帧 `k`（累计 `staticTime+moveTime` 首次 > elapsed）；动画列表从帧 `k` 开始；首帧 `animation-delay = -((elapsed - frameStart)/speed) ms`（负偏移使动画从中间继续），后续帧 delay 相对累加 `(staticTime+moveTime)/speed`；每个动画加 `both` fill-mode；
  - 共享 `<style data-role="advanced-keyframes">` 写入所有活动项的 keyframes/class 规则（或每项 `<style>` 子节点，同线上；推荐共享 style 减少 DOM）。
- 暂停/播放：`video` 的 `play`/`pause` 事件 → stage 切换 `.danmaku-g-running` / `.danmaku-g-paused`（`animation-play-state` 由 CSS 控制）；seek 时（`seeking`/`seeked` 或检测到 currentTime 跳变）→ 清空并按新时间 `sync(now, {force:true})`；`ratechange` → 记录 `speed = video.playbackRate * settings.speedScale`，清空并重建（动画时长/延迟按新 speed）；`danmaku` prop 变化 → `setItems` + 重建。
- 设置：`enabled=false` → 清空 stage 并停止同步；`opacity` → `stage.style.opacity`；`fontScale` → 归一化时 `wordStyle.size *= fontScale`（重建）；`speedScale` → 与 playbackRate 相乘后重建。
- 销毁：移除 `<style>`、清空 stage、取消 rAF/定时器、移除事件监听。
- 说明：线上有 DOM 节点 buffer 复用（默认 20）以降低 GC；本地先实现挂载/卸载（活动项上限 50，DOM 少），若性能测试不佳再加对象池。

### 5.10 样式补充（`src/styles/player-extra.css`，由 `compat.css` `@import`）

> 不直接改 vendored 的 `public/assets/css/player.css`；全部覆盖/新增集中到 `player-extra.css`。所有覆盖规则加 `#ACPlayer` 前缀（或 `!important`），因为页面 CSS 在运行时后追加。

```css
/* 1. 恢复线上被注释/遗漏的布局规则 */
#ACPlayer .container-player { z-index: 2; overflow: visible; }
#ACPlayer .container-player .container-controls { bottom: 40px; }
#ACPlayer .container-controls .video-status { bottom: 60px; }

/* 2. 高级弹幕基础（线上由 JS 注入） */
.danmaku-g { line-height:1; position:absolute; display:inline-block; transform-style:preserve-3d; will-change:transform; }
.danmaku-g-preview { animation-play-state:running !important; }
.danmaku-g-rendered-stage { position:absolute; left:0; top:0; right:0; bottom:40px; pointer-events:none; overflow:hidden; z-index:1;
  font-family:Microsoft Yahei,STHeiti,Helvetica Neue,Helvetica,Arial,sans-serif; perspective:1000px; -moz-perspective:1000px; }
.danmaku-g-paused .danmaku-g { animation-play-state:paused; }
.danmaku-g-running .danmaku-g { animation-play-state:running; }
.danmaku-g-invisible { visibility:hidden; }
.danmaku-g .danmaku-g-text { position:relative; display:inline-block; line-height:1; margin:0; padding:0; }

/* 3. 普通弹幕项 */
.danmaku-screen .danmaku-item { position:absolute; left:0; top:0; white-space:nowrap; pointer-events:none; will-change:transform;
  font-family:"Microsoft YaHei","PingFang SC",sans-serif; text-shadow:1px 1px 2px rgba(0,0,0,.8), 0 0 2px rgba(0,0,0,.6); }

/* 4. 画中画按钮（新增） */
#ACPlayer .container-controls .control-bar-top .box-right .pip { position:relative; width:38px; }
#ACPlayer .container-controls .control-bar-top .box-right .pip .pip-icon { display:block; width:22px; height:20px;
  background:center/contain no-repeat url("data:image/svg+xml;base64,<pip-svg>"); }
#ACPlayer .container-controls .control-bar-top .box-right .pip.active .pip-icon { background-image:url("data:image/svg+xml;base64,<pip-active-svg>"); }
#ACPlayer .container-controls .control-bar-top .box-right .pip .tip-pip { /* 同 .tip-loop 样式 */ }
#ACPlayer .container-controls .control-bar-top .box-right .pip:hover .tip-pip { display:block; }

/* 5. 只读清晰度 / 只读输入 */
#ACPlayer .container-controls .control-bar-top .box-right .quality.readonly { cursor:default; }
#ACPlayer .container-controls .control-bar-bottom .input-area .wrap-go2login { display:block; }
#ACPlayer .container-controls .control-bar-bottom .send-btn { pointer-events:none; }

/* 6. 点击/触摸也能展开 hover 面板 */
#ACPlayer .speed.show-panel .speed-panel,
#ACPlayer .volume.show-panel .volume-panel { display:block; }

/* 7. 直播时间标签 */
#ACPlayer .container-player.live .container-controls .time-label { display:inline-flex; align-items:center; }

/* 8. 原生引擎铺满 + 观影模式页面级效果 */
#ACPlayer .container-player.native-engine .container-video video { height:100%; }
body.film-mode-lock { overflow:hidden; }
body.web-fullscreen-lock { overflow:hidden; }
.film-mode-backdrop { position:fixed; inset:60px 0 0 0; z-index:4; background:#000 center/cover no-repeat;
  filter:blur(40px) brightness(.45); transform:scale(1.08); pointer-events:none; }
#ACPlayer .container-player.film-mode { position:fixed; top:60px; left:0; right:0; bottom:0; width:100% !important; height:auto !important;
  z-index:5; background:#000; }
#ACPlayer .container-player:fullscreen { width:100vw; height:100vh; background:#000; }
.film-end { position:absolute; inset:0; z-index:6; display:flex; align-items:center; justify-content:center; gap:16px;
  background:rgba(0,0,0,.82); color:#fff; flex-direction:column; }

/* 9. 切换栏 / toast */
.player-engine-bar { display:flex; align-items:center; gap:8px; height:36px; padding:0 10px; box-sizing:border-box;
  border-top:1px solid #f0f0f0; background:#fff; font-size:12px; color:#666; }
.player-engine-bar .pe-btn { height:24px; padding:0 10px; border:1px solid #ddd; border-radius:4px; background:#fff; color:#555; cursor:pointer; }
.player-engine-bar .pe-btn.active { border-color:#fd4c5c; background:#fd4c5c; color:#fff; }
.player-engine-bar .pe-btn:disabled { opacity:.5; cursor:not-allowed; }
.player-engine-bar .pe-quality { margin-left:8px; color:#999; }
.player-engine-bar .pe-hint { margin-left:auto; color:#fd4c5c; }
#ACPlayer .player-toast { position:absolute; left:50%; bottom:96px; transform:translateX(-50%); z-index:30; pointer-events:none;
  padding:6px 12px; border-radius:4px; background:rgba(21,21,21,.85); color:#fff; font-size:12px; }
```

- 图标：PiP 图标用 22×20 内联 SVG data URI（普通/激活两套，配色白/红 `#fd4c5c`），不新增网络请求；CSP `img-src "self" data:` 已允许。
- 若不想引入 `#ACPlayer` 前缀的 hack，也可把 `player-extra.css` 在 `ACPlayer` 组件 `onMounted` 时以 `<style>` 追加到 head 末尾；但 `#ACPlayer` 前缀更简单稳定，推荐。

### 5.11 视图接线

| 视图 | 改动 |
| --- | --- |
| `src/views/VideoView.vue` | 计算 `nextPart = view.parts[currentIndex+1]`；`<LegacyPlayer :quality-label="currentPart?.videoQuality ?? null" :next-label="nextPart ? (nextPart.label 或 nextPart.title) : null" @next="selectPart(currentIndex + 1)" ... />`；其余不变 |
| `src/views/BangumiView.vue` | 同上（parts 有 `label`）；`@next="selectPart(currentIndex + 1)"` |
| `src/views/LiveView.vue` | `<LegacyPlayer :is-live="true" :quality-label="null" ... />`；可选 `:next-label`/`@next="selectSession(currentIndex + 1)"`；`seekFromDanmaku` 不变 |
| 其他 | `LegacyDanmakuPanel` 不变（`seek` 仍走 `playerRef.seek`） |

## 6. 分阶段任务与验收（WBS）

### Phase 0：样式校准原型（约 0.5 天）

| 任务 | 文件 | 验收 |
| --- | --- | --- |
| P0-1 用静态 HTML + `player.css` + 捕获 DOM 验证 `#ACPlayer` 前缀覆盖规则，确认视频高度、上下控制条位置、`data-bind-attr` 状态显示 | 临时页（不入库）或 `player-extra.css` 草稿 | 1340×794 下：视频 754 高、底部 40px 白条、`.control-bar-top` hover 出现；web/screen 模式 bottom bar 居中浮动；确认 `.container-controls { bottom:40px }` 生效 |
| P0-2 确认 `#player` 与 `.player-engine-bar` 总高度/间距不挤压页面 | `player-extra.css` | 播放器 + 切换栏总高度 = `#player` 高度 + 36px，页面下方无重叠 |

### Phase 1：数据与契约（约 1–1.5 天）

| 任务 | 文件 | 依赖 | 验收 |
| --- | --- | --- | --- |
| P1-1 `danmaku_to_contract` 保留 `type`/`advanced`（含边界） | `acfunsdk/saver/download.py` | — | 单测覆盖普通/高级/缺失/非法 JSON/类型归一 |
| P1-2 新增 `backfill-danmaku` 命令与实现 | `acfunsdk/saver/danmaku_backfill.py`、`saver/cli.py` | P1-1 | dry-run/写回/0 条保留/limit/live 跳过/非法 id 跳过；报告 JSON；退出码 |
| P1-3 3 份 schema + fixtures 同步（SDK/frontend/vendor） | `acfunsdk/docs/saver-contract/schemas/danmaku.schema.json`、`tests/fixtures/saver_contract/danmaku.json`、`acsaver-ui/contract/sdk/**`、`contract/schemas/danmaku.schema.json`、`contract/fixtures/data/video/4741185.0.danmaku.json` | — | `pytest tests/test_saver_contract.py`、`npm run test:contract`、`npm run test:sdk-contract` 全过；invalid 仍拒绝 |
| P1-4 前端类型/解析/映射 + `videoQuality` | `src/api/types.ts`、`src/api/client.ts`、`src/legacy/data.ts` | P1-3 | `npm run test:legacy` 新增用例通过 |
| P1-5 文档更新 | `docs/saver-data-contract.md`、`docs/player-research.md` | — | 字段说明/结论更新 |

### Phase 2：三引擎框架（约 1–1.5 天）

| 任务 | 文件 | 依赖 | 验收 |
| --- | --- | --- | --- |
| P2-1 类型、偏好、设置模块 | `src/legacy/player/types.ts`、`enginePreference.ts`、`playerSettings.ts` | — | 纯函数单测（偏好/回退/设置 clamp） |
| P2-2 宿主改造：引擎解析/切换栏/状态迁移/seek/next | `src/components/LegacyPlayer.vue`、`src/styles/player-extra.css`（切换栏样式） | P2-1 | 三引擎可切换；刷新记住选择；`?player=` 覆盖；状态保留；分 P；缺片；file: 强制 native |
| P2-3 NativeEngine | `src/components/players/NativeEngine.vue` | P2-1 | `<video controls>`、poster、file: CORS 提示、seek 可用 |
| P2-4 DPlayerEngine + 升级 1.27.1 | `src/components/players/DPlayerEngine.vue`、`public/assets/js/DPlayer.min.js(.map)` | P2-1 | DPlayer 播放/普通弹幕/缩略图/切 P/只读发送提示；版本 1.27.1 |
| P2-5 视图接线（qualityLabel/nextLabel/@next/isLive） | `VideoView.vue`、`BangumiView.vue`、`LiveView.vue` | P1-4、P2-2 | 切换栏显示清晰度；下一 P 按钮与连播；直播显示直播/LIVE |

### Phase 3：复刻播放器（约 2–2.5 天）

| 任务 | 文件 | 依赖 | 验收 |
| --- | --- | --- | --- |
| P3-1 AcPlayerEngine DOM + 播放/时间/下一P/进度条/scenes/键盘 | `AcPlayerEngine.vue` | P2-2 | 播放/暂停、时间、拖动、hover 预览、下一 P、快捷键正常 |
| P3-2 倍速/音量/循环/设置面板/清晰度只读 | 同上 | P3-1 | 各面板互斥；值同步；持久化；只读清晰度无面板 |
| P3-3 观影模式/网页全屏/桌面全屏/PiP/结束层 | 同上 + `player-extra.css` | P3-1 | 互斥正确；Esc 退出；header 60px；PiP 进入/退出；结束层重播/下一P |
| P3-4 弹幕条只读 UI + 设置面板 | 同上 | P3-2 | 计数/开关/设置/只读提示/三个只读按钮/toast；面板 tabs |

### Phase 4：弹幕引擎（约 2–2.5 天）

| 任务 | 文件 | 依赖 | 验收 |
| --- | --- | --- | --- |
| P4-1 普通弹幕引擎 + 单测 | `src/legacy/player/danmakuNormal.ts`、`scripts/legacy-model-tests.ts` | P2-1、P3-1 | mode 1/4/5/6/7；seek/暂停/倍速；设置生效；密集 fixture 不卡顿 |
| P4-2 高级弹幕关键帧纯函数 + 单测 | `src/legacy/player/danmakuKeyframes.ts` | P2-1 | anchor/origin/easing/关键帧字符串/限制/累积规则单测 |
| P4-3 高级弹幕层 + 接入设置/同步 | `src/legacy/player/danmakuAdvanced.ts`、`AcPlayerEngine.vue` | P4-2、P3-4 | fixture 高级弹幕按时出现/动画正确；暂停/seek/倍速/开关/不透明度/字号同步；非法数据跳过 |

### Phase 5：验证、文档与发布包（约 1 天）

| 任务 | 内容 | 验收 |
| --- | --- | --- |
| P5-1 单元/契约/SDK 测试 | `npm test`、`npm run build`、`npm run typecheck`、`pytest -m "not integration"`、ruff、mypy | 全部通过 |
| P5-2 浏览器验证 | fixture-server 4174 + SDK serve `.preview-real` 4175；三引擎/工具栏/弹幕/高级弹幕/全屏/观影/PiP/file:/移动宽度 | 清单全部通过（§7.2），截图存档 |
| P5-3 文档 | `README.md` 播放器章节、`docs/online-prototype-diff.md`（播放器从“DPlayer 替代”改为三引擎 + ACPlayer 复刻）、`docs/player-research.md`、本计划标记完成 | 文档与实现一致 |
| P5-4 发布包 | `npm run manifest:zip` | manifest/zip 正常，包内包含 DPlayer 1.27.1 与新 CSS/JS |

## 7. 测试与验收矩阵

### 7.1 单元测试清单（`scripts/legacy-model-tests.ts` 新增）

| 模块 | 用例 |
| --- | --- |
| `data.ts` | `toLegacyDanmaku` 保留 `size/type/advanced`；旧数据无 type → 0；`toDplayerDanmaku` 过滤 `type===1`；`createParts`/番剧/live 的 `videoQuality` |
| `client.ts` | mock fetch：`type` 归一、`advanced` 对象/字符串/非法值、旧文件无字段 |
| `enginePreference.ts` | 默认 acplayer；`?player=` 合法/非法；localStorage 读写/损坏；file: 强制 native；dplayer 缺失回退 native；无视频 → null |
| `playerSettings.ts` | 默认值；各字段 clamp；损坏 JSON 回退；持久化键名 |
| `danmakuNormal.ts` | mode 分类；颜色；文本截断；`allocateTrack` 不重叠/无轨丢弃；`computeRollingX` 边界；`selectActiveAt` seek 重建；速度/区域换算 |
| `danmakuKeyframes.ts` | anchorOffset/origin 9 项；easing 白名单/未知→linear；单帧/多帧/staticTime=0/staticTime>0 关键帧；from/to 缺省与累积；zIndex/scale/rotate clamp；文本样式（stroke/shadow/shine/blur/transform）；hash 名称稳定性 |
| `danmakuAdvanced.ts` | JSON 字符串解析；空内容/缺帧/超 20 帧；非法图片前缀/超长；时长归一；`durationTime` 缺省求和；非法项跳过 |

### 7.2 浏览器验收清单（ego + fixture-server 4174 + `.preview-real` 4175）

**fixture 数据（`contract/fixtures`，视频 8s、P1 有 scenes、P2 缺片）**：

| # | 场景 | 期望 |
| --- | --- | --- |
| 1 | 默认打开视频页 | 引擎为 `acplayer`；布局 1340×794：视频高 754、底部白条 40px、控制条 hover 出现；清晰度显示 `480P` 且无下拉 |
| 2 | 普通弹幕 | 16 条 + 新增高级样例：mode 1 滚动、4 底部、5 顶部、6 逆向、7 按滚动；顶部/底部居中；无重叠越界 |
| 3 | 高级弹幕（新增 fixture） | 多帧文本：按 startTime 出现，staticTime 停留后移动，anchor/rotate/scale/zIndex/描边/阴影/发光/模糊正确；暂停冻结、恢复继续；seek 到中途位置正确；倍速 2x 动画加快；弹幕开关隐藏/恢复；不透明度/字号/速度设置生效 |
| 4 | 高级弹幕非法数据 | 非法 JSON/超长/非法图片/超 20 帧：跳过不报错，其余正常 |
| 5 | 进度条 | 点击/拖动 seek；hover 显示时间；有 scenes 时显示雪碧图预览（160×tileH、100 格索引正确）；无 scenes（.preview-real）不显示预览 |
| 6 | 工具栏 | 播放/暂停/重播；下一 P（P2 缺片提示）；倍速 6 档；音量滑块/静音；循环；设置面板（连播/自动播放、置灰项）；清晰度只读 |
| 7 | 观影模式 | 进入后 player 固定 top 60、背景模糊暗化、body 锁滚动；header 可见；Esc 退出；播完结束层重播/下一P |
| 8 | 网页全屏 | 覆盖 header 全屏；底部条居中；Esc/再点退出；与观影/桌面全屏互斥 |
| 9 | 桌面全屏 | 真实点击进入；`data-bind-attr="screen"`；Esc 退出同步；互斥 |
| 10 | 画中画 | 真实点击进入/退出；`.pip.active` 同步；不支持时隐藏；PiP 小窗无弹幕层（说明） |
| 11 | 弹幕条只读 | 计数 `弹幕 N`；开关；设置面板 4 项 + 重置 + 屏蔽占位；只读提示；`danmaku-style`/`face-text`/`advanced-danmaku` 点击 toast；`send-btn` 禁用；无在线人数/登录 |
| 12 | 引擎切换 | 切 DPlayer/native 后进度/暂停/音量/倍速/循环保留；刷新记住；`?player=dplayer` 覆盖；DPlayer 只显示普通弹幕、缩略图/切 P/只读提示正常；native 原生控件、无弹幕 |
| 13 | 直播（fixture live 12345） | `isLive`：显示“直播”/LIVE；进度/倍速/循环隐藏；场次切换、弹幕列表 seek 正常 |
| 14 | `file:` 协议 | 强制 native；切换栏禁用；CORS 提示保留；`#localPlayer` 不创建 DPlayer |
| 15 | `.preview-real`（577 条，8s 视频） | 前 8s 弹幕正常（约 53 条），无控制台错误；性能正常；弹幕列表点击 seek 正常 |
| 16 | 响应式/回归 | 1024/1280/1340/1920 宽度；视频页/番剧页/直播页下方评论/推荐/简介不重叠；无控制台报错；旧数据无 type 正常 |

### 7.3 性能与边界

- **合成密集 fixture**：2000 条普通弹幕 / 60s（每秒约 33 条，含多字号多色），验证活动节点 ≤ 300、无明显掉帧（DevTools Performance 抽查）、内存稳定；高级弹幕 50 条/60s（每帧多帧 + 旋转缩放）验证 DOM/样式节点可控。
- 真实 577 条样本：时间轴 132s 但视频 8s → 只验证前 8s；不得把 577 条当作 8s 压测。
- 大量弹幕下的 `measureText` 缓存命中；`resize` 时重建轨道/stage 尺寸（可选：监听 `ResizeObserver`，全屏切换后重建弹幕层）。
- 移动端/触屏：点击展开面板、音量/进度 pointer 事件、无 hover 依赖。

### 7.4 回归命令

```bash
# 前端（acsaver-ui）
npm test
npm run typecheck
npm run build
npm run manifest:zip

# SDK（acfunsdk，使用项目 .venv）
python -m pytest -m "not integration"
python -m pytest tests/test_saver_core.py tests/test_saver_contract.py tests/test_saver_cli.py -q
ruff check acfunsdk tests
mypy acfunsdk
```

## 8. 风险与缓解

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 本地 `player.css` 的 `bottom:40px` 缺失未补/被页面 CSS 覆盖 | 控制条错位 | Phase 0 原型校准；`#ACPlayer` 前缀覆盖；浏览器实测 1340×794 |
| 页面 CSS 在运行时后追加，覆盖 `player-extra.css` 同特异性规则 | 样式不生效 | 所有覆盖加 `#ACPlayer` 前缀；必要时 `!important`；验证 computed style |
| 自动播放策略：切引擎/切 P 后 `play()` 被拒 | 无法自动续播 | `play().catch` → toast；默认 `autoPlay=false`；用户点击切换本身是手势 |
| 全屏/PiP 需要真实用户手势，ego 合成点击可能无效 | 验证受阻 | 用真实 `ego_click`/人工确认；不支持时按钮隐藏；`requestFullscreen` 失败 toast |
| 观影模式页面级效果不在 `player.css`；header 60px/z-index 10 冲突 | 布局遮挡 | `#ACPlayer` 前缀 fixed 定位 + backdrop z-index 4/5；实测 header 与播放器层级；Esc 退出；body 锁滚动 |
| 高级弹幕数据不可信（超长文本/超大图片/非法数字/注入） | XSS/卡顿 | 全量归一化+clamp；`textContent` 不用 `v-html`；keyframes 名称 hash；图片白名单+长度限制；帧数 ≤20；活动项 ≤50 |
| 线上 CSS 路径无 `animation-fill-mode`，多帧 staticTime 可能跳变 | 动画与线上不一致 | 本地用 `both` + 关键帧 hold 段（语义对齐 Canvas）；单测关键帧字符串 |
| `contentType=1` 线上 DOM 渲染器无实现分支 | 图片弹幕行为差异 | 默认做安全白名单支持；如要求严格一致可改为跳过（见待确认 #4） |
| 回填接口对个别视频返回 0（ac4741185 等） | 回填失败 | 0 条保留原文件并记 warning；dry-run 先看；不覆盖、不删除；使用 `parts[].id` |
| 回填 `part.id` 非数字/缺字段 | 请求失败 | 跳过并 warning；不中断其他任务 |
| DPlayer 升级 1.27.1 引入回归 | DPlayer 引擎异常 | 仅替换静态文件 + 记录 sha256；DPlayer 引擎冒烟测试；构造失败回退 native |
| 旧弹幕文件无 `type/advanced` | 解析异常 | 默认 type=0、advanced=null；单测覆盖 |
| `.preview-real` 视频 8s 与弹幕 132s 不一致 | 误判弹幕缺失 | 文档说明；性能用合成 fixture；UI 以视频时长为准 |
| 弹幕层与全屏/观影切换时的尺寸变化 | 位置错乱 | `ResizeObserver`/进入退出全屏后 `resync`/重建 stageSize |
| `#player` 高度 padding-bottom 与切换栏 36px 挤压页面 | 下方内容重叠 | Phase 0 实测；必要时调整 `.player-box` margin/padding |
| 移动端 hover 面板无法展开 | 功能不可用 | 点击 `.show-panel` 规则；pointer 事件；触屏验证 |

## 9. 证据与参考索引

| 内容 | 位置 |
| --- | --- |
| 线上播放器 DOM 捕获 | `screenshots/online-control-bar-top.html`、`online-control-bar-bottom.html`、`online-advanced-stage.html` |
| 线上 CSS/JS 捕获 | `screenshots/online-player-style-19.css`、`screenshots/player-js/b30fdc778a_asyncPlayerPlugins.c420c3.js`、`player-js-advanced-code*.txt`、`player-js-enums.txt`、`player-js-launcher-defaults.txt`、`player-js-time.txt` |
| 线上截图 | `screenshots/online-player-top.png`、`online-player-film-mode.png`、`online-player-web-fullscreen.png`、`online-player-speed-menu.png`、`local-player-current.png` |
| 前端现有实现 | `src/components/LegacyPlayer.vue`、`src/legacy/data.ts`、`src/api/client.ts`、`src/api/types.ts`、`src/legacy/thumbs.ts`、`src/legacy/pageStyle.ts`、`src/components/LegacyDanmakuPanel.vue` |
| 前端样式 | `public/assets/css/player.css`、`video.css`、`bangumi.css`、`header.css`、`src/styles/compat.css` |
| SDK 数据链 | `acfunsdk/page/danmaku.py`、`page/utils.py`（VideoItem.danmaku）、`saver/download.py`（danmaku_to_contract）、`saver/base.py`（load/save_danmaku、save_parts）、`saver/live_jobs.py`（log_to_danmaku）、`saver/avatars.py`（回填范式）、`saver/cli.py` |
| 契约/测试 | `acfunsdk/docs/saver-contract/schemas/danmaku.schema.json`、`tests/fixtures/saver_contract/danmaku.json`、`tests/test_saver_contract.py`、`acsaver-ui/contract/**`、`scripts/test-contract.mjs`、`scripts/test-sdk-contract.mjs`、`scripts/legacy-model-tests.ts` |
| 样本/真实库 | `.preview-real/data/video/4741185.json`、`.preview-real/data/video/4741185.0.danmaku.json`、`.preview-real/video/4741185/data/raw.json` |
| 研究/对照文档 | `docs/player-research.md`、`docs/online-prototype-diff.md`、`README.md` |
| 线上原型快照 | `C:\.AgentWorkspace\data\snapshots\20261230\acfun-online-proto\`（video.html、video-multipart-inline.css 等） |

---

**下一步**：请确认 §4A 的 8 个待确认项（或直接接受默认建议）。确认后按 Phase 0 → Phase 5 顺序实施，每阶段完成即运行 §7.4 对应回归命令并在本文件顶部更新状态。