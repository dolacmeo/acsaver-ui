# 本地播放器三引擎与高级弹幕实施计划

日期：2026-12-30　状态：待确认（确认后按阶段实施）

## 1. 目标与范围

- **三套可切换的播放器引擎**：
  1. `acplayer` —— 复刻线上 `#ACPlayer`（原生 `<video>` + 线上同构 DOM/类名 + 复用 `public/assets/css/player.css`），默认引擎；
  2. `dplayer` —— 现有 DPlayer（升级到 1.27.1），保留默认控制栏；
  3. `native` —— 浏览器原生 `<video controls>`。
- **清晰度只读显示**：本地不提供清晰度切换；复刻播放器的清晰度按钮位置改为显示当前视频清晰度（`parts[].video.quality`，如 `480P`），无下拉面板；直播显示“直播”；DPlayer/原生引擎在共享切换栏显示当前清晰度。
- **高级弹幕**：SDK → 契约 → 前端解析 → 渲染全链路保留 `danmakuType` 与 `advancedDanmakuExtData`，在复刻播放器里用 CSS @keyframes 渲染；“高级弹幕”按钮保留在弹幕条原位置，点击提示只读（不实现发送编辑器）。
- **只读原则**：不实现发送弹幕、登录、在线人数；线上 JoySound、鬼畜变声、视频滤镜、清晰度切换不做（设置面板中省略或置灰说明）。
- **兼容**：分 P 切换、`seek(seconds)`（弹幕列表点击跳转）、scenes 缩略图预览、直播、`file:` 原生回退、离线默认不发远程请求、CSP 不变。

## 2. 现状摘要

- `src/components/LegacyPlayer.vue`：DPlayer 1.27.0 + DPlayer 默认控制栏 + 40px 底部提示条；`#localPlayer.dplayer{height:calc(100% - 40px)}`；`file:` 走原生 `<video controls>`。
- `public/assets/css/player.css`（525KB）与线上播放器 CSS 规则体一致，已含全部工具栏/面板/图标（含 `.film-model`、`.fullscreen-web`、`.fullscreen-screen`、`.speed-panel`、`.volume-panel`、`.quality-panel`、`.wrap-danmaku-setting`、`.input-area`、`.advanced-danmaku` 等）；`video.css`/`bangumi.css` 已 `@import url('player.css')`，直播路由也使用 `video.css`。
- 数据缺口：SDK `danmaku_to_contract`、契约 `danmaku.schema.json`、前端 `parseDanmakuItem`/`LegacyDanmakuItem`/`toLegacyDanmaku` 只保留 `time_ms/mode/color/size/text`；`toDplayerDanmaku` 只映射 0/1/2 模式；`createParts` 与番剧 parts 未暴露 `quality`（详情 JSON 里已有 `video.quality`）。
- 本地 `.preview-real` 的 ac4741185 弹幕 577 条仅 mode 1/4/5，无高级弹幕样本。
- 线上播放器无画中画入口（需自加，浏览器 PiP API）。

## 3. 目录与模块划分

```
src/legacy/player/
  types.ts               # PlayerEngine、PlayerPartProps、PlayerHandle、AdvancedDanmaku 类型
  enginePreference.ts    # localStorage 偏好（acsaver.playerEngine，默认 acplayer）+ ?player= 覆盖 + 回退规则
  danmakuNormal.ts       # 普通弹幕调度/轨道/设置（纯逻辑，可单测）
  danmakuAdvanced.ts     # 高级弹幕校验/归一化 + 渲染控制（纯逻辑 + DOM 挂载）
  danmakuKeyframes.ts    # 高级弹幕 @keyframes / 文本样式生成（纯函数，可单测）
src/components/players/
  NativeEngine.vue       # 原生 <video controls>（含 file: CORS 提示）
  DPlayerEngine.vue      # 现有 DPlayer 逻辑抽离（升级 1.27.1）
  AcPlayerEngine.vue     # 复刻 ACPlayer（工具栏/面板/弹幕条/弹幕层）
src/components/LegacyPlayer.vue  # 宿主：引擎切换、偏好、状态迁移、切换栏、seek 暴露
```

