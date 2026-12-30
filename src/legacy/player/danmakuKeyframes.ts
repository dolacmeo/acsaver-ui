import type { AdvancedDanmakuPoint } from './types';

export interface NormalizedAdvancedWordStyle {
  font: string;
  size: number;
  bold: boolean;
  stroke: boolean;
  color: string;
  blur: number;
  shadow: { x: number; y: number; color: string; blur: number } | null;
  shine: { color: string; blur: number; size: number } | null;
}

export interface NormalizedAdvancedFrame {
  from: {
    pos: { x: number; y: number; z: number };
    rotate: { x: number; y: number; z: number };
    scale: { x: number; y: number };
  };
  to: {
    pos: { x: number; y: number; z: number };
    rotate: { x: number; y: number; z: number };
    scale: { x: number; y: number };
  };
  timingFunction: string;
  staticTime: number;
  moveTime: number;
}

export interface NormalizedAdvancedDanmaku {
  id: string;
  content: string;
  contentType: 0 | 1;
  startTime: number;
  durationTime: number;
  zIndex: number;
  anchor: number;
  wordStyle: NormalizedAdvancedWordStyle;
  animationFrames: NormalizedAdvancedFrame[];
  rotate: { x: number; y: number; z: number };
  scale: { x: number; y: number };
}

export interface StageSize {
  w: number;
  h: number;
}

export interface BuiltAdvancedKeyframes {
  className: string;
  keyframeNames: string[];
  keyframesCss: string;
  frameStarts: number[];
  frameDurations: number[];
  totalDuration: number;
  transformOrigin: string;
}

export function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** 九宫格 anchor → translate 偏移（百分比，与线上 getDanmakuAnchorOffset 一致）。 */
export function anchorOffset(anchor: number): { left: string; top: string } {
  switch (Math.trunc(anchor)) {
    case 1: return { left: '-50%', top: '0%' };
    case 2: return { left: '-100%', top: '0%' };
    case 3: return { left: '0%', top: '-50%' };
    case 4: return { left: '-50%', top: '-50%' };
    case 5: return { left: '-100%', top: '-50%' };
    case 6: return { left: '0%', top: '-100%' };
    case 7: return { left: '-50%', top: '-100%' };
    case 8: return { left: '-100%', top: '-100%' };
    default: return { left: '0%', top: '0%' };
  }
}

/** 九宫格 anchor → transform-origin（与线上 getTransformOrigin 一致）。 */
export function transformOrigin(anchor: number): string {
  const a = Math.trunc(anchor);
  let v = 'top';
  if (a === 3 || a === 4 || a === 5) v = 'center';
  else if (a === 6 || a === 7 || a === 8) v = 'bottom';
  let h = 'left';
  if (a === 1 || a === 4 || a === 7) h = 'center';
  else if (a === 2 || a === 5 || a === 8) h = 'right';
  return `${h} ${v}`;
}

const EASING_MAP: Record<string, string> = {
  none: 'linear',
  linear: 'linear',
  quadEaseIn: 'cubic-bezier(0.55, 0.085, 0.68, 0.53)',
  quadEaseOut: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
  quadEaseInOut: 'cubic-bezier(0.455, 0.03, 0.515, 0.955)',
  cubicEaseIn: 'cubic-bezier(0.55, 0.055, 0.675, 0.19)',
  cubicEaseOut: 'cubic-bezier(0.215, 0.61, 0.355, 1)',
  cubicEaseInOut: 'cubic-bezier(0.645, 0.045, 0.355, 1)',
  quartEaseIn: 'cubic-bezier(0.895, 0.03, 0.685, 0.22)',
  quartEaseOut: 'cubic-bezier(0.165, 0.84, 0.44, 1)',
  quartEaseInOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
  quintEaseIn: 'cubic-bezier(0.755, 0.05, 0.855, 0.06)',
  quintEaseOut: 'cubic-bezier(0.23, 1, 0.32, 1)',
  quintEaseInOut: 'cubic-bezier(0.86, 0, 0.07, 1)',
  sineEaseIn: 'cubic-bezier(0.47, 0, 0.745, 0.715)',
  sineEaseOut: 'cubic-bezier(0.39, 0.575, 0.565, 1)',
  sineEaseInOut: 'cubic-bezier(0.445, 0.05, 0.55, 0.95)',
  expoEaseIn: 'cubic-bezier(0.95, 0.05, 0.795, 0.035)',
  expoEaseOut: 'cubic-bezier(0.19, 1, 0.22, 1)',
  expoEaseInOut: 'cubic-bezier(1, 0, 0, 1)',
  circEaseIn: 'cubic-bezier(0.6, 0.04, 0.98, 0.335)',
  circEaseOut: 'cubic-bezier(0.075, 0.82, 0.165, 1)',
  circEaseInOut: 'cubic-bezier(0.785, 0.135, 0.15, 0.86)',
  elasticEaseIn: 'cubic-bezier(0.6, -0.28, 0.735, 0.045)',
  elasticEaseOut: 'cubic-bezier(0.175, 0.885, 0.32, 1.275)',
  elasticEaseInOut: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
  backEaseIn: 'cubic-bezier(0.6, -0.28, 0.735, 0.045)',
  backEaseOut: 'cubic-bezier(0.175, 0.885, 0.32, 1.275)',
  backEaseInOut: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
  bounceEaseIn: 'cubic-bezier(0.6, -0.28, 0.735, 0.045)',
  bounceEaseOut: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  bounceEaseInOut: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
};

