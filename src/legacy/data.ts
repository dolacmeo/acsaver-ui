import { fetchDetail, fetchShard } from '../api/client';
import { mediaUrl } from '../api/paths';
import type {
  AdvancedDanmaku,
  AnyDetail,
  ArticleDetail,
  CommentEntry,
  CommentsFile,
  DanmakuFile,
  LiveDetail,
  MemberDetail,
  SaverType,
  Shard,
  UpRef,
  VideoDetail,
  VideoPart,
} from '../api/types';
import { formatCountAcfun, formatUnix, isObj, unix2datestr, type AnyObj } from './util';

const rawCache = new Map<string, Promise<AnyObj | null>>();
const memberProfileCache = new Map<string, Promise<AnyObj | null>>();
const shardCache = new Map<SaverType, Promise<Shard>>();

export async function loadRaw(detail: Pick<AnyDetail, 'raw'>): Promise<AnyObj | null> {
  if (!detail.raw) return null;
  const url = mediaUrl(detail.raw);
  if (!url) return null;
  let pending = rawCache.get(url);
  if (!pending) {
    pending = (async () => {
      try {
        const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-cache' });
        if (!res.ok) return null;
        const text = await res.text();
        const parsed: unknown = JSON.parse(text);
        return isObj(parsed) ? parsed : null;
      } catch {
        return null;
      }
    })();
    rawCache.set(url, pending);
  }
  return pending;
}

/** 旧保存库里 member/<uid>/data/raw.json 是用户资料快照；新契约未提供读取接口，这里只做本地上限读取，失败即忽略。 */
export async function loadMemberProfile(uid: unknown): Promise<AnyObj | null> {
  const key = String(uid ?? '').trim();
  if (!key || /[\\/\0:]/.test(key) || key.startsWith('.')) return null;
  let pending = memberProfileCache.get(key);
  if (!pending) {
    const url = `/media/member/${encodeURIComponent(key)}/data/raw.json`;
    pending = (async () => {
      try {
        const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-cache' });
        if (!res.ok) return null;
        const parsed: unknown = JSON.parse(await res.text());
        return isObj(parsed) ? parsed : null;
      } catch {
        return null;
      }
    })();
    memberProfileCache.set(key, pending);
  }
  return pending;
}

export function loadShardCached(type: SaverType): Promise<Shard> {
  let pending = shardCache.get(type);
  if (!pending) {
    pending = fetchShard(type);
    shardCache.set(type, pending);
  }
  return pending;
}

export async function itemExistsInLibrary(type: 'video' | 'article' | 'bangumi' | 'moment', id: string): Promise<boolean> {
  try {
    const shard = await loadShardCached(type);
    return shard.items.some((item) => String(item.id) === String(id));
  } catch {
    return false;
  }
}

