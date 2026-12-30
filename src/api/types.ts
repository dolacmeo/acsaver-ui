/** acfunsdk saver 数据契约 schema 1 的 TypeScript 类型。 */
export const SAVER_TYPES = ['video', 'bangumi', 'article', 'moment', 'live', 'member'] as const;
export type SaverType = (typeof SAVER_TYPES)[number];
export type MediaDetailType = 'video' | 'bangumi';
export type ArticleDetailType = 'article' | 'moment';

export const CONTRACT_SCHEMA = 1;

export type TopStatus = 'ok' | 'partial';
export type PartStatus = 'ok' | 'partial' | 'failed';
export type VideoPartStatus = PartStatus;

export interface UpRef {
  uid: number | string | null;
  name: string;
  contribute_count?: number;
  following_count?: number;
  fan_count?: number;
  signature?: string;
}

export interface MemberRef {
  name: string;
  avatar: string | null;
}

export interface LibraryIndex {
  schema: number;
  updated_at: number;
  counts: Record<SaverType, number>;
  shards: Record<SaverType, string>;
}

export interface ShardSummary {
  parts?: number;
  comments?: number;
  danmaku?: number;
  images?: number;
  videos?: number;
  articles?: number;
  albums?: number;
  [key: string]: number | undefined;
}

export interface ShardItem {
  type: SaverType;
  id: string;
  title: string;
  up: UpRef | null;
  cover: string | null;
  saved_at: number;
  status: TopStatus;
  detail: string;
  summary: ShardSummary | null;
}

export interface Shard {
  schema: number;
  type: SaverType;
  updated_at: number;
  items: ShardItem[];
}

export interface BaseDetail<T extends SaverType = SaverType> {
  schema: number;
  type: T;
  id: string;
  saved_at: number;
  title: string;
  url: string;
  status: TopStatus;
  raw: string | null;
  comments: string | null;
}

export interface VideoMeta {
  description: string;
  tags: string[];
  publish_time: number;
  duration_ms: number;
  view_count: number;
  like_count: number;
  comment_count: number;
  [key: string]: unknown;
}

export interface VideoStream {
  path: string;
  mime: string;
  size: number;
  quality: string;
  width: number | null;
  height: number | null;
}

export interface Scenes {
  sprite: string;
  vtt: string;
  interval_ms: number;
}

export interface VideoPart {
  index: number;
  id: string;
  title: string;
  duration_ms: number;
  status: VideoPartStatus;
  error: string | null;
  video: VideoStream | null;
  danmaku: string | null;
  scenes: Scenes | null;
}

export type VideoDetail = BaseDetail<MediaDetailType> & {
  up: UpRef | null;
  cover: string | null;
  members: Record<string, MemberRef>;
  meta: VideoMeta;
  parts: VideoPart[];
};

export interface ArticleMeta {
  publish_time: number;
  tags: string[];
  view_count: number;
  like_count?: number;
  comment_count?: number;
  [key: string]: unknown;
}

export interface ArticleContent {
  format: string;
  html: string;
  text: string;
}

export type ArticleDetail = BaseDetail<ArticleDetailType> & {
  up: UpRef | null;
  cover?: string | null;
  members?: Record<string, MemberRef>;
  meta: ArticleMeta;
  content: ArticleContent;
  images: string[];
};

export interface LiveRecording {
  path: string;
  mime: string;
  size: number;
}

export interface LiveSession {
  id: string;
  title: string;
  start_time: number;
  end_time: number;
  status: PartStatus;
  error: string | null;
  recording: LiveRecording | null;
  danmaku: string | null;
}

export interface LiveInfo {
  uid: number | string;
  name: string;
  avatar: string | null;
  sessions: LiveSession[];
}

export type LiveDetail = BaseDetail<'live'> & {
  up?: UpRef | null;
  cover?: string | null;
  members?: Record<string, MemberRef>;
  live: LiveInfo;
};

export interface MemberProfile {
  video_count: number;
  article_count: number;
  album_count?: number;
  following_count?: number;
  followed_count?: number;
  [key: string]: number | undefined;
}

export interface MemberInfo {
  uid: number | string;
  name: string;
  avatar: string | null;
  signature: string;
  profile: MemberProfile;
}

export interface ContributionItem {
  id: string;
  title: string;
  cover: string | null;
  url: string;
}

export interface MemberContributions {
  video: ContributionItem[];
  article: ContributionItem[];
  album: ContributionItem[];
  complete: boolean;
}

export type MemberDetail = BaseDetail<'member'> & {
  up?: UpRef | null;
  cover?: string | null;
  members?: Record<string, MemberRef>;
  member: MemberInfo;
  contributions: MemberContributions;
};

export type AnyDetail = VideoDetail | ArticleDetail | LiveDetail | MemberDetail;

export interface CommentUser {
  uid: number | string | null;
  name: string;
  avatar: string | null;
  avatar_url?: string | null;
  /** 头像框 id（来自评论接口 avatarFrame） */
  avatar_frame?: number | string | null;
  /** 头像框图片远程 URL（仅在“关联在线资源”开启且本地无该框资源时用于在线加载） */
  avatar_frame_url?: string | null;
}

export interface CommentEntry {
  id: string;
  parent_id: string | null;
  user: CommentUser;
  content: string;
  html: string;
  time: number;
  like_count: number;
  reply_count: number;
  floor?: number;
  device_model?: string;
  name_color?: number;
  reply_to_uid?: string;
  reply_to_name?: string;
}

export interface CommentsFile {
  schema: number;
  type: SaverType;
  id: string;
  total: number;
  hot: CommentEntry[];
  root: CommentEntry[];
  sub: Record<string, CommentEntry[]>;
}

export interface AdvancedDanmakuPoint {
  pos?: { x?: number; y?: number; z?: number };
  rotate?: { x?: number; y?: number; z?: number };
  scale?: { x?: number; y?: number; z?: number };
}

export interface AdvancedDanmakuFrame {
  from: AdvancedDanmakuPoint;
  to: AdvancedDanmakuPoint;
  timingFunction?: string;
  staticTime?: number;
  moveTime?: number;
}

export interface AdvancedDanmakuWordStyle {
  font?: string;
  size?: number;
  bold?: boolean;
  stroke?: boolean;
  color?: string;
  blur?: number;
  shadow?: { x?: number; y?: number; color?: string; blur?: number } | null;
  shine?: { color?: string; blur?: number; size?: number } | null;
}

export interface AdvancedDanmaku {
  id?: string;
  content: string;
  contentType?: number;
  startTime?: number;
  durationTime?: number;
  zIndex?: number;
  anchor?: number;
  wordStyle?: AdvancedDanmakuWordStyle;
  animationFrames?: AdvancedDanmakuFrame[];
  rotate?: { x?: number; y?: number; z?: number };
  scale?: { x?: number; y?: number; z?: number };
}

export interface DanmakuItem {
  time_ms: number;
  mode: number;
  color: number;
  size: number;
  text: string;
  type?: number;
  advanced?: AdvancedDanmaku | null;
}

export interface DanmakuFile {
  schema: number;
  type: SaverType;
  id: string;
  part: number | string;
  items: DanmakuItem[];
}
