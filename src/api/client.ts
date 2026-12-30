import { AppError, schemaMismatchMessage } from './errors';
import { dataUrl, detailUrl, indexPath, shardUrl } from './paths';
import {
  CONTRACT_SCHEMA,
  SAVER_TYPES,
  type AnyDetail,
  type AdvancedDanmaku,
  type ArticleDetail,
  type BaseDetail,
  type CommentEntry,
  type CommentUser,
  type CommentsFile,
  type DanmakuFile,
  type DanmakuItem,
  type LibraryIndex,
  type LiveDetail,
  type LiveInfo,
  type LiveSession,
  type MemberDetail,
  type MemberInfo,
  type MemberRef,
  type SaverType,
  type Scenes,
  type Shard,
  type ShardItem,
  type UpRef,
  type VideoDetail,
  type VideoPart,
  type VideoStream,
} from './types';

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(url: string, message: string): AppError {
  return new AppError('invalid_data', `数据格式不符合 schema ${CONTRACT_SCHEMA} 契约：${message}`, { url });
}

function assertObject(value: unknown, url: string, label: string): JsonObject {
  if (!isObject(value)) throw invalid(url, `${label} 不是对象`);
  return value;
}

function assertSchema(value: JsonObject, url: string): void {
  if (value.schema !== CONTRACT_SCHEMA) {
    throw new AppError('schema_mismatch', schemaMismatchMessage(value.schema, CONTRACT_SCHEMA), {
      url,
      actualSchema: value.schema,
      expectedSchema: CONTRACT_SCHEMA,
    });
  }
}

function requireString(obj: JsonObject, key: string, url: string, label = key): string {
  const value = obj[key];
  if (typeof value !== 'string') throw invalid(url, `${label} 应为字符串`);
  return value;
}