function asText(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function numberLike(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function buildUser(rawUser: AnyObj | undefined, up: UpRef | null | undefined, profile?: AnyObj | null): AnyObj {
  const r = rawUser ?? {};
  const p = profile ?? {};
  const merged: AnyObj = { ...p, ...r };
  const uid = asText(merged.href ?? merged.id ?? merged.userId ?? up?.uid ?? '');
  const verifiedRaw = merged.verifiedTypes;
  const verifiedTypes = Array.isArray(verifiedRaw) ? verifiedRaw.map((x) => Number(x)).filter((x) => Number.isFinite(x)) : [];
  const fanValueRaw = merged.fanCountValue ?? up?.fan_count ?? merged.followed;
  const fanCount = merged.fanCount ?? (fanValueRaw !== undefined && fanValueRaw !== null ? formatCountAcfun(fanValueRaw) : '');
  const followingValueRaw = merged.followingCountValue ?? up?.following_count ?? merged.following;
  const followingCount = merged.followingCount ?? (followingValueRaw !== undefined && followingValueRaw !== null ? formatCountAcfun(followingValueRaw) : '');
  const contributeValueRaw = merged.contributeCountValue ?? up?.contribute_count ?? merged.contentCount;
  const contributeCount = merged.contributeCount ?? (contributeValueRaw !== undefined && contributeValueRaw !== null ? formatCountAcfun(contributeValueRaw) : '');
  return {
    ...merged,
    id: asText(merged.id ?? uid),
    href: uid,
    name: asText(merged.name ?? up?.name ?? ''),
    signature: asText(merged.signature ?? up?.signature ?? ''),
    nameColor: numberLike(merged.nameColor ?? merged.name_color, 0),
    nameStyle: asText(merged.nameStyle),
    verifiedTypes,
    verifiedText: asText(merged.verifiedText),
    comeFrom: asText(merged.comeFrom),
    registerTime: merged.registerTime ?? (up as AnyObj | undefined)?.register_time ?? '',
    fanCountValue: fanValueRaw ?? 0,
    fanCount,
    followingCountValue: followingValueRaw ?? 0,
    followingCount,
    contributeCountValue: contributeValueRaw ?? 0,
    contributeCount,
  };
}

export interface UpContext {
  raw: AnyObj | null;
  user: AnyObj;
}

export async function loadUpContext(detail: AnyDetail): Promise<UpContext> {
  const raw = await loadRaw(detail);
  const rawUser = raw && isObj(raw.user) ? (raw.user as AnyObj) : undefined;
  const uid = asText(rawUser?.href ?? rawUser?.id ?? detail.up?.uid ?? '');
  const profile = uid ? await loadMemberProfile(uid) : null;
  return { raw, user: buildUser(rawUser, detail.up, profile) };
}

/** 详情页 UP 主头像：优先 members 映射，其次本地上限探测，最后默认头像。 */
const avatarProbeCache = new Map<string, Promise<string | null>>();

function probeMemberAvatar(uid: string): Promise<string | null> {
  let pending = avatarProbeCache.get(uid);
  if (!pending) {
    pending = (async () => {
      for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'gif']) {
        const candidate = `/media/member/${encodeURIComponent(uid)}/avatar.${ext}`;
        try {
          const res = await fetch(candidate, { method: 'HEAD', cache: 'no-cache' });
          if (res.ok) return candidate;
        } catch {
          /* ignore */
        }
      }
      return null;
    })();
    avatarProbeCache.set(uid, pending);
  }
  return pending;
}

export async function resolveDetailAvatar(detail: AnyDetail, uid: unknown, explicit?: unknown): Promise<string> {
  const fallback = '/assets/img/defaultAvatar.jpg';
  if (typeof explicit === 'string' && explicit) {
    const url = mediaUrl(explicit);
    if (url) return url;
  }
  const key = asText(uid, '');
  if (key) {
    const fromMembers = detail.members?.[key]?.avatar;
    const known = mediaUrl(fromMembers ?? null);
    if (known) return known;
    const probed = await probeMemberAvatar(key);
    if (probed) return probed;
  }
  return fallback;
}

function rawTagList(raw: AnyObj | null, labels: string[] | undefined): AnyObj[] {
  if (Array.isArray(raw?.tagList)) return raw.tagList as AnyObj[];
  return (labels ?? []).map((name) => ({ name, id: '' }));
}

function createParts(detail: VideoDetail, raw: AnyObj | null): AnyObj[] {
  const rawParts: AnyObj[] = Array.isArray(raw?.videoList) ? raw.videoList : [];
  const coverUrl = mediaUrl(detail.cover);
  return detail.parts.map((part: VideoPart, i: number) => {
    const rp = rawParts[i] ?? {};
    const title = asText(part.title || rp.title || `Part${i + 1}`);
    const videoUrl = part.video ? mediaUrl(part.video.path) : null;
    return {
      order: i,
      index: part.index,
      id: part.id,
      title,
      label: asText(rp.title || title),
      videoId: asText(rp.id ?? part.id),
      legacyHref: raw?.dougaId ? `${String(raw.dougaId)}${i > 0 ? `_${i + 1}` : ''}` : `${detail.id}${i > 0 ? `_${i + 1}` : ''}`,
      duration: part.duration_ms || rp.durationMillis || 0,
      status: part.status,
      error: part.error ?? '',
      videoUrl,
      danmakuRel: part.danmaku,
      danmakuPart: part.index,
      scenes: part.scenes,
      posterUrl: coverUrl,
      videoWidth: part.video?.width ?? null,
      videoHeight: part.video?.height ?? null,
      videoQuality: part.video?.quality ?? null,
    };
  });
}

