# 本地播放器复刻线上 ACPlayer 研究报告

日期：2026-12-30（研究阶段，未改播放器代码）

> 2026-12-31 更新：研究结论已落地为 `docs/player-plan.md` v2 并完成实施（默认复刻 ACPlayer + DPlayer 1.27.1 + 原生三引擎、普通/高级弹幕、SDK 契约/回填、观影/网页全屏/全屏/画中画），实现与验证结果见 `docs/player-plan.md` §12 与 `docs/online-prototype-diff.md` §10。本文保留为研究取证记录；其中「本地 player.css 与线上规则体一致」应理解为覆盖全部线上规则，本地仍有 3 条布局差异（`.container-controls { bottom:40px }` 被注释、`.container-player` 缺 `z-index:2; overflow:visible`、`.video-status` bottom 100px vs 60px），已在 `src/styles/player-extra.css` 用 `#ACPlayer` 前缀覆盖修复。

## 0. 结论（TL;DR）

- **DPlayer 最新版是 1.27.1（2023-01-22）**，本地是 1.27.0（2022-08-16）。1.27.0 → 1.27.1 只有补丁修复（去掉多余 rxjs、重复音量提示、切换清晰度提示未消失、错误提示不消失、事件透传、`bottm`→`bottom` 拼写），**没有新增任何功能**；DPlayer 自 2023 年后基本停更。升级可以做（低风险），但解决不了画中画/观影模式/高级弹幕需求。
- **推荐方案 A：自研 ACPlayer 风格播放器**（原生 `<video>` + 与线上同构的 DOM/类名，直接复用本地 `public/assets/css/player.css`）。本地 `player.css` 与线上播放器 CSS 规则体一致（已对比 film-model、fullscreen-web/screen、speed-panel、volume-panel、quality-panel、wrap-danmaku-setting、input-area 等规则），工具栏/面板/图标样式可直接 1:1 复刻。
- **线上当前网页播放器没有“画中画”按钮**：3MB 的 `asyncPlayerPlugins.c420c3.js` 中 `requestPictureInPicture`/`pictureInPicture`/`disablePictureInPicture`/“画中画”均为 0 次，插件列表里也没有 PiP 插件。画中画需要我们额外加（浏览器 Picture-in-Picture API）。
- **高级弹幕**：线上用 `danmakuType=1` + `advancedDanmakuExtData`（JSON 字符串）描述，由独立插件用 **动态生成的 CSS @keyframes** 渲染（不是普通弹幕层）。当前 SDK/契约/前端解析都把这俩字段丢掉了，需要全链路补上。
- 本地示例库（`.preview-real` 的 ac4741185）577 条弹幕只有 mode 1/4/5，**没有高级弹幕样本**；验证时需找带高级弹幕的视频或构造 fixture。

## 1. 线上播放器取证

### 1.1 结构与驱动

- 线上视频页 `https://www.acfun.cn/v/ac4741185` 的 `#ACPlayer`：
  `#ACPlayer > .container-player > .container-video > video + .container-plugins-inner`，`.container-plugins-inner` 内是 `.container-controls`（含 `.control-bar-top`、`.control-bar-bottom`）以及 `.video-status` 等；外层还有 `.container-plugins-outer`。