- 纯逻辑放 `src/legacy/player/`，测试加入 `scripts/legacy-model-tests.ts`（`npm run test:legacy` 已用 esbuild 打包执行）；组件只做视图/交互。
- 宿主 `LegacyPlayer.vue` 保留外层 `.player-box > #player > #ACPlayer > .container-player`（页面 CSS 依赖），按引擎渲染子组件；在 `#player` 之后新增共享的 `.player-engine-bar`（见 §4.6），三个视图无需改动即可看到切换栏。
- `LegacyPlayer.vue` 新增 props：`qualityLabel?: string | null`、`nextLabel?: string | null`；新增 emit：`next`；`seek(seconds)` 暴露保持不变。切换引擎时记录 `currentTime/paused/volume/muted/playbackRate/loop`，卸载旧引擎、挂载新引擎后恢复（原在播放且浏览器允许则继续播放）。

## 4. 复刻播放器（AcPlayerEngine.vue）

### 4.1 DOM 结构（类名与线上一致，直接吃 player.css）

```
#ACPlayer > .container-player[data-bind-attr="false|web|screen"] (可加 .film-mode)
  .container-video
    video
    .danmaku-screen                    # 普通弹幕层
    .danmaku-g-rendered-stage          # 高级弹幕层（perspective:1000px）
    .container-plugins-inner
      .container-controls
        .control-bar-top
          .wrap-progress > .progress > .back + .loaded + .pro-bar(.pro-current + .container-pro-handle>.pro-handle + .sign) + .time-tip(.sprite)
          .box-left > .btn-play.control-btn + .btn-next-part + .time-label
          .box-right > .quality + .speed + .volume + .loop + .setting + .pip(新增) + .film-model + .fullscreen.fullscreen-web + .fullscreen.fullscreen-screen
        .control-bar-bottom
          .wrap-danmaku-setting > .danmaku-info + .danmaku-enabled + .danmaku-setting(.danmaku-setting-panel)
          .input-area > 只读提示 + .danmaku-input[disabled] + .options-group(.danmaku-style + .face-text + .advanced-danmaku + .send-btn[disabled])
```

### 4.2 工具栏功能

| 按钮 | 本地行为 |
|---|---|
| 播放/暂停 | `video.play()/pause()`；`.btn-play` 状态与 `data-bind-attr` 同步；播完显示重播状态 |
| 下一 P | 传入 `nextLabel` 时显示 `.btn-next-part`，点击 emit `next`；无下一 P 时 `.disabled` |
| 时间 | `mm:ss / mm:ss`；直播显示 `LIVE`（隐藏进度） |
| 进度条 | 已加载/已播放/手柄；点击与拖动 seek；hover 时间提示 + scenes 雪碧图预览（复用 `buildScenesThumbnails`；无 scenes 隐藏预览） |
| 清晰度 `.quality` | **只读显示当前清晰度**（`qualityLabel`，如 `480P`），不渲染下拉面板；`title="当前视频清晰度（本地仅保存一种清晰度，不支持切换）"`；直播显示“直播”；无数据回退 `宽×高` 或“本地” |
| 倍速 `.speed` | 文本：1.0x 显示“倍速”，其余显示 `1.5x` 等；`.speed-panel` 2.0/1.5/1.25/1.0/0.75/0.5x；点击设 `playbackRate`，选中态；`ratechange` 同步 |
| 音量 `.volume` | hover/点击展开竖向滑块（0–100）；图标点击静音/恢复；`muted` 与数值同步 |
| 循环 `.loop` | 切换 `video.loop`；tip“打开洗脑循环/关闭洗脑循环”；active 样式 |
| 设置 `.setting` | 面板：分P连播（多 P 时显示，默认开，播完 emit `next`）、自动播放（切 P/换源后是否自动播放）；鬼畜变声/视频滤镜不提供（省略或置灰+说明） |
| 观影模式 `.film-model` | 切换 `.container-player.film-mode` + 页面级模糊暗化背景 + 播放器 fixed 在顶部导航下方（实测 header 高度，默认 60px）+ 锁定页面滚动；Esc 退出；播完显示简化结束层（重播 + 下一 P，可选相关推荐）；进入时退出网页全屏/桌面全屏 |
| 网页全屏 `.fullscreen.fullscreen-web` | `.container-player[data-bind-attr="web"]`（player.css 已使 `.container-video` fixed 全屏 z-index:1000）；再点/Esc 退出；进入时退出观影/全屏 |
| 桌面全屏 `.fullscreen.fullscreen-screen` | `container.requestFullscreen()`；`fullscreenchange` 同步 `data-bind-attr="screen"`；进入时退出观影/网页全屏；Esc 由浏览器处理 |
| **画中画 `.pip`（新增）** | `video.requestPictureInPicture()` / `document.exitPictureInPicture()`；监听 `enterpictureinpicture`/`leavepictureinpicture` 更新 active；不支持时隐藏/禁用；tip“画中画/退出画中画”；说明：PiP 小窗只显示视频画面，不显示弹幕层 |