export function buildVideoView(detail: VideoDetail, ctx: UpContext, avatarUrl: string): AnyObj {
  const raw = ctx.raw ?? {};
  const meta = detail.meta;
  const parts = createParts(detail, ctx.raw);
  const firstRawPart = Array.isArray(ctx.raw?.videoList) && isObj(ctx.raw?.videoList?.[0]) ? ctx.raw.videoList[0] : {};
  const viewCount = numberLike(raw.viewCount ?? meta.view_count, 0);
  const commentCount = numberLike(raw.commentCount ?? meta.comment_count, 0);
  const danmakuCount = numberLike(raw.danmakuCount ?? meta.danmaku_count ?? firstRawPart.danmakuCount, 0);
  const likeCount = numberLike(raw.likeCount ?? meta.like_count, 0);
  const stowCount = numberLike(raw.stowCount ?? meta.stow_count, 0);
  const bananaCount = numberLike(raw.bananaCount ?? meta.banana_count, 0);
  const shareCount = numberLike(raw.shareCount ?? meta.share_count, 0);
  const publishSeconds = numberLike(meta.publish_time, 0);
  const channel = isObj(raw.channel) ? raw.channel : (isObj(meta.channel) ? meta.channel : null);
  const rawView = {
    ...raw,
    title: asText(raw.title ?? detail.title),
    description: asText(raw.description ?? meta.description ?? ''),
    tagList: rawTagList(ctx.raw, meta.tags),
    user: ctx.user,
    channel,
    videoList: parts.map((p) => ({ id: p.videoId, title: p.title })),
    originalDeclare: raw.originalDeclare === true || raw.originalDeclare === 1,
    staffContribute: raw.staffContribute === true,
    staffInfos: Array.isArray(raw.staffInfos) ? raw.staffInfos : [],
    upInfo: isObj(raw.upInfo) ? raw.upInfo : { staffRoleName: '' },
    viewCount,
    viewCountShow: asText(raw.viewCountShow || formatCountAcfun(viewCount)),
    danmakuCount,
    danmakuCountShow: asText(raw.danmakuCountShow || formatCountAcfun(danmakuCount)),
    commentCount,
    commentCountShow: asText(raw.commentCountShow || formatCountAcfun(commentCount)),
    likeCount,
    likeCountShow: asText(raw.likeCountShow || formatCountAcfun(likeCount)),
    stowCount,
    stowCountShow: asText(raw.stowCountShow || formatCountAcfun(stowCount)),
    bananaCount,
    bananaCountShow: asText(raw.bananaCountShow || formatCountAcfun(bananaCount)),
    shareCount,
    shareCountShow: asText(raw.shareCountShow || formatCountAcfun(shareCount)),
    createTime: asText(raw.createTime || unix2datestr(publishSeconds, 'date')),
    createTimeMillis: raw.createTimeMillis ?? publishSeconds * 1000,
    fanCountValue: ctx.user.fanCountValue,
  };
  return {
    raw: rawView,
    up: ctx.user,
    parts,
    avatarUrl,
    url: asText(detail.url),
    id: String(detail.id),
    savedAt: detail.saved_at,
    cacheText: formatUnix(detail.saved_at),
    isPartial: detail.status === 'partial',
    status: detail.status,
    currentPartIndex: 0,
  };
}