- 播放器核心/插件打包在 `https://static.yximgs.com/udata/pkg/acfun-player/asyncPlayerPlugins.c420c3.js`（约 3MB，H5Player 1.1.3 + 插件）。`window.player.$plugins` 实际插件：`history-config, src-loader, tips, loading, log, onerror, vip_pop, video-post-process, controls, advanced-danmaku, danmaku-screen, danmaku-server, danmaku-right-list, shortcut-key, mini, sound-effects, theme, pause-display, context-menu, recommend, pay_bangumi`。
- 播放器 CSS 在页面内联 `<style>` 中（第 20 个，414,727 字符）；本地 `public/assets/css/player.css`（525KB，原版 acsaver 自带，`video.css`/`bangumi.css` 已 `@import url('player.css')`）与线上规则体一致（对比了 `.box-right .film-model .btn-film-model .btn-span`、`.fullscreen.fullscreen-web .btn-fullscreen .btn-span`、`.speed .speed-panel`、`.volume .volume-panel`、`.quality .quality-panel`、`.wrap-danmaku-setting`、`.input-area` 等规则，body 完全匹配）。
- 取证产物：`screenshots/online-player-top.png`、`online-player-film-mode.png`、`online-player-web-fullscreen.png`、`online-player-speed-menu.png`、`online-player-style-19.css`、`online-control-bar-top.html`、`online-control-bar-bottom.html`、`screenshots/player-js/`（下载的线上 JS）、`player-js-*.txt`（代码摘录）。

### 1.2 工具栏按钮（`.box-right` 顺序）

1. `.quality`：文本“自动”，面板 1080P（登录）/ 720P / 540P / 360P / 自动。
2. `.speed`：文本“倍速”，面板 2.0x / 1.5x / 1.25x / 1.0x / 0.75x / 0.5x。
3. `.joysound`：JoySound（在线音效）。
4. `.volume`：音量图标 + hover 竖向滑块（0–100）。
5. `.loop`：洗脑循环（“打开洗脑循环”/“关闭洗脑循环”）。
6. `.setting`：分P连播、自动播放、鬼畜变声滑块、视频滤镜。
7. `.film-model`：进入/退出观影模式。
8. `.fullscreen.fullscreen-web`：进入/退出网页全屏。
9. `.fullscreen.fullscreen-screen`：进入/退出桌面全屏。

`.box-left`：`.btn-play`、`.btn-next-part`（下一 P，带预览）、`.time-label`（`当前 / 总时长`）。

`.wrap-progress`：`back` / `loaded` / `pro-bar`（`pro-current`、`pro-handle`、`sign`）；hover 的 `time-tip` 含时间 + `.sprite` 雪碧图缩略预览。

第二行 `.control-bar-bottom`：
- `.wrap-danmaku-setting`：在线人数、`.danmaku-enabled`（弹幕开关，active 时显示“关闭弹幕”）、`.danmaku-setting` 弹幕设置面板（tabs：弹幕设置 / 屏蔽设置；含防挡字幕、合并重复弹幕、显示区域 slider、不透明度、字体大小、弹幕速度等）。
- `.input-area`：未登录提示“发送弹幕请先[登录]哟。”、`.danmaku-input`（0/50）、`.options-group`：`.danmaku-style`（角色 / 字号 大37 中25 小16 / 模式 / 颜色）、`.face-text`（表情）、`.advanced-danmaku`（高级弹幕）、`.send-btn`（发送）。
- 高级弹幕按钮在弹幕发送行里，点击打开 `.advanced-danmaku-wrapper` 的 `.danmaku-g-launcher-panel`（tab：基础信息 / 运动信息；内容、字体、字号、颜色、描边、阴影、外发光、模糊、旋转、缩放、起始时间、层级、锚点；运动信息：起止坐标、持续时间、旋转/缩放动画、位置类型，最多 20 个动作）。

### 1.3 观影模式 / 网页全屏 / 桌面全屏

- **观影模式**：`.container-player.film-mode`（`filmModeTip` 进入/退出观影模式）。实测视口 2013×1296 时 `#ACPlayer` 由 `[144,80,1340,794]` 变为 `[0,60,1998,1146]`（保留 60px 顶部导航）；页面其他区域模糊压暗；播完显示结束页（UP 卡片、重播/点赞/收藏/投币/分享、推荐视频）。页面级效果来自 AcFun 页面 CSS/JS（`#movie-player`/`#main`），不在 `player.css`，本地需自己实现。
- **网页全屏**：`.container-player[data-bind-attr="web"]`；`player.css` 规则 `.container-player[data-bind-attr='web'] .container-video { position: fixed; width: 100%; height: 100%; left: 0; top: 0; z-index: 1000; background: black }`；`fullScreen='web'`，`webTip` 切换“进入/退出网页全屏”。
- **桌面全屏**：`.container-player[data-bind-attr="screen"]` + 浏览器 Fullscreen API（`screenTip` “进入桌面全屏”）。
- 三者互斥，进入一个会退出另一个（实现时注意）。

