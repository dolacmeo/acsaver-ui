<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DanmakuSettings, PlayerPartProps, PlayerSettings, PlayerState } from '../../legacy/player/types';
import { defaultPlayerState } from '../../legacy/player/types';
import {
  AREA_OPTIONS,
  DEFAULT_DANMAKU_SETTINGS,
  FONT_SCALE_OPTIONS,
  OPACITY_OPTIONS,
  SPEED_SCALE_OPTIONS,
  loadDanmakuSettings,
  sanitizeDanmakuSettings,
  saveDanmakuSettings,
} from '../../legacy/player/playerSettings';
import { NormalDanmakuLayer, formatTime } from '../../legacy/player/danmakuNormal';
import { AdvancedDanmakuLayer } from '../../legacy/player/danmakuAdvanced';
import { buildScenesThumbnails } from '../../legacy/thumbs';

const props = defineProps<PlayerPartProps & { playerSettings: PlayerSettings }>();
const emit = defineEmits<{
  (e: 'ended'): void;
  (e: 'next'): void;
  (e: 'update:playerSettings', value: PlayerSettings): void;
}>();

const containerEl = ref<HTMLDivElement | null>(null);
const videoBoxEl = ref<HTMLDivElement | null>(null);
const videoEl = ref<HTMLVideoElement | null>(null);
const normalStage = ref<HTMLDivElement | null>(null);
const advancedStage = ref<HTMLDivElement | null>(null);
const wrapProgressEl = ref<HTMLElement | null>(null);
const volumeSliderEl = ref<HTMLElement | null>(null);

const playing = ref(false);
const ended = ref(false);
const currentTime = ref(0);
const duration = ref(0);
const bufferedEnd = ref(0);
const volume = ref(1);
const muted = ref(false);
const playbackRate = ref(1);
const loop = ref(false);
const fullscreenAttr = ref<'web' | 'screen' | null>(null);
const filmMode = ref(false);
const topBarActive = ref(false);
const openPanel = ref<PanelName | null>(null);
const danmakuTab = ref<'danmaku' | 'filter'>('danmaku');
const danmakuSettings = ref<DanmakuSettings>(loadDanmakuSettings());
const pipSupported = ref(false);
const pipActive = ref(false);
const toastText = ref('');
const scenesStrip = ref('');
const scenesTileHeight = ref(90);
const hoverRatio = ref<number | null>(null);
const dragRatio = ref<number | null>(null);
const draggingProgress = ref(false);

type PanelName = 'speed' | 'volume' | 'setting' | 'danmaku-setting';

const rateOptions = [2, 1.5, 1.25, 1, 0.75, 0.5];
const areaOptions = AREA_OPTIONS;
const fontScaleOptions = FONT_SCALE_OPTIONS;
const speedScaleOptions = SPEED_SCALE_OPTIONS;
const opacityOptions = OPACITY_OPTIONS;

let normalLayer: NormalDanmakuLayer | null = null;
let advancedLayer: AdvancedDanmakuLayer | null = null;
let rafId = 0;
let idleTimer: number | undefined;
let toastTimer: number | undefined;
let resizeObserver: ResizeObserver | null = null;
let backdropEl: HTMLDivElement | null = null;
let destroyed = false;
let draggingVolume = false;
let scenesSeq = 0;
let pendingState: PlayerState | null = null;

function nowMs(): number {
  const t = Number(videoEl.value?.currentTime);
  return Number.isFinite(t) ? t * 1000 : 0;
}

const danmakuCount = computed(() => (props.danmaku ?? []).length);

const qualityText = computed(() => {
  if (props.isLive) return '直播';
  const q = String(props.qualityLabel ?? '').trim();
  if (q) return q;
  if (props.videoWidth && props.videoHeight) return `${props.videoWidth}×${props.videoHeight}`;
  return '本地';
});

const qualityTitle = computed(() =>
  props.isLive ? '直播' : '当前视频清晰度（本地仅保存一种清晰度，不支持切换）',
);

const currentTimeText = computed(() => formatTime(currentTime.value));
const durationText = computed(() => formatTime(duration.value));

function formatRate(rate: number): string {
  const text = Number.isInteger(rate) ? rate.toFixed(1) : String(rate);
  return `${text}x`;
}

const rateLabel = computed(() =>
  Math.abs(playbackRate.value - 1) < 0.001 ? '倍速' : formatRate(playbackRate.value),
);

const volumePercent = computed(() => Math.round((muted.value ? 0 : volume.value) * 100));
const volumeAttr = computed(() => {
  if (muted.value || volume.value <= 0) return 'muted';
  return volume.value >= 0.5 ? 'large' : 'small';
});

const playStatusAttr = computed(() => (playing.value ? 'play' : ended.value ? 'stopped' : 'pause'));