const CSS_TIMING_RE = /^(linear|ease|ease-in|ease-out|ease-in-out|cubic-bezier\(\s*-?\d*\.?\d+\s*(,\s*-?\d*\.?\d+\s*){3}\)|steps\(\s*\d+\s*(,\s*(start|end|jump-start|jump-end|jump-none|jump-both)\s*)?\))$/;

export function normalizeEasing(name: unknown): string {
  if (typeof name !== 'string') return 'linear';
  const raw = name.trim();
  if (!raw) return 'linear';
  if (CSS_TIMING_RE.test(raw)) return raw;
  return EASING_MAP[raw] ?? 'linear';
}

function pointTransform(
  point: { pos: { x: number; y: number }; rotate: { x: number; y: number; z: number }; scale: { x: number; y: number } },
  stage: StageSize,
  offset: { left: string; top: string },
): string {
  return [
    `translate3d(${(point.pos.x / 100) * stage.w}px, ${(point.pos.y / 100) * stage.h}px, 0)`,
    `translate(${offset.left}, ${offset.top})`,
    `rotateX(${point.rotate.x}deg)`,
    `rotateY(${point.rotate.y}deg)`,
    `rotateZ(${point.rotate.z}deg)`,
    `scaleX(${point.scale.x})`,
    `scaleY(${point.scale.y})`,
  ].join(' ');
}

function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** 生成一个高级弹幕的全部关键帧与时间轴（纯函数）。 */
export function buildAdvancedKeyframes(
  item: NormalizedAdvancedDanmaku,
  stage: StageSize,
  instanceId: string | number = 0,
): BuiltAdvancedKeyframes {
  const offset = anchorOffset(item.anchor);
  const hash = fnv1a(item.id);
  const prefix = `dg_${instanceId}_${hash}`;
  const keyframeNames: string[] = [];
  const frameStarts: number[] = [];
  const frameDurations: number[] = [];
  const blocks: string[] = [];
  let cursor = 0;
  item.animationFrames.forEach((frame, index) => {
    const staticTime = Math.max(0, frame.staticTime);
    const moveTime = Math.max(0, frame.moveTime);
    const duration = Math.max(1, staticTime + moveTime);
    const name = `${prefix}_${index}`;
    keyframeNames.push(name);
    frameStarts.push(cursor);
    frameDurations.push(duration);
    const fromTransform = pointTransform(frame.from, stage, offset);
    const toTransform = pointTransform(frame.to, stage, offset);
    const easing = normalizeEasing(frame.timingFunction);
    if (staticTime > 0 && moveTime > 0) {
      const pct = Math.min(99.99, Math.max(0.01, (staticTime / duration) * 100));
      blocks.push(
        `@keyframes ${name} { 0% { transform: ${fromTransform}; animation-timing-function: linear; } ` +
        `${pct.toFixed(4)}% { transform: ${fromTransform}; animation-timing-function: ${easing}; } ` +
        `100% { transform: ${toTransform}; } }`,
      );
    } else {
      blocks.push(
        `@keyframes ${name} { 0% { transform: ${fromTransform}; animation-timing-function: ${easing}; } ` +
        `100% { transform: ${toTransform}; } }`,
      );
    }
    cursor += duration;
  });
  return {
    className: `danmaku-g-animation-${instanceId}-${hash}`,
    keyframeNames,
    keyframesCss: blocks.join('\n'),
    frameStarts,
    frameDurations,
    totalDuration: cursor,
    transformOrigin: transformOrigin(item.anchor),
  };
}

export interface AdvancedTextStyle {
  fontSize: string;
  fontFamily: string;
  fontWeight?: string;
  color: string;
  textShadow?: string;
  filter?: string;
  transform: string;
  transformOrigin: string;
}

export function advancedTextStyle(item: NormalizedAdvancedDanmaku): AdvancedTextStyle {
  const ws = item.wordStyle;
  const shadows: string[] = [];
  if (ws.stroke) {
    shadows.push('rgb(0, 0, 0) 1px 0px 1px');
    shadows.push('rgb(0, 0, 0) 0px 1px 1px');
    shadows.push('rgb(0, 0, 0) 0px -1px 1px');
    shadows.push('rgb(0, 0, 0) -1px 0px 1px');
  }
  if (ws.shadow) {
    shadows.push(`${ws.shadow.x}px ${ws.shadow.y}px ${ws.shadow.blur}px ${ws.shadow.color}`);
  }
  if (ws.shine) {
    for (let k = 0; k < 4; k++) {
      shadows.push(`0px 0px ${ws.shine.blur + k * ws.shine.size}px ${ws.shine.color}`);
    }
  }
  const style: AdvancedTextStyle = {
    fontSize: `${ws.size}px`,
    fontFamily: `${ws.font},PingFangSC,Microsoft Yahei,sans-serif`,
    color: ws.color,
    transform: `rotateX(${item.rotate.x}deg) rotateY(${item.rotate.y}deg) rotateZ(${item.rotate.z}deg) ` +
      `scaleX(${item.scale.x}) scaleY(${item.scale.y})`,
    transformOrigin: transformOrigin(item.anchor),
  };
  if (ws.bold) style.fontWeight = 'bold';
  if (shadows.length) style.textShadow = shadows.join(',');
  if (ws.blur > 0) style.filter = `blur(${ws.blur}px)`;
  return style;
}

/** 仅用于测试/类型导出：把原始 point 归一化为内部结构（缺省值由调用方累积）。 */
export type { AdvancedDanmakuPoint };