### 1.4 高级弹幕（重点）

- 接口：`GET/POST https://www.acfun.cn/rest/pc-direct/new-danmaku/list`，参数 `resourceId, resourceType=9, enableAdvanced=true, pcursor, count, sortType, asc`。线上用 POST；GET 也可用（SDK 当前用 GET，实测 ac6430725 两者都返回 total 592 / 本页 193 条）。
- 原始条目字段：`body, color, danmakuId, mode, position(ms), size, userId, roleId, danmakuType(0=NORMAL, 1=ADVANCED), advancedDanmakuExtData(JSON 字符串，普通为 "{}"), likeCount, isLike`。
- 播放器内部：普通弹幕 `time = position/1000`（秒）；`danmakuType===1` 的条目 `JSON.parse(advancedDanmakuExtData)` 交给 `advanced-danmaku` 插件；渲染时间单位是毫秒（`renderer.seek(1000 * player.currentTime)`）。
- 扩展数据（由线上发送器 `getDanmaku()` 生成，也是 `advancedDanmakuExtData` 的结构）：

```json
{
  "id": "...",
  "content": "文本或图片数据",
  "contentType": 0,
  "startTime": 0,
  "startTimeNow": false,
  "durationTime": 3000,
  "zIndex": 50,
  "anchor": 0,
  "wordStyle": {
    "font": "", "size": 40, "bold": true, "stroke": true, "color": "#ffffff",
    "blur": 0,
    "shadow": { "x": 0, "y": 0, "color": "#000000", "blur": 0 },
    "shine": { "color": "#ffffff", "blur": 0, "size": 1 }
  },
  "animationFrames": [
    {
      "from": { "pos": { "x": 100, "y": 25, "z": 0 }, "rotate": { "x": 0, "y": 0, "z": 0 }, "scale": { "x": 1, "y": 1, "z": 1 } },
      "to":   { "pos": { "x": 0,   "y": 25, "z": 0 }, "rotate": { "x": 0, "y": 0, "z": 0 }, "scale": { "x": 1, "y": 1, "z": 1 } },
      "timingFunction": "linear",
      "staticTime": 0,
      "moveTime": 3000
    }
  ],
  "rotate": { "x": 0, "y": 0, "z": 0 },
  "scale": { "x": 1, "y": 1, "z": 1 }
}
```

- `contentType`：0=Text，1=Base64Img。`anchor`：0 左上、1 上中、2 右上、3 左中、4 中心、5 右中、6 左下、7 下中、8 右下（九宫格）。坐标 `pos.x/pos.y` 是舞台宽/高的百分比（0–100）。`timingFunction`：`none / linear / quadEaseIn|Out|InOut / cubicEase... / quartEase... / quintEase...` 等。
- 渲染方式（线上 `advanced-danmaku` 插件）：每个动作生成一段 `@keyframes`（`translate3d(x%舞台宽, y%舞台高, 0) translate(anchor偏移) rotateX() rotateY() rotateZ() scaleX() scaleY()`），按 `moveTime`/`staticTime` 用 `animation: <keyframes> <moveTime>ms <timingFunction>` 播放；舞台 `.danmaku-g-rendered-stage`（`perspective: 1000px`，overflow hidden），弹幕元素 `.danmaku-g`。基础 CSS 由 JS 注入（本地 `player.css` 没有）：
  - `.danmaku-g{line-height:1;position:absolute;display:inline-block;transform-style:preserve-3d;will-change:transform}`
  - `.danmaku-g-rendered-stage{overflow:hidden;font-family:Microsoft Yahei,STHeiti,Helvetica Neue,Helvetica,Arial,sans-serif;perspective:1000px}`
  - `.danmaku-g-paused .danmaku-g{animation-play-state:paused}` / `.danmaku-g-running .danmaku-g{animation-play-state:running}` / `.danmaku-g-invisible{visibility:hidden}`
  - `.danmaku-g-text` 上的 font-size/font-family/bold/color、stroke（四向 1px 黑色 text-shadow）、shadow、shine、blur，以及初始 rotate/scale。