const progressPercent = computed(() => {
  const ratio = dragRatio.value ?? (duration.value > 0 ? currentTime.value / duration.value : 0);
  return Math.min(100, Math.max(0, ratio * 100));
});

const loadedPercent = computed(() => {
  if (!(duration.value > 0)) return 0;
  return Math.min(100, Math.max(0, (bufferedEnd.value / duration.value) * 100));
});

const progressActive = computed(() => draggingProgress.value || hoverRatio.value !== null);
const hoverPercent = computed(() => (hoverRatio.value ?? 0) * 100);
const hoverTimeText = computed(() => formatTime((hoverRatio.value ?? 0) * duration.value));

const spriteStyle = computed(() => {
  if (!scenesStrip.value) return {};
  const idx = Math.min(99, Math.max(0, Math.floor((hoverRatio.value ?? 0) * 100)));
  return {
    width: '160px',
    height: `${scenesTileHeight.value}px`,
    backgroundImage: `url("${scenesStrip.value}")`,
    backgroundSize: `${160 * 100}px ${scenesTileHeight.value}px`,
    backgroundPosition: `-${idx * 160}px 0`,
    backgroundRepeat: 'no-repeat',
  };
});

function showToast(text: string): void {
  toastText.value = text;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastText.value = '';
  }, 2000);
}

function showReadonlyToast(): void {
  showToast('本地资料库为只读，不能发送弹幕');
}

function touchControls(): void {
  topBarActive.value = true;
  if (idleTimer) window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    topBarActive.value = false;
  }, 2500);
}

function closePanels(): void {
  openPanel.value = null;
}

function togglePanel(name: PanelName): void {
  openPanel.value = openPanel.value === name ? null : name;
  touchControls();
}

function updatePlayerSettings(patch: Partial<PlayerSettings>): void {
  emit('update:playerSettings', { ...props.playerSettings, ...patch });
}

function toggleAutoNext(): void {
  updatePlayerSettings({ autoNext: !props.playerSettings.autoNext });
}

function toggleAutoPlay(): void {
  updatePlayerSettings({ autoPlay: !props.playerSettings.autoPlay });
}

function updateDanmaku(patch: Partial<DanmakuSettings>): void {
  const prev = danmakuSettings.value;
  const next = sanitizeDanmakuSettings({ ...prev, ...patch });
  const structural =
    prev.enabled !== next.enabled ||
    prev.fontScale !== next.fontScale ||
    prev.speedScale !== next.speedScale ||
    prev.area !== next.area;
  danmakuSettings.value = next;
  saveDanmakuSettings(next);
  if (normalStage.value) normalStage.value.style.opacity = String(next.opacity);
  if (advancedStage.value) advancedStage.value.style.opacity = String(next.opacity);
  const now = nowMs();
  if (structural) {
    normalLayer?.setSettings(now);
    advancedLayer?.setSettings(next, now, true);
  } else {
    advancedLayer?.setSettings(next, now, false);
  }
}

function resetDanmakuSettings(): void {
  updateDanmaku({ ...DEFAULT_DANMAKU_SETTINGS });
}

function toggleDanmakuEnabled(): void {
  updateDanmaku({ enabled: !danmakuSettings.value.enabled });
}

function togglePlay(): void {
  const v = videoEl.value;
  if (!v) return;
  if (v.paused || v.ended) {
    if (v.ended || ended.value) {
      try {
        v.currentTime = 0;
      } catch {
        /* ignore */
      }
      ended.value = false;
    }
    void v.play().catch(() => showToast('浏览器阻止自动播放，请点击播放'));
  } else {
    v.pause();
  }
}

function replay(): void {
  const v = videoEl.value;
  if (!v) return;
  try {
    v.currentTime = 0;
  } catch {
    /* ignore */
  }
  ended.value = false;
  void v.play().catch(() => showToast('浏览器阻止自动播放，请点击播放'));
}

function seekTo(seconds: number): void {
  const v = videoEl.value;
  if (!v) return;
  const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
  const target = Math.max(0, dur > 0 ? Math.min(seconds, dur) : seconds);
  try {
    v.currentTime = target;
  } catch {
    /* ignore */
  }
  currentTime.value = target;
  if (dur > 0 && target < dur) ended.value = false;
  if (normalLayer) normalLayer.resync(target * 1000);
  if (advancedLayer) advancedLayer.sync(target * 1000, true);
}

function onSeeked(): void {
  const t = nowMs();
  normalLayer?.resync(t);
  advancedLayer?.sync(t, true);
}

function onVideoClick(): void {
  closePanels();
  togglePlay();
}

function onPlay(): void {
  playing.value = true;
  ended.value = false;
  advancedStage.value?.classList.remove('danmaku-g-paused');
  advancedStage.value?.classList.add('danmaku-g-running');
}