export function buildBangumiView(detail: VideoDetail, ctx: UpContext, avatarUrl: string): AnyObj {
  const raw = ctx.raw ?? {};
  const meta = detail.meta;
  const rd = isObj(raw.data) ? raw.data : {};
  const rawItems: AnyObj[] = Array.isArray(raw.list?.items) ? raw.list.items : [];
  const coverUrl = mediaUrl(detail.cover);
  const parts = detail.parts.map((part: VideoPart, i: number) => {
    const ep = rawItems[i] ?? {};
    const episodeName = asText(ep.episodeName);
    const episodeTitle = asText(ep.title ?? part.title);
    const label = episodeName ? `${episodeName} ${episodeTitle}`.trim() : asText(part.title || episodeTitle || `第${i + 1}话`);
    const videoUrl = part.video ? mediaUrl(part.video.path) : null;
    return {
      order: i,
      index: part.index,
      id: part.id,
      title: asText(part.title || episodeTitle || label),
      label,
      episodeName,
      episodeTitle,
      videoId: asText(ep.videoId ?? part.id),
      legacyHref: ep.bangumiId
        ? `${String(ep.bangumiId)}${i > 0 ? `_36188_${String(ep.itemId ?? part.id)}` : ''}`
        : `${detail.id}${i > 0 ? `_36188_${part.id}` : ''}`,
      duration: part.duration_ms || ep.durationMillis || 0,
      status: part.status,
      error: part.error ?? '',
      videoUrl,
      danmakuRel: part.danmaku,
      danmakuPart: part.index,
      scenes: part.scenes,
      posterUrl: coverUrl,
      videoWidth: part.video?.width ?? null,
      videoHeight: part.video?.height ?? null,
      videoQuality: part.video?.quality ?? null,
    };
  });
  const first = parts[0];
  const rawTitle = asText(rd.bangumiTitle ?? meta.bangumi_title ?? detail.title);
  const rawEpisodeName = asText(rd.episodeName ?? (ctx.raw ? first?.episodeName : ''));
  const rawEpisodeTitle = asText(rd.title ?? (ctx.raw ? first?.episodeTitle : ''));
  const initialEpisode = rd.episodeName || rd.title
    ? `${asText(rd.episodeName)} ${asText(rd.title)}`.trim()
    : asText(first?.label ?? '');
  const viewCount = numberLike(rd.playCount ?? rd.playCountValue ?? meta.view_count, 0);
  const commentCount = numberLike(rd.commentCount ?? meta.comment_count, 0);
  const likeCount = numberLike(rd.bangumiLikeCount ?? meta.like_count, 0);
  const bananaCount = numberLike(rd.bangumiBananaCount ?? meta.banana_count, 0);
  const stowCount = numberLike(rd.stowCount ?? meta.stow_count, 0);
  const data = {
    ...rd,
    bangumiTitle: rawTitle,
    episodeName: rawEpisodeName,
    title: rawEpisodeTitle,
    playCountShow: asText(rd.playCountShow || formatCountAcfun(viewCount)),
    commentCountShow: asText(rd.commentCountShow || formatCountAcfun(commentCount)),
    bangumiLikeCountShow: asText(rd.bangumiLikeCountShow || formatCountAcfun(likeCount)),
    bangumiBananaCountShow: asText(rd.bangumiBananaCountShow || formatCountAcfun(bananaCount)),
    stowCountShow: asText(rd.stowCountShow || formatCountAcfun(stowCount)),
    bangumiIntro: asText(rd.bangumiIntro ?? meta.description ?? ''),
    bangumiStyleList: rawTagList(ctx.raw, meta.tags),
    latestItem: asText(rd.latestItem ?? meta.latest_item ?? ''),
    relatedBangumis: Array.isArray(rd.relatedBangumis) ? rd.relatedBangumis : (Array.isArray(meta.related_bangumis) ? meta.related_bangumis : []),
    bangumiId: asText(rd.bangumiId ?? meta.bangumi_id ?? detail.id),
  };
  return {
    raw: { data },
    up: ctx.user,
    parts,
    avatarUrl,
    url: asText(detail.url),
    id: String(detail.id),
    savedAt: detail.saved_at,
    initialEpisode,
    cacheText: formatUnix(detail.saved_at),
    isPartial: detail.status === 'partial',
    status: detail.status,
    currentPartIndex: 0,
  };
}