- 面板打开/关闭：点击切换，点击外部/播放器其他区域关闭（与线上 hover 面板配合，移动端用点击）；仅一个面板同时打开。
- 键盘（基础集，输入框聚焦时不触发）：Space 播放/暂停、←/→ ±5s、↑/↓ 音量、M 静音、F 全屏、W 网页全屏、T 观影模式、Esc 退出观影/网页全屏。

### 4.3 弹幕条（`.control-bar-bottom`，只读）

- `.danmaku-info`：显示本地弹幕条数（如“弹幕 577”），不显示在线人数。
- `.danmaku-enabled`：弹幕总开关（关闭时隐藏普通+高级两层并暂停动画）。
- `.danmaku-setting` 面板（tabs：弹幕设置 / 屏蔽设置）：
  - 弹幕设置：不透明度（0–100%）、字体大小（50–150%）、弹幕速度（0.5–2×）、显示区域（不重叠/25/50/75/100%）。设置即时生效并持久化（localStorage，可选）。
  - 屏蔽设置：一期可先留空/置灰；二期可做关键词屏蔽（纯本地过滤，不联网）。防挡字幕、合并重复弹幕暂不做（可置灰说明）。
- `.input-area`：登录提示替换为“本地资料库为只读，不能发送弹幕”；`.danmaku-input` disabled（placeholder 说明只读）；`.danmaku-style`（弹幕样式）保留按钮，点击提示只读；`.face-text` 保留按钮，点击提示只读（或隐藏）；`.advanced-danmaku` **保留在线上位置**，点击提示“本地资料库为只读，不能发送弹幕”（不打开编辑器）；`.send-btn` disabled。
- 不实现登录/发送/在线人数/角色等在线能力。

### 4.4 普通弹幕层（`danmakuNormal.ts`）

- 输入：`LegacyDanmakuItem[]` 中 `type !== 1` 的条目。
- 模式：1 滚动（右→左）、5 顶部、4 底部、6 逆向（左→右，若出现）、7/未知按滚动兜底（`type===1` 走高级层）。
- 调度：按 `position` 建时间索引；`requestAnimationFrame` 用 `video.currentTime` 推进；滚动用 transform 计算位置（或 CSS animation + delay），按字号分配轨道（受显示区域限制、尽量不重叠）；顶部/底部居中静止约 4s（`STATIC_DURATION_MS = 4000`），各自分轨。
- 同步：暂停/播放、seek（清空重算）、`ratechange`（滚动速度按倍速缩放）、字号/速度/不透明度/区域/开关即时生效；切 P/销毁清理；仅处理时间窗口内条目并限制并发，保证 577 条/8s 的密集样本不卡顿。

### 4.5 高级弹幕层（`danmakuAdvanced.ts` + `danmakuKeyframes.ts`）

