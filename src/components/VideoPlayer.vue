<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DanmakuItem } from '../api/types';
import { danmakuColorCss, danmakuModeLabel, formatClock } from '../utils/format';
import DanmakuLayer from './DanmakuLayer.vue';

const props = withDefaults(
  defineProps<{
    src: string | null;
    poster?: string | null;
    items: DanmakuItem[];
    loading?: boolean;
    error?: string | null;
    hasDanmaku?: boolean;
    emptyText?: string;
  }>(),
  {
    poster: null,
    loading: false,
    error: null,
    hasDanmaku: false,
    emptyText: '当前没有可播放的视频。',
  },
);

const videoEl = ref<HTMLVideoElement | null>(null);
const mediaError = ref(false);
const enabled = ref(true);
const opacity = ref(0.85);
const listOpen = ref(false);
const listLimit = ref(100);

const sortedItems = computed(() => [...props.items].sort((a, b) => a.time_ms - b.time_ms));
const visibleItems = computed(() => sortedItems.value.slice(0, listLimit.value));
const canPlay = computed(() => Boolean(props.src) && !mediaError.value);
const notice = computed<{ text: string; tone: 'info' | 'error' } | null>(() => {
  if (props.error) return { text: `弹幕加载失败：${props.error}`, tone: 'error' };
  if (props.loading) return { text: '正在加载弹幕文件…', tone: 'info' };
  if (!props.hasDanmaku) return { text: '当前内容未保存弹幕文件。', tone: 'info' };
  if (sortedItems.value.length === 0) return { text: '弹幕文件里没有内容。', tone: 'info' };
  return null;
});

watch(
  () => props.src,
  () => {
    mediaError.value = false;
    listLimit.value = 100;
  },
);
watch(
  () => props.items,
  () => {
    listLimit.value = 100;
  },
);

function onVideoError(): void {
  mediaError.value = true;
}

function seekTo(ms: number): void {
  const video = videoEl.value;
  if (!video || !canPlay.value) return;
  const target = Math.max(0, ms / 1000);
  try {
    video.currentTime = target;
    if (video.paused) void video.play().catch(() => undefined);
  } catch {
    // 元数据尚未就绪时忽略；用户可以再次点击列表项。
  }
}

function showMore(): void {
  listLimit.value += 100;
}
</script>

<template>
  <div class="video-player">
    <div class="video-stage" :class="{ 'video-stage--empty': !canPlay }">
      <template v-if="canPlay">
        <video
          ref="videoEl"
          :key="src ?? 'none'"
          :src="src ?? undefined"
          :poster="poster ?? undefined"
          controls
          playsinline
          preload="metadata"
          @error="onVideoError"
        >
          您的浏览器不支持 HTML5 视频播放。
        </video>
        <DanmakuLayer :items="sortedItems" :video="videoEl" :enabled="enabled" :opacity="opacity" />
      </template>
      <div v-else class="video-placeholder" role="status">
        <span class="video-placeholder__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="3" />
            <path d="m10 9 5 3-5 3V9ZM8 22h8" />
          </svg>
        </span>
        <p>{{ mediaError ? '视频加载失败：文件可能缺失、损坏或格式不受支持。' : emptyText }}</p>
      </div>
    </div>

    <div class="danmaku-toolbar">
      <label class="dm-switch" :class="{ 'is-disabled': !canPlay }">
        <input v-model="enabled" type="checkbox" :disabled="!canPlay" />
        <span class="dm-switch__track" aria-hidden="true"><span class="dm-switch__thumb"></span></span>
        <span class="dm-switch__label">弹幕</span>
      </label>

      <span class="dm-count">
        {{ loading ? '加载中…' : `${sortedItems.length} 条` }}
      </span>

      <label class="dm-opacity" :class="{ 'is-disabled': !enabled || !canPlay }">
        <span>透明度</span>
        <input
          v-model.number="opacity"
          type="range"
          min="0.2"
          max="1"
          step="0.05"
          :disabled="!enabled || !canPlay"
          aria-label="弹幕透明度"
        />
        <span class="dm-opacity__value">{{ Math.round(opacity * 100) }}%</span>
      </label>

      <button
        type="button"
        class="dm-list-toggle"
        :aria-expanded="listOpen"
        aria-controls="danmaku-list-panel"
        @click="listOpen = !listOpen"
      >
        弹幕列表
        <span class="dm-caret" :class="{ 'is-open': listOpen }" aria-hidden="true">⌄</span>
      </button>
    </div>

    <p v-if="notice" class="dm-notice" :class="`dm-notice--${notice.tone}`" role="status">
      {{ notice.text }}
    </p>

    <div v-if="listOpen" id="danmaku-list-panel" class="dm-panel">
      <p v-if="sortedItems.length === 0" class="dm-panel__empty">
        {{ loading ? '正在加载弹幕…' : '暂无弹幕' }}
      </p>
      <ol v-else class="dm-list">
        <li v-for="(item, index) in visibleItems" :key="`${index}-${item.time_ms}`">
          <button
            type="button"
            class="dm-row"
            :disabled="!canPlay"
            :title="canPlay ? `跳转到 ${formatClock(item.time_ms)}` : '当前没有可播放的视频'"
            @click="seekTo(item.time_ms)"
          >
            <span class="dm-row__time">{{ formatClock(item.time_ms) }}</span>
            <span class="dm-row__mode">{{ danmakuModeLabel(item.mode) }}</span>
            <span class="dm-row__dot" :style="{ backgroundColor: danmakuColorCss(item.color) }" aria-hidden="true"></span>
            <span class="dm-row__text">{{ item.text }}</span>
          </button>
        </li>
      </ol>
      <button
        v-if="sortedItems.length > listLimit"
        type="button"
        class="dm-more"
        @click="showMore"
      >
        显示更多（剩余 {{ sortedItems.length - listLimit }} 条）
      </button>
    </div>
  </div>