export function buildArticleView(detail: ArticleDetail, ctx: UpContext, avatarUrl: string): AnyObj {
  const raw = ctx.raw ?? {};
  const meta = detail.meta;
  const channel = isObj(raw.channel) ? raw.channel : (isObj(meta.channel) ? meta.channel : { parentId: '', parentName: '', id: '', name: '' });
  const realm = isObj(raw.realm) ? raw.realm : (isObj(meta.realm) ? meta.realm : { realmId: '', realmName: '' });
  const viewCount = numberLike(raw.viewCount ?? meta.view_count, 0);
  const commentCount = numberLike(raw.commentCount ?? meta.comment_count, 0);
  const likeCount = numberLike(raw.likeCount ?? meta.like_count, 0);
  const stowCount = numberLike(raw.stowCount ?? meta.stow_count, 0);
  const bananaCount = numberLike(raw.bananaCount ?? meta.banana_count, 0);
  const shareCount = numberLike(raw.shareCount ?? meta.share_count, 0);
  const publishSeconds = numberLike(meta.publish_time, 0);
  const rawView = {
    ...raw,
    title: asText(raw.title ?? detail.title),
    description: asText(raw.description ?? meta.description ?? ''),
    tagList: rawTagList(ctx.raw, meta.tags),
    channel,
    realm,
    user: ctx.user,
    viewCount,
    commentCount,
    likeCount,
    stowCount,
    bananaCount,
    shareCount,
    formatViewCount: asText(raw.formatViewCount || formatCountAcfun(viewCount)),
    formatCommentCount: asText(raw.formatCommentCount || formatCountAcfun(commentCount)),
    likeCountShow: asText(raw.likeCountShow || formatCountAcfun(likeCount)),
    formatStowCount: asText(raw.formatStowCount || formatCountAcfun(stowCount)),
    formatBananaCount: asText(raw.formatBananaCount || formatCountAcfun(bananaCount)),
    formatShareCount: asText(raw.formatShareCount || formatCountAcfun(shareCount)),
    createTime: asText(raw.createTime || unix2datestr(publishSeconds, 'date')),
    createTimeMillis: raw.createTimeMillis ?? publishSeconds * 1000,
  };
  return {
    raw: rawView,
    up: ctx.user,
    avatarUrl,
    contentHtml: detail.content.html,
    url: asText(detail.url),
    id: String(detail.id),
    savedAt: detail.saved_at,
    cacheText: formatUnix(detail.saved_at),
    isPartial: detail.status === 'partial',
    status: detail.status,
  };
}

export function normalizeRepost(detail: ArticleDetail, raw: AnyObj | null): AnyObj | null {
  if (!raw || !isObj(raw.repostSource)) return null;
  const repost: AnyObj = { ...raw.repostSource };
  const localCover = typeof repost.coverUrl === 'string' ? mediaUrl(repost.coverUrl) : null;
  if (!localCover) {
    const firstImage = detail.images.map((rel) => mediaUrl(rel)).find((x): x is string => Boolean(x));
    repost.coverUrl = firstImage ?? '/assets/img/default_cover.png';
  } else {
    repost.coverUrl = localCover;
  }
  if (!isObj(repost.user)) repost.user = { userId: '', userName: '' };
  if (!isObj(repost.detail)) repost.detail = { description: '', danmakuCount: 0 };
  return repost;
}

export function stripMomentAppendedImages(html: string, imageRels: string[]): string {
  let out = html || '';
  for (let i = imageRels.length - 1; i >= 0; i--) {
    const rel = imageRels[i];
    const tag = `<p><img src="/media/${rel}" alt=""></p>`;
    while (out.endsWith(tag)) out = out.slice(0, -tag.length).replace(/\n+$/, '');
  }
  return out.trimEnd();
}

