import type { DanmakuSettings, PlayerSettings } from './types';

export const DANMAKU_SETTINGS_KEY = 'acsaver.danmakuSettings';
export const PLAYER_SETTINGS_KEY = 'acsaver.playerSettings';

export const AREA_OPTIONS = [25, 50, 75, 100] as const;
export const FONT_SCALE_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5] as const;
export const SPEED_SCALE_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export const OPACITY_OPTIONS = [0, 0.25, 0.5, 0.75, 1] as const;

export const DEFAULT_DANMAKU_SETTINGS: DanmakuSettings = {
  enabled: true, opacity: 1, fontScale: 1, speedScale: 1, area: 100,
};
export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = { autoPlay: false, autoNext: true };

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function readJson(key: string, storage?: StorageLike | null): unknown {
  const store = storage === undefined ? getStorage() : storage;
  try {
    const raw = store?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown, storage?: StorageLike | null): void {
  const store = storage === undefined ? getStorage() : storage;
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function sanitizeDanmakuSettings(input: unknown): DanmakuSettings {
  const obj = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const areaNum = Number(obj.area);
  const area = (AREA_OPTIONS as readonly number[]).includes(areaNum) ? (areaNum as DanmakuSettings['area']) : DEFAULT_DANMAKU_SETTINGS.area;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_DANMAKU_SETTINGS.enabled,
    opacity: clampNumber(obj.opacity, DEFAULT_DANMAKU_SETTINGS.opacity, 0, 1),
    fontScale: clampNumber(obj.fontScale, DEFAULT_DANMAKU_SETTINGS.fontScale, 0.5, 1.5),
    speedScale: clampNumber(obj.speedScale, DEFAULT_DANMAKU_SETTINGS.speedScale, 0.5, 2),
    area,
  };
}

export function sanitizePlayerSettings(input: unknown): PlayerSettings {
  const obj = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  return {
    autoPlay: typeof obj.autoPlay === 'boolean' ? obj.autoPlay : DEFAULT_PLAYER_SETTINGS.autoPlay,
    autoNext: typeof obj.autoNext === 'boolean' ? obj.autoNext : DEFAULT_PLAYER_SETTINGS.autoNext,
  };
}

export function loadDanmakuSettings(storage?: StorageLike | null): DanmakuSettings {
  return sanitizeDanmakuSettings(readJson(DANMAKU_SETTINGS_KEY, storage));
}

export function saveDanmakuSettings(settings: DanmakuSettings, storage?: StorageLike | null): void {
  writeJson(DANMAKU_SETTINGS_KEY, sanitizeDanmakuSettings(settings), storage);
}

export function loadPlayerSettings(storage?: StorageLike | null): PlayerSettings {
  return sanitizePlayerSettings(readJson(PLAYER_SETTINGS_KEY, storage));
}

export function savePlayerSettings(settings: PlayerSettings, storage?: StorageLike | null): void {
  writeJson(PLAYER_SETTINGS_KEY, sanitizePlayerSettings(settings), storage);
}