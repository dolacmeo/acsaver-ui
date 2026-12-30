<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fetchDanmaku } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { DanmakuItem, LiveDetail, LiveSession } from '../api/types';
import { useDetail } from '../composables/useDetail';
import OldPlayer from '../components/OldPlayer.vue';
import OldDanmakuList from '../components/OldDanmakuList.vue';
import OldErrorState from '../components/OldErrorState.vue';
import { pageBread, pageReferer } from '../state/page';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatClock, formatCount, formatDate } from '../utils/format';

const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id ?? ''));
const { detail, error, loading } = useDetail('live', id);
const live = computed(() => detail.value as LiveDetail | null);
useDocumentTitle(() => live.value?.title ?? '');
const sessions = computed<LiveSession[]>(() => live.value?.live.sessions ?? []);
const currentIndex = ref(0);
const danmakuItems = ref<DanmakuItem[]>([]);
const playerRef = ref<InstanceType<typeof OldPlayer> | null>(null);
let seq = 0;
watch(detail, (value) => { if (value) { pageReferer.value = value.url; pageBread.value = { parentName: '直播' }; } }, { immediate: true });
watch(() => route.query.session, (value) => {
  const idx = sessions.value.findIndex((s) => s.id === String(value ?? ''));
  if (idx >= 0) currentIndex.value = idx;
}, { immediate: true });
watch(sessions, (list) => { if (currentIndex.value >= list.length) currentIndex.value = 0; });
const currentSession = computed(() => sessions.value[currentIndex.value] ?? null);
const videoUrl = computed(() => mediaUrl(currentSession.value?.recording?.path));
const posterUrl = computed(() => mediaUrl(live.value?.cover));
const up = computed(() => live.value?.up ?? { uid: live.value?.live.uid ?? null, name: live.value?.live.name ?? '' });
const avatar = computed(() => {
  const d = live.value;
  if (!d) return '/acassets/img/defaultAvatar.jpg';
  const member = d.up?.uid != null ? d.members?.[String(d.up.uid)]?.avatar : null;
  return mediaUrl(member ?? d.live.avatar) ?? '/acassets/img/defaultAvatar.jpg';
});
const sessionText = computed(() => {
  const s = currentSession.value;
  if (!s) return '';
  const start = formatDate(s.start_time);
  const end = s.end_time > 0 ? formatDate(s.end_time) : '';
  return [start, end].filter(Boolean).join(' ~ ');
});
const statusText = computed(() => {
  const s = currentSession.value;
  if (!s) return '';
  if (s.status === 'failed') return `录制失败：${s.error || '未知错误'}`;
  if (!s.recording) return '该场次没有录制文件';
  return '';
});
async function loadDanmaku() {
  const d = live.value;
  const s = currentSession.value;
  const my = ++seq;
  danmakuItems.value = [];
  if (!d || !s?.danmaku) return;
  try {
    const file = await fetchDanmaku(s.danmaku, 'live', d.id, s.id);
    if (my === seq) danmakuItems.value = file.items;
  } catch { /* ignore */ }
}
watch([live, currentIndex], () => { void loadDanmaku(); }, { immediate: true });
function selectSession(index: number) {
  if (index === currentIndex.value || index < 0 || index >= sessions.value.length) return;
  currentIndex.value = index;
  void router.replace({ query: { ...route.query, session: sessions.value[index]?.id ?? '' } });
}
function seekFromDanmaku(timeMs: number) { playerRef.value?.seek(timeMs / 1000); }
</script>

<template>
  <OldErrorState v-if="error" :message="error.message" />
  <div v-else-if="loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
  <div v-else-if="live" id="main" class="single-part">
    <div id="main-content" class="clearfix" style="margin: 0 auto">
      <div class="left-column">
        <OldPlayer ref="playerRef" :video-url="videoUrl" :poster="posterUrl" :danmaku="danmakuItems" :source-url="live.url" />
        <div v-if="statusText" class="video-part-warning">{{ statusText }}</div>
        <div class="video-description clearfix dark-style">
          <h1 class="title">
            <a id="srcUrl" :href="live.url" target="_blank" rel="noopener"><span>{{ live.title || live.live.name }}</span></a>
          </h1>
          <div class="action-area">
            <div class="left-area">
              <div class="views"><span class="viewsCount">{{ sessions.length }}</span>场次</div>
              <div class="danmu"><span class="danmuCount sp2">{{ formatCount(danmakuItems.length) }}</span>弹幕</div>
              <div class="comment"><span class="commentCount">0</span>评论</div>
              <div class="cache"><span>{{ formatDate(live.saved_at) }}</span><span>缓存</span></div>
            </div>
          </div>
        </div>
        <div class="introduction">
          <div class="up-area">
            <div class="up-details">
              <a :href="up.uid != null ? `https://www.acfun.cn/u/${up.uid}` : 'https://live.acfun.cn'" class="up-avatar up-avatar-wrapper" target="_blank" rel="noopener">
                <img :src="avatar" class="avatar live-avatar" :alt="up.name || ''" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
              </a>
              <div class="up-data">
                <div class="up-info"><a class="up-name">{{ up.name || '主播' }}</a></div>
                <div class="publish-time">直播场次&nbsp;{{ sessionText }}</div>
              </div>
            </div>
          </div>
          <div class="content-description"><div class="description-container">直播录制与弹幕记录</div></div>
        </div>
      </div>
      <div class="right-column">
        <div id="danmaku" class="pagelet_danmaku">
          <OldDanmakuList :items="danmakuItems" @seek="seekFromDanmaku" />
        </div>
        <div v-if="sessions.length" id="pagelet_partlist">
          <div class="part">
            <div class="part-title"><h3>直播场次</h3><p>共{{ sessions.length }}场, 当前正在播放<span class="current-priority">{{ currentIndex + 1 }}</span>场</p></div>
            <div class="fl part-wrap">
              <ul class="scroll-div">
                <li
                  v-for="(session, index) in sessions"
                  :key="session.id"
                  class="single-p"
                  :class="{ active: index === currentIndex }"
                  :data-index="index"
                  :title="session.title"
                  @click="selectSession(index)"
                >
                  <span>{{ session.title || session.id }}</span>
                  <span v-if="session.status === 'failed'" class="part-status-failed">失败</span>
                  <span v-else-if="session.recording" class="part-duration">{{ formatClock((session.end_time - session.start_time) * 1000) }}</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