export function buildMomentView(detail: AnyDetail, ctx: UpContext, avatarUrl: string): AnyObj {
  const article = detail as ArticleDetail;
  const raw = ctx.raw ?? {};
  const meta = article.meta ?? {};
  const images = (article.images ?? []).map((rel) => mediaUrl(rel)).filter((x): x is string => Boolean(x));
  const rawView = {
    ...raw,
    user: ctx.user,
    createTime: asText(raw.createTime || unix2datestr(meta.publish_time)),
    commentCount: numberLike(raw.commentCount ?? meta.comment_count, 0),
    bananaCount: numberLike(raw.bananaCount ?? meta.banana_count, 0),
    likeCount: numberLike(raw.likeCount ?? meta.like_count, 0),
    shareCount: numberLike(raw.shareCount ?? meta.share_count, 0),
    repostSource: normalizeRepost(article, ctx.raw),
  };
  const contentHtml = stripMomentAppendedImages(article.content.html, article.images ?? []);
  return {
    raw: rawView,
    up: ctx.user,
    avatarUrl,
    contentHtml,
    images,
    url: asText(detail.url),
    id: String(detail.id),
    title: asText(detail.title),
    savedAt: detail.saved_at,
    cacheText: formatUnix(detail.saved_at),
    isPartial: detail.status === 'partial',
    status: detail.status,
  };
}

export function buildLiveView(detail: LiveDetail, raw: AnyObj | null): AnyObj {
  const sessions = detail.live.sessions.map((session, i) => {
    const rec = session.recording;
    const videoUrl = rec ? mediaUrl(rec.path) : null;
    return {
      order: i,
      index: session.id,
      id: session.id,
      title: asText(session.title || `第${i + 1}场`),
      label: asText(session.title || `第${i + 1}场`),
      videoId: session.id,
      legacyHref: session.id,
      videoUrl,
      danmakuRel: session.danmaku,
      danmakuPart: session.id,
      posterUrl: mediaUrl(detail.cover),
      videoWidth: null,
      videoHeight: null,
      videoQuality: null,
      status: session.status,
      error: session.error ?? '',
      start_time: session.start_time,
      end_time: session.end_time,
      duration: Math.max(0, (session.end_time || 0) - (session.start_time || 0)) * 1000,
    };
  });
  return {
    raw,
    sessions,
    url: asText(detail.url),
    id: String(detail.id),
    title: asText(detail.title || detail.live.name),
    description: asText(
      (raw?.data as AnyObj | undefined)?.description
        ?? (isObj(raw?.live) ? (raw.live.caption ?? raw.live.description ?? raw.live.intro) : undefined)
        ?? detail.title
        ?? '',
    ),
    up: { uid: detail.live.uid, name: detail.live.name, avatar: detail.live.avatar },
    savedAt: detail.saved_at,
    cacheText: formatUnix(detail.saved_at),
    isPartial: detail.status === 'partial',
    status: detail.status,
    avatarUrl: '/assets/img/defaultAvatar.jpg',
  };
}

export interface MemberContributionRow {
  kind: 'video' | 'article' | 'album';
  id: string;
  title: string;
  cover: string;
  url: string;
  localUrl: string | null;
  publishTime: number | null;
  viewCount: number | null;
  commentCount: number | null;
  danmakuCount: number | null;
  description: string;
}

const memberDetailMetaCache = new Map<string, Promise<{ publishTime: number | null; viewCount: number | null; commentCount: number | null; danmakuCount: number | null; description: string } | null>>();

