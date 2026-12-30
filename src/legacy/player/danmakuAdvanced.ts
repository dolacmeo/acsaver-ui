import type { LegacyDanmakuItem } from '../data';
import type { DanmakuSettings } from './types';
import {
  advancedTextStyle,
  buildAdvancedKeyframes,
  clampNumber,
  type BuiltAdvancedKeyframes,
  type NormalizedAdvancedDanmaku,
  type NormalizedAdvancedFrame,
  type StageSize,
} from './danmakuKeyframes';

const MAX_FRAMES = 20;
const MAX_TEXT_LENGTH = 4096;
const MAX_IMAGE_LENGTH = 1_000_000;
const IMAGE_RE = /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;
const COLOR_RE = /^(#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/;
const DEFAULT_COLOR = '#ffffff';

interface RawPoint {
  pos?: { x?: unknown; y?: unknown; z?: unknown };
  rotate?: { x?: unknown; y?: unknown; z?: unknown };
  scale?: { x?: unknown; y?: unknown; z?: unknown };
}

interface RawFrame {
  from?: RawPoint;
  to?: RawPoint;
  timingFunction?: unknown;
  staticTime?: unknown;
  moveTime?: unknown;
}

interface RawWordStyle {
  font?: unknown;
  size?: unknown;
  bold?: unknown;
  stroke?: unknown;
  color?: unknown;
  blur?: unknown;
  shadow?: { x?: unknown; y?: unknown; color?: unknown; blur?: unknown } | null;
  shine?: { color?: unknown; blur?: unknown; size?: unknown } | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && COLOR_RE.test(value.trim()) ? value.trim() : fallback;
}

function sanitizeFont(value: unknown): string {
  if (typeof value !== 'string') return 'Microsoft Yahei';
  const cleaned = value.replace(/[;{}<>"'\\]/g, '').trim().slice(0, 64);
  return cleaned || 'Microsoft Yahei';
}

function readVec3(value: unknown, fallback: { x: number; y: number; z: number }, min: number, max: number) {
  const obj = isRecord(value) ? value : {};
  return {
    x: clampNumber(obj.x, fallback.x, min, max),
    y: clampNumber(obj.y, fallback.y, min, max),
    z: clampNumber(obj.z, fallback.z, min, max),
  };
}

function readScale(value: unknown, fallback: { x: number; y: number }) {
  const obj = isRecord(value) ? value : {};
  return {
    x: clampNumber(obj.x, fallback.x, 0.01, 100),
    y: clampNumber(obj.y, fallback.y, 0.01, 100),
  };
}

function readPos(value: unknown, fallback: { x: number; y: number }) {
  const obj = isRecord(value) ? value : {};
  return {
    x: clampNumber(obj.x, fallback.x, 0, 100),
    y: clampNumber(obj.y, fallback.y, 0, 100),
    z: clampNumber(obj.z, 0, -1000, 1000),
  };
}

export function normalizeAdvancedDanmaku(input: unknown, fallbackId = 'dm'): NormalizedAdvancedDanmaku | null {
  let raw: unknown = input;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return null;
    try {
      raw = JSON.parse(text);
    } catch {
      return null;
    }
  }
  if (!isRecord(raw)) return null;
  const contentType = Number(raw.contentType) === 1 ? 1 : 0;
  const rawContent = raw.content;
  if (typeof rawContent !== 'string') return null;
  let content: string;
  if (contentType === 1) {
    if (rawContent.length > MAX_IMAGE_LENGTH || !IMAGE_RE.test(rawContent)) return null;
    content = rawContent;
  } else {
    if (!rawContent.trim()) return null;
    content = rawContent.slice(0, MAX_TEXT_LENGTH);
  }

  const rawFrames = raw.animationFrames;
  if (!Array.isArray(rawFrames) || rawFrames.length === 0 || rawFrames.length > MAX_FRAMES) return null;
  const frames: NormalizedAdvancedFrame[] = [];
  let prevToPos = { x: 50, y: 50 };
  let prevToRotate = { x: 0, y: 0, z: 0 };
  let prevToScale = { x: 1, y: 1 };
  for (const rawFrame of rawFrames as RawFrame[]) {
    if (!isRecord(rawFrame)) continue;
    const fromRaw = isRecord(rawFrame.from) ? rawFrame.from : {};
    const toRaw = isRecord(rawFrame.to) ? rawFrame.to : {};
    const fromPos = readPos(fromRaw.pos, prevToPos);
    const toPos = readPos(toRaw.pos, { x: fromPos.x, y: fromPos.y });
    const fromRotate = readVec3(fromRaw.rotate, prevToRotate, -3600, 3600);
    const toRotate = readVec3(toRaw.rotate, fromRotate, -3600, 3600);
    const fromScale = readScale(fromRaw.scale, prevToScale);
    const toScale = readScale(toRaw.scale, fromScale);
    const staticTime = clampNumber(rawFrame.staticTime, 0, 0, 600000);
    const moveTime = clampNumber(rawFrame.moveTime, 0, 0, 600000);
    if (staticTime + moveTime <= 0) continue;
    frames.push({
      from: { pos: fromPos, rotate: fromRotate, scale: fromScale },
      to: { pos: toPos, rotate: toRotate, scale: toScale },
      timingFunction: typeof rawFrame.timingFunction === 'string' ? rawFrame.timingFunction : 'linear',
      staticTime,
      moveTime,
    });
    prevToPos = { x: toPos.x, y: toPos.y };
    prevToRotate = toRotate;
    prevToScale = toScale;
  }
  if (!frames.length) return null;
  const frameTotal = frames.reduce((sum, frame) => sum + frame.staticTime + frame.moveTime, 0);
  const durationTime = Math.min(600000, frameTotal);
  const wordRaw: RawWordStyle = isRecord(raw.wordStyle) ? (raw.wordStyle as RawWordStyle) : {};
  const shadowRaw = isRecord(wordRaw.shadow) ? wordRaw.shadow : null;
  const shineRaw = isRecord(wordRaw.shine) ? wordRaw.shine : null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : fallbackId;
  return {
    id,
    content,
    contentType: contentType as 0 | 1,
    startTime: clampNumber(raw.startTime, 0, 0, 86_400_000),
    durationTime,
    zIndex: Math.round(clampNumber(raw.zIndex, 50, 1, 99)),
    anchor: Math.round(clampNumber(raw.anchor, 0, 0, 8)),
    wordStyle: {
      font: sanitizeFont(wordRaw.font),
      size: clampNumber(wordRaw.size, 25, 1, 500),
      bold: Boolean(wordRaw.bold),
      stroke: Boolean(wordRaw.stroke),
      color: validColor(wordRaw.color, DEFAULT_COLOR),
      blur: clampNumber(wordRaw.blur, 0, 0, 100),
      shadow: shadowRaw
        ? {
            x: clampNumber(shadowRaw.x, 0, -100, 100),
            y: clampNumber(shadowRaw.y, 0, -100, 100),
            color: validColor(shadowRaw.color, '#000000'),
            blur: clampNumber(shadowRaw.blur, 0, 0, 100),
          }
        : null,
      shine: shineRaw
        ? {
            color: validColor(shineRaw.color, '#ffffff'),
            blur: clampNumber(shineRaw.blur, 0, 0, 100),
            size: clampNumber(shineRaw.size, 1, 0, 100),
          }
        : null,
    },
    animationFrames: frames,
    rotate: readVec3(raw.rotate, { x: 0, y: 0, z: 0 }, -3600, 3600),
    scale: readScale(raw.scale, { x: 1, y: 1 }),
  };
}

interface ActiveAdvanced {
  item: NormalizedAdvancedDanmaku;
  built: BuiltAdvancedKeyframes;
  el: HTMLElement;
}

let layerSeq = 0;

/** 高级弹幕渲染层：以 video.currentTime 为时间轴，CSS keyframes 负责动画。 */
export class AdvancedDanmakuLayer {
  private readonly stage: HTMLElement;
  private readonly video: HTMLVideoElement;
  private readonly instanceId: number;
  private readonly styleEl: HTMLStyleElement;
  private items: NormalizedAdvancedDanmaku[] = [];
  private active = new Map<number, ActiveAdvanced>();
  private settings: DanmakuSettings;
  private destroyed = false;
  private lastSyncMs = -1;
  private readonly onSettings: () => DanmakuSettings;

  constructor(stage: HTMLElement, video: HTMLVideoElement, getSettings: () => DanmakuSettings) {
    this.stage = stage;
    this.video = video;
    this.onSettings = getSettings;
    this.settings = getSettings();
    this.instanceId = ++layerSeq;
    this.styleEl = document.createElement('style');
    this.styleEl.dataset.role = 'advanced-keyframes';
    this.stage.appendChild(this.styleEl);
  }

  setItems(items: LegacyDanmakuItem[] | null | undefined): void {
    const next: NormalizedAdvancedDanmaku[] = [];
    (items ?? []).forEach((item, index) => {
      if (!item || item.type !== 1) return;
      const normalized = normalizeAdvancedDanmaku(item.advanced, `dm-${index}`);
      if (normalized) next.push(normalized);
    });
    next.sort((a, b) => a.startTime - b.startTime || a.id.localeCompare(b.id));
    this.items = next;
    this.clear();
    this.sync(this.nowMs(), true);
  }

  private nowMs(): number {
    const t = Number(this.video.currentTime);
    return Number.isFinite(t) ? t * 1000 : 0;
  }

  private stageSize(): StageSize {
    return { w: this.stage.clientWidth || 1, h: this.stage.clientHeight || 1 };
  }

  private speed(): number {
    const rate = Number(this.video.playbackRate) || 1;
    return Math.max(0.01, rate * (this.settings.speedScale || 1));
  }

  clear(): void {
    for (const entry of this.active.values()) entry.el.remove();
    this.active.clear();
    this.styleEl.textContent = '';
  }

  private rebuildStyle(): void {
    const css: string[] = [];
    for (const entry of this.active.values()) {
      css.push(entry.built.keyframesCss);
      css.push(
        `.${entry.built.className} { z-index: ${entry.item.zIndex}; transform-origin: ${entry.built.transformOrigin}; }`,
      );
    }
    this.styleEl.textContent = css.join('\n');
  }

  private mount(index: number, item: NormalizedAdvancedDanmaku, built: BuiltAdvancedKeyframes, nowMs: number): void {
    const elapsed = nowMs - item.startTime;
    if (elapsed < 0 || elapsed >= built.totalDuration) return;
    let k = 0;
    for (let i = 0; i < built.frameStarts.length; i++) {
      if (elapsed < built.frameStarts[i] + built.frameDurations[i]) {
        k = i;
        break;
      }
    }
    const speed = this.speed();
    const names: string[] = [];
    const durations: string[] = [];
    const delays: string[] = [];
    let delay = -Math.max(0, elapsed - built.frameStarts[k]) / speed;
    for (let i = k; i < built.keyframeNames.length; i++) {
      const duration = built.frameDurations[i] / speed;
      names.push(built.keyframeNames[i]);
      durations.push(`${duration}ms`);
      delays.push(`${delay}ms`);
      delay += duration;
    }
    const el = document.createElement('div');
    el.className = `danmaku-g ${built.className}`;
    el.dataset.id = item.id;
    el.style.zIndex = String(item.zIndex);
    el.style.transformOrigin = built.transformOrigin;
    // 使用长属性，避免 animation 简写把 animation-play-state 重置为 running（暂停由舞台 class 控制）
    el.style.animationName = names.join(', ');
    el.style.animationDuration = durations.join(', ');
    el.style.animationTimingFunction = 'linear';
    el.style.animationDelay = delays.join(', ');
    // 必须用 forwards 而不是 both：多个动画作用于同一 transform 时，后续动画的 backwards fill
    // 会覆盖前面正在运行的帧，导致多帧弹幕直接跳到最后一帧的起始状态。
    el.style.animationFillMode = 'forwards';
    el.style.animationIterationCount = '1';
    if (item.contentType === 1) {
      const img = document.createElement('img');
      img.className = 'danmaku-g-img';
      img.src = item.content.replace(/\s+/g, '');
      img.alt = '';
      img.draggable = false;
      img.style.height = `${item.wordStyle.size}px`;
      img.style.width = 'auto';
      img.style.display = 'block';
      const style = advancedTextStyle(item);
      img.style.transform = style.transform;
      img.style.transformOrigin = style.transformOrigin;
      el.appendChild(img);
    } else {
      const pre = document.createElement('pre');
      pre.className = 'danmaku-g-text';
      pre.textContent = item.content;
      const style = advancedTextStyle(item);
      pre.style.fontSize = style.fontSize;
      pre.style.fontFamily = style.fontFamily;
      pre.style.color = style.color;
      pre.style.transform = style.transform;
      pre.style.transformOrigin = style.transformOrigin;
      if (style.fontWeight) pre.style.fontWeight = style.fontWeight;
      if (style.textShadow) pre.style.textShadow = style.textShadow;
      if (style.filter) pre.style.filter = style.filter;
      el.appendChild(pre);
    }
    this.stage.appendChild(el);
    this.active.set(index, { item, built, el });
  }

  sync(nowMs: number, force = false): void {
    if (this.destroyed) return;
    this.settings = this.onSettings();
    if (!this.settings.enabled) {
      if (this.active.size) this.clear();
      return;
    }
    if (!force && this.video.paused && nowMs === this.lastSyncMs) return;
    this.lastSyncMs = nowMs;
    let changed = force;
    if (force) this.clear();
    const size = this.stageSize();
    const wanted = new Set<number>();
    this.items.forEach((item, index) => {
      const active = nowMs >= item.startTime && nowMs < item.startTime + item.durationTime;
      if (!active) return;
      wanted.add(index);
      if (this.active.has(index)) return;
      if (this.active.size >= 50) return;
      const built = buildAdvancedKeyframes(item, size, `${this.instanceId}_${index}`);
      this.mount(index, item, built, nowMs);
      if (this.active.has(index)) changed = true;
    });
    for (const [index, entry] of [...this.active.entries()]) {
      if (!wanted.has(index) || nowMs >= entry.item.startTime + entry.item.durationTime) {
        entry.el.remove();
        this.active.delete(index);
        changed = true;
      }
    }
    if (changed) this.rebuildStyle();
  }

  setSettings(settings: DanmakuSettings, nowMs: number, force = false): void {
    this.settings = settings;
    this.stage.style.opacity = String(settings.opacity);
    if (!settings.enabled) {
      this.clear();
      return;
    }
    if (force) this.sync(nowMs, true);
  }

  resize(nowMs: number): void {
    this.sync(nowMs, true);
  }

  destroy(): void {
    this.destroyed = true;
    this.clear();
    this.styleEl.remove();
  }
}