- 解析 `advanced`（对象；若为字符串则容错 JSON.parse）；无效/缺字段跳过。
- 使用字段：`content`、`contentType`（0 文本 / 1 Base64Img）、`startTime`（ms）、`durationTime`（ms）、`zIndex`（1–99）、`anchor`（0–8 九宫格）、`wordStyle{font,size,bold,stroke,color,blur,shadow?,shine?}`、`animationFrames[{from,to:{pos{x,y,z},rotate?,scale?},timingFunction,staticTime,moveTime}]`、`rotate`、`scale`。
- 生成（纯函数）：每个 frame 一段 `@keyframes`（名称含 danmaku id + index 的 hash，防冲突/注入）；transform = `translate3d(x%舞台宽, y%舞台高, 0) translate(anchor偏移) rotateX() rotateY() rotateZ() scaleX() scaleY()`；`animation: name moveTime ms timingFunction both`，`animation-delay = 该 frame 起始时间 − 已播放时间`；staticTime 段保持末端状态；多 frame 用 animation 列表按序衔接。
- 元素：`.danmaku-g-rendered-stage`（绝对覆盖视频、`perspective:1000px`、`pointer-events:none`、overflow hidden）+ `.danmaku-g`；文本 `.danmaku-g-text`（`textContent`，不解析 HTML；font-size/family/bold/color、stroke 四向 1px 黑 text-shadow、shadow、shine、blur；初始 rotate/scale）。
- 同步：以 `video.currentTime * 1000` 为时间轴；进入 `[startTime, startTime+durationTime]` 才挂载；暂停加 `.danmaku-g-paused`，播放 `.danmaku-g-running`；seek/离开清理；`ratechange` 时按倍速调整动画时长/延迟；弹幕开关、不透明度、字号、速度设置作用于该层。
- 安全与上限：文本/图片长度上限、`animationFrames` ≤ 20、仅 `data:image/` 图片、数值 clamp、不用 `v-html`。

### 4.6 引擎切换栏与偏好

- `LegacyPlayer.vue` 在 `#player` 之后渲染 `.player-engine-bar`：`播放器：[复刻 ACPlayer] [DPlayer] [浏览器原生]`（按钮式，当前引擎高亮）+ `清晰度：480P`（只读）+ 状态/提示（`file:` 时显示 CORS 提示并禁用切换）。
- 偏好存 `localStorage['acsaver.playerEngine']`（默认 `acplayer`）；支持 `?player=acplayer|dplayer|native` 仅本页覆盖（便于验证，不落盘）；非法值回退默认。
- 回退规则：`file:` → 强制 `native`；无视频 → 显示缺片提示；DPlayer 脚本缺失 → 回退 `native` 并提示。
- DPlayer 引擎：从现有 `LegacyPlayer.vue` 抽离（apiBackend、switchVideo、scenes 缩略图、`seek`）；只喂普通弹幕（过滤 `type===1`），底部 40px 提示条可显示“DPlayer 引擎 · 本地只读弹幕”；升级 `public/assets/js/DPlayer.min.js` 到 1.27.1（同步更新 `.map` 若保留）。
- 原生引擎：`<video controls>` + `poster` + `source`；`file:` 时保留现有 CORS 提示；不支持弹幕/缩略图。

## 5. 清晰度显示（数据链）

- 详情 JSON 的 part 已有 `video.quality`（如 `480P`）；`createParts`（视频）与番剧 parts 增加 `videoQuality: part.video?.quality ?? null`；live sessions 增加 `videoQuality: null`。
- 视图把 `:quality-label="currentPart?.videoQuality"` 传给 `LegacyPlayer`（Live 为 null → 显示“直播”）。
- 复刻播放器 `.quality` 显示该标签（无下拉）；DPlayer/原生在共享切换栏显示“清晰度 480P”；回退：`quality` 为空 → `${videoWidth}×${videoHeight}` → “本地”。

## 6. SDK 与契约改动（Phase 1）

### 6.1 `acfunsdk/saver/download.py::danmaku_to_contract`

- 读取 `danmakuType`（默认 0）；`advancedDanmakuExtData`（默认 "{}"）在 `type == 1` 时尝试 `json.loads`，为 dict 才保留；
- 输出条目增加 `type`（0/1）与 `advanced`（对象，仅 type=1 且有效时）；其余字段不变；普通弹幕 `type: 0`（不写 `advanced`）；
- `load_danmaku` 流程不变（`AcDanmaku` 请求已带 `enableAdvanced=True`）。

### 6.2 契约 schema（两处同步：`docs/saver-contract/schemas/danmaku.schema.json` 与 `contract/schemas/danmaku.schema.json`）

- `items[].properties` 增加可选 `type: {enum:[0,1]}`、`advanced: {type: object}`；`mode` 保持现有枚举（1/4/5/6/7）或按实际样本放宽；`additionalProperties: true` 保留。
- 前端 `contract/schemas` 与 fixtures（`contract/fixtures`）同步；`npm run test:contract`、`test:sdk-contract` 通过。

