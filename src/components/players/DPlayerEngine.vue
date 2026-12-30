<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DPlayerDanmaku } from '../../legacy/data';
import { toDplayerDanmaku } from '../../legacy/data';
import type { PlayerPartProps, PlayerState } from '../../legacy/player/types';
import { buildScenesThumbnails } from '../../legacy/thumbs';

const props = defineProps<PlayerPartProps>();
const emit = defineEmits<{ (e: 'ended'): void; (e: 'failed'): void }>();

const playerEl = ref<HTMLElement | null>(null);
let dp: any = null;
let activeDan: DPlayerDanmaku[] = [];
let currentVideoUrl: string | null = null;
let destroyed = false;
let playerSeq = 0;
let thumbSeq = 0;
let pendingState: PlayerState | null = null;

function danmakuBackend() {
  return {
    read(options: { success: (data: DPlayerDanmaku[]) => void }): void {
      options.success(activeDan.map((item) => ({ ...item })));
    },
    send(options: { error: (msg?: string) => void }): void {
      options.error('本地资料库为只读模式，不能发送弹幕');
    },
  };
}

function destroyPlayer(): void {
  if (dp) {
    try {
      dp.destroy();
    } catch {
      /* ignore */
    }
    dp = null;
  }
  playerSeq++;
  currentVideoUrl = null;
  pendingState = null;
}

function safePlay(): void {
  try {
    const result = dp?.play?.();
    if (result && typeof result.catch === 'function') result.catch(() => undefined);
  } catch {
    /* ignore */
  }
}

function syncDanmaku(): void {
  activeDan = toDplayerDanmaku(props.danmaku ?? []);
  if (!dp || !dp.danmaku) return;
  try {
    dp.danmaku.dan = activeDan.map((item) => ({ ...item }));
    dp.danmaku.danIndex = 0;
    dp.danmaku.clear();
    dp.danmaku.seek();
  } catch {
    /* ignore */
  }
}

async function updateThumbnails(): Promise<void> {
  const my = ++thumbSeq;
  const thumbs = await buildScenesThumbnails(props.scenes, props.videoWidth, props.videoHeight);
  if (my !== thumbSeq || destroyed) return;
  const container = dp?.container ?? playerEl.value;
  const preview = container?.querySelector('.dplayer-bar-preview') as HTMLElement | null;
  if (preview) preview.style.backgroundImage = thumbs ? `url("${thumbs}")` : '';
}

function applyStateNow(state: PlayerState): void {
  const v = dp?.video as HTMLVideoElement | undefined;
  if (!v) {
    pendingState = state;
    return;
  }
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
    if (!state.paused) safePlay();
  };
  pendingState = null;
  if (v.readyState >= 1) apply();
  else v.addEventListener('loadedmetadata', apply, { once: true });
}

function getState(): PlayerState {
  const v = dp?.video as HTMLVideoElement | undefined;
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

function getVideo(): HTMLVideoElement | null {
  return (dp?.video as HTMLVideoElement | undefined) ?? null;
}

async function createPlayer(): Promise<void> {
  const url = props.videoUrl;
  if (!url || destroyed || dp) return;
  const api = (globalThis as any).DPlayer;
  const container = playerEl.value;
  if (typeof api !== 'function' || !container) {
    emit('failed');
    return;
  }
  const my = ++playerSeq;
  const thumbs = await buildScenesThumbnails(props.scenes, props.videoWidth, props.videoHeight);
  if (destroyed || my !== playerSeq || dp || props.videoUrl !== url) return;
  activeDan = toDplayerDanmaku(props.danmaku ?? []);
  try {
    dp = new api({
      container,
      autoplay: false,
      theme: '#618cd2',
      loop: false,
      lang: 'zh-cn',
      screenshot: true,
      hotkey: true,
      preload: 'auto',
      volume: 0.7,
      mutex: true,
      contextmenu: [
        {
          text: '去AcFun看原片',
          link: props.sourceUrl || 'https://www.acfun.cn',
        },
      ],
      video: {
        url,
        pic: props.posterUrl || undefined,
        thumbnails: thumbs || undefined,
        type: 'auto',
      },
      danmaku: {
        id: '0',
        api: 'local',
        user: 'DIYgod',
        addition: [],
      },
      apiBackend: danmakuBackend(),
    });
    currentVideoUrl = url;
    dp.on('ended', () => emit('ended'));
    if (pendingState) applyStateNow(pendingState);
  } catch {
    dp = null;
    currentVideoUrl = null;
    emit('failed');
  }
}

function syncVideo(): void {
  const url = props.videoUrl;
  if (!url) {
    destroyPlayer();
    return;
  }
  if (!dp) {
    currentVideoUrl = null;
    void nextTick(() => createPlayer());
    return;
  }
  if (currentVideoUrl !== url) {
    try {
      dp.switchVideo({ url, pic: props.posterUrl || undefined, type: 'auto' });
      currentVideoUrl = url;
      syncDanmaku();
      void updateThumbnails();
      if (props.autoplay) {
        safePlay();
      } else {
        try {
          dp.pause?.();
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* ignore */
    }
  } else {
    syncDanmaku();
    void updateThumbnails();
  }
}

function seek(seconds: number): void {
  const target = Math.max(0, Number(seconds) || 0);
  try {
    if (dp && typeof dp.seek === 'function') dp.seek(target);
    else if (dp?.video) dp.video.currentTime = target;
  } catch {
    /* ignore */
  }
}

function applyState(state: PlayerState): void {
  if (!dp) {
    pendingState = state;
    return;
  }
  applyStateNow(state);
}

onMounted(() => {
  syncVideo();
});

watch(
  () => [props.videoUrl, props.danmaku, props.scenes] as const,
  () => {
    syncVideo();
  },
);

onBeforeUnmount(() => {
  destroyed = true;
  destroyPlayer();
});

defineExpose({ seek, getState, applyState, getVideo });
</script>

<template>
  <div class="container-player dplayer-engine">
    <div class="container-video">
      <div id="localPlayer" ref="playerEl"></div>
      <div class="container-plugins-inner">
        <div class="container-controls">
          <div class="control-bar-bottom">
            <p><span>✔️</span>DPlayer 引擎 · 本地只读弹幕（高级弹幕仅在复刻引擎渲染）</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>