function requireNumber(obj: JsonObject, key: string, url: string, label = key): number {
  const value = obj[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw invalid(url, `${label} 应为数字`);
  return value;
}

function requireInteger(obj: JsonObject, key: string, url: string, label = key): number {
  const value = requireNumber(obj, key, url, label);
  if (!Number.isInteger(value)) throw invalid(url, `${label} 应为整数`);
  return value;
}

function nullableString(obj: JsonObject, key: string, url: string, label = key): string | null {
  const value = obj[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw invalid(url, `${label} 应为字符串或 null`);
  return value;
}

function requireArray(obj: JsonObject, key: string, url: string, label = key): unknown[] {
  const value = obj[key];
  if (!Array.isArray(value)) throw invalid(url, `${label} 应为数组`);
  return value;
}

function parseUp(value: unknown, url: string, label: string): UpRef | null {
  if (value === null || value === undefined) return null;
  const obj = assertObject(value, url, label);
  const uid = obj.uid;
  if (uid !== null && typeof uid !== 'string' && typeof uid !== 'number') {
    throw invalid(url, `${label}.uid 应为字符串、数字或 null`);
  }
  const result: UpRef = { uid: uid ?? null, name: requireString(obj, 'name', url, `${label}.name`) };
  for (const key of ['contribute_count', 'following_count', 'fan_count'] as const) {
    const value = obj[key];
    if (typeof value === 'number' && Number.isFinite(value)) result[key] = value;
  }
  if (typeof obj.signature === 'string') result.signature = obj.signature;
  return result;
}

function parseMembers(value: unknown, url: string): Record<string, MemberRef> {
  if (value === undefined || value === null) return {};
  const obj = assertObject(value, url, 'members');
  const result: Record<string, MemberRef> = {};
  for (const [key, raw] of Object.entries(obj)) {
    const member = assertObject(raw, url, `members.${key}`);
    result[key] = {
      name: requireString(member, 'name', url, `members.${key}.name`),
      avatar: nullableString(member, 'avatar', url, `members.${key}.avatar`),
    };
  }
  return result;
}

function parseScenes(value: unknown, url: string, label: string): Scenes | null {
  if (value === null || value === undefined) return null;
  const obj = assertObject(value, url, label);
  return {
    sprite: requireString(obj, 'sprite', url, `${label}.sprite`),
    vtt: requireString(obj, 'vtt', url, `${label}.vtt`),
    interval_ms: requireNumber(obj, 'interval_ms', url, `${label}.interval_ms`),
  };
}

function parseVideoStream(value: unknown, url: string, label: string): VideoStream | null {
  if (value === null || value === undefined) return null;
  const obj = assertObject(value, url, label);
  const width = obj.width;
  const height = obj.height;
  if (width !== null && width !== undefined && typeof width !== 'number') throw invalid(url, `${label}.width 应为数字或 null`);
  if (height !== null && height !== undefined && typeof height !== 'number') throw invalid(url, `${label}.height 应为数字或 null`);
  return {
    path: requireString(obj, 'path', url, `${label}.path`),
    mime: requireString(obj, 'mime', url, `${label}.mime`),
    size: requireNumber(obj, 'size', url, `${label}.size`),
    quality: requireString(obj, 'quality', url, `${label}.quality`),
    width: (width ?? null) as number | null,
    height: (height ?? null) as number | null,
  };
}

function parseVideoPart(value: unknown, url: string, label: string): VideoPart {
  const obj = assertObject(value, url, label);
  const status = requireString(obj, 'status', url, `${label}.status`);
  if (status !== 'ok' && status !== 'partial' && status !== 'failed') {
    throw invalid(url, `${label}.status 取值非法`);
  }
  return {
    index: requireInteger(obj, 'index', url, `${label}.index`),
    id: requireString(obj, 'id', url, `${label}.id`),
    title: requireString(obj, 'title', url, `${label}.title`),
    duration_ms: requireNumber(obj, 'duration_ms', url, `${label}.duration_ms`),
    status,
    error: nullableString(obj, 'error', url, `${label}.error`),
    video: parseVideoStream(obj.video, url, `${label}.video`),
    danmaku: nullableString(obj, 'danmaku', url, `${label}.danmaku`),
    scenes: parseScenes(obj.scenes, url, `${label}.scenes`),
  };
}

function parseBase(value: unknown, url: string, type: SaverType, id: string): BaseDetail {
  const obj = assertObject(value, url, 'detail');
  assertSchema(obj, url);
  const actualType = requireString(obj, 'type', url, 'type');
  const actualId = requireString(obj, 'id', url, 'id');
  if (actualType !== type) throw invalid(url, `详情 type 不匹配（期望 ${type}，实际 ${actualType}）`);
  if (actualId !== id) throw invalid(url, `详情 id 不匹配（期望 ${id}，实际 ${actualId}）`);
  const status = requireString(obj, 'status', url, 'status');
  if (status !== 'ok' && status !== 'partial') throw invalid(url, 'status 应为 ok 或 partial');
  return {
    schema: CONTRACT_SCHEMA,
    type,
    id,
    saved_at: requireInteger(obj, 'saved_at', url, 'saved_at'),
    title: requireString(obj, 'title', url, 'title'),
    url: requireString(obj, 'url', url, 'url'),
    status,
    raw: nullableString(obj, 'raw', url, 'raw'),
    comments: nullableString(obj, 'comments', url, 'comments'),
  };
}

function parseVideoDetail(value: unknown, url: string, type: 'video' | 'bangumi', id: string): VideoDetail {
  const base = parseBase(value, url, type, id);
  const obj = value as JsonObject;
  const meta = assertObject(obj.meta, url, 'meta');
  const tags = requireArray(meta, 'tags', url, 'meta.tags');
  if (tags.some((tag) => typeof tag !== 'string')) throw invalid(url, 'meta.tags 应全部为字符串');
  const parts = requireArray(obj, 'parts', url, 'parts').map((part, index) => parseVideoPart(part, url, `parts[${index}]`));
  return {
    ...base,
    type,
    up: parseUp(obj.up, url, 'up'),
    cover: nullableString(obj, 'cover', url, 'cover'),
    members: parseMembers(obj.members, url),
    meta: {
      description: requireString(meta, 'description', url, 'meta.description'),
      tags: tags as string[],
      publish_time: requireNumber(meta, 'publish_time', url, 'meta.publish_time'),
      duration_ms: requireNumber(meta, 'duration_ms', url, 'meta.duration_ms'),
      view_count: requireNumber(meta, 'view_count', url, 'meta.view_count'),
      like_count: requireNumber(meta, 'like_count', url, 'meta.like_count'),
      comment_count: requireNumber(meta, 'comment_count', url, 'meta.comment_count'),
      ...meta,
    },
    parts,
  };
}

function parseArticleDetail(value: unknown, url: string, type: 'article' | 'moment', id: string): ArticleDetail {
  const base = parseBase(value, url, type, id);
  const obj = value as JsonObject;
  const meta = assertObject(obj.meta, url, 'meta');
  const tags = requireArray(meta, 'tags', url, 'meta.tags');
  if (tags.some((tag) => typeof tag !== 'string')) throw invalid(url, 'meta.tags 应全部为字符串');
  const content = assertObject(obj.content, url, 'content');
  const images = requireArray(obj, 'images', url, 'images');
  if (images.some((image) => typeof image !== 'string')) throw invalid(url, 'images 应全部为字符串');
  return {
    ...base,
    type,
    up: parseUp(obj.up, url, 'up'),
    cover: nullableString(obj, 'cover', url, 'cover'),
    members: parseMembers(obj.members, url),
    meta: {
      publish_time: requireNumber(meta, 'publish_time', url, 'meta.publish_time'),
      tags: tags as string[],
      view_count: requireNumber(meta, 'view_count', url, 'meta.view_count'),
      ...meta,
    },
    content: {
      format: requireString(content, 'format', url, 'content.format'),
      html: requireString(content, 'html', url, 'content.html'),
      text: requireString(content, 'text', url, 'content.text'),
    },
    images: images as string[],
  };
}

function parseLiveSession(value: unknown, url: string, label: string): LiveSession {
  const obj = assertObject(value, url, label);
  const status = requireString(obj, 'status', url, `${label}.status`);
  if (status !== 'ok' && status !== 'partial' && status !== 'failed') throw invalid(url, `${label}.status 取值非法`);
  let recording: LiveSession['recording'] = null;
  if (obj.recording !== null && obj.recording !== undefined) {
    const rec = assertObject(obj.recording, url, `${label}.recording`);
    recording = {
      path: requireString(rec, 'path', url, `${label}.recording.path`),
      mime: requireString(rec, 'mime', url, `${label}.recording.mime`),
      size: requireNumber(rec, 'size', url, `${label}.recording.size`),
    };
  }
  return {
    id: requireString(obj, 'id', url, `${label}.id`),
    title: requireString(obj, 'title', url, `${label}.title`),
    start_time: requireNumber(obj, 'start_time', url, `${label}.start_time`),
    end_time: requireNumber(obj, 'end_time', url, `${label}.end_time`),
    status,
    error: nullableString(obj, 'error', url, `${label}.error`),
    recording,
    danmaku: nullableString(obj, 'danmaku', url, `${label}.danmaku`),
  };
}

function parseLiveInfo(value: unknown, url: string): LiveInfo {
  const obj = assertObject(value, url, 'live');
  const uid = obj.uid;
  if (typeof uid !== 'number' && typeof uid !== 'string') throw invalid(url, 'live.uid 应为数字或字符串');
  const sessions = requireArray(obj, 'sessions', url, 'live.sessions').map((session, index) =>
    parseLiveSession(session, url, `live.sessions[${index}]`),
  );
  return {
    uid,
    name: requireString(obj, 'name', url, 'live.name'),
    avatar: nullableString(obj, 'avatar', url, 'live.avatar'),
    sessions,
  };
}

function parseLiveDetail(value: unknown, url: string, id: string): LiveDetail {
  const base = parseBase(value, url, 'live', id);
  const obj = value as JsonObject;
  return {
    ...base,
    type: 'live',
    up: parseUp(obj.up, url, 'up'),
    cover: nullableString(obj, 'cover', url, 'cover'),
    members: parseMembers(obj.members, url),
    live: parseLiveInfo(obj.live, url),
  };
}

function parseMemberInfo(value: unknown, url: string): MemberInfo {
  const obj = assertObject(value, url, 'member');
  const uid = obj.uid;
  if (typeof uid !== 'number' && typeof uid !== 'string') throw invalid(url, 'member.uid 应为数字或字符串');
  const profile = assertObject(obj.profile, url, 'member.profile');
  // schema 1 只要求 profile 的值为整数对象，不强制具体键（旧库迁移可能写空对象）。
  // 缺失的展示计数统一回退 0，避免合法的迁移数据导致整页判为 invalid_data。
  const resultProfile: MemberInfo['profile'] = { video_count: 0, article_count: 0 };
  for (const [key, value] of Object.entries(profile)) {
    if (value === undefined || value === null) continue;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw invalid(url, `member.profile.${key} 应为数字`);
    }
    resultProfile[key] = value;
  }
  return {
    uid,
    name: requireString(obj, 'name', url, 'member.name'),
    avatar: nullableString(obj, 'avatar', url, 'member.avatar'),
    signature: requireString(obj, 'signature', url, 'member.signature'),
    profile: resultProfile,
  };
}

function parseContributionList(value: unknown, url: string, label: string) {
  const items = Array.isArray(value) ? value : [];
  return items.map((raw, index) => {
    const item = assertObject(raw, url, `${label}[${index}]`);
    return {
      id: requireString(item, 'id', url, `${label}[${index}].id`),
      title: requireString(item, 'title', url, `${label}[${index}].title`),
      cover: nullableString(item, 'cover', url, `${label}[${index}].cover`),
      url: requireString(item, 'url', url, `${label}[${index}].url`),
    };
  });
}

function parseMemberDetail(value: unknown, url: string, id: string): MemberDetail {
  const base = parseBase(value, url, 'member', id);
  const obj = value as JsonObject;
  const contributions = assertObject(obj.contributions, url, 'contributions');
  if (typeof contributions.complete !== 'boolean') throw invalid(url, 'contributions.complete 应为布尔值');
  return {
    ...base,
    type: 'member',
    up: parseUp(obj.up, url, 'up'),
    cover: nullableString(obj, 'cover', url, 'cover'),
    members: parseMembers(obj.members, url),
    member: parseMemberInfo(obj.member, url),
    contributions: {
      video: parseContributionList(contributions.video, url, 'contributions.video'),
      article: parseContributionList(contributions.article, url, 'contributions.article'),
      album: parseContributionList(contributions.album, url, 'contributions.album'),
      complete: contributions.complete,
    },
  };
}

function parseIndex(value: unknown, url: string): LibraryIndex {
  const obj = assertObject(value, url, 'index');
  assertSchema(obj, url);
  const countsObj = assertObject(obj.counts, url, 'counts');
  const shardsObj = assertObject(obj.shards, url, 'shards');
  const counts = {} as Record<SaverType, number>;
  const shards = {} as Record<SaverType, string>;
  for (const type of SAVER_TYPES) {
    const count = countsObj[type];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
      throw invalid(url, `counts.${type} 应为非负整数`);
    }
    counts[type] = count;
    const shard = shardsObj[type];
    if (typeof shard !== 'string') throw invalid(url, `shards.${type} 应为字符串`);
    shards[type] = shard;
  }
  return {
    schema: CONTRACT_SCHEMA,
    updated_at: requireInteger(obj, 'updated_at', url, 'updated_at'),
    counts,
    shards,
  };
}

