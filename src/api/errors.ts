export type AppErrorKind = 'not_found' | 'schema_mismatch' | 'invalid_data' | 'network' | 'http' | 'unknown';

export interface AppErrorOptions {
  url?: string;
  status?: number;
  actualSchema?: unknown;
  expectedSchema?: number;
  detail?: string;
}

export function describeSchema(value: unknown): string {
  if (value === undefined) return '缺失';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function schemaMismatchMessage(actual: unknown, expected = 1): string {
  return `此数据使用 schema ${describeSchema(actual)}，当前前端仅支持 schema ${expected}。请升级 acsaver-ui 前端或 acfunsdk SDK 后重试。`;
}

/** 前端统一错误对象；ErrorState 根据 kind 显示不同错误页。 */
export class AppError extends Error {
  readonly kind: AppErrorKind;
  readonly url?: string;
  readonly status?: number;
  readonly actualSchema?: unknown;
  readonly expectedSchema?: number;
  readonly detail?: string;

  constructor(kind: AppErrorKind, message: string, options: AppErrorOptions = {}) {
    super(message);
    this.name = 'AppError';
    this.kind = kind;
    this.url = options.url;
    this.status = options.status;
    this.actualSchema = options.actualSchema;
    this.expectedSchema = options.expectedSchema;
    this.detail = options.detail;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** 详情/列表取数失败统一进入旧版错误页：404 用旧版默认文案，其余（schema 不匹配等）保留明确原因。 */
export function legacyErrorMessage(value: unknown): string {
  const error = toAppError(value);
  if (error.kind === 'not_found') return '咦？世界线变动了，你好像来到了奇怪的地方。看看缺啥东西了~';
  return error.message;
}

export function toAppError(value: unknown): AppError {
  if (value instanceof AppError) return value;
  if (value instanceof Error) {
    return new AppError('unknown', value.message || '发生未知错误', { detail: value.stack });
  }
  return new AppError('unknown', '发生未知错误');
}
