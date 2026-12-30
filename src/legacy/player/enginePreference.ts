import type { PlayerEngine } from './types';

export const PLAYER_ENGINES: PlayerEngine[] = ['acplayer', 'dplayer', 'native'];
export const PLAYER_ENGINE_KEY = 'acsaver.playerEngine';
export const ENGINE_LABELS: Record<PlayerEngine, string> = {
  acplayer: '复刻 ACPlayer',
  dplayer: 'DPlayer',
  native: '浏览器原生',
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function isPlayerEngine(value: unknown): value is PlayerEngine {
  return value === 'acplayer' || value === 'dplayer' || value === 'native';
}

export function readEnginePreference(storage?: StorageLike | null): PlayerEngine {
  const store = storage === undefined ? getStorage() : storage;
  try {
    const value = store?.getItem(PLAYER_ENGINE_KEY);
    return isPlayerEngine(value) ? value : 'acplayer';
  } catch {
    return 'acplayer';
  }
}

export function writeEnginePreference(engine: PlayerEngine, storage?: StorageLike | null): void {
  const store = storage === undefined ? getStorage() : storage;
  try {
    store?.setItem(PLAYER_ENGINE_KEY, engine);
  } catch {
    /* 隐私模式/配额异常时忽略 */
  }
}

export interface EngineResolveInput {
  preferred?: string | null;
  isFile?: boolean;
  hasVideo?: boolean;
  dplayerAvailable?: boolean;
}

/** 解析实际引擎：file: 强制 native；无视频返回 null；DPlayer 不可用回退 native；非法偏好回退 acplayer。 */
export function resolvePlayerEngine(input: EngineResolveInput): PlayerEngine | null {
  if (!input.hasVideo) return null;
  if (input.isFile) return 'native';
  const preferred = isPlayerEngine(input.preferred) ? input.preferred : 'acplayer';
  if (preferred === 'dplayer' && !input.dplayerAvailable) return 'native';
  return preferred;
}