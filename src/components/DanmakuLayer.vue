<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DanmakuItem } from '../api/types';
import { danmakuColorCss } from '../utils/format';

/**
 * 自绘弹幕层：读取原生 <video> 的 currentTime，用 requestAnimationFrame 驱动
 * 绝对定位的 DOM 弹幕。暂停时位置冻结，拖动进度条后自动重新同步。
 * 支持 mode：1 滚动、4 底部固定、5/7 顶部固定、6 逆向滚动。
 */
const props = withDefaults(
  defineProps<{
    items: DanmakuItem[];
    video: HTMLVideoElement | null;
    enabled: boolean;
    opacity?: number;
  }>(),
  { opacity: 0.85 },
);

const layerRef = ref<HTMLDivElement | null>(null);

const SCROLL_MS = 8000;
const FIXED_MS = 4500;
const LANE_HEIGHT = 30;
const RESERVED_BOTTOM = 56;
const MAX_LANES = 16;

type Kind = 'scroll' | 'reverse' | 'top' | 'bottom';
interface Entry {
  item: DanmakuItem;
  kind: Kind;
  duration: number;
}
interface ActiveEntry {
  el: HTMLDivElement;
  entry: Entry;
  lane: number;
  width: number;
}

let entries: Entry[] = [];
const active = new Map<number, ActiveEntry>();
let raf = 0;
let scrollFree: number[] = [];
let reverseFree: number[] = [];
let topFree: number[] = [];
let bottomFree: number[] = [];

function kindOf(mode: number): Kind {
  if (mode === 4) return 'bottom';
  if (mode === 5 || mode === 7) return 'top';
  if (mode === 6) return 'reverse';
  return 'scroll';
}

function durationOf(kind: Kind): number {
  return kind === 'scroll' || kind === 'reverse' ? SCROLL_MS : FIXED_MS;
}

function rebuildEntries(): void {
  entries = props.items
    .filter((item) => typeof item.text === 'string' && item.text.length > 0 && Number.isFinite(item.time_ms))
    .map((item) => {
      const kind = kindOf(item.mode);
      return { item, kind, duration: durationOf(kind) };
    })
    .sort((a, b) => a.item.time_ms - b.item.time_ms);
}

function clearActive(): void {
  for (const item of active.values()) item.el.remove();
  active.clear();
  scrollFree = [];
  reverseFree = [];
  topFree = [];
  bottomFree = [];
}

function resetAll(): void {
  clearActive();
  rebuildEntries();
}

function pickLane(freeAt: number[], now: number, reserve: number, count: number): number {
  const lanes = Math.max(1, count);
  for (let lane = 0; lane < lanes; lane += 1) {
    if ((freeAt[lane] ?? 0) <= now) {
      freeAt[lane] = now + reserve;
      return lane;
    }
  }
  let best = 0;
  let bestTime = Number.POSITIVE_INFINITY;
  for (let lane = 0; lane < lanes; lane += 1) {
    const time = freeAt[lane] ?? 0;
    if (time < bestTime) {
      bestTime = time;
      best = lane;
    }
  }
  freeAt[best] = Math.max(now, bestTime) + reserve;
  return best;
}

function positionOne(item: ActiveEntry, now: number, layerWidth: number, layerHeight: number): void {
  const elapsed = now - item.entry.item.time_ms;
  const progress = Math.min(1, Math.max(0, elapsed / item.entry.duration));
  let x = 0;
  let y = 0;
  if (item.entry.kind === 'scroll') {
    x = layerWidth - progress * (layerWidth + item.width);
    y = 6 + item.lane * LANE_HEIGHT;
  } else if (item.entry.kind === 'reverse') {
    x = -item.width + progress * (layerWidth + item.width);
    y = 6 + item.lane * LANE_HEIGHT;
  } else if (item.entry.kind === 'top') {
    x = Math.max(4, (layerWidth - item.width) / 2);
    y = 8 + item.lane * LANE_HEIGHT;
  } else {
    x = Math.max(4, (layerWidth - item.width) / 2);
    y = Math.max(4, layerHeight - RESERVED_BOTTOM - (item.lane + 1) * LANE_HEIGHT + 4);
  }
  item.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
}

