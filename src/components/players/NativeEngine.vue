<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import type { PlayerPartProps, PlayerState } from '../../legacy/player/types';

const props = defineProps<PlayerPartProps>();
const emit = defineEmits<{ (e: 'ended'): void }>();

const video = ref<HTMLVideoElement | null>(null);
const isFile = typeof window !== 'undefined' && window.location.protocol === 'file:';

function getVideo(): HTMLVideoElement | null {
  return video.value;
}

function seek(seconds: number): void {
  const v = video.value;
  if (!v) return;
  const target = Math.max(0, Number(seconds) || 0);
  try {
    v.currentTime = target;
  } catch {
    /* ignore */
  }
}

function getState(): PlayerState {
  const v = video.value;
  if (!v) return { currentTime: 0, paused: true, volume: 1, muted: false, playbackRate: 1, loop: false };
  return {
    currentTime: v.currentTime || 0,
    paused: v.paused,
    volume: v.volume,
    muted: v.muted,
    playbackRate: v.playbackRate || 1,
    loop: v.loop,
  };
}

function applyState(state: PlayerState): void {
  const v = video.value;
  if (!v) return;
  const apply = (): void => {
    try {
      const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Number.POSITIVE_INFINITY;
      v.currentTime = Math.max(0, Math.min(Number(state.currentTime) || 0, duration));
    } catch {
      /* ignore */
    }
    v.volume = Math.min(1, Math.max(0, Number(state.volume)));
    v.muted = Boolean(state.muted);
    v.playbackRate = state.playbackRate || 1;
    v.loop = Boolean(state.loop);
    if (!state.paused) void v.play().catch(() => undefined);
  };
  if (v.readyState >= 1) apply();
  else v.addEventListener('loadedmetadata', apply, { once: true });
}

watch(
  () => props.videoUrl,
  async (url) => {
    const v = video.value;
    if (!v) return;
    await nextTick();
    if (!url) {
      v.removeAttribute('src');
      v.load();
      return;
    }
    v.load();
    if (props.autoplay) {
      const play = (): void => {
        void v.play().catch(() => undefined);
      };
      if (v.readyState >= 1) play();
      else v.addEventListener('loadedmetadata', play, { once: true });
    }
  },
);

defineExpose({ seek, getState, applyState, getVideo });
</script>

<template>
  <div class="container-player native-engine">
    <div class="container-video">
      <video
        ref="video"
        controls
        playsinline
        preload="auto"
        :poster="posterUrl || undefined"
        :src="videoUrl || undefined"
        @ended="emit('ended')"
      ></video>
      <div v-if="isFile" class="native-cors-tip">
        <span>⚠️</span>因为受到<a
          href="https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS"
          target="_blank"
          rel="noopener"
          >浏览器跨域访问限制</a
        >，无法加载弹幕。如需观看弹幕，请使用 http 服务。(例如：<a
          href="https://github.com/civetweb/civetweb"
          target="_blank"
          rel="noopener"
          >推荐使用 CivetWeb</a
        >)
      </div>
    </div>
  </div>
</template>