## 2. 本地现状与缺口

- `src/components/LegacyPlayer.vue`：DPlayer 1.27.0（`public/assets/js/DPlayer.min.js`，index.html 同步加载），`#localPlayer` 内是 DPlayer 默认 DOM/控制栏；下方是原版 `.container-plugins-inner > .container-controls > .control-bar-bottom` 提示条（“已使用DPlayer播放器，可以加载本地弹幕”）。`video.css` 有 `#localPlayer.dplayer{height:calc(100% - 40px)}`、`.dplayer-comment{display:none}` 等覆盖。`file:` 协议走原生 `<video controls>`。
- DPlayer 1.27.0 → 1.27.1 的实际差异（GitHub compare `v1.27.0...v1.27.1`，13 个提交）：`chore: remove unnecessary rxjs`、`docs: update image`、`Modify the link to the error`、`fix: repeated volume notice`、`chore: update dependencies`、`fix: unfinished switching quality notice`、`fix: error notice not disappear`、`feat: trigger with original event`、`fix: typo`（`bottm`→`bottom`）、`chore: release v1.27.1`。**无新功能**。DPlayer 弹幕只支持 0 滚动 / 1 顶部 / 2 底部；无 PiP、无观影模式、无高级弹幕。
- 数据链缺口：
  - SDK `acfunsdk/saver/download.py` 的 `danmaku_to_contract` 只输出 `time_ms, mode, color, size, text`，丢掉 `danmakuType`、`advancedDanmakuExtData`、`roleId` 等。
  - 契约 `contract/schemas/danmaku.schema.json`：`mode` 枚举只有 1/4/5/6/7，`additionalProperties: true` 但未定义高级弹幕字段。
  - 前端 `src/api/client.ts` 的 `parseDanmakuItem` 只取 5 个字段；`src/legacy/data.ts` 的 `LegacyDanmakuItem` 没有高级字段；`toDplayerDanmaku` 只映射 0/1/2（mode 2/5→顶部、3/4→底部、其余滚动）。
- 本地 `public/assets/css/player.css` 已含全部线上工具栏/面板/图标样式（含 `.advanced-danmaku` 按钮/引导/编辑器的样式），缺 `.danmaku-g` 基础样式（线上由 JS 注入）和画中画图标。
- `.preview-real` 的 ac4741185 弹幕 577 条仅 mode 1/4/5，无 `danmakuType=1` 样本；线上抽查的视频也暂未发现高级弹幕（较稀少），验证时可构造 fixture 或找带高级弹幕的视频。
- 本地视频只有一个清晰度文件（如 `4741185_480p.mp4`），没有线上多码率；没有 JoySound/鬼畜变声/视频滤镜的本地实现。

## 3. 方案对比

### 方案 A（推荐）：自研 ACPlayer 风格播放器