function spawn(index: number, now: number, layer: HTMLDivElement): void {
  const entry = entries[index];
  if (!entry || active.has(index)) return;

  const el = document.createElement('div');
  el.className = `danmaku-item danmaku-item--${entry.kind}`;
  el.textContent = entry.item.text;
  const fontSize = Math.min(44, Math.max(14, Number.isFinite(entry.item.size) ? entry.item.size : 25));
  el.style.fontSize = `${fontSize}px`;
  el.style.color = danmakuColorCss(entry.item.color);
  el.style.visibility = 'hidden';
  layer.appendChild(el);

  const layerWidth = layer.clientWidth || 640;
  const layerHeight = layer.clientHeight || 360;
  const width = el.offsetWidth || Math.max(48, entry.item.text.length * fontSize);
  const usableHeight = Math.max(LANE_HEIGHT, layerHeight - RESERVED_BOTTOM);
  const laneCount = Math.min(MAX_LANES, Math.max(1, Math.floor(usableHeight / LANE_HEIGHT)));
  const fixedLaneCount = Math.max(1, Math.floor(laneCount / 2));

  let lane = 0;
  if (entry.kind === 'scroll' || entry.kind === 'reverse') {
    const reserve = Math.max(900, entry.duration * ((width + 48) / (layerWidth + width)) + 350);
    lane = entry.kind === 'scroll'
      ? pickLane(scrollFree, now, reserve, laneCount)
      : pickLane(reverseFree, now, reserve, laneCount);
  } else if (entry.kind === 'top') {
    lane = pickLane(topFree, now, entry.duration, fixedLaneCount);
  } else {
    lane = pickLane(bottomFree, now, entry.duration, fixedLaneCount);
  }

  const activeEntry: ActiveEntry = { el, entry, lane, width };
  active.set(index, activeEntry);
  positionOne(activeEntry, now, layerWidth, layerHeight);
  el.style.visibility = 'visible';
}

function tick(): void {
  raf = requestAnimationFrame(tick);
  const layer = layerRef.value;
  const video = props.video;
  if (!layer || !video || !props.enabled || entries.length === 0) {
    if (active.size > 0) clearActive();
    return;
  }
  const now = video.currentTime * 1000;
  if (!Number.isFinite(now)) return;

  const layerWidth = layer.clientWidth || 640;
  const layerHeight = layer.clientHeight || 360;

  // 1) 移除超出生命周期的弹幕，更新仍在生命周期内的位置
  for (const [index, item] of active) {
    const elapsed = now - item.entry.item.time_ms;
    if (elapsed < 0 || elapsed > item.entry.duration) {
      item.el.remove();
      active.delete(index);
    } else {
      positionOne(item, now, layerWidth, layerHeight);
    }
  }

  // 2) 找到 [now - SCROLL_MS, now] 窗口内的候选弹幕（按 time_ms 二分）
  const minTime = now - SCROLL_MS;
  let lo = 0;
  let hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid]!.item.time_ms < minTime) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (entry.item.time_ms > now) break;
    const elapsed = now - entry.item.time_ms;
    if (elapsed < 0 || elapsed > entry.duration) continue;
    if (!active.has(i)) spawn(i, now, layer);
  }
}

onMounted(() => {
  resetAll();
  raf = requestAnimationFrame(tick);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  clearActive();
});

watch(() => props.items, resetAll);
watch(() => props.video, () => clearActive());
watch(
  () => props.enabled,
  (enabled) => {
    if (!enabled) clearActive();
  },
);
</script>

<template>
  <div
    ref="layerRef"
    class="danmaku-layer"
    :style="{ opacity: enabled ? opacity : 0 }"
    aria-hidden="true"
  ></div>
</template>

<style scoped>
.danmaku-layer {
  position: absolute;
  inset: 0;
  z-index: 2;
  overflow: hidden;
  pointer-events: none;
  contain: layout paint;
  transition: opacity 0.15s ease;
}

.danmaku-layer :deep(.danmaku-item) {
  position: absolute;
  top: 0;
  left: 0;
  white-space: nowrap;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: 0.01em;
  text-shadow:
    0 0 2px rgba(0, 0, 0, 0.95),
    1px 1px 2px rgba(0, 0, 0, 0.9),
    -1px -1px 2px rgba(0, 0, 0, 0.85),
    0 1px 3px rgba(0, 0, 0, 0.75);
  will-change: transform;
  user-select: none;
  pointer-events: none;
}
</style>