</template>

<style scoped>
.video-player {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-sm);
}

.video-stage {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #070a10;
}

.video-stage video {
  width: 100%;
  height: 100%;
  background: #000000;
  object-fit: contain;
}

.video-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  height: 100%;
  padding: 24px;
  background:
    radial-gradient(circle at 50% 36%, rgba(255, 90, 0, 0.16), transparent 48%),
    linear-gradient(150deg, #131925, #070a10);
  color: rgba(255, 255, 255, 0.74);
  text-align: center;
}

.video-placeholder__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 68px;
  height: 68px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.07);
  color: rgba(255, 255, 255, 0.86);
}

.video-placeholder p {
  max-width: 440px;
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
}

.danmaku-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 11px 16px;
  border-top: 1px solid var(--border);
  background: var(--bg-elevated);
}

.dm-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  user-select: none;
}

.dm-switch.is-disabled,
.dm-opacity.is-disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dm-switch input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.dm-switch__track {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 20px;
  padding: 2px;
  border-radius: 999px;
  background: #c6cedb;
  transition: background-color 0.16s ease;
}

.dm-switch__thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.28);
  transition: transform 0.16s ease;
}

.dm-switch input:checked + .dm-switch__track {
  background: var(--accent);
}

.dm-switch input:checked + .dm-switch__track .dm-switch__thumb {
  transform: translateX(14px);
}

.dm-switch input:focus-visible + .dm-switch__track {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.dm-count {
  color: var(--text-muted);
  font-size: 12.5px;
  white-space: nowrap;
}

.dm-opacity {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--text-soft);
  font-size: 12.5px;
  white-space: nowrap;
}

.dm-opacity input[type='range'] {
  width: 96px;
  accent-color: var(--accent);
  cursor: pointer;
}

.dm-opacity__value {
  width: 34px;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.dm-list-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-subtle);
  color: var(--text-soft);
  font-size: 12.5px;
  font-weight: 650;
  white-space: nowrap;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.dm-list-toggle:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent-strong);
}

.dm-caret {
  display: inline-block;
  font-size: 16px;
  line-height: 1;
  transition: transform 0.16s ease;
}

.dm-caret.is-open {
  transform: rotate(180deg);
}

.dm-notice {
  margin: 0;
  padding: 8px 16px;
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 12.5px;
  line-height: 1.6;
}

.dm-notice--error {
  background: #fef2f2;
  color: #b42318;
}

.dm-panel {
  max-height: 310px;
  padding: 8px 10px 12px;
  overflow-y: auto;
  border-top: 1px solid var(--border);
  background: #fbfcfd;
  overscroll-behavior: contain;
}

.dm-panel__empty {
  margin: 0;
  padding: 18px 8px;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.dm-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dm-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 12.5px;
  line-height: 1.5;
  text-align: left;
  transition: background-color 0.12s ease;
}

.dm-row:hover:not(:disabled) {
  background: var(--accent-soft);
  color: var(--text);
}

.dm-row:disabled {
  cursor: default;
  opacity: 0.62;
}

.dm-row__time {
  flex: none;
  width: 44px;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.dm-row__mode {
  flex: none;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--bg-inset);
  color: var(--text-soft);
  font-size: 10.5px;
  font-weight: 650;
}

.dm-row__dot {
  flex: none;
  width: 9px;
  height: 9px;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 50%;
}

.dm-row__text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dm-more {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 8px;
  border-radius: var(--radius-sm);
  background: var(--bg-inset);
  color: var(--text-soft);
  font-size: 12.5px;
  font-weight: 650;
}

.dm-more:hover {
  background: var(--accent-soft);
  color: var(--accent-strong);
}

@media (max-width: 640px) {
  .danmaku-toolbar {
    gap: 9px 12px;
    padding: 10px 12px;
  }

  .dm-list-toggle {
    margin-left: 0;
  }

  .dm-opacity input[type='range'] {
    width: 84px;
  }
}
</style>
