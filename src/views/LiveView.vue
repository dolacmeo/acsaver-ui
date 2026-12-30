<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fetchDanmaku, fetchDetail } from '../api/client';
import { legacyErrorMessage } from '../api/errors';
import type { LiveDetail } from '../api/types';
import SiteHeader from '../components/SiteHeader.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteToolbar from '../components/SiteToolbar.vue';
import OldErrorState from '../components/OldErrorState.vue';
import LegacyPlayer from '../components/LegacyPlayer.vue';
import LegacyDanmakuPanel from '../components/LegacyDanmakuPanel.vue';
import { buildLiveView, loadRaw, resolveDetailAvatar, toLegacyDanmaku, type LegacyDanmakuItem } from '../legacy/data';
import { setRefererMeta } from '../legacy/pageStyle';
import { formatCountAcfun, unix2datestr, type AnyObj } from '../legacy/util';

const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id ?? ''));
const view = ref<AnyObj | null>(null);
const danmakuItems = ref<LegacyDanmakuItem[] | null>(null);
const errorMessage = ref('');
const currentIndex = ref(0);
const playerRef = ref<InstanceType<typeof LegacyPlayer> | null>(null);
let loadSeq = 0;
let danmakuSeq = 0;

const currentSession = computed<AnyObj | null>(() => view.value?.sessions?.[currentIndex.value] ?? null);
const nextSessionLabel = computed<string | null>(() => {
  const sessions = view.value?.sessions as AnyObj[] | undefined;
  const next = sessions?.[currentIndex.value + 1];
  return next ? String(next.label || next.title || '') : null;
});
const avatarUrl = computed(() => String(view.value?.avatarUrl || '/assets/img/defaultAvatar.jpg'));

async function loadDanmaku(session: AnyObj | null): Promise<void> {
  const my = ++danmakuSeq;
  if (!view.value || !session?.danmakuRel) {
    danmakuItems.value = null;
    return;
  }
  try {
    const file = await fetchDanmaku(String(session.danmakuRel), 'live', String(view.value.id), session.danmakuPart);
    if (my === danmakuSeq) danmakuItems.value = toLegacyDanmaku(file);
  } catch {
    if (my === danmakuSeq) danmakuItems.value = null;
  }
}

function selectSession(indexValue: string | number): void {
  const index = Number(indexValue);
  if (index === currentIndex.value || !view.value?.sessions?.[index]) return;
  currentIndex.value = index;
  const session = view.value.sessions[index];
  void router.replace({ query: { ...route.query, session: session.id } });
}

watch(
  () => route.query.session,
  (sessionId) => {
    if (!view.value || !sessionId) return;
    const found = view.value.sessions.findIndex((s: AnyObj) => String(s.id) === String(sessionId));
    if (found >= 0) currentIndex.value = found;
  },
);

watch(currentIndex, () => {
  void loadDanmaku(currentSession.value);
});

async function load(): Promise<void> {
  const my = ++loadSeq;
  errorMessage.value = '';
  view.value = null;
  danmakuItems.value = null;
  currentIndex.value = 0;
  try {
    const d = (await fetchDetail('live', id.value)) as LiveDetail;
    const raw = await loadRaw(d);
    const avatarUrl = await resolveDetailAvatar(d, d.live.uid, d.live.avatar);
    const built = buildLiveView(d, raw);
    built.avatarUrl = avatarUrl;
    if (my !== loadSeq) return;
    view.value = built;
    const sessionId = String(route.query.session ?? '');
    const index = sessionId ? built.sessions.findIndex((s: AnyObj) => String(s.id) === sessionId) : -1;
    currentIndex.value = index >= 0 ? index : 0;
    document.title = `${built.title} - AcSaver`;
    setRefererMeta(built.url);
    void loadDanmaku(built.sessions[currentIndex.value] ?? null);
  } catch (cause) {
    if (my !== loadSeq) return;
    errorMessage.value = legacyErrorMessage(cause);
  }
}

