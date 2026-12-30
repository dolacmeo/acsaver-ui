<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DPlayerDanmaku, LegacyDanmakuItem } from '../legacy/data';
import { toDplayerDanmaku } from '../legacy/data';
import { buildScenesThumbnails, type ScenesLike } from '../legacy/thumbs';

const props = withDefaults(
  defineProps<{
    videoUrl?: string | null;
    posterUrl?: string | null;
    danmaku?: LegacyDanmakuItem[] | null;
    sourceUrl?: string;
    errorText?: string;
    scenes?: ScenesLike | null;
    videoWidth?: number | null;
    videoHeight?: number | null;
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
  },
);

const isLocal = typeof window !== 'undefined' && window.location.protocol === 'file:';
const localVideo = ref<HTMLVideoElement | null>(null);
const videoStatus = ref<HTMLElement | null>(null);

let dp: any = null;
let activeDan: DPlayerDanmaku[] = [];
let currentVideoUrl: string | null = null;
let destroyed = false;
let playerSeq = 0;
let thumbSeq = 0;

function setPlayStatus(status: 'play' | 'pause'): void {
  videoStatus.value?.setAttribute('data-bind-attr', status);
}

function danmakuBackend() {
  return {
    read(options: { url: string; success: (data: DPlayerDanmaku[]) => void; error: (msg?: string) => void }): void {
      options.success(activeDan.map((item) => ({ ...item })));
    },
    send(options: { url: string; data: unknown; success: () => void; error: (msg?: string) => void }): void {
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
  setPlayStatus('pause');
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
  const container = dp?.container ?? document.getElementById('localPlayer');
  const preview = container?.querySelector('.dplayer-bar-preview') as HTMLElement | null;
  if (preview) preview.style.backgroundImage = thumbs ? `url("${thumbs}")` : '';
}

async function createPlayer(): Promise<void> {
  const url = props.videoUrl;
  if (!url || isLocal || destroyed || dp) return;
  const api = (globalThis as any).DPlayer;
  const container = document.getElementById('localPlayer');
  if (typeof api !== 'function' || !container) return;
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
    dp.on('play', () => setPlayStatus('play'));
    dp.on('pause', () => setPlayStatus('pause'));
    setPlayStatus('pause');
  } catch {
    dp = null;
    currentVideoUrl = null;
  }
}

function syncVideo(): void {
  const url = props.videoUrl;
  if (isLocal) return;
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
  if (isLocal) {
    if (localVideo.value) localVideo.value.currentTime = target;
    return;
  }
  try {
    if (dp && typeof dp.seek === 'function') dp.seek(target);
  } catch {
    /* ignore */
  }
}

function onLocalPlay(): void {
  setPlayStatus('play');
}
function onLocalPause(): void {
  setPlayStatus('pause');
}

onMounted(() => {
  if (isLocal) return;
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

defineExpose({ seek });
</script>

<template>
  <div class="player-box" id="player-box">
    <div id="player">
      <div id="ACPlayer">
        <div class="container-player" style="">
          <div class="container-video">
            <template v-if="isLocal">
              <video
                id="localPlayer"
                ref="localVideo"
                preload="auto"
                :poster="posterUrl || 'cover._'"
                controls
                @play="onLocalPlay"
                @pause="onLocalPause"
              >
                <source :src="videoUrl || ''" type="video/mp4" />
              </video>
            </template>
            <template v-else>
              <div id="localPlayer"></div>
            </template>
            <div v-if="!videoUrl" class="legacy-player-missing">
              该分段暂无可播放的视频文件<span v-if="errorText">：{{ errorText }}</span>
            </div>
            <div class="container-plugins-inner">
              <div class="container-controls">
                <div class="control-bar-bottom">
                  <template v-if="isLocal">
                    <p>
                      <span>⚠️</span>因为受到<a
                        href="https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS"
                        target="_blank"
                        rel="noopener"
                        >浏览器跨域访问限制</a
                      >，无法加载弹幕。如需观看弹幕，请使用http服务。(例如：<a
                        href="https://github.com/civetweb/civetweb"
                        target="_blank"
                        rel="noopener"
                        >推荐使用 CivetWeb</a
                      >)
                    </p>
                  </template>
                  <template v-else>
                    <p>
                      <span>✔️</span>已使用<a href="https://dplayer.diygod.dev/zh/" target="_blank" rel="noopener">DPlayer</a>播放器，可以加载本地弹幕
                    </p>
                  </template>
                </div>
                <div
                  ref="videoStatus"
                  class="video-status"
                  data-bind-key="playStatus"
                  data-bind-attr="pause"
                ></div>
              </div>
            </div>
          </div>
          <div class="container-plugins-outer"></div>
        </div>
      </div>
    </div>
  </div>
</template>