function onPause(): void {
  playing.value = false;
  advancedStage.value?.classList.remove('danmaku-g-running');
  advancedStage.value?.classList.add('danmaku-g-paused');
}

function onEnded(): void {
  playing.value = false;
  ended.value = true;
  advancedStage.value?.classList.remove('danmaku-g-running');
  advancedStage.value?.classList.add('danmaku-g-paused');
  emit('ended');
}

function onRate(): void {
  const v = videoEl.value;
  if (!v) return;
  playbackRate.value = v.playbackRate || 1;
  advancedLayer?.sync(nowMs(), true);
}

function onVolume(): void {
  const v = videoEl.value;
  if (!v) return;
  volume.value = v.volume;
  muted.value = v.muted;
}

function updateBuffered(): void {
  const v = videoEl.value;
  if (!v) return;
  if (v.buffered && v.buffered.length > 0) bufferedEnd.value = v.buffered.end(v.buffered.length - 1);
  else bufferedEnd.value = 0;
}

function onMeta(): void {
  const v = videoEl.value;
  if (!v) return;
  duration.value = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
  updateBuffered();
  volume.value = v.volume;
  muted.value = v.muted;
  playbackRate.value = v.playbackRate || 1;
  loop.value = v.loop;
  normalLayer?.resize();
  advancedLayer?.resize(nowMs());
  if (pendingState) applyStateNow(pendingState);
}

function onDurationChange(): void {
  const v = videoEl.value;
  if (!v) return;
  duration.value = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
}

function setRate(rate: number): void {
  const v = videoEl.value;
  if (!v) return;
  v.playbackRate = rate;
  playbackRate.value = rate;
  closePanels();
}

function toggleLoop(): void {
  const v = videoEl.value;
  if (!v) return;
  v.loop = !v.loop;
  loop.value = v.loop;
}

function toggleMute(): void {
  const v = videoEl.value;
  if (!v) return;
  v.muted = !v.muted;
  muted.value = v.muted;
}

function adjustVolume(delta: number): void {
  const v = videoEl.value;
  if (!v) return;
  v.volume = Math.min(1, Math.max(0, v.volume + delta));
  if (v.volume > 0) v.muted = false;
}

function ratioFromProgressEvent(e: PointerEvent): number {
  const el = wrapProgressEl.value;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0) return 0;
  return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
}