watch(
  () => route.params.id,
  () => {
    void load();
  },
);
onMounted(() => {
  void load();
});

function seekFromDanmaku(seconds: number): void {
  playerRef.value?.seek(seconds);
}
</script>

<template>
  <OldErrorState v-if="errorMessage" :message="errorMessage" />
  <template v-else-if="view">
    <SiteHeader
      variant="detail"
      :referer="view.url"
      :breadcrumb="{ parentName: '直播', parentHref: view.url }"
      logo-href="/index.html"
    />
    <div id="main" class="single-part">
      <div id="main-content" class="clearfix" style="margin: 0 auto">
        <div class="left-column">
          <LegacyPlayer
            ref="playerRef"
            :video-url="currentSession?.videoUrl ?? null"
            :poster-url="currentSession?.posterUrl ?? null"
            :scenes="currentSession?.scenes ?? null"
            :video-width="currentSession?.videoWidth ?? null"
            :video-height="currentSession?.videoHeight ?? null"
            :danmaku="danmakuItems"
            :source-url="view.url"
            :error-text="currentSession?.error ?? ''"
            :quality-label="null"
            :next-label="nextSessionLabel"
            :is-live="true"
            @next="selectSession(currentIndex + 1)"
          />
          <div class="video-description clearfix dark-style">
            <h1 class="title">
              <a id="srcUrl" :href="view.url" style="cursor: default">
                <span>{{ currentSession?.title || view.title }}</span>
              </a>
            </h1>
            <div class="action-area">
              <div class="left-area">
                <div class="views">
                  <span class="viewsCount">{{ view.sessions.length }}</span>场次
                </div>
                <div class="danmu">
                  <span class="danmuCount sp2">{{ formatCountAcfun(danmakuItems?.length ?? 0) }}</span>弹幕
                </div>
                <div class="cache">
                  <span>{{ view.cacheText }}</span><span>缓存</span>
                </div>
              </div>
            </div>
          </div>
          <div class="introduction">
            <div class="up-area">
              <div class="up-details">
                <a :href="`https://www.acfun.cn/u/${view.up.uid}`" class="up-avatar up-avatar-wrapper" target="_blank" rel="noopener">
                  <img :src="avatarUrl" class="avatar live-avatar" alt="" />
                </a>
                <div class="up-data">
                  <div class="up-info">
                    <a class="up-name" :href="`https://www.acfun.cn/u/${view.up.uid}`" target="_blank" rel="noopener">{{ view.up.name }}</a>
                  </div>
                  <div class="publish-time">
                    直播场次&nbsp;{{ currentSession ? unix2datestr(currentSession.start_time, 'date') : view.sessions.length }}
                  </div>
                </div>
              </div>
            </div>
            <div class="content-description">
              <div class="description-container">{{ view.description || view.title }}</div>
            </div>
          </div>
        </div>
        <div class="right-column">
          <LegacyDanmakuPanel :items="danmakuItems" @seek="seekFromDanmaku" />
          <div id="pagelet_partlist" style="visibility: visible">
            <div class="part">
              <div class="part-title">
                <h3>直播场次</h3>
                <p>
                  共{{ view.sessions.length }}场, 当前正在播放<span class="current-priority">{{ currentIndex + 1 }}</span>场
                </p>
              </div>
              <div class="fl part-wrap">
                <ul class="scroll-div">
                  <li
                    v-for="(session, index) in view.sessions"
                    :key="session.id"
                    class="single-p"
                    :class="{ active: index === currentIndex }"
                    :data-index="index"
                    :data-href="session.id"
                    :data-id="view.id"
                    :data-vid="session.id"
                    :data-title="session.title"
                    :title="session.error || session.title"
                    @click="selectSession(index)"
                  >
                    {{ session.title }}
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <SiteFooter />
    <SiteToolbar variant="detail" :show-comments="false" />
  </template>
</template>
