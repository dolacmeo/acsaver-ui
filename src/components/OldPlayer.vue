<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DanmakuItem } from '../api/types';

const props = defineProps<{
  videoUrl: string | null;
  poster?: string | null;
  danmaku?: DanmakuItem[];
  sourceUrl?: string;
}>();
const emit = defineEmits<{ (e: 'status', value: 'play' | 'pause'): void }>();

const container = ref<HTMLElement | null>(null);
const layer = ref<HTMLElement | null>(null);
const status = ref<'play' | 'pause'>('pause');
let dp: any = null;
let videoEl: HTMLVideoElement | null = null;
let lastTime = 0;
let shown = new Set<number>();

function clearDanmaku() {
  shown = new Set<number>();
  lastTime = 0;
  if (layer.value) layer.value.innerHTML = '';
}
function spawn(item: DanmakuItem, index: number) {
  const box = layer.value;
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'old-dm-item';
  el.textContent = item.text;
  const color = Number.isFinite(item.color) ? Math.max(0, Math.min(0xffffff, Math.floor(item.color))) : 0xffffff;
  el.style.color = `#${color.toString(16).padStart(6, '0')}`;
  el.style.fontSize = `${Math.max(16, Math.min(32, item.size || 25))}px`;
  const lane = (index * 37) % 7;
  const top = 8 + lane * 34;
  if (item.mode === 4) {
    el.style.left = '50%';
    el.style.top = 'auto';
    el.style.bottom = '70px';
    el.style.transform = 'translateX(-50%)';
    el.style.animation = 'old-dm-fade 4s linear forwards';
  } else if (item.mode === 5 || item.mode === 7) {
    el.style.left = '50%';
    el.style.top = `${top}px`;
    el.style.transform = 'translateX(-50%)';
    el.style.animation = 'old-dm-fade 4s linear forwards';
  } else {
    el.style.top = `${top}px`;
    el.style.left = '0';
    el.style.animation = item.mode === 6
      ? 'old-dm-reverse 9s linear forwards'
      : 'old-dm-scroll 9s linear forwards';
  }
  el.addEventListener('animationend', () => el.remove());
  box.appendChild(el);
}
function onTimeUpdate() {
  if (!videoEl) return;
  const t = videoEl.currentTime;
  if (t + 1 < lastTime) clearDanmaku();
  lastTime = t;
  const items = props.danmaku ?? [];
  for (let i = 0; i < items.length; i += 1) {
    if (shown.has(i)) continue;
    const at = items[i]!.time_ms / 1000;
    if (at <= t && at > t - 1.5) {
      shown.add(i);
      spawn(items[i]!, i);
    }
  }
}
function attachVideo(video: HTMLVideoElement | null) {
  if (videoEl && onTimeUpdate) videoEl.removeEventListener('timeupdate', onTimeUpdate);
  videoEl = video;
  if (videoEl) videoEl.addEventListener('timeupdate', onTimeUpdate);
}
function destroy() {
  attachVideo(null);
  if (dp && typeof dp.destroy === 'function') {
    try { dp.destroy(); } catch { /* ignore */ }
  }
  dp = null;
  if (container.value) container.value.innerHTML = '';
  clearDanmaku();
}
async function init() {
  destroy();
  if (!props.videoUrl) return;
  await nextTick();
  const el = container.value;
  if (!el) return;
  const DPlayerCtor = (window as unknown as { DPlayer?: any }).DPlayer;
  if (!DPlayerCtor) {
    const video = document.createElement('video');
    video.id = 'localPlayer';
    video.controls = true;
    video.preload = 'auto';
    video.src = props.videoUrl;
    if (props.poster) video.poster = props.poster;
    video.style.width = '100%';
    video.style.height = '100%';
    video.addEventListener('play', () => { status.value = 'play'; emit('status', 'play'); });
    video.addEventListener('pause', () => { status.value = 'pause'; emit('status', 'pause'); });
    el.appendChild(video);
    attachVideo(video);
    return;
  }
  try {
    dp = new DPlayerCtor({
      container: el,
      autoplay: false,
      theme: '#618cd2',
      loop: false,
      lang: 'zh-cn',
      screenshot: true,
      hotkey: true,
      preload: 'auto',
      volume: 0.7,
      mutex: true,
      contextmenu: [{ text: '去AcFun看原片', link: props.sourceUrl || 'https://www.acfun.cn' }],
      video: { url: props.videoUrl, pic: props.poster || undefined, type: 'auto' },
    });
    dp.on('play', () => { status.value = 'play'; emit('status', 'play'); });
    dp.on('pause', () => { status.value = 'pause'; emit('status', 'pause'); });
    attachVideo(dp.video ?? el.querySelector('video'));
  } catch {
    const video = document.createElement('video');
    video.controls = true;
    video.preload = 'auto';
    video.src = props.videoUrl;
    if (props.poster) video.poster = props.poster;
    video.style.width = '100%';
    video.style.height = '100%';
    el.innerHTML = '';
    el.appendChild(video);
    attachVideo(video);
  }
}
function seek(seconds: number) {
  if (dp && typeof dp.seek === 'function') {
    dp.seek(Math.max(0, seconds));
    if (typeof dp.play === 'function') dp.play();
    return;
  }
  const video = videoEl ?? (container.value?.querySelector('video') as HTMLVideoElement | null);
  if (video) {
    video.currentTime = Math.max(0, seconds);
    void video.play().catch(() => undefined);
  }
}

watch(() => props.videoUrl, () => { void init(); });
watch(() => props.danmaku, () => { clearDanmaku(); });
onMounted(() => { void init(); });
onBeforeUnmount(destroy);
defineExpose({ seek });
</script>

<template>
  <div class="player-box" id="player-box">
    <div id="player">
      <div id="ACPlayer">
        <div class="container-player">
          <div class="container-video">
            <div ref="container" id="localPlayer"></div>
            <div ref="layer" class="old-danmaku-layer"></div>
            <div v-if="!videoUrl" class="player-empty">视频文件缺失</div>
            <div class="container-plugins-inner">
              <div class="container-controls">
                <div class="control-bar-bottom">
                  <p><span>✔️</span>已使用<a href="https://dplayer.diygod.dev/zh/" target="_blank" rel="noopener">DPlayer</a>播放器，可以加载本地弹幕</p>
                </div>
                <div class="video-status" data-bind-key="playStatus" :data-bind-attr="status"></div>
              </div>
            </div>
          </div>
          <div class="container-plugins-outer"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.container-video { position: relative; }
.old-danmaku-layer { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 20; }
.old-dm-item { position: absolute; white-space: nowrap; font-weight: 700; text-shadow: 1px 1px 2px #000, -1px -1px 2px #000; will-change: transform; }
@keyframes old-dm-scroll { from { transform: translateX(100vw); } to { transform: translateX(-100%); } }
@keyframes old-dm-reverse { from { transform: translateX(-100%); } to { transform: translateX(100vw); } }
@keyframes old-dm-fade { 0% { opacity: 0.9; } 75% { opacity: 0.9; } 100% { opacity: 0; } }
</style>