function loadLocalContributionMeta(kind: 'video' | 'article', id: string) {
  const key = `${kind}:${id}`;
  let pending = memberDetailMetaCache.get(key);
  if (!pending) {
    pending = fetchDetail(kind, id).then(
      (d) => {
        const meta = ('meta' in d && d.meta ? d.meta : {}) as Record<string, unknown>;
        const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
        const publishTime = numOrNull(meta.publish_time);
        const viewCount = numOrNull(meta.view_count);
        const commentCount = numOrNull(meta.comment_count);
        const danmakuCount = numOrNull(meta.danmaku_count);
        const description =
          typeof meta.description === 'string' && meta.description
            ? meta.description
            : 'content' in d && isObj(d.content) && typeof d.content.text === 'string'
              ? d.content.text.trim().slice(0, 120)
              : '';
        return { publishTime, viewCount, commentCount, danmakuCount, description };
      },
      () => null,
    );
    memberDetailMetaCache.set(key, pending);
  }
  return pending;
}

export async function buildMemberRows(detail: MemberDetail): Promise<MemberContributionRow[]> {
  const c = detail.contributions;
  const rows: MemberContributionRow[] = [];
  const summaries = new Map<string, { danmaku?: number; comments?: number }>();
  for (const kind of ['video', 'article'] as const) {
    const shard = await loadShardCached(kind).catch(() => null);
    const byId = new Map((shard?.items ?? []).map((i) => [String(i.id), i]));
    for (const item of c[kind]) {
      const local = byId.get(String(item.id));
      if (local?.summary) summaries.set(`${kind}:${item.id}`, local.summary);
      const localUrl = local ? `/${kind}/${encodeURIComponent(item.id)}/${encodeURIComponent(item.id)}.html` : null;
      rows.push({
        kind,
        id: item.id,
        title: item.title,
        cover: mediaUrl(item.cover) ?? '/assets/img/default_cover.png',
        url: item.url,
        localUrl,
        publishTime: null,
        viewCount: null,
        commentCount: null,
        danmakuCount: null,
        description: '',
      });
    }
  }
  for (const item of c.album) {
    rows.push({
      kind: 'album',
      id: item.id,
      title: item.title,
      cover: mediaUrl(item.cover) ?? '/assets/img/default_cover.png',
      url: item.url,
      localUrl: null,
      publishTime: null,
      viewCount: null,
      commentCount: null,
      danmakuCount: null,
      description: '',
    });
  }
  // 本地已保存的条目补充观看/评论/发布日期/摘要；未保存的保留 null（不编造线上计数）。
  const enrichable = rows.filter((r) => r.localUrl && (r.kind === 'video' || r.kind === 'article'));
  for (let i = 0; i < enrichable.length; i += 8) {
    const batch = enrichable.slice(i, i + 8);
    const metas = await Promise.all(batch.map((r) => loadLocalContributionMeta(r.kind as 'video' | 'article', r.id)));
    batch.forEach((row, offset) => {
      const m = metas[offset];
      if (!m) return;
      row.publishTime = m.publishTime;
      row.viewCount = m.viewCount;
      row.commentCount = m.commentCount;
      row.danmakuCount = m.danmakuCount;
      row.description = m.description;
      const s = summaries.get(`${row.kind}:${row.id}`);
      if (row.commentCount == null && typeof s?.comments === 'number') row.commentCount = s.comments;
      if (row.danmakuCount == null && typeof s?.danmaku === 'number') row.danmakuCount = s.danmaku;
    });
  }
  return rows;
}

export interface FloorChain {
  key: string;
  parents: CommentEntry[];
  main: CommentEntry;
}

/** 线上盖楼模式：无回复的根评论单独成链；有回复时每个子回复带根楼引用组成一条链，按评论发布时间倒序混排。 */
export function buildFloorChains(comments: CommentsFile): FloorChain[] {
  const chains: FloorChain[] = [];
  for (const root of comments.root) {
    const subs = comments.sub?.[root.id] ?? [];
    if (!subs.length) {
      chains.push({ key: String(root.id), parents: [], main: root });
    } else {
      for (const sub of subs) {
        chains.push({ key: `${root.id}-${sub.id}`, parents: [root], main: sub });
      }
    }
  }
  return chains.sort((a, b) => (b.main.time ?? 0) - (a.main.time ?? 0) || (b.main.floor ?? 0) - (a.main.floor ?? 0));
}