### 6.3 回填命令（推荐，独立于内容下载）

- 新增 `python -m acfunsdk.saver backfill-danmaku <root> [--dry-run] [--limit N] [--json]`（仿 `backfill-avatars`）：
  - 扫描 `data/{video,bangumi,live}/*.json` 的 parts/sessions 中带 `danmaku` 路径的条目；
  - 用 `AcDanmaku` 重新拉取该 P 的弹幕并重写 `.danmaku.json`（只写弹幕，不重下视频/封面）；
  - 幂等；失败/接口返回 0 条时保留原文件并汇总 warning；`--dry-run` 只统计。
- 注意：实测接口对个别视频直接请求返回 0（如 ac4741185；线上页面有 578 条），回填失败不破坏现有数据。

### 6.4 测试

- `tests/test_saver_core.py`：`danmaku_to_contract` 普通/高级/非法 JSON/缺字段；backfill（mock AcDanmaku）dry-run 与写回。
- SDK 离线 `pytest -m 'not integration'`、ruff、mypy；前端 `npm test`、`npm run build`、`npm run manifest:zip`。

## 7. 前端数据层

- `src/api/types.ts`：`DanmakuItem` 增加 `type?: number`、`advanced?: AdvancedDanmaku | null`；新增 `AdvancedDanmaku` 接口。
- `src/api/client.ts::parseDanmakuItem`：保留 `type`（0/1，默认 0）与 `advanced`（对象，容错；非法则置 null，不抛错）。
- `src/legacy/data.ts`：`LegacyDanmakuItem` 增加 `type: number`、`size: number`、`advanced: AdvancedDanmaku | null`；`toLegacyDanmaku` 映射；`toDplayerDanmaku` 过滤 `type===1`；`createParts`/番剧 parts 增加 `videoQuality`；live sessions 增加 `videoQuality: null`。
- 视图：`VideoView.vue`/`BangumiView.vue`/`LiveView.vue` 传 `:quality-label`（及可选的 `:next-label`/`@next`）；`seekFromDanmaku` 调 `playerRef.seek(seconds)` 保持。

## 8. 样式补充（`src/styles/compat.css` 或新增 `player-extra.css` 由 compat.css 引入）

- `.danmaku-g` 基础规则（从线上 JS 注入样式复制）：`.danmaku-g`、`.danmaku-g-rendered-stage`、`.danmaku-g-paused/.danmaku-g-running`、`.danmaku-g-invisible`、`.danmaku-g-text`。
- `.control-btn.pip` 的 22×20 图标（内联 SVG data URI，`img-src 'self' data:` 允许）与 active/hover 状态。
- `.player-engine-bar` 样式（浅色、与原版页面协调；active 高亮；file: 禁用态）。
- 观影模式页面级样式：`.film-mode-backdrop`（fixed、模糊/暗化、z-index 低于播放器）、`body.film-mode-lock`（overflow hidden）、播放器 fixed 定位（top 取 header 高度，默认 60px；与 `.container-player.film-mode` 配合）、结束层样式。
- 只读清晰度标签（`cursor: default`，不显示 `.quality-panel`）、只读输入框/按钮的禁用态样式。
- 若本地页面 header 的 z-index 与 `.container-video` 固定全屏冲突，补充兼容规则（网页全屏时 header 在上/隐藏按线上截图校准）。

## 9. 阶段与验收

### Phase 1：数据与契约（SDK + 契约 + 前端类型）
- 改 `danmaku_to_contract`、schema、`parseDanmakuItem`、`LegacyDanmakuItem`/`toLegacyDanmaku`、`toDplayerDanmaku`；新增 `backfill-danmaku`。
- 验收：旧弹幕文件仍可读；含 `type/advanced` 的新文件保留字段并可在前端读到；SDK pytest/ruff/mypy、`npm test` 通过。

### Phase 2：三引擎框架
- `enginePreference`、`LegacyPlayer.vue` 宿主改造、`NativeEngine.vue`、`DPlayerEngine.vue`（升级 1.27.1）、`.player-engine-bar`、`file:` 回退、状态迁移（进度/播放/音量/倍速）、清晰度 props 接线。
- 验收：三引擎可切换；刷新记住选择；切换后进度/播放状态保留；分 P、`seek`、缩略图、直播、`file:` 正常；无控制台错误。