原生 `<video>` + 与线上同构的 DOM/类名，直接复用 `player.css`：
- 结构：`#ACPlayer > .container-player > .container-video > video + .danmaku-layers + .container-plugins-inner > .container-controls > .control-bar-top + .control-bar-bottom`。
- 工具栏：播放/暂停、下一 P、时间；进度条 + `thumbs.ts` scenes 雪碧图预览；清晰度（本地单一清晰度：显示“本地”或不显示）；倍速（2.0/1.5/1.25/1.0/0.75/0.5）；音量（竖向滑块 + 静音）；洗脑循环；设置（分P连播/自动播放）；观影模式；网页全屏；桌面全屏；**画中画（新增）**。
- 弹幕条：弹幕开关、弹幕设置（不透明度/字号/速度/显示区域/防挡字幕等可选）、弹幕样式（显示用）、高级弹幕按钮（本地只读 → 提示“本地资料库为只读，不能发送弹幕”）、输入框（只读提示）。
- 弹幕层：普通弹幕（mode 1 滚动 / 4 底部 / 5 顶部 / 6 逆向 / 7 按线上含义处理）+ 高级弹幕（`danmakuType=1` + `advancedDanmakuExtData`，CSS keyframes 渲染器，按视频时间同步，暂停/拖动/倍速同步）；弹幕开关/设置即时生效。
- 观影模式：页面级实现（播放器放大到视口、保留顶部导航、背景模糊压暗、Esc 退出）；网页全屏/全屏按线上类名/属性 + Fullscreen API；三者互斥。
- `file:` 协议保留原生 `<video controls>` 回退（无法 fetch 弹幕）。
- 优点：外观最接近线上（CSS/图标已有）；单一控制层；高级弹幕/多模式弹幕完全可控；可移除 DPlayer（约 300KB）。成本：需实现播放器状态、面板交互、进度条/缩略图预览、弹幕引擎与高级弹幕渲染、快捷键、全屏/观影/画中画互斥、响应式；约 1000+ 行新代码 + 测试。

### 方案 B：DPlayer 1.27.1 + 自定义控制栏/高级弹幕层

保留 DPlayer 作为播放/普通弹幕引擎（可升级 1.27.1），隐藏其默认控制栏，在 `#ACPlayer` 上叠加 ACPlayer 控制栏/面板 + 高级弹幕层，PiP/观影/网页全屏自己实现。
- 优点：播放逻辑现成，改动相对小。
- 缺点：DPlayer 进度条/弹幕引擎限制（弹幕只支持 3 种模式、不能高级弹幕），两套控制层并存；外观仍要大量自定义；DPlayer 升级只修 bug。

### 方案 C：换 ArtPlayer/xgplayer 等

不推荐：新增依赖且需 vendoring 过 CSP（`script-src 'self'`），外观仍要定制，高级弹幕仍需自研。

## 4. 若确认实施：建议顺序

1. SDK：`danmaku_to_contract` 保留高级字段（建议 `danmakuType` → `type`（0/1）或原名字段；`advancedDanmakuExtData` → `advanced` 对象或原字符串），普通弹幕不写或写默认值保持向后兼容；更新 `danmaku.schema.json`（可选字段 + 放宽 mode 枚举）；补测试。
2. 前端数据层：`DanmakuItem`/`parseDanmakuItem`/`LegacyDanmakuItem`/`toLegacyDanmaku` 保留高级字段；旧库无字段按普通弹幕处理。
3. 播放器：新建 ACPlayer 风格组件（或重构 `LegacyPlayer.vue`），复用 `player.css`；实现工具栏/面板/进度条/scenes 预览/观影/网页全屏/全屏/画中画；`file:` 回退。
4. 弹幕引擎：普通弹幕层 + 高级弹幕 CSS keyframes 渲染器 + 弹幕设置。
5. 验证：fixture 增加高级弹幕样例；浏览器逐项对照线上截图（按钮/面板/观影/网页全屏/全屏/画中画）；`npm test`、`npm run build`、`npm run manifest:zip`。
6. 文档：README、`docs/online-prototype-diff.md`（播放器差异更新为“ACPlayer 风格复刻”）、本文件。

## 5. 待确认

- “支持高级弹幕”是否指**播放渲染**（本地只读，不能发弹幕）即可？还是也要保留“高级弹幕”按钮/发送编辑器界面（只读提示）？
- 采用方案 A（推荐）还是方案 B？方案 A 是否同意移除 DPlayer（或仅不再加载其脚本）？
- 线上在线功能本地化取舍：清晰度按钮（本地单一清晰度）、JoySound、鬼畜变声、视频滤镜、弹幕样式/发送框等，本地保留为只读/省略哪些？
