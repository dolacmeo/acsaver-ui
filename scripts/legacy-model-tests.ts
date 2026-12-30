import assert from 'node:assert/strict';
import {
  buildArticleView,
  buildBangumiView,
  buildMomentView,
  buildVideoView,
  buildFloorChains,
  sliceComments,
  sliceFloorChains,
  stripMomentAppendedImages,
  toDplayerDanmaku,
  toLegacyDanmaku,
} from '../src/legacy/data';
import { fetchDanmaku, fetchDetail } from '../src/api/client';
import { renderEmoticons } from '../src/legacy/emot';
import { commentAvatarCandidates, DEFAULT_AVATAR } from '../src/legacy/avatar';
import { onlineResourcesEnabled, setOnlineResources } from '../src/legacy/onlineResources';
import { avatarFrameCandidates } from '../src/legacy/avatarFrames';
import avatarFramesData from '../src/data/avatar_frames.json';
import { formatCountAcfun, pos2time, slashDate, unix2datestr } from '../src/legacy/util';
import {
  PLAYER_ENGINE_KEY,
  readEnginePreference,
  resolvePlayerEngine,
  writeEnginePreference,
} from '../src/legacy/player/enginePreference';
import {
  DANMAKU_SETTINGS_KEY,
  DEFAULT_DANMAKU_SETTINGS,
  DEFAULT_PLAYER_SETTINGS,
  loadDanmakuSettings,
  loadPlayerSettings,
  sanitizeDanmakuSettings,
  sanitizePlayerSettings,
  saveDanmakuSettings,
  savePlayerSettings,
} from '../src/legacy/player/playerSettings';
import {
  allocateTrack,
  classifyMode,
  colorToCss,
  computeRollingX,
  formatTime,
  normalizeNormalDanmaku,
  selectActiveKeys,
  trackAvailableAt,
} from '../src/legacy/player/danmakuNormal';
import {
  advancedTextStyle,
  anchorOffset,
  buildAdvancedKeyframes,
  normalizeEasing,
  transformOrigin,
} from '../src/legacy/player/danmakuKeyframes';
import { normalizeAdvancedDanmaku } from '../src/legacy/player/danmakuAdvanced';
import type { CommentsFile, DanmakuFile } from '../src/api/types';

// 显示格式：与原版 *Show / format* 字符串一致的规则
assert.equal(formatCountAcfun(3349614), '335.0万');
assert.equal(formatCountAcfun(8528), '8528');
assert.equal(formatCountAcfun(0), '0');
assert.equal(formatCountAcfun(10000), '1.0万');

