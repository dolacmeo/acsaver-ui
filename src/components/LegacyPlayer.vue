<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { LegacyDanmakuItem } from '../legacy/data';
import type { PlayerEngine, PlayerHandle, PlayerPartProps, PlayerSettings, PlayerState } from '../legacy/player/types';
import { defaultPlayerState } from '../legacy/player/types';
import {
  ENGINE_LABELS,
  PLAYER_ENGINES,
  isPlayerEngine,
  readEnginePreference,
  resolvePlayerEngine,
  writeEnginePreference,
} from '../legacy/player/enginePreference';
import { loadPlayerSettings, sanitizePlayerSettings, savePlayerSettings } from '../legacy/player/playerSettings';
import AcPlayerEngine from './players/AcPlayerEngine.vue';
import DPlayerEngine from './players/DPlayerEngine.vue';
import NativeEngine from './players/NativeEngine.vue';

const props = withDefaults(
  defineProps<{
    videoUrl?: string | null;
    posterUrl?: string | null;
    danmaku?: LegacyDanmakuItem[] | null;
    sourceUrl?: string;
    errorText?: string;
    scenes?: PlayerPartProps['scenes'];
    videoWidth?: number | null;
    videoHeight?: number | null;
    qualityLabel?: string | null;
    nextLabel?: string | null;
    isLive?: boolean;
  }>(),
  {
    videoUrl: null,
    posterUrl: null,
    danmaku: null,
    sourceUrl: 'https://www.acfun.cn',
    errorText: '',
    scenes: null,
    videoWidth: null,
    videoHeight: null,
    qualityLabel: null,
    nextLabel: null,
    isLive: false,
  },
);

const emit = defineEmits<{ (e: 'next'): void }>();

const isFile = typeof window !== 'undefined' && window.location.protocol === 'file:';

function readQueryEngine(): PlayerEngine | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = new URLSearchParams(window.location.search).get('player');
    return isPlayerEngine(raw) ? raw : null;
  } catch {
    return null;
  }
}

function dplayerAvailable(): boolean {
  return typeof (globalThis as any).DPlayer === 'function';
}

const queryEngine = readQueryEngine();
const preferredEngine = ref<PlayerEngine>(queryEngine ?? readEnginePreference());
const forceNative = ref(false);
const fallbackHint = ref('');
const playerSettings = ref<PlayerSettings>(loadPlayerSettings());
const engineRef = ref<PlayerHandle | null>(null);
let pendingSwitchState: PlayerState | null = null;
let lastSwitchState: PlayerState | null = null;

const engine = computed<PlayerEngine | null>(() => {
  const hasVideo = Boolean(props.videoUrl);
  if (!hasVideo) return null;
  if (forceNative.value) return 'native';
  return resolvePlayerEngine({
    preferred: preferredEngine.value,
    isFile,
    hasVideo,
    dplayerAvailable: dplayerAvailable(),
  });
});

const barDisabled = computed(() => isFile || !props.videoUrl);

const qualityText = computed(() => {
  if (props.isLive) return '直播';
  const q = String(props.qualityLabel ?? '').trim();
  if (q) return q;
  if (props.videoWidth && props.videoHeight) return `${props.videoWidth}×${props.videoHeight}`;
  return '本地';
});

const hintText = computed(() => {
  if (isFile) return 'file:// 模式仅支持原生播放（跨域限制无法加载弹幕）';
  if (fallbackHint.value) return fallbackHint.value;
  if (preferredEngine.value === 'dplayer' && !forceNative.value && !dplayerAvailable()) {
    return 'DPlayer 脚本不可用，已回退浏览器原生';
  }
  return '';
});

const engineProps = computed<PlayerPartProps>(() => ({
  videoUrl: props.videoUrl,
  posterUrl: props.posterUrl,
  danmaku: props.danmaku,
  scenes: props.scenes,
  videoWidth: props.videoWidth,
  videoHeight: props.videoHeight,
  sourceUrl: props.sourceUrl,
  errorText: props.errorText,
  qualityLabel: props.qualityLabel,
  nextLabel: props.nextLabel,
  isLive: props.isLive,
  autoplay: playerSettings.value.autoPlay,
  autoNext: playerSettings.value.autoNext,
}));

