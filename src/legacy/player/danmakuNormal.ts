import type { LegacyDanmakuItem } from '../data';
import type { DanmakuSettings } from './types';

export interface NormalDanmakuItem {
  key: number;
  id: string;
  timeMs: number;
  mode: number;
  color: number;
  size: number;
  text: string;
}

export type NormalMode = 'scroll' | 'reverse' | 'top' | 'bottom';

const BASE_FONT_PX = 25;
const TRACK_GAP_PX = 24;
const MAX_ACTIVE = 300;
const MAX_TEXT_LENGTH = 200;

export function normalizeNormalDanmaku(items: LegacyDanmakuItem[] | null | undefined): NormalDanmakuItem[] {
  const out: NormalDanmakuItem[] = [];
  (items ?? []).forEach((item, index) => {
    if (!item || item.type === 1) return;
    const text = String(item.body ?? '').slice(0, MAX_TEXT_LENGTH);
    if (!text.trim()) return;
    const position = Number(item.position);
    const size = Number(item.size);
    out.push({
      key: index,
      id: String(item.danmakuId ?? index),
      timeMs: Number.isFinite(position) ? Math.max(0, position) : 0,
      mode: Number.isFinite(Number(item.mode)) ? Number(item.mode) : 1,
      color: Number.isFinite(Number(item.color)) ? Math.min(16777215, Math.max(0, Math.trunc(Number(item.color)))) : 16777215,
      size: Number.isFinite(size) ? Math.min(100, Math.max(1, size)) : 25,
      text,
    });
  });
  out.sort((a, b) => a.timeMs - b.timeMs || a.key - b.key);
  return out;
}

export function classifyMode(mode: number): NormalMode {
  if (mode === 6) return 'reverse';
  if (mode === 5 || mode === 2) return 'top';
  if (mode === 4 || mode === 3) return 'bottom';
  return 'scroll';
}

export function colorToCss(color: number): string {
  const n = Math.min(16777215, Math.max(0, Math.trunc(Number(color) || 0)));
  return `#${n.toString(16).padStart(6, '0')}`;
}