function onProgressDown(e: PointerEvent): void {
  if (!(duration.value > 0)) return;
  const el = wrapProgressEl.value;
  if (!el) return;
  draggingProgress.value = true;
  dragRatio.value = ratioFromProgressEvent(e);
  hoverRatio.value = dragRatio.value;
  try {
    el.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  e.preventDefault();
  e.stopPropagation();
}

function onProgressMove(e: PointerEvent): void {
  const r = ratioFromProgressEvent(e);
  hoverRatio.value = r;
  if (draggingProgress.value) dragRatio.value = r;
}

function onProgressUp(e: PointerEvent): void {
  if (!draggingProgress.value) return;
  const ratio = dragRatio.value ?? ratioFromProgressEvent(e);
  draggingProgress.value = false;
  dragRatio.value = null;
  try {
    wrapProgressEl.value?.releasePointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  seekTo(ratio * duration.value);
}

function onProgressLeave(): void {
  if (!draggingProgress.value) hoverRatio.value = null;
}

function ratioFromVolumeEvent(e: PointerEvent): number {
  const el = volumeSliderEl.value;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  if (rect.height <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
}

function applyVolumeRatio(ratio: number): void {
  const v = videoEl.value;
  if (!v) return;
  v.volume = Math.min(1, Math.max(0, ratio));
  if (v.volume > 0) v.muted = false;
}

function onVolumeDown(e: PointerEvent): void {
  const el = volumeSliderEl.value;
  if (!el) return;
  draggingVolume = true;
  try {
    el.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  applyVolumeRatio(ratioFromVolumeEvent(e));
  e.preventDefault();
  e.stopPropagation();
}

function onVolumeMove(e: PointerEvent): void {
  if (!draggingVolume) return;
  applyVolumeRatio(ratioFromVolumeEvent(e));
}

function onVolumeUp(e: PointerEvent): void {
  if (!draggingVolume) return;
  draggingVolume = false;
  try {
    volumeSliderEl.value?.releasePointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
}

function onNextClick(): void {
  closePanels();
  emit('next');
}

function toggleWebFullscreen(): void {
  if (filmMode.value) exitFilmMode();
  if (fullscreenAttr.value === 'screen') {
    void document.exitFullscreen().catch(() => undefined);
  }
  fullscreenAttr.value = fullscreenAttr.value === 'web' ? null : 'web';
  touchControls();
}

async function toggleFullscreen(): Promise<void> {
  const el = containerEl.value;
  if (!el) return;
  const wasWeb = fullscreenAttr.value === 'web';
  if (wasWeb) fullscreenAttr.value = null;
  if (filmMode.value) exitFilmMode();
  try {
    if (document.fullscreenElement === el) await document.exitFullscreen();
    else {
      await el.requestFullscreen();
      fullscreenAttr.value = 'screen';
      touchControls();
    }
  } catch {
    if (wasWeb) fullscreenAttr.value = 'web';
    showToast('当前环境不支持桌面全屏');
  }
}

function onFullscreenChange(): void {
  const el = containerEl.value;
  if (el && document.fullscreenElement === el) fullscreenAttr.value = 'screen';
  else if (fullscreenAttr.value === 'screen') fullscreenAttr.value = null;
}

function enterFilmMode(): void {
  if (fullscreenAttr.value === 'web') fullscreenAttr.value = null;
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  filmMode.value = true;
  document.body.classList.add('film-mode-lock');
  if (!backdropEl) {
    backdropEl = document.createElement('div');
    backdropEl.className = 'film-mode-backdrop';
    document.body.appendChild(backdropEl);
  }
  backdropEl.style.backgroundImage = props.posterUrl ? `url("${props.posterUrl}")` : 'none';
  touchControls();
}

function exitFilmMode(): void {
  filmMode.value = false;
  document.body.classList.remove('film-mode-lock');
  if (backdropEl) {
    backdropEl.remove();
    backdropEl = null;
  }
}

function toggleFilmMode(): void {
  if (filmMode.value) exitFilmMode();
  else enterFilmMode();
}

async function togglePip(): Promise<void> {
  const v = videoEl.value;
  if (!v) return;
  const doc = document as any;
  if (!doc.pictureInPictureEnabled || typeof (v as any).requestPictureInPicture !== 'function') {
    showToast('当前浏览器不支持画中画');
    return;
  }
  try {
    if (doc.pictureInPictureElement === v) await doc.exitPictureInPicture();
    else await (v as any).requestPictureInPicture();
  } catch {
    showToast('画中画启动失败');
  }
}

function onPipEnter(): void {
  pipActive.value = true;
}

function onPipLeave(): void {
  pipActive.value = false;
}

function onKeyDown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.tagName === 'BUTTON' ||
      target.tagName === 'A' ||
      target.isContentEditable)
  ) {
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key;
  if (key === ' ' || key === 'k' || key === 'K') {
    e.preventDefault();
    togglePlay();
  } else if (key === 'ArrowLeft') {
    e.preventDefault();
    seekTo(currentTime.value - 5);
  } else if (key === 'ArrowRight') {
    e.preventDefault();
    seekTo(currentTime.value + 5);
  } else if (key === 'ArrowUp') {
    e.preventDefault();
    adjustVolume(0.05);
  } else if (key === 'ArrowDown') {
    e.preventDefault();
    adjustVolume(-0.05);
  } else if (key === 'm' || key === 'M') {
    e.preventDefault();
    toggleMute();
  } else if (key === 'f' || key === 'F') {
    e.preventDefault();
    void toggleFullscreen();
  } else if (key === 'w' || key === 'W') {
    e.preventDefault();
    toggleWebFullscreen();
  } else if (key === 't' || key === 'T') {
    e.preventDefault();
    toggleFilmMode();
  } else if (key === 'Escape') {
    if (openPanel.value) {
      e.preventDefault();
      closePanels();
    } else if (filmMode.value) {
      e.preventDefault();
      exitFilmMode();
    } else if (fullscreenAttr.value === 'web') {
      e.preventDefault();
      fullscreenAttr.value = null;
    }
  }
}

function onDocPointerDown(e: PointerEvent): void {
  const target = e.target as Element | null;
  if (target && target.closest('.container-controls')) return;
  if (openPanel.value) closePanels();
}

function getState(): PlayerState {
  const v = videoEl.value;
  if (!v) return defaultPlayerState();
  return {
    currentTime: v.currentTime || 0,
    paused: v.paused,
    volume: v.volume,
    muted: v.muted,
    playbackRate: v.playbackRate || 1,
    loop: v.loop,
  };
}

function applyStateNow(state: PlayerState): void {
  const v = videoEl.value;
  if (!v) {
    pendingState = state;
    return;
  }
  const apply = (): void => {
    try {
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Number.POSITIVE_INFINITY;
      v.currentTime = Math.max(0, Math.min(Number(state.currentTime) || 0, dur));
    } catch {
      /* ignore */
    }
    v.volume = Math.min(1, Math.max(0, Number(state.volume)));
    v.muted = Boolean(state.muted);
    v.playbackRate = state.playbackRate || 1;
    v.loop = Boolean(state.loop);
    if (!state.paused) void v.play().catch(() => undefined);
  };
  pendingState = null;
  if (v.readyState >= 1) apply();
  else v.addEventListener('loadedmetadata', apply, { once: true });
}

function applyState(state: PlayerState): void {
  applyStateNow(state);
}

function getVideo(): HTMLVideoElement | null {
  return videoEl.value;
}

function seek(seconds: number): void {
  seekTo(Math.max(0, Number(seconds) || 0));
}

async function updateScenesPreview(): Promise<void> {
  const my = ++scenesSeq;
  const strip = await buildScenesThumbnails(props.scenes, props.videoWidth, props.videoHeight);
  if (my !== scenesSeq || destroyed) return;
  scenesStrip.value = strip || '';
  if (strip) {
    scenesTileHeight.value =
      props.videoWidth && props.videoHeight && props.videoWidth > 0 && props.videoHeight > 0
        ? Math.max(40, Math.round((160 * props.videoHeight) / props.videoWidth))
        : 90;
  }
}

function startLoop(): void {
  if (rafId) return;
  const loop = (): void => {
    if (destroyed) return;
    const v = videoEl.value;
    if (v) {
      const t = Number.isFinite(v.currentTime) ? v.currentTime : 0;
      if (t !== currentTime.value) currentTime.value = t;
      const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      if (d !== duration.value) duration.value = d;
      if (advancedLayer) advancedLayer.sync(t * 1000);
    }
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

watch(
  () => props.videoUrl,
  async (url) => {
    ended.value = false;
    playing.value = false;
    currentTime.value = 0;
    duration.value = 0;
    bufferedEnd.value = 0;
    closePanels();
    normalLayer?.setItems([]);
    advancedLayer?.setItems([]);
    const v = videoEl.value;
    if (!v) return;
    await nextTick();
    try {
      v.load();
    } catch {
      /* ignore */
    }
    if (!url) return;
    if (props.autoplay) {
      const play = (): void => {
        void v.play().catch(() => showToast('浏览器阻止自动播放，请点击播放'));
      };
      if (v.readyState >= 1) play();
      else v.addEventListener('loadedmetadata', play, { once: true });
    }
  },
);

watch(
  () => props.danmaku,
  (items) => {
    normalLayer?.setItems(items);
    advancedLayer?.setItems(items);
  },
);

watch(
  () => [props.scenes, props.videoWidth, props.videoHeight] as const,
  () => {
    void updateScenesPreview();
  },
);

watch(
  () => props.posterUrl,
  (poster) => {
    if (backdropEl) backdropEl.style.backgroundImage = poster ? `url("${poster}")` : 'none';
  },
);

watch(fullscreenAttr, (value) => {
  document.body.classList.toggle('web-fullscreen-lock', value === 'web');
});

onMounted(() => {
  pipSupported.value =
    typeof document !== 'undefined' &&
    Boolean((document as any).pictureInPictureEnabled) &&
    typeof HTMLVideoElement !== 'undefined' &&
    typeof (HTMLVideoElement.prototype as any).requestPictureInPicture === 'function';
  const v = videoEl.value;
  const ns = normalStage.value;
  const as = advancedStage.value;
  if (v && ns) normalLayer = new NormalDanmakuLayer(ns, v, () => danmakuSettings.value);
  if (v && as) advancedLayer = new AdvancedDanmakuLayer(as, v, () => danmakuSettings.value);
  if (ns) ns.style.opacity = String(danmakuSettings.value.opacity);
  if (as) as.style.opacity = String(danmakuSettings.value.opacity);
  normalLayer?.setItems(props.danmaku);
  advancedLayer?.setItems(props.danmaku);
  if (typeof ResizeObserver !== 'undefined' && videoBoxEl.value) {
    resizeObserver = new ResizeObserver(() => {
      if (destroyed) return;
      normalLayer?.resize();
      advancedLayer?.resize(nowMs());
    });
    resizeObserver.observe(videoBoxEl.value);
  }
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('pointerdown', onDocPointerDown, true);
  startLoop();
  void updateScenesPreview();
  touchControls();
});

onBeforeUnmount(() => {
  destroyed = true;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  if (idleTimer) window.clearTimeout(idleTimer);
  if (toastTimer) window.clearTimeout(toastTimer);
  normalLayer?.destroy();
  advancedLayer?.destroy();
  normalLayer = null;
  advancedLayer = null;
  resizeObserver?.disconnect();
  resizeObserver = null;
  window.removeEventListener('keydown', onKeyDown);
  document.removeEventListener('fullscreenchange', onFullscreenChange);
  document.removeEventListener('pointerdown', onDocPointerDown, true);
  document.body.classList.remove('film-mode-lock', 'web-fullscreen-lock');
  if (backdropEl) {
    backdropEl.remove();
    backdropEl = null;
  }
  const v = videoEl.value;
  const doc = document as any;
  if (v && doc.pictureInPictureElement === v && typeof doc.exitPictureInPicture === 'function') {
    void doc.exitPictureInPicture().catch(() => undefined);
  }
  if (containerEl.value && document.fullscreenElement === containerEl.value) {
    void document.exitFullscreen().catch(() => undefined);
  }
});

defineExpose({ seek, getState, applyState, getVideo });
</script>
<template>
  <div
    ref="containerEl"
    class="container-player"
    :class="{ live: isLive, 'film-mode': filmMode }"
    :data-bind-attr="fullscreenAttr || undefined"
    @pointermove="touchControls"
  >
    <div ref="videoBoxEl" class="container-video">
      <video
        ref="videoEl"
        playsinline
        preload="auto"
        :poster="posterUrl || undefined"
        :src="videoUrl || undefined"
        @click="onVideoClick"
        @dblclick.stop="toggleFullscreen"
        @play="onPlay"
        @pause="onPause"
        @ended="onEnded"
        @seeked="onSeeked"
        @ratechange="onRate"
        @volumechange="onVolume"
        @loadedmetadata="onMeta"
        @durationchange="onDurationChange"
        @progress="updateBuffered"
        @enterpictureinpicture="onPipEnter"
        @leavepictureinpicture="onPipLeave"
      ></video>
      <div ref="normalStage" class="danmaku-screen"></div>
      <div ref="advancedStage" class="danmaku-g-rendered-stage danmaku-g-paused"></div>
      <div class="container-plugins-inner">
        <div class="container-controls" @pointerenter="touchControls">
          <div
            class="control-bar-top"
            data-bind-key="showTopBar"
            :data-bind-attr="topBarActive ? 'true' : 'false'"
          >
            <div
              ref="wrapProgressEl"
              class="wrap-progress"
              data-bind-key="focusProgress"
              :data-bind-attr="progressActive ? 'true' : 'false'"
              @pointerdown="onProgressDown"
              @pointermove="onProgressMove"
              @pointerup="onProgressUp"
              @pointercancel="onProgressUp"
              @pointerleave="onProgressLeave"
            >
              <div class="progress">
                <div class="back"></div>
                <div class="loaded" data-bind-key="loadedPercentage" :style="{ width: loadedPercent + '%' }"></div>
                <div class="pro-bar">
                  <div class="pro-current" data-bind-key="playPercentage" :style="{ width: progressPercent + '%' }"></div>
                  <div class="container-pro-handle">
                    <div class="pro-handle" data-bind-key="proHandleLeft" :style="{ left: progressPercent + '%' }"></div>
                  </div>
                  <span class="sign" data-bind-key="progressSignLeft" :style="{ left: hoverPercent + '%' }"></span>
                  <div
                    class="time-tip"
                    :class="{ 'has-sprite': Boolean(scenesStrip) }"
                    :style="{ left: hoverPercent + '%', height: scenesStrip ? scenesTileHeight + 'px' : undefined }"
                  >
                    <div v-if="scenesStrip" class="sprite" :style="spriteStyle"></div>
                    <span>{{ hoverTimeText }}</span>
                  </div>
                </div>
              </div>
            </div>
            <div class="box-left">
              <div class="btn-play control-btn" :title="playing ? '暂停' : '播放'" @click.stop="togglePlay">
                <span class="btn-span" data-bind-key="playStatus" :data-bind-attr="playStatusAttr"></span>
              </div>
              <div v-if="nextLabel" class="btn-next-part" @click.stop="onNextClick">
                <div class="control-btn"></div>
                <div class="info-next-part">
                  <div>
                    <img v-if="posterUrl" :src="posterUrl" alt="" />
                  </div>
                  <div>
                    <div class="title">下一 P</div>
                    <div class="subtitle"><div class="text">{{ nextLabel }}</div></div>
                  </div>
                </div>
              </div>
              <div class="time-label">
                <template v-if="isLive"><span>LIVE</span></template>
                <template v-else>
                  <span data-bind-key="currentTime">{{ currentTimeText }}</span>
                  /
                  <span data-bind-key="duration">{{ durationText }}</span>
                </template>
              </div>
            </div>
            <div class="box-right">
              <div class="control-btn quality readonly" :title="qualityTitle">
                <span data-bind-key="currentBitrateName">{{ qualityText }}</span>
              </div>
              <div class="control-btn speed" :class="{ 'show-panel': openPanel === 'speed' }" title="倍速" @click.stop="togglePanel('speed')">
                <span data-bind-key="playbackRateName">{{ rateLabel }}</span>
                <div class="speed-panel" @click.stop>
                  <ul>
                    <li
                      v-for="r in rateOptions"
                      :key="r"
                      :data-val="r"
                      :class="{ selected: Math.abs(playbackRate - r) < 0.001 }"
                      @click.stop="setRate(r)"
                    >{{ formatRate(r) }}</li>
                  </ul>
                  <div class="transparent-placeholder"></div>
                </div>
              </div>
              <div
                class="control-btn volume"
                :class="{ 'show-panel': openPanel === 'volume' }"
                :data-bind-attr="volumeAttr"
                title="音量"
                @click.stop="togglePanel('volume')"
              >
                <span class="volume-icon" @click.stop="toggleMute"></span>
                <div class="volume-panel" @click.stop>
                  <div class="volume-panel-content">
                    <span>{{ volumePercent }}</span>
                    <div
                      ref="volumeSliderEl"
                      class="volume-slider"
                      @pointerdown="onVolumeDown"
                      @pointermove="onVolumeMove"
                      @pointerup="onVolumeUp"
                      @pointercancel="onVolumeUp"
                    >
                      <div class="volume-slider-content">
                        <div class="volume-slider-track" :style="{ height: volumePercent + '%' }"></div>
                        <div class="volume-slider-handle" :style="{ bottom: volumePercent + '%' }"></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div class="control-btn loop" :title="loop ? '关闭洗脑循环' : '打开洗脑循环'" @click.stop="toggleLoop">
                <div class="btn-loop">
                  <span class="btn-span" :data-bind-attr="loop ? 'true' : 'false'"></span>
                </div>
                <span class="tip-loop">{{ loop ? '关闭洗脑循环' : '打开洗脑循环' }}</span>
              </div>
              <div class="control-btn setting" :class="{ 'show-panel': openPanel === 'setting' }" title="设置" @click.stop="togglePanel('setting')">
                <div class="btn-setting"><span class="btn-span"></span></div>
                <span class="tip-setting">设置</span>
                <div class="setting-panel" @click.stop>
                  <div class="setting-panel-content">
                    <div class="play-type">
                      <label>分P连播</label>
                      <div class="control-checkbox" :data-bind-attr="playerSettings.autoNext ? 'true' : 'false'" @click.stop="toggleAutoNext"></div>
                    </div>
                    <div class="auto-play">
                      <label>自动播放</label>
                      <div class="control-checkbox" :data-bind-attr="playerSettings.autoPlay ? 'true' : 'false'" @click.stop="toggleAutoPlay"></div>
                    </div>
                    <div class="setting-disabled">
                      <label>鬼畜变声</label>
                      <span>本地资料库不支持</span>
                    </div>
                    <div class="setting-disabled">
                      <label>视频滤镜</label>
                      <span>本地资料库不支持</span>
                    </div>
                  </div>
                </div>
              </div>
              <div v-if="pipSupported" class="control-btn pip" :class="{ active: pipActive }" :title="pipActive ? '退出画中画' : '画中画'" @click.stop="togglePip">
                <span class="pip-icon"></span>
                <span class="tip-pip">{{ pipActive ? '退出画中画' : '画中画' }}</span>
              </div>
              <div class="control-btn film-model" :title="filmMode ? '退出观影模式' : '进入观影模式'" @click.stop="toggleFilmMode">
                <div class="btn-film-model">
                  <span class="btn-span" :data-bind-attr="filmMode ? 'true' : 'false'"></span>
                </div>
                <span class="tip-film-model">{{ filmMode ? '退出观影模式' : '进入观影模式' }}</span>
              </div>
              <div class="control-btn fullscreen fullscreen-web" :title="fullscreenAttr === 'web' ? '退出网页全屏' : '进入网页全屏'" @click.stop="toggleWebFullscreen">
                <div class="btn-fullscreen">
                  <span class="btn-span" :data-bind-attr="fullscreenAttr === 'web' ? 'web' : undefined"></span>
                </div>
                <span class="tip-fullscreen">{{ fullscreenAttr === 'web' ? '退出网页全屏' : '进入网页全屏' }}</span>
              </div>
              <div class="control-btn fullscreen fullscreen-screen" :title="fullscreenAttr === 'screen' ? '退出桌面全屏' : '进入桌面全屏'" @click.stop="toggleFullscreen">
                <div class="btn-fullscreen">
                  <span class="btn-span" :data-bind-attr="fullscreenAttr === 'screen' ? 'screen' : undefined"></span>
                </div>
                <span class="tip-fullscreen">{{ fullscreenAttr === 'screen' ? '退出桌面全屏' : '进入桌面全屏' }}</span>
              </div>
            </div>
          </div>
          <div class="control-bar-bottom">
            <div class="wrap-danmaku-setting">
              <span class="danmaku-info"><span>弹幕 {{ danmakuCount }}</span></span>
              <div
                class="danmaku-enabled"
                :class="{ 'danmaku-enabled-active': danmakuSettings.enabled }"
                data-bind-key="danmaku_enabled"
                :data-bind-attr="danmakuSettings.enabled ? 'true' : 'false'"
                @click.stop="toggleDanmakuEnabled"
              >
                <span></span>
                <span></span>
                <span class="tip-danmaku-enabled">{{ danmakuSettings.enabled ? '关闭弹幕' : '打开弹幕' }}</span>
              </div>
              <div
                class="control-btn danmaku-setting"
                :class="{ 'show-panel': openPanel === 'danmaku-setting' }"
                data-bind-key="focusAlphaSlider"
                :data-bind-attr="openPanel === 'danmaku-setting' ? 'true' : 'false'"
                @click.stop="togglePanel('danmaku-setting')"
              >
                <div class="wrap-btn-setting">
                  <span class="setting-panel-icon"></span>
                  <span class="tip-setting">弹幕设置</span>
                </div>
                <span></span>
                <div class="danmaku-setting-panel" @click.stop>
                  <div class="danmaku-setting-panel-content" :class="{ 'tab-filter': danmakuTab === 'filter' }">
                    <div class="setting-panel-tab-title">
                      <div :class="{ active: danmakuTab === 'danmaku' }" @click.stop="danmakuTab = 'danmaku'">弹幕设置</div>
                      <div :class="{ active: danmakuTab === 'filter' }" @click.stop="danmakuTab = 'filter'">屏蔽设置</div>
                    </div>
                    <div class="setting-panel-tabs" :style="{ transform: danmakuTab === 'filter' ? 'translateX(-50%)' : 'translateX(0)' }">
                      <div class="setting-panel-tab setting-panel-tab-danmaku">
                        <div class="setting-area">
                          <label>显示区域</label>
                          <div class="content">
                            <ul>
                              <li v-for="a in areaOptions" :key="a" :class="{ selected: danmakuSettings.area === a }" @click.stop="updateDanmaku({ area: a })">{{ a }}%</li>
                            </ul>
                          </div>
                        </div>
                        <div class="setting-font-scale">
                          <label>字体大小</label>
                          <div class="content">
                            <ul>
                              <li v-for="f in fontScaleOptions" :key="f" :class="{ selected: Math.abs(danmakuSettings.fontScale - f) < 0.001 }" @click.stop="updateDanmaku({ fontScale: f })">{{ Math.round(f * 100) }}%</li>
                            </ul>
                          </div>
                        </div>
                        <div class="setting-speed-scale">
                          <label>弹幕速度</label>
                          <div class="content">
                            <ul>
                              <li v-for="s in speedScaleOptions" :key="s" :class="{ selected: Math.abs(danmakuSettings.speedScale - s) < 0.001 }" @click.stop="updateDanmaku({ speedScale: s })">{{ s }}x</li>
                            </ul>
                          </div>
                        </div>
                        <div class="danmaku-alpha">
                          <label>不透明度</label>
                          <div class="content">
                            <ul>
                              <li v-for="o in opacityOptions" :key="o" :class="{ selected: Math.abs(danmakuSettings.opacity - o) < 0.001 }" @click.stop="updateDanmaku({ opacity: o })">{{ Math.round(o * 100) }}%</li>
                            </ul>
                          </div>
                        </div>
                        <div class="btn-reset-danmaku-setting" @click.stop="resetDanmakuSettings">恢复默认</div>
                      </div>
                      <div class="setting-panel-tab setting-panel-tab-filter">
                        <div class="filter-placeholder">本地资料库为只读，屏蔽设置暂不可用</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="input-area">
              <span class="wrap-go2login" style="display: block">本地资料库为只读，不能发送弹幕</span>
              <div class="danmaku-input-wrap">
                <input class="danmaku-input" type="text" disabled readonly placeholder="本地资料库为只读，不能发送弹幕" />
              </div>
              <div class="options-group">
                <div class="control-btn danmaku-style" title="弹幕样式（只读）" @click.stop="showReadonlyToast"><span></span></div>
                <div class="control-btn face-text" title="表情（只读）" @click.stop="showReadonlyToast"><span></span></div>
                <div class="control-btn advanced-danmaku" data-title="高级弹幕" title="高级弹幕（只读）" @click.stop="showReadonlyToast"><span></span></div>
              </div>
            </div>
            <div class="send-btn" @click.stop="showReadonlyToast">发送</div>
          </div>
          <div class="video-status" data-bind-key="playStatus" :data-bind-attr="playStatusAttr"></div>
        </div>
      </div>
      <div v-if="toastText" class="player-toast">{{ toastText }}</div>
      <div v-if="ended && filmMode" class="film-end">
        <div class="film-end-title">播放结束</div>
        <div class="film-end-actions">
          <button type="button" class="film-end-btn primary" @click.stop="replay">重播</button>
          <button v-if="nextLabel" type="button" class="film-end-btn" @click.stop="onNextClick">下一 P：{{ nextLabel }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