function parseShard(value: unknown, url: string, expectedType: SaverType): Shard {
  const obj = assertObject(value, url, 'shard');
  assertSchema(obj, url);
  const type = requireString(obj, 'type', url, 'type');
  if (type !== expectedType) throw invalid(url, `分片 type 不匹配（期望 ${expectedType}，实际 ${type}）`);
  const items = requireArray(obj, 'items', url, 'items').map((raw, index) => {
    const label = `items[${index}]`;
    const item = assertObject(raw, url, label);
    const itemType = requireString(item, 'type', url, `${label}.type`);
    if (itemType !== expectedType) throw invalid(url, `${label}.type 与分片类型不一致`);
    const status = requireString(item, 'status', url, `${label}.status`);
    if (status !== 'ok' && status !== 'partial') throw invalid(url, `${label}.status 取值非法`);
    const summary = item.summary;
    if (summary !== null && summary !== undefined && !isObject(summary)) throw invalid(url, `${label}.summary 应为对象或 null`);
    return {
      type: itemType as SaverType,
      id: requireString(item, 'id', url, `${label}.id`),
      title: requireString(item, 'title', url, `${label}.title`),
      up: parseUp(item.up, url, `${label}.up`),
      cover: nullableString(item, 'cover', url, `${label}.cover`),
      saved_at: requireInteger(item, 'saved_at', url, `${label}.saved_at`),
      status: status as ShardItem['status'],
      detail: requireString(item, 'detail', url, `${label}.detail`),
      summary: (summary ?? null) as ShardItem['summary'],
    };
  });
  return { schema: CONTRACT_SCHEMA, type: expectedType, updated_at: requireInteger(obj, 'updated_at', url, 'updated_at'), items };
}

