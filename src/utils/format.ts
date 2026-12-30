import type { SaverType } from '../api/types';

export const TYPE_LABELS: Record<SaverType, string> = {
  video: '视频',
  bangumi: '番剧',
  article: '文章',
  moment: '动态',
  live: '直播',
  member: 'UP 主',
};

export function typeLabel(type: SaverType | string): string {
  return TYPE_LABELS[type as SaverType] ?? type;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatDate(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '未知时间';
  const d = new Date(seconds * 1000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDateTime(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '未知时间';
  const d = new Date(seconds * 1000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 把毫秒时长格式化为 mm:ss / h:mm:ss（向下取整）。 */
export function formatClock(ms: number | null | undefined): string {
  const safe = typeof ms === 'number' && Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—';
  return formatClock(ms);
}

export function formatCount(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 100_000_000) return `${(value / 100_000_000).toFixed(1).replace(/\.0$/, '')} 亿`;
  if (abs >= 10_000) return `${(value / 10_000).toFixed(1).replace(/\.0$/, '')} 万`;
  return Math.round(value).toLocaleString('zh-CN');
}

export function formatBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatSeconds(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return '—';
  return `${Math.round(ms / 1000)} 秒`;
}

export function initials(name: string | null | undefined): string {
  const chars = Array.from((name ?? '').trim());
  return chars.length > 0 ? chars[0]!.toUpperCase() : '?';
}

export function resolutionLabel(width: number | null | undefined, height: number | null | undefined): string {
  if (typeof width === 'number' && width > 0 && typeof height === 'number' && height > 0) return `${width}×${height}`;
  return '';
}

export function contentPath(type: SaverType, id: string): string {
  return `/${type}/${encodeURIComponent(id)}`;
}

export function durationBetween(start: number | null | undefined, end: number | null | undefined): string {
  if (typeof start !== 'number' || typeof end !== 'number' || start <= 0 || end <= start) return '—';
  return formatClock((end - start) * 1000);
}

export function danmakuColorCss(color: number): string {
  const value = Number.isFinite(color) ? Math.max(0, Math.min(0xffffff, Math.floor(color))) : 0xffffff;
  return `#${value.toString(16).padStart(6, '0')}`;
}

export function danmakuModeLabel(mode: number): string {
  if (mode === 1) return '滚动';
  if (mode === 4) return '底部';
  if (mode === 5) return '顶部';
  if (mode === 6) return '逆向';
  if (mode === 7) return '高级';
  return `模式 ${mode}`;
}