export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${String(h).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function computeRollingX(
  elapsedMs: number,
  lifetimeMs: number,
  stageWidth: number,
  itemWidth: number,
  reverse = false,
): number {
  const progress = lifetimeMs > 0 ? Math.min(1, Math.max(0, elapsedMs / lifetimeMs)) : 1;
  const distance = stageWidth + itemWidth;
  return reverse ? -itemWidth + distance * progress : stageWidth - distance * progress;
}

export function trackAvailableAt(
  t0: number,
  lifetimeMs: number,
  itemWidth: number,
  stageWidth: number,
  gap = TRACK_GAP_PX,
): number {
  if (stageWidth + itemWidth <= 0 || lifetimeMs <= 0) return t0;
  return t0 + lifetimeMs * Math.min(1, Math.max(0, (itemWidth + gap) / (stageWidth + itemWidth)));
}

export function allocateTrack(availableAt: number[], nowMs: number): number {
  for (let i = 0; i < availableAt.length; i++) {
    if (availableAt[i] <= nowMs) return i;
  }
  return -1;
}

/** 返回时间窗口内仍存活的条目 key（供 seek 重建/单测使用）。 */
export function selectActiveKeys(items: NormalDanmakuItem[], nowMs: number, lifetimeFor: (item: NormalDanmakuItem) => number): number[] {
  const keys: number[] = [];
  for (const item of items) {
    if (item.timeMs > nowMs) break;
    if (nowMs < item.timeMs + lifetimeFor(item)) keys.push(item.key);
  }
  return keys;
}

interface ActiveNormal {
  item: NormalDanmakuItem;
  el: HTMLDivElement;
  kind: NormalMode;
  t0: number;
  lifetime: number;
  width: number;
  track: number;
}

/** 普通弹幕渲染层：rAF + video.currentTime 驱动，暂停/倍速/seek 天然同步。 */
export class NormalDanmakuLayer {
  private readonly stage: HTMLElement;
  private readonly video: HTMLVideoElement;
  private readonly getSettings: () => DanmakuSettings;
  private items: NormalDanmakuItem[] = [];
  private index = 0;
  private active = new Map<number, ActiveNormal>();
  private tracksScroll: number[] = [];
  private tracksTop: number[] = [];
  private tracksBottom: number[] = [];
  private rafId = 0;
  private lastNow = -1;
  private destroyed = false;
  private trackHeight = 33;
  private stageW = 1;
  private stageH = 1;
  private settings: DanmakuSettings;
  private measureCtx: CanvasRenderingContext2D | null = null;
  private widthCache = new Map<string, number>();
  public dropped = 0;

  constructor(stage: HTMLElement, video: HTMLVideoElement, getSettings: () => DanmakuSettings) {
    this.stage = stage;
    this.video = video;
    this.getSettings = getSettings;
    this.settings = getSettings();
    this.stage.style.opacity = String(this.settings.opacity);
    this.computeTracks();
    this.start();
  }

  private nowMs(): number {
    const t = Number(this.video.currentTime);
    return Number.isFinite(t) ? t * 1000 : 0;
  }

  private lifetimeForKind(kind: NormalMode): number {
    const speed = Math.max(0.5, this.settings.speedScale || 1);
    return (kind === 'scroll' || kind === 'reverse' ? 8000 : 4000) / speed;
  }

  private lifetimeForItem(item: NormalDanmakuItem): number {
    return this.lifetimeForKind(classifyMode(item.mode));
  }

  private computeTracks(): void {
    this.stageW = Math.max(1, this.stage.clientWidth || 1);
    this.stageH = Math.max(1, this.stage.clientHeight || 1);
    this.trackHeight = Math.max(16, Math.ceil(BASE_FONT_PX * (this.settings.fontScale || 1) * 1.3));
    const areaH = Math.max(this.trackHeight, this.stageH * ((this.settings.area || 100) / 100));
    const count = Math.max(1, Math.floor(areaH / this.trackHeight));
    this.tracksScroll = new Array(count).fill(-Infinity);
    this.tracksTop = new Array(count).fill(-Infinity);
    this.tracksBottom = new Array(count).fill(-Infinity);
  }

  private measure(text: string, fontPx: number): number {
    const key = `${fontPx}|${text}`;
    const cached = this.widthCache.get(key);
    if (cached !== undefined) return cached;
    if (!this.measureCtx) {
      const canvas = document.createElement('canvas');
      this.measureCtx = canvas.getContext('2d');
    }
    let width = text.length * fontPx;
    if (this.measureCtx) {
      this.measureCtx.font = `${fontPx}px "Microsoft Yahei","PingFang SC",sans-serif`;
      width = this.measureCtx.measureText(text).width;
    }
    if (this.widthCache.size > 4000) this.widthCache.clear();
    this.widthCache.set(key, width);
    return width;
  }

  clear(): void {
    for (const entry of this.active.values()) entry.el.remove();
    this.active.clear();
  }

  private removeActive(key: number): void {
    const entry = this.active.get(key);
    if (!entry) return;
    entry.el.remove();
    this.active.delete(key);
  }

  private lowerBound(timeMs: number): number {
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.items[mid].timeMs < timeMs) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  private spawn(item: NormalDanmakuItem, nowMs: number): void {
    if (this.active.size >= MAX_ACTIVE) {
      this.dropped++;
      return;
    }
    const kind = classifyMode(item.mode);
    const fontPx = Math.min(64, Math.max(12, item.size)) * (this.settings.fontScale || 1);
    const width = this.measure(item.text, fontPx);
    const lifetime = this.lifetimeForKind(kind);
    const tracks = kind === 'top' ? this.tracksTop : kind === 'bottom' ? this.tracksBottom : this.tracksScroll;
    const track = allocateTrack(tracks, item.timeMs);
    if (track < 0) {
      this.dropped++;
      return;
    }
    if (kind === 'scroll' || kind === 'reverse') {
      tracks[track] = trackAvailableAt(item.timeMs, lifetime, width, this.stageW, TRACK_GAP_PX);
    } else {
      tracks[track] = item.timeMs + lifetime;
    }
    const el = document.createElement('div');
    el.className = 'danmaku-item';
    el.dataset.id = item.id;
    el.textContent = item.text;
    el.style.fontSize = `${fontPx}px`;
    el.style.color = colorToCss(item.color);
    this.stage.appendChild(el);
    const entry: ActiveNormal = { item, el, kind, t0: item.timeMs, lifetime, width, track };
    this.active.set(item.key, entry);
    this.position(entry, nowMs);
  }

  private position(entry: ActiveNormal, nowMs: number): void {
    const elapsed = nowMs - entry.t0;
    let x = 0;
    let y = 0;
    if (entry.kind === 'scroll' || entry.kind === 'reverse') {
      x = computeRollingX(elapsed, entry.lifetime, this.stageW, entry.width, entry.kind === 'reverse');
      y = entry.track * this.trackHeight;
    } else {
      x = (this.stageW - entry.width) / 2;
      y = entry.kind === 'bottom'
        ? this.stageH - this.trackHeight * (entry.track + 1)
        : entry.track * this.trackHeight;
    }
    entry.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }

  private reset(nowMs: number): void {
    this.clear();
    this.computeTracks();
    this.index = this.lowerBound(nowMs - 16000);
    while (this.index < this.items.length && this.items[this.index].timeMs <= nowMs) {
      const item = this.items[this.index];
      this.index++;
      if (nowMs >= item.timeMs + this.lifetimeForItem(item)) continue;
      this.spawn(item, nowMs);
    }
  }

  setItems(items: LegacyDanmakuItem[] | null | undefined): void {
    this.items = normalizeNormalDanmaku(items);
    this.settings = this.getSettings();
    this.reset(this.nowMs());
  }

  tick(): void {
    if (this.destroyed) return;
    const now = this.nowMs();
    this.settings = this.getSettings();
    if (!this.settings.enabled) {
      if (this.active.size) this.clear();
      this.lastNow = now;
      return;
    }
    if (this.video.paused && now === this.lastNow) return;
    if (this.lastNow >= 0 && (now < this.lastNow - 200 || now > this.lastNow + 1500)) {
      this.reset(now);
      this.lastNow = now;
      return;
    }
    this.lastNow = now;
    while (this.index < this.items.length && this.items[this.index].timeMs <= now) {
      const item = this.items[this.index];
      this.index++;
      if (now >= item.timeMs + this.lifetimeForItem(item)) continue;
      this.spawn(item, now);
    }
    for (const [key, entry] of this.active) {
      if (now >= entry.t0 + entry.lifetime) {
        this.removeActive(key);
        continue;
      }
      this.position(entry, now);
    }
  }

  private start(): void {
    if (this.rafId || this.destroyed) return;
    const loop = (): void => {
      if (this.destroyed) return;
      this.tick();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  resync(nowMs: number = this.nowMs()): void {
    if (this.destroyed) return;
    this.settings = this.getSettings();
    this.reset(nowMs);
    this.lastNow = nowMs;
  }

  resize(): void {
    if (this.destroyed) return;
    this.settings = this.getSettings();
    this.reset(this.nowMs());
  }

  setSettings(nowMs: number): void {
    this.settings = this.getSettings();
    this.stage.style.opacity = String(this.settings.opacity);
    if (!this.settings.enabled) {
      this.clear();
      return;
    }
    this.reset(nowMs);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.clear();
    this.widthCache.clear();
  }
}