export interface FloorPageSlice {
  chains: FloorChain[];
  pages: number;
}

export function sliceFloorChains(comments: CommentsFile, page: number, pageSize = 46): FloorPageSlice {
  const chains = buildFloorChains(comments);
  const size = Math.max(1, Math.floor(pageSize));
  const pages = Math.max(1, Math.ceil(chains.length / size));
  const safePage = Math.min(Math.max(1, page), pages);
  return { chains: chains.slice((safePage - 1) * size, safePage * size), pages };
}

export interface LegacyDanmakuItem {
  danmakuId: string;
  userId: string;
  position: number;
  body: string;
  mode: number;
  color: number;
  size: number;
  type: number;
  advanced: AdvancedDanmaku | null;
}

export function toLegacyDanmaku(file: DanmakuFile | null): LegacyDanmakuItem[] | null {
  if (!file) return null;
  return file.items.map((item, i) => ({
    danmakuId: String(i),
    userId: '',
    position: item.time_ms,
    body: item.text,
    mode: item.mode,
    color: item.color,
    size: item.size,
    type: item.type === 1 ? 1 : 0,
    advanced: item.advanced ?? null,
  }));
}

export interface DPlayerDanmaku {
  time: number;
  type: number;
  color: number;
  author: string;
  text: string;
}

/** 新版 danmaku mode → DPlayer type（0 滚动 / 1 顶部 / 2 底部）。 */
export function toDplayerDanmaku(items: LegacyDanmakuItem[]): DPlayerDanmaku[] {
  return items.filter((item) => item.type !== 1).map((item) => {
    let type = 0;
    if (item.mode === 2 || item.mode === 5) type = 1;
    else if (item.mode === 3 || item.mode === 4) type = 2;
    return {
      time: Math.max(0, item.position / 1000),
      type,
      color: Number.isFinite(item.color) ? item.color : 16777215,
      author: item.userId || 'AcFun',
      text: item.body,
    };
  });
}

export interface CommentPageSlice {
  hot: CommentsFile['hot'];
  root: CommentsFile['root'];
  pages: number;
}

export function sliceComments(comments: CommentsFile, page: number): CommentPageSlice {
  // 有 floor 的评论保持原版“按每 100 楼一页、区块倒序”；migration 会丢掉 floor，
  // 这类评论按既有顺序每 100 条一页（不能每页只分到 1 条）。
  const withFloor = comments.root
    .filter((entry) => typeof entry.floor === 'number' && Number.isFinite(entry.floor) && entry.floor > 0)
    .sort((a, b) => (b.floor ?? 0) - (a.floor ?? 0));
  const withoutFloor = comments.root.filter(
    (entry) => !(typeof entry.floor === 'number' && Number.isFinite(entry.floor) && entry.floor > 0),
  );
  const byFloor = new Map<number, CommentsFile['root']>();
  withFloor.forEach((entry) => {
    const key = Math.floor((entry.floor ?? 0) / 100);
    const list = byFloor.get(key);
    if (list) list.push(entry);
    else byFloor.set(key, [entry]);
  });
  const groups: Array<{ key: number; list: CommentsFile['root'] }> = [];
  byFloor.forEach((list, key) => groups.push({ key, list }));
  withoutFloor.forEach((entry, index) => {
    const chunk = Math.floor(index / 100);
    const existing = groups.find((group) => group.key === -(chunk + 1));
    if (existing) existing.list.push(entry);
    else groups.push({ key: -(chunk + 1), list: [entry] });
  });
  groups.sort((a, b) => b.key - a.key);
  const ordered = groups.map((group) => group.list);
  const pages = Math.max(1, ordered.length);
  const safePage = Math.min(Math.max(1, page), pages);
  return {
    hot: safePage === 1 ? comments.hot : [],
    root: ordered[safePage - 1] ?? [],
    pages,
  };
}