function parseCommentUser(value: unknown, url: string, label: string): CommentUser {
  const obj = assertObject(value, url, label);
  const uid = obj.uid;
  if (uid !== null && uid !== undefined && typeof uid !== 'string' && typeof uid !== 'number') {
    throw invalid(url, `${label}.uid 应为字符串、数字或 null`);
  }
  const user: CommentUser = {
    uid: uid ?? null,
    name: requireString(obj, 'name', url, `${label}.name`),
    avatar: nullableString(obj, 'avatar', url, `${label}.avatar`),
  };
  if (typeof obj.avatar_url === 'string') user.avatar_url = obj.avatar_url;
  if (typeof obj.avatar_frame === 'number' || typeof obj.avatar_frame === 'string') user.avatar_frame = obj.avatar_frame;
  if (typeof obj.avatar_frame_url === 'string') user.avatar_frame_url = obj.avatar_frame_url;
  return user;
}

function parseCommentEntry(value: unknown, url: string, label: string): CommentEntry {
  const obj = assertObject(value, url, label);
  const replyCount = obj.reply_count;
  const likeCount = obj.like_count;
  if (typeof replyCount !== 'number') throw invalid(url, `${label}.reply_count 应为数字`);
  if (typeof likeCount !== 'number') throw invalid(url, `${label}.like_count 应为数字`);
  const entry: CommentEntry = {
    id: requireString(obj, 'id', url, `${label}.id`),
    parent_id: nullableString(obj, 'parent_id', url, `${label}.parent_id`),
    user: parseCommentUser(obj.user, url, `${label}.user`),
    content: requireString(obj, 'content', url, `${label}.content`),
    html: requireString(obj, 'html', url, `${label}.html`),
    time: requireNumber(obj, 'time', url, `${label}.time`),
    like_count: likeCount,
    reply_count: replyCount,
  };
  if (typeof obj.floor === 'number') entry.floor = obj.floor;
  if (typeof obj.device_model === 'string') entry.device_model = obj.device_model;
  if (typeof obj.name_color === 'number') entry.name_color = obj.name_color;
  if (typeof obj.reply_to_uid === 'string') entry.reply_to_uid = obj.reply_to_uid;
  if (typeof obj.reply_to_name === 'string') entry.reply_to_name = obj.reply_to_name;
  return entry;
}

