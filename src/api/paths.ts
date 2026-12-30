import { AppError } from './errors';
import { SAVER_TYPES, type SaverType } from './types';

function isSafeSegment(segment: string): boolean {
  return (
    segment.length > 0 &&
    segment !== '.' &&
    segment !== '..' &&
    !segment.startsWith('.') &&
    !segment.includes('\\') &&
    !segment.includes('\0') &&
    !segment.includes(':')
  );
}

/** 契约相对路径：POSIX /，无前导 /、无 ..、无盘符/UNC、无隐藏文件。 */
export function isSafeRelativePath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (value.startsWith('/') || value.includes('\\') || value.includes('\0')) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  return value.split('/').every(isSafeSegment);
}

export function isSaverType(value: unknown): value is SaverType {
  return typeof value === 'string' && (SAVER_TYPES as readonly string[]).includes(value);
}

export function isSafeId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value !== '.' &&
    value !== '..' &&
    !value.startsWith('.') &&
    !value.includes('/') &&
    !value.includes('\\') &&
    !value.includes('\0') &&
    !value.includes(':')
  );
}

/** 按路径段编码，保留 / 分隔符。 */
export function encodeRelativePath(rel: string): string {
  if (!isSafeRelativePath(rel)) {
    throw new AppError('invalid_data', `数据中的资源路径不符合契约：${String(rel)}`);
  }
  return rel.split('/').map((segment) => encodeURIComponent(segment)).join('/');
}

/** 契约 data 相对路径 → 同源 /data/... URL。 */
export function dataUrl(rel: string): string {
  if (!isSafeRelativePath(rel) || !rel.startsWith('data/') || !rel.endsWith('.json')) {
    throw new AppError('invalid_data', `数据中的 JSON 路径不符合契约：${String(rel)}`);
  }
  return `/data/${encodeRelativePath(rel.slice('data/'.length))}`;
}

/** 契约媒体相对路径 → 同源 /media/... URL；非法路径返回 null（由界面显示占位图）。 */
export function mediaUrl(rel: string | null | undefined): string | null {
  if (rel === null || rel === undefined || rel === '') return null;
  if (!isSafeRelativePath(rel)) return null;
  return `/media/${encodeRelativePath(rel)}`;
}

export function shardUrl(type: SaverType): string {
  return `/data/index/${type}.json`;
}

export function detailUrl(type: SaverType, id: string): string {
  if (!isSaverType(type) || !isSafeId(id)) {
    throw new AppError('invalid_data', `非法的内容标识：${type}/${String(id)}`);
  }
  return `/data/${type}/${encodeURIComponent(id)}.json`;
}

export function indexPath(): string {
  return '/data/index.json';
}