### Phase 3：复刻播放器（工具栏/面板/进度条）
- `AcPlayerEngine.vue` DOM 与 `player.css` 复用；播放/时间/下一P、进度条 + scenes 预览、清晰度只读标签、倍速、音量、循环、设置、观影模式（含页面级背景）、网页全屏、桌面全屏、画中画、键盘快捷键；弹幕条只读 UI（计数/开关/设置/只读输入/样式/表情/高级弹幕按钮/发送禁用）。
- 验收：浏览器逐项对照线上截图（1340×794 布局、图标、面板、观影/网页全屏/全屏/画中画）；Esc/互斥正确；各按钮有 title/tip。

### Phase 4：弹幕引擎（普通 + 高级）
- `danmakuNormal.ts`、`danmakuAdvanced.ts`、`danmakuKeyframes.ts`、`.danmaku-g` 样式；弹幕开关/设置接入。
- 验收：普通弹幕 mode 1/4/5（+6）正确；构造 fixture 高级弹幕在正确时间出现并按 keyframes 动画；暂停/拖动/倍速/切 P 同步；开关/不透明度/字号/速度/区域生效；密集样本（577 条/8s）流畅。

### Phase 5：验证、文档与发布包
- 浏览器验证（ego + `fixture-server 4174` + SDK `serve_directory(.preview-real, dist, 4175)`）：三引擎、工具栏各按钮、观影/网页全屏/全屏/画中画（真实点击）、清晰度标签、弹幕、高级弹幕、`file:`；截图存档；验证后停服务。
- `npm test`、`npm run build`、`npm run manifest:zip`；SDK 离线 pytest/ruff/mypy。
- 文档：README（播放器章节）、`docs/online-prototype-diff.md`（播放器差异从“DPlayer 替代”改为三引擎 + ACPlayer 复刻）、`docs/player-research.md`（补链接/更新结论）、本计划标记完成。

## 10. 风险与注意

- 自动播放策略：切引擎/切 P 后的 `play()` 可能需要用户手势；切换点击本身是手势，但刷新后的自动播放可能被拦截（必要时静音或等用户点击）。
- 全屏/PiP 需要真实用户手势：ego 合成点击可能无法触发（用真实 `ego_click` 或人工确认）；PiP 小窗只显示视频，不含弹幕层。
- 布局：`#player` 现有 `padding-bottom: calc(56.25% + 40px)`（16:9 + 40px 弹幕条）；复刻播放器的 `.control-bar-top` 叠加在视频底部、`.control-bar-bottom` 占底部 40px，需按线上 1340×794 校准；直播无进度条。
- 观影模式页面级效果不在 `player.css`：本地需自写 backdrop/fixed/滚动锁定；header 高度与 z-index 需实测。
- 高级弹幕数据不可信：限制长度/帧数/数值、仅 textContent、base64 图片白名单、keyframes 名称哈希；不使用 `v-html`。
- 性能：普通弹幕密集需时间窗口调度 + 并发上限；高级弹幕仅挂载活跃条目。
- 旧库无高级弹幕字段按普通弹幕处理；回填依赖接口可用性（部分视频可能返回 0 条）。
- `file:` 只能原生回退（无法 fetch 弹幕）；切换栏禁用并保留 CORS 提示。

## 11. 默认取值与待确认

- 默认引擎：`acplayer`（复刻）；切换栏放播放器下方 `#player` 之后（三引擎都可见）。
- 高级弹幕按钮：保留位置、点击只读提示；不做发送编辑器（如需只读编辑器预览可另加）。
- 清晰度：`part.video.quality`（如 `480P`）；直播显示“直播”；无则 `宽×高`/“本地”。
- DPlayer：升级到 1.27.1 并保留为第二引擎；复刻引擎不依赖 DPlayer 脚本。
- 线上功能取舍：不实现 JoySound、鬼畜变声、视频滤镜、清晰度切换、弹幕发送/登录/在线人数；弹幕设置一期做 不透明度/字号/速度/显示区域，防挡字幕/合并重复/屏蔽可二期。
- 下一 P 按钮：视图提供 `nextLabel`/`@next` 时显示（否则隐藏）。