function parseComments(value: unknown, url: string, type: SaverType, id: string): CommentsFile {
  const obj = assertObject(value, url, 'comments');
  assertSchema(obj, url);
  if (requireString(obj, 'type', url, 'type') !== type) throw invalid(url, '评论文件 type 不匹配');
  if (requireString(obj, 'id', url, 'id') !== id) throw invalid(url, '评论文件 id 不匹配');
  const hot = requireArray(obj, 'hot', url, 'hot').map((entry, i) => parseCommentEntry(entry, url, `hot[${i}]`));
  const root = requireArray(obj, 'root', url, 'root').map((entry, i) => parseCommentEntry(entry, url, `root[${i}]`));
  const subRaw = assertObject(obj.sub, url, 'sub');
  const sub: Record<string, CommentEntry[]> = {};
  for (const [key, rawList] of Object.entries(subRaw)) {
    if (!Array.isArray(rawList)) throw invalid(url, `sub.${key} 应为数组`);
    sub[key] = rawList.map((entry, i) => parseCommentEntry(entry, url, `sub.${key}[${i}]`));
  }
  return {
    schema: CONTRACT_SCHEMA,
    type,
    id,
    total: requireInteger(obj, 'total', url, 'total'),
    hot,
    root,
    sub,
  };
}

function parseAdvancedDanmaku(value: unknown): AdvancedDanmaku | null {
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as AdvancedDanmaku) : null;
    } catch {
      return null;
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as AdvancedDanmaku) : null;
}