function captureState(): PlayerState {
  const handle = engineRef.value;
  try {
    if (handle && typeof handle.getState === 'function') return handle.getState();
  } catch {
    /* ignore */
  }
  return defaultPlayerState();
}

async function applyToEngine(state: PlayerState): Promise<void> {
  await nextTick();
  await nextTick();
  try {
    engineRef.value?.applyState?.(state);
  } catch {
    /* ignore */
  }
}

async function switchEngine(target: PlayerEngine): Promise<void> {
  if (isFile || !props.videoUrl) return;
  if (engine.value === target && !forceNative.value) return;
  const state = captureState();
  pendingSwitchState = state;
  lastSwitchState = state;
  forceNative.value = false;
  fallbackHint.value = '';
  preferredEngine.value = target;
  writeEnginePreference(target);
  await applyToEngine(state);
  pendingSwitchState = null;
}

async function onEngineFailed(): Promise<void> {
  if (forceNative.value) return;
  const state = pendingSwitchState ?? lastSwitchState ?? captureState();
  forceNative.value = true;
  fallbackHint.value = 'DPlayer 初始化失败，已回退浏览器原生';
  await applyToEngine(state);
  pendingSwitchState = null;
}

function onUpdatePlayerSettings(value: PlayerSettings): void {
  playerSettings.value = sanitizePlayerSettings(value);
  savePlayerSettings(playerSettings.value);
}

function onEnded(): void {
  if (props.nextLabel && playerSettings.value.autoNext) emit('next');
}

function onNext(): void {
  emit('next');
}

function seek(seconds: number): void {
  const target = Math.max(0, Number(seconds) || 0);
  engineRef.value?.seek(target);
}

function getEngine(): PlayerEngine | null {
  return engine.value;
}

function getVideo(): HTMLVideoElement | null {
  return engineRef.value?.getVideo?.() ?? null;
}

watch(
  () => props.videoUrl,
  (url) => {
    if (!url) fallbackHint.value = '';
  },
);

defineExpose({ seek, getEngine, getVideo });
</script>

<template>
  <div class="player-box" id="player-box" :class="{ 'single-part': !nextLabel }">
    <div id="player">
      <div id="ACPlayer">
        <AcPlayerEngine
          v-if="engine === 'acplayer'"
          ref="engineRef"
          v-bind="engineProps"
          :player-settings="playerSettings"
          @ended="onEnded"
          @next="onNext"
          @update:player-settings="onUpdatePlayerSettings"
        />
        <DPlayerEngine
          v-else-if="engine === 'dplayer'"
          ref="engineRef"
          v-bind="engineProps"
          @ended="onEnded"
          @failed="onEngineFailed"
        />
        <NativeEngine
          v-else-if="engine === 'native'"
          ref="engineRef"
          v-bind="engineProps"
          @ended="onEnded"
        />
        <div v-if="!videoUrl" class="legacy-player-missing">
          该分段暂无可播放的视频文件<span v-if="errorText">：{{ errorText }}</span>
        </div>
      </div>
    </div>
    <div class="player-engine-bar" role="group" aria-label="播放器引擎">
      <span class="pe-label">播放器：</span>
      <button
        v-for="e in PLAYER_ENGINES"
        :key="e"
        type="button"
        class="pe-btn"
        :class="{ active: engine === e }"
        :aria-pressed="engine === e"
        :disabled="barDisabled"
        @click="switchEngine(e)"
      >
        {{ ENGINE_LABELS[e] }}
      </button>
      <span class="pe-quality">清晰度：{{ qualityText }}</span>
      <span class="pe-hint">{{ hintText }}</span>
    </div>
  </div>
</template>