// unix2datestr 兼容毫秒/秒
assert.match(unix2datestr(1663078699), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
assert.equal(unix2datestr(1663078699), unix2datestr(1663078699000));
assert.match(unix2datestr(1663078699, 'date'), /^\d{4}-\d{2}-\d{2}$/);

// UBB 表情（SDK 未转换时由前端用内置表情表补齐）：覆盖线上表情包、迷你包、旧别名与未知令牌降级
const emot = renderEmoticons('学习[emot=acfun,1910/]加油');
assert.match(emot, /<img class="ubb-emotion" data-pkgname="夏冰麻麻雾雨AC娘"[^>]*src="\/assets\/emot\/big\/1910\.gif"[^>]*>/);
assert.match(emot, /^学习<img /);
assert.match(emot, /加油$/);
const newPkg = renderEmoticons('可爱捏[emot=acfun,2741/]');
assert.match(newPkg, /data-pkgname="摸摸狗AC娘"/);
assert.match(newPkg, /src="\/assets\/emot\/big\/2741\.png"/);
const mini = renderEmoticons('[emot=acfun,1651/]');
assert.match(mini, /data-pkgname="AC娘迷你版"/);
assert.match(mini, /src="\/assets\/emot\/big\/1651\.png"/);
assert.match(renderEmoticons('汉堡[emot=ac,25/]'), /src="\/assets\/emot\/ac\/25\.gif"/);
assert.match(renderEmoticons('旧码[emot=ac2,1/]'), /src="\/assets\/emot\/ac2\/01\.gif"/);
assert.match(renderEmoticons('恢复[emot=td,26/]'), /src="\/assets\/emot\/td\/26\.gif"/);
assert.equal(renderEmoticons('普通文本 [emot=unknown,999999/]'), '普通文本 [表情]');
assert.equal(renderEmoticons('已下架 [emot=acdog,08/]'), '已下架 [表情]');
assert.equal(renderEmoticons('未知新表情 [emot=acfun,999999/]'), '未知新表情 [表情]');
// 评论头像多级回退链：本地 avatar → 本地 member/<uid>/avatar.* 探测 → 在线时远程 avatar_url（http 升级 https）→ 默认头像
const localAv = commentAvatarCandidates({ uid: 39088, name: 'u', avatar: 'member/39088/avatar.svg', avatar_url: 'https://imgs.aixifan.com/a.jpg' }, true);
assert.equal(localAv[0], '/media/member/39088/avatar.svg');
assert.equal(localAv[localAv.length - 1], DEFAULT_AVATAR);
const remoteAv = commentAvatarCandidates({ uid: 7, name: 'u', avatar: null, avatar_url: 'http://imgs.aixifan.com/a.jpg' }, true);
assert.ok(remoteAv.includes('https://imgs.aixifan.com/a.jpg'));
assert.ok(remoteAv.some((u) => u.startsWith('/media/member/7/avatar.')));
assert.equal(remoteAv[remoteAv.length - 1], DEFAULT_AVATAR);
const offlineAv = commentAvatarCandidates({ uid: 7, name: 'u', avatar: null, avatar_url: 'https://imgs.aixifan.com/a.jpg' }, false);
assert.ok(!offlineAv.some((u) => u.startsWith('https://')));
assert.ok(offlineAv.includes('/media/member/7/avatar.png'));
assert.deepEqual(commentAvatarCandidates({ uid: null, name: 'u', avatar: null }, true), [DEFAULT_AVATAR]);
// 默认（顶部“关联在线资源”关闭）不出现远程候选；开启后临时允许在线兜底，关闭后恢复
const onlineUser = { uid: 7, name: 'u', avatar: null, avatar_url: 'https://imgs.aixifan.com/a.jpg' };
assert.equal(onlineResourcesEnabled.value, false);
const defaultAv = commentAvatarCandidates(onlineUser);
assert.ok(!defaultAv.some((u) => u.startsWith('https://')));
assert.ok(defaultAv.includes('/media/member/7/avatar.png'));
assert.equal(defaultAv[defaultAv.length - 1], DEFAULT_AVATAR);
setOnlineResources(true);
assert.ok(commentAvatarCandidates(onlineUser).includes('https://imgs.aixifan.com/a.jpg'));
setOnlineResources(false);
assert.ok(!commentAvatarCandidates(onlineUser).includes('https://imgs.aixifan.com/a.jpg'));

// 头像框（共用资源，按 avatarFrame id 查本地包；仅“关联在线资源”开启时用保存的远程 URL 在线加载；都没有则不显示）
const frameIds = Object.keys((avatarFramesData as unknown as { frames: Record<string, unknown> }).frames);
assert.ok(frameIds.length > 0);
const localFrame = avatarFrameCandidates(frameIds[0], 'https://imgs.aixifan.com/frame.gif', false);
assert.equal(localFrame.length, 1);
assert.ok(localFrame[0].startsWith('/assets/avatar-frame/'));
assert.deepEqual(avatarFrameCandidates('999999', 'https://imgs.aixifan.com/frame.gif', false), []);
assert.deepEqual(avatarFrameCandidates('999999', 'https://imgs.aixifan.com/frame.gif', true), ['https://imgs.aixifan.com/frame.gif']);
assert.deepEqual(avatarFrameCandidates(null, 'https://imgs.aixifan.com/frame.gif', true), []);
assert.deepEqual(avatarFrameCandidates('0', 'https://imgs.aixifan.com/frame.gif', true), []);
setOnlineResources(true);
assert.deepEqual(avatarFrameCandidates('999999', 'http://imgs.aixifan.com/frame.gif'), ['https://imgs.aixifan.com/frame.gif']);
setOnlineResources(false);
assert.deepEqual(avatarFrameCandidates('999999', 'https://imgs.aixifan.com/frame.gif'), []);
// 本地有框时即使开启在线也只优先本地；远程候选追加在后
const both = avatarFrameCandidates(frameIds[0], 'https://imgs.aixifan.com/frame.gif', true);
assert.equal(both.length, 2);
assert.equal(both[0], localFrame[0]);

// 已转换的线上 CDN <img> 改写为本地文件
const remoteImg = renderEmoticons('<p><img class="ubb-emotion" src="http://tx-free-imgs2.acfun.cn/bs2/zt-image-host/08faa987e90810eebdfd9902"></p>');
assert.match(remoteImg, /src="\/assets\/emot\/big\//);
assert.doesNotMatch(remoteImg, /tx-free-imgs2/);

// 动态图片去重：SDK 追加的尾部图片区块由原版图片网格单独渲染
const imgTags = '<p><img src="/media/moment/1/img_0.png" alt=""></p>\n<p><img src="/media/moment/1/img_1.png" alt=""></p>';
assert.equal(stripMomentAppendedImages(`<p>hello</p>\n${imgTags}`, ['moment/1/img_0.png', 'moment/1/img_1.png']), '<p>hello</p>');

// 评论分页：按 100 楼分桶、数字降序，热评仅第一页；无 floor 时按顺序每 100 条分页
const cc = (id: string, floor?: number) => ({
  id, parent_id: null,
  user: { uid: 1, name: 'u', avatar: null },
  content: 'c', html: 'c', time: 1, like_count: 0, reply_count: 0,
  ...(floor === undefined ? {} : { floor }),
});
const comments: CommentsFile = {
  schema: 1, type: 'video', id: 'v', total: 5,
  hot: [cc('h', 150)],
  root: [cc('a', 59), cc('b', 43), cc('c', 150), cc('d', 99), cc('e', 100)],
  sub: {},
};
const p1 = sliceComments(comments, 1);
assert.equal(p1.pages, 2);
assert.deepEqual(p1.root.map((x) => x.id), ['c', 'e']);
assert.deepEqual(p1.hot.map((x) => x.id), ['h']);
const p2 = sliceComments(comments, 2);
assert.deepEqual(p2.root.map((x) => x.id), ['d', 'a', 'b']);
assert.equal(p2.hot.length, 0);
const noFloor: CommentsFile = {
  schema: 1, type: 'video', id: 'v', total: 101,
  hot: [], root: Array.from({ length: 101 }, (_, i) => cc(String(i))), sub: {},
};
const nf1 = sliceComments(noFloor, 1);
assert.equal(nf1.pages, 2);
assert.equal(nf1.root.length, 100);
assert.equal(sliceComments(noFloor, 2).root.length, 1);

// 线上评论时间格式：当年 MM-DD HH:mm、往年 YYYY-MM-DD；slashDate 兼容秒/毫秒
const nowYear = new Date().getFullYear();
const thisYearDate = new Date(nowYear, 8, 18, 22, 6, 0).getTime() / 1000;
assert.equal(pos2time(thisYearDate), '09-18 22:06');
const prevYearDate = new Date(nowYear - 1, 10, 25, 12, 0, 0).getTime() / 1000;
assert.equal(pos2time(prevYearDate), `${nowYear - 1}-11-25`);
assert.equal(slashDate(1674787200), slashDate(1674787200000));
assert.match(slashDate(1674787200), /^\d{4}\/\d{2}\/\d{2}$/);

// 盖楼模式链：无子回复的根单独成链；有子回复时根进入 quote-area 父链，按楼层倒序排列并分页
const tc = (id: string, floor: number, time: number) => ({ ...cc(id, floor), time });
const floorFile: CommentsFile = {
  schema: 1, type: 'video', id: 'v', total: 4, hot: [],
  root: [tc('r1', 100, 1000), tc('r2', 200, 3000)],
  sub: { r1: [tc('s1', 1, 1500), tc('s2', 2, 2500)] },
};
const fChains = buildFloorChains(floorFile);
assert.deepEqual(fChains.map((c) => c.main.id), ['r2', 's2', 's1']);
assert.deepEqual(fChains[1].parents.map((p) => p.id), ['r1']);
const soloChains = buildFloorChains({ ...floorFile, root: [tc('solo', 300, 4000)], sub: {} });
assert.deepEqual(soloChains[0].parents, []);
assert.equal(soloChains[0].main.id, 'solo');
const fs1 = sliceFloorChains(floorFile, 1, 2);
assert.equal(fs1.pages, 2);
assert.equal(fs1.chains.length, 2);
assert.equal(sliceFloorChains(floorFile, 2, 2).chains.length, 1);

// 弹幕：新旧结构互转 + mode 映射 + 高级弹幕字段保留/过滤
const df: DanmakuFile = { schema: 1, type: 'video', id: 'v', part: 0, items: [
  { time_ms: 1500, mode: 1, color: 16777215, size: 25, text: 'a' },
  { time_ms: 2500, mode: 5, color: 255, size: 25, text: 'b' },
  { time_ms: 3500, mode: 4, color: 0, size: 25, text: 'c' },
  { time_ms: 4500, mode: 6, color: 1, size: 25, text: 'd' },
  { time_ms: 5500, mode: 1, color: 16777215, size: 30, text: '', type: 1,
    advanced: { content: '高级', contentType: 0, startTime: 5500, durationTime: 1000, animationFrames: [] } },
]};
const legacy = toLegacyDanmaku(df);
assert.equal(legacy?.length, 5);
assert.equal(legacy?.[0].position, 1500);
assert.equal(legacy?.[0].body, 'a');
assert.equal(legacy?.[0].size, 25);
assert.equal(legacy?.[0].type, 0);
assert.equal(legacy?.[0].advanced, null);
assert.equal(legacy?.[4].type, 1);
assert.equal(legacy?.[4].size, 30);
assert.equal(legacy?.[4].advanced?.content, '高级');
const dp = toDplayerDanmaku(legacy!);
assert.equal(dp.length, 4);
assert.deepEqual(dp.map((x) => x.type), [0, 1, 2, 0]);
assert.deepEqual(dp.map((x) => x.time), [1.5, 2.5, 3.5, 4.5]);

// 视频模型：无 raw 时回退 meta，原版字段完整；有 raw 时保留平台 Show 字符串
const baseVideo: any = {
  schema: 1, type: 'video', id: '4741185', saved_at: 1790000000, title: '标题',
  url: 'https://www.acfun.cn/v/ac4741185', status: 'partial', raw: null, comments: null,
  up: { uid: 39088, name: 'UP', signature: '签名', fan_count: 43, following_count: 166, contribute_count: 10 },
  cover: 'video/4741185/cover.svg', members: {},
  meta: { description: '描述', tags: ['标签'], publish_time: 1543150325, duration_ms: 8000,
    view_count: 12345, like_count: 678, comment_count: 6, stow_count: 88, banana_count: 30, share_count: 9,
    channel: { parentId: 123, parentName: '舞蹈', id: 135, name: '综合舞蹈' } },
  parts: [
    { index: 0, id: '1', title: 'P1', duration_ms: 8000, status: 'ok', error: null,
      video: { path: 'video/4741185/4741185_480p.mp4', mime: 'video/mp4', size: 1, quality: '480P', width: 480, height: 270 },
      danmaku: 'data/video/4741185.0.danmaku.json', scenes: null },
    { index: 1, id: '2', title: 'P2', duration_ms: 1, status: 'failed', error: '失败', video: null, danmaku: null, scenes: null },
  ],
};
const videoNoRaw = buildVideoView(baseVideo, { raw: null, user: { href: '39088', name: 'UP', fanCount: '43', fanCountValue: 43 } }, '/assets/img/defaultAvatar.jpg');
assert.equal(videoNoRaw.raw.viewCountShow, '1.2万');
assert.equal(videoNoRaw.raw.danmakuCountShow, '0');
assert.equal(videoNoRaw.raw.createTime, unix2datestr(1543150325, 'date'));
assert.equal(videoNoRaw.parts[0].videoUrl, '/media/video/4741185/4741185_480p.mp4');
assert.equal(videoNoRaw.parts[0].posterUrl, '/media/video/4741185/cover.svg');
assert.equal(videoNoRaw.parts[1].videoUrl, null);
assert.equal(videoNoRaw.parts[0].videoQuality, '480P');
assert.equal(videoNoRaw.parts[1].videoQuality, null);
assert.equal(videoNoRaw.raw.channel.name, '综合舞蹈');
const videoRaw = buildVideoView(baseVideo, {
  raw: { title: '标题', viewCountShow: '335.0万', danmakuCountShow: '2308', commentCountShow: '8109',
    likeCountShow: '1.1万', stowCountShow: '3.8万', bananaCountShow: '13.9万', shareCountShow: '7771',
    createTime: '2018-11-25', tagList: [{ name: '硬核', id: '318' }], channel: { parentId: 123, parentName: '舞蹈', id: 135, name: '综合舞蹈' } },
  user: { href: '39088', name: 'UP', fanCount: '43', fanCountValue: 43, verifiedTypes: [1, 2] },
}, '/assets/img/defaultAvatar.jpg');
assert.equal(videoRaw.raw.viewCountShow, '335.0万');
assert.equal(videoRaw.raw.danmakuCountShow, '2308');
assert.equal(videoRaw.raw.createTime, '2018-11-25');
assert.equal(videoRaw.raw.tagList[0].id, '318');
assert.deepEqual(videoRaw.raw.user.verifiedTypes, [1, 2]);

// 番剧模型：raw 缺失时 relatedBangumis 会给空数组，避免模板 .length 访问异常
const baseBangumi: any = {
  schema: 1, type: 'bangumi', id: '10086', saved_at: 1790000000, title: '番剧', url: 'https://www.acfun.cn/bangumi/aa10086',
  status: 'ok', raw: null, comments: null, up: { uid: 1, name: '搬运' }, cover: 'bangumi/10086/cover.svg', members: {},
  meta: { description: '简介', tags: ['番剧'], publish_time: 1, duration_ms: 1, view_count: 54321, like_count: 2345,
    comment_count: 0, latest_item: '更新至第 2 话', episode_name: '第 1 话', stow_count: 321, banana_count: 12, share_count: 4 },
  parts: [{ index: 0, id: '10086_1', title: '第 1 话', duration_ms: 8000, status: 'ok', error: null,
    video: { path: 'bangumi/10086/10086_1.mp4', mime: 'video/mp4', size: 1, quality: '480P', width: 480, height: 270 }, danmaku: null, scenes: null }],
};
const bg = buildBangumiView(baseBangumi, { raw: null, user: { href: '1', name: '搬运' } }, '/assets/img/defaultAvatar.jpg');
assert.deepEqual(bg.raw.data.relatedBangumis, []);
assert.equal(bg.raw.data.latestItem, '更新至第 2 话');
assert.equal(bg.parts[0].videoQuality, '480P');
assert.equal(bg.raw.data.playCountShow, '5.4万');
assert.equal(bg.raw.data.stowCountShow, '321');
assert.equal(bg.initialEpisode, '第 1 话');

// 文章模型：标题/频道/统计/安全正文
const baseArticle: any = {
  schema: 1, type: 'article', id: '37416587', saved_at: 1790000000, title: '文章标题', url: 'https://www.acfun.cn/a/ac37416587',
  status: 'ok', raw: null, comments: null, up: { uid: 39088, name: 'UP', signature: '签名', fan_count: 43, following_count: 166, contribute_count: 10 },
  cover: null, members: {}, meta: { publish_time: 1663078699, tags: ['a'], view_count: 8528, like_count: 103, comment_count: 61,
    channel: { parentId: 63, parentName: '文章', id: 73, name: '生活' }, realm: { realmId: 5, realmName: '杂谈' },
    stow_count: 202, banana_count: 649, share_count: 10 },
  content: { format: 'html', html: '<p>正文</p>', text: '正文' }, images: [],
};
const art = buildArticleView(baseArticle, { raw: null, user: { href: '39088', name: 'UP', fanCount: '43', fanCountValue: 43 } }, '/assets/img/defaultAvatar.jpg');
assert.equal(art.raw.title, '文章标题');
assert.equal(art.raw.formatViewCount, '8528');
assert.equal(art.raw.formatCommentCount, '61');
assert.equal(art.raw.createTime, unix2datestr(1663078699, 'date'));
assert.equal(art.raw.channel.name, '生活');
assert.equal(art.raw.realm.realmName, '杂谈');
assert.equal(art.contentHtml, '<p>正文</p>');

// 动态模型：转发封面不会把远程图片直接暴露给 CSP；有本地图时回退本地图
const baseMoment: any = {
  schema: 1, type: 'moment', id: '556677', saved_at: 1790000000, title: '动态', url: 'https://www.acfun.cn/moment/am556677',
  status: 'ok', raw: null, comments: null, up: { uid: 2, name: '作者' }, cover: null, members: {},
  meta: { publish_time: 1782000000, tags: [], view_count: 432, like_count: 56, comment_count: 0, banana_count: 5, share_count: 2 },
  content: { format: 'html', html: '<p>正文</p><p><img src="/media/moment/556677/img_0.png" alt=""></p>', text: '正文' },
  images: ['moment/556677/img_0.png'],
};
const mo = buildMomentView(baseMoment, {
  raw: { repostSource: { resourceType: 2, resourceId: '4741185', shareUrl: 'https://www.acfun.cn/v/ac4741185', coverUrl: 'https://imgs.example/x.jpg',
    user: { userId: '3', userName: '被转发' }, detail: { description: '视频' }, viewCount: 1, commentCount: 2, playDuration: '00:01' } },
  user: { href: '2', name: '作者' },
}, '/assets/img/defaultAvatar.jpg');
assert.equal(mo.contentHtml, '<p>正文</p>');
assert.deepEqual(mo.images, ['/media/moment/556677/img_0.png']);
assert.equal(mo.raw.repostSource.coverUrl, '/media/moment/556677/img_0.png');
assert.equal(mo.raw.repostSource.user.userName, '被转发');
assert.equal(mo.raw.createTime, unix2datestr(1782000000));


// API 解析边界：迁移的 member.profile={}、danmaku.part 字符串/数字兼容、schema 错误显式抛错
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/data/member/39088.json') {
      return new Response(JSON.stringify({
        schema: 1, type: 'member', id: '39088', saved_at: 1790000000, title: 'm', url: 'https://www.acfun.cn/u/39088',
        status: 'ok', raw: null, comments: null, up: null, cover: null, members: {},
        member: { uid: 39088, name: 'm', avatar: null, signature: '', profile: {} },
        contributions: { video: [], article: [], album: [], complete: false },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url === '/data/video/1.0.danmaku.json') {
      return new Response(JSON.stringify({ schema: 1, type: 'video', id: '1', part: '0', items: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url === '/data/video/2.0.danmaku.json') {
      return new Response(JSON.stringify({ schema: 1, type: 'video', id: '2', part: 0, items: [
        { time_ms: 10, mode: 1, color: 1, size: 25, text: 'n' },
        { time_ms: 20, mode: 1, color: 1, size: 25, text: '', type: 1, advanced: { content: 'adv' } },
        { time_ms: 30, mode: 1, color: 1, size: 25, text: '', type: 1, advanced: '{"content":"str"}' },
        { time_ms: 40, mode: 1, color: 1, size: 25, text: '', type: 1, advanced: '{bad' },
        { time_ms: 50, mode: 1, color: 1, size: 25, text: '', type: 1 },
        { time_ms: 60, mode: 1, color: 1, size: 25, text: 't', type: 2 },
      ] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url === '/data/video/999.json') {
      return new Response(JSON.stringify({ schema: 2 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error('unexpected fetch: ' + url);
  }) as typeof fetch;
  const migratedMember = await fetchDetail('member', '39088');
  assert.equal(migratedMember.type === 'member' ? migratedMember.member.profile.video_count : -1, 0);
  const danmaku = await fetchDanmaku('data/video/1.0.danmaku.json', 'video', '1', 0);
  assert.equal(danmaku.items.length, 0);
  const dm2 = await fetchDanmaku('data/video/2.0.danmaku.json', 'video', '2', 0);
  assert.equal(dm2.items[0].type, 0);
  assert.equal(dm2.items[1].type, 1);
  assert.equal(dm2.items[1].advanced?.content, 'adv');
  assert.equal(dm2.items[2].advanced?.content, 'str');
  assert.equal(dm2.items[3].advanced, null);
  assert.equal(dm2.items[4].advanced, null);
  assert.equal(dm2.items[5].type, 0);
  let rejected = false;
  try {
    await fetchDetail('video', '999');
  } catch (error) {
    rejected = true;
    assert.equal((error as { kind?: string }).kind, 'schema_mismatch');
  }
  assert.equal(rejected, true);
} finally {
  globalThis.fetch = originalFetch;
}
console.log('[api-parser] OK: migrated member profile, part coercion, schema mismatch error');


// ---------- 播放器：引擎偏好 / 设置 / 弹幕纯逻辑 ----------
function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) { return map.get(key) ?? null; },
    setItem(key: string, value: string) { map.set(key, value); },
    dump() { return map; },
  };
}
const prefStore = makeMemoryStorage();
assert.equal(readEnginePreference(prefStore), 'acplayer');
writeEnginePreference('dplayer', prefStore);
assert.equal(readEnginePreference(prefStore), 'dplayer');
assert.equal(prefStore.dump().get(PLAYER_ENGINE_KEY), 'dplayer');
prefStore.setItem(PLAYER_ENGINE_KEY, 'bogus');
assert.equal(readEnginePreference(prefStore), 'acplayer');
assert.equal(resolvePlayerEngine({ preferred: 'dplayer', hasVideo: true, dplayerAvailable: true }), 'dplayer');
assert.equal(resolvePlayerEngine({ preferred: 'dplayer', hasVideo: true, dplayerAvailable: false }), 'native');
assert.equal(resolvePlayerEngine({ preferred: 'acplayer', hasVideo: true, isFile: true }), 'native');
assert.equal(resolvePlayerEngine({ hasVideo: false }), null);
assert.equal(resolvePlayerEngine({ preferred: 'nope', hasVideo: true }), 'acplayer');
assert.deepEqual(loadDanmakuSettings(prefStore), DEFAULT_DANMAKU_SETTINGS);
saveDanmakuSettings({ enabled: false, opacity: 2, fontScale: 0.1, speedScale: 9, area: 33 as never }, prefStore);
const ds = loadDanmakuSettings(prefStore);
assert.equal(ds.enabled, false);
assert.equal(ds.opacity, 1);
assert.equal(ds.fontScale, 0.5);
assert.equal(ds.speedScale, 2);
assert.equal(ds.area, 100);
assert.deepEqual(sanitizeDanmakuSettings({ area: 50, opacity: 0.25 }), { enabled: true, opacity: 0.25, fontScale: 1, speedScale: 1, area: 50 });
assert.deepEqual(sanitizePlayerSettings({ autoPlay: true }), { autoPlay: true, autoNext: true });
savePlayerSettings({ autoPlay: true, autoNext: false }, prefStore);
assert.deepEqual(loadPlayerSettings(prefStore), { autoPlay: true, autoNext: false });
assert.deepEqual(loadPlayerSettings(prefStore), { autoPlay: true, autoNext: false });
prefStore.setItem(DANMAKU_SETTINGS_KEY, '{bad');
assert.deepEqual(loadDanmakuSettings(prefStore), DEFAULT_DANMAKU_SETTINGS);
prefStore.setItem('acsaver.playerSettings', '{bad');
assert.deepEqual(loadPlayerSettings(prefStore), DEFAULT_PLAYER_SETTINGS);

// 普通弹幕：过滤高级/空文本、排序、分类、颜色、时间、轨道与位置
const normalItems = normalizeNormalDanmaku([
  { danmakuId: 'a', userId: '', position: 500, body: '  滚动  ', mode: 1, color: 255, size: 25, type: 0, advanced: null },
  { danmakuId: 'b', userId: '', position: 100, body: '高级', mode: 1, color: 1, size: 25, type: 1, advanced: {} },
  { danmakuId: 'c', userId: '', position: 200, body: '', mode: 1, color: 1, size: 25, type: 0, advanced: null },
  { danmakuId: 'd', userId: '', position: 100, body: '顶部', mode: 5, color: 16777215, size: 200, type: 0, advanced: null },
]);
assert.equal(normalItems.length, 2);
assert.equal(normalItems[0].text, '顶部');
assert.equal(normalItems[0].size, 100);
assert.equal(normalItems[0].timeMs, 100);
assert.equal(normalItems[1].timeMs, 500);
assert.equal(classifyMode(1), 'scroll');
assert.equal(classifyMode(6), 'reverse');
assert.equal(classifyMode(5), 'top');
assert.equal(classifyMode(4), 'bottom');
assert.equal(classifyMode(7), 'scroll');
assert.equal(classifyMode(3), 'bottom');
assert.equal(classifyMode(2), 'top');
assert.equal(colorToCss(255), '#0000ff');
assert.equal(colorToCss(16777215), '#ffffff');
assert.equal(formatTime(0), '00:00');
assert.equal(formatTime(75), '01:15');
assert.equal(formatTime(3661), '01:01:01');
assert.equal(computeRollingX(0, 8000, 1000, 200, false), 1000);
assert.equal(computeRollingX(4000, 8000, 1000, 200, false), 400);
assert.equal(computeRollingX(8000, 8000, 1000, 200, false), -200);
assert.equal(computeRollingX(0, 8000, 1000, 200, true), -200);
assert.equal(computeRollingX(8000, 8000, 1000, 200, true), 1000);
const avail = trackAvailableAt(1000, 8000, 200, 1000, 24);
assert.ok(avail > 1000 && avail < 9000);
assert.equal(allocateTrack([-Infinity, avail], 500), 0);
assert.equal(allocateTrack([avail, 0], 1000), 1);
assert.equal(allocateTrack([avail, avail], 1000), -1);
const alive = selectActiveKeys(normalItems, 1000, () => 8000);
assert.deepEqual(alive, [normalItems[0].key, normalItems[1].key]);
assert.deepEqual(selectActiveKeys(normalItems, 9000, () => 8000), []);

// 高级弹幕：关键帧 / 九宫格 / 缓动 / 文本样式
assert.deepEqual(anchorOffset(0), { left: '0%', top: '0%' });
assert.deepEqual(anchorOffset(4), { left: '-50%', top: '-50%' });
assert.deepEqual(anchorOffset(8), { left: '-100%', top: '-100%' });
assert.equal(transformOrigin(0), 'left top');
assert.equal(transformOrigin(4), 'center center');
assert.equal(transformOrigin(8), 'right bottom');
assert.equal(normalizeEasing('linear'), 'linear');
assert.equal(normalizeEasing('quadEaseIn'), 'cubic-bezier(0.55, 0.085, 0.68, 0.53)');
assert.equal(normalizeEasing('cubic-bezier(0.1, 0.2, 0.3, 0.4)'), 'cubic-bezier(0.1, 0.2, 0.3, 0.4)');
assert.equal(normalizeEasing('steps(4, end)'), 'steps(4, end)');
assert.equal(normalizeEasing('evil; color:red'), 'linear');
assert.equal(normalizeEasing(undefined), 'linear');

const advInput = {
  id: 'a1', content: 'hi', contentType: 0, startTime: 1000, durationTime: 999999,
  zIndex: 500, anchor: 12,
  wordStyle: {
    font: 'SimHei;color:red', size: 9999, bold: true, stroke: true, color: 'red', blur: 500,
    shadow: { x: 999, y: -999, color: 'rgb(1,2,3)', blur: 500 },
    shine: { color: '#fff', blur: 10, size: 10 },
  },
  animationFrames: [
    {
      from: { pos: { x: -10, y: 150 }, rotate: { x: 99999 }, scale: { x: 0 } },
      to: { pos: { x: 50, y: 50 }, rotate: { z: 45 } },
      timingFunction: 'quadEaseIn', staticTime: 500, moveTime: 1500,
    },
    { from: {}, to: {}, timingFunction: 'bogus', staticTime: 0, moveTime: 1000 },
  ],
  rotate: { x: 1, y: 2, z: 3 }, scale: { x: 2, y: 2 },
};
const normAdv = normalizeAdvancedDanmaku(advInput);
assert.ok(normAdv);
assert.equal(normAdv!.content, 'hi');
assert.equal(normAdv!.zIndex, 99);
assert.equal(normAdv!.anchor, 8);
assert.equal(normAdv!.durationTime, 3000);
assert.equal(normAdv!.wordStyle.size, 500);
assert.equal(normAdv!.wordStyle.color, '#ffffff');
assert.equal(normAdv!.wordStyle.font, 'SimHeicolor:red');
assert.equal(normAdv!.wordStyle.blur, 100);
assert.equal(normAdv!.wordStyle.shadow?.x, 100);
assert.equal(normAdv!.wordStyle.shadow?.y, -100);
assert.equal(normAdv!.wordStyle.shadow?.blur, 100);
assert.equal(normAdv!.wordStyle.shadow?.color, 'rgb(1,2,3)');
assert.equal(normAdv!.wordStyle.shine?.blur, 10);
assert.equal(normAdv!.wordStyle.shine?.size, 10);
assert.equal(normAdv!.animationFrames.length, 2);
assert.equal(normAdv!.animationFrames[0].from.pos.x, 0);
assert.equal(normAdv!.animationFrames[0].from.pos.y, 100);
assert.equal(normAdv!.animationFrames[0].from.rotate.x, 3600);
assert.equal(normAdv!.animationFrames[0].from.scale.x, 0.01);
assert.equal(normAdv!.animationFrames[0].to.rotate.z, 45);
assert.equal(normAdv!.animationFrames[1].from.pos.x, 50);
assert.equal(normAdv!.animationFrames[1].from.rotate.z, 45);
const builtAdv = buildAdvancedKeyframes(normAdv!, { w: 1000, h: 500 }, 7);
assert.equal(builtAdv.keyframeNames.length, 2);
assert.equal(builtAdv.frameDurations[0], 2000);
assert.equal(builtAdv.frameDurations[1], 1000);
assert.equal(builtAdv.totalDuration, 3000);
assert.ok(builtAdv.keyframeNames[0].startsWith('dg_7_'));
assert.ok(builtAdv.keyframesCss.includes('@keyframes dg_7_'));
assert.ok(builtAdv.keyframesCss.includes('25.0000%'));
assert.ok(builtAdv.keyframesCss.includes('translate3d(0px, 500px, 0)'));
assert.ok(builtAdv.keyframesCss.includes('translate3d(500px, 250px, 0)'));
assert.ok(builtAdv.keyframesCss.includes('cubic-bezier(0.55, 0.085, 0.68, 0.53)'));
assert.equal(builtAdv.transformOrigin, 'right bottom');
const advStyle = advancedTextStyle(normAdv!);
assert.equal(advStyle.fontSize, '500px');
assert.equal(advStyle.fontWeight, 'bold');
assert.equal(advStyle.filter, 'blur(100px)');
assert.ok(advStyle.textShadow?.includes('rgb(0, 0, 0) 1px 0px 1px'));
assert.ok(advStyle.textShadow?.includes('100px -100px 100px rgb(1,2,3)'));
assert.ok(advStyle.textShadow?.includes('0px 0px 40px #fff'));
assert.ok(advStyle.transform.includes('rotateZ(3deg)'));
assert.ok(advStyle.transform.includes('scaleX(2)'));

// 高级弹幕：非法输入降级
const oneFrame = [{ from: { pos: { x: 0, y: 0 } }, to: { pos: { x: 50, y: 50 } }, moveTime: 1000 }];
assert.equal(normalizeAdvancedDanmaku('{bad'), null);
assert.equal(normalizeAdvancedDanmaku(null), null);
assert.equal(normalizeAdvancedDanmaku({ content: '   ', animationFrames: oneFrame }), null);
assert.equal(normalizeAdvancedDanmaku({ content: 'x', animationFrames: [] }), null);
assert.equal(normalizeAdvancedDanmaku({ content: 'x', animationFrames: Array.from({ length: 21 }, () => oneFrame[0]) }), null);
assert.equal(normalizeAdvancedDanmaku({ content: 'x', animationFrames: [{ from: {}, to: {} }] }), null);
assert.equal(normalizeAdvancedDanmaku({ content: 'x', contentType: 1, animationFrames: oneFrame }), null);
assert.equal(normalizeAdvancedDanmaku({ content: 'data:image/svg+xml;base64,AAA', contentType: 1, animationFrames: oneFrame }), null);
const imgOk = normalizeAdvancedDanmaku({ content: 'data:image/png;base64,AAAA', contentType: 1, animationFrames: oneFrame });
assert.ok(imgOk && imgOk.contentType === 1);
const jsonOk = normalizeAdvancedDanmaku(JSON.stringify({ id: 'json-adv', content: 'x', animationFrames: oneFrame }));
assert.ok(jsonOk && jsonOk.id === 'json-adv' && jsonOk.startTime === 0);
assert.equal(jsonOk!.durationTime, 1000);
const fallbackId = normalizeAdvancedDanmaku({ content: 'x', animationFrames: oneFrame }, 'dm-3');
assert.equal(fallbackId?.id, 'dm-3');

console.log('[legacy-models] OK: formatting, emoticons, comments pagination, danmaku, models, player');