function parseDanmakuItem(value: unknown, url: string, label: string): DanmakuItem {
  const obj = assertObject(value, url, label);
  const type = Number(obj.type) === 1 ? 1 : 0;
  const item: DanmakuItem = {
    time_ms: requireNumber(obj, 'time_ms', url, `${label}.time_ms`),
    mode: requireNumber(obj, 'mode', url, `${label}.mode`),
    color: requireNumber(obj, 'color', url, `${label}.color`),
    size: requireNumber(obj, 'size', url, `${label}.size`),
    text: requireString(obj, 'text', url, `${label}.text`),
    type,
  };
  if (type === 1) item.advanced = parseAdvancedDanmaku(obj.advanced);
  return item;
}

function parseDanmaku(value: unknown, url: string, type: SaverType, id: string, part?: number | string): DanmakuFile {
  const obj = assertObject(value, url, 'danmaku');
  assertSchema(obj, url);
  if (requireString(obj, 'type', url, 'type') !== type) throw invalid(url, '弹幕文件 type 不匹配');
  if (requireString(obj, 'id', url, 'id') !== id) throw invalid(url, '弹幕文件 id 不匹配');
  const filePart = obj.part;
  if (typeof filePart !== 'number' && typeof filePart !== 'string') throw invalid(url, 'part 应为数字或字符串');
  if (part !== undefined && String(filePart) !== String(part)) {
    throw invalid(url, `弹幕文件 part 不匹配（期望 ${String(part)}，实际 ${String(filePart)}）`);
  }
  return {
    schema: CONTRACT_SCHEMA,
    type,
    id,
    part: filePart,
    items: requireArray(obj, 'items', url, 'items').map((item, i) => parseDanmakuItem(item, url, `items[${i}]`)),
  };
}

/** 同源只读 GET；不携带 token，不写任何数据。 */
async function fetchJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-cache',
      credentials: 'same-origin',
    });
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new AppError('network', '无法连接本地资料库服务，请确认服务正在运行。', { url, detail });
  }
  if (response.status === 404) {
    throw new AppError('not_found', '请求的数据不存在（HTTP 404）。', { url, status: 404 });
  }
  if (!response.ok) {
    throw new AppError('http', `数据请求失败（HTTP ${response.status}）。`, { url, status: response.status });
  }
  let text: string;
  try {
    text = await response.text();
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new AppError('network', '读取响应内容失败。', { url, detail });
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError('invalid_data', '返回内容不是有效的 JSON（可能被静态服务器回退成了 HTML）。', { url });
  }
}

export async function fetchIndex(): Promise<LibraryIndex> {
  const url = indexPath();
  return parseIndex(await fetchJson(url), url);
}

export async function fetchShard(type: SaverType): Promise<Shard> {
  const url = shardUrl(type);
  return parseShard(await fetchJson(url), url, type);
}

export async function fetchDetail(type: SaverType, id: string): Promise<AnyDetail> {
  const url = detailUrl(type, id);
  const raw = await fetchJson(url);
  if (type === 'video' || type === 'bangumi') return parseVideoDetail(raw, url, type, id);
  if (type === 'article' || type === 'moment') return parseArticleDetail(raw, url, type, id);
  if (type === 'live') return parseLiveDetail(raw, url, id);
  return parseMemberDetail(raw, url, id);
}

export async function fetchComments(rel: string, type: SaverType, id: string): Promise<CommentsFile> {
  const url = dataUrl(rel);
  return parseComments(await fetchJson(url), url, type, id);
}

export async function fetchDanmaku(
  rel: string,
  type: SaverType,
  id: string,
  part?: number | string,
): Promise<DanmakuFile> {
  const url = dataUrl(rel);
  return parseDanmaku(await fetchJson(url), url, type, id, part);
}
