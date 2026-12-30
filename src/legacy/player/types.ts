import type { AdvancedDanmaku, AdvancedDanmakuFrame, AdvancedDanmakuPoint, AdvancedDanmakuWordStyle } from '../../api/types';
import type { LegacyDanmakuItem } from '../data';
import type { ScenesLike } from '../thumbs';

export type { AdvancedDanmaku, AdvancedDanmakuFrame, AdvancedDanmakuPoint, AdvancedDanmakuWordStyle };

export type PlayerEngine = 'acplayer' | 'dplayer' | 'native';

export interface PlayerState {
  currentTime: number;
  paused: boolean;
  volume: number;
  muted: boolean;
  playbackRate: number;
  loop: boolean;
}

export interface PlayerSettings {
  autoPlay: boolean;
  autoNext: boolean;
}

export interface DanmakuSettings {
  enabled: boolean;
  opacity: number;
  fontScale: number;
  speedScale: number;
  area: 25 | 50 | 75 | 100;
}

export interface PlayerHandle {
  seek(seconds: number): void;
  getState(): PlayerState;
  applyState(state: PlayerState): void;
  getVideo(): HTMLVideoElement | null;
}

export interface PlayerPartProps {
  videoUrl: string | null;
  posterUrl: string | null;
  danmaku: LegacyDanmakuItem[] | null;
  scenes: ScenesLike | null;
  videoWidth: number | null;
  videoHeight: number | null;
  sourceUrl: string;
  errorText: string;
  qualityLabel: string | null;
  nextLabel: string | null;
  isLive: boolean;
  autoplay: boolean;
  autoNext: boolean;
}

export function defaultPlayerState(): PlayerState {
  return { currentTime: 0, paused: true, volume: 1, muted: false, playbackRate: 1, loop: false };
}