<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { fetchDanmaku } from '../api/client';
import { toAppError, type AppError } from '../api/errors';
import { mediaUrl } from '../api/paths';
import type { DanmakuItem, LiveDetail, LiveSession } from '../api/types';
import { useDetail } from '../composables/useDetail';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { durationBetween, formatBytes, formatDateTime } from '../utils/format';
import ErrorState from '../components/ErrorState.vue';
import LoadingState from '../components/LoadingState.vue';
import TypeBadge from '../components/TypeBadge.vue';
import UpCard from '../components/UpCard.vue';
import VideoPlayer from '../components/VideoPlayer.vue';

const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id ?? ''));

const { detail, error, loading, reload } = useDetail('live', id);
const liveDetail = computed<LiveDetail | null>(() => {
  const value = detail.value;
  return value && value.type === 'live' ? (value as LiveDetail) : null;
});

useDocumentTitle(() =>
  error.value
    ? error.value.kind === 'schema_mismatch' ? '数据契约不兼容' : '内容不存在'
    : liveDetail.value?.title ?? '直播',
);

const fatalError = ref<AppError | null>(null);
const pageError = computed(() => error.value ?? fatalError.value);
watch(id, () => {
  fatalError.value = null;
});

const sessions = computed<LiveSession[]>(() =>
  [...(liveDetail.value?.live.sessions ?? [])].sort((a, b) => b.start_time - a.start_time),
);

function parseQuerySession(): string | null {
  const raw = route.query.session;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function defaultSessionId(value: LiveDetail): string | null {
  const list = [...value.live.sessions].sort((a, b) => b.start_time - a.start_time);
  return (list.find((session) => session.recording !== null) ?? list[0])?.id ?? null;
}

function initialSessionId(value: LiveDetail): string | null {
  const fromQuery = parseQuerySession();
  if (fromQuery && value.live.sessions.some((session) => session.id === fromQuery)) return fromQuery;
  return defaultSessionId(value);
}

const selectedId = ref<string | null>(null);
watch(
  liveDetail,
  (value) => {
    selectedId.value = value ? initialSessionId(value) : null;
  },
  { immediate: true },
);
watch(
  () => route.query.session,
  () => {
    const value = liveDetail.value;
    if (!value) return;
    const next = initialSessionId(value);
    if (selectedId.value !== next) selectedId.value = next;
  },
);

const selectedSession = computed<LiveSession | null>(() => {
  const list = sessions.value;
  return list.find((session) => session.id === selectedId.value) ?? list[0] ?? null;
});

function selectSession(session: LiveSession): void {
  const value = liveDetail.value;
  if (!value) return;
  selectedId.value = session.id;
  const query = { ...route.query };
  if (session.id === defaultSessionId(value)) delete query.session;
  else query.session = session.id;
  void router.replace({ query });
}

const videoSrc = computed(() => mediaUrl(selectedSession.value?.recording?.path));
const poster = computed(() => mediaUrl(liveDetail.value?.cover) ?? mediaUrl(liveDetail.value?.live.avatar));
const hasDanmaku = computed(() => Boolean(selectedSession.value?.danmaku));
const playerEmptyText = computed(() => {
  const session = selectedSession.value;
  if (!session) return '暂无直播场次记录。';
  if (session.status === 'failed') return `本场次录制失败：${session.error || '未知错误'}`;
  if (!session.recording) return '本场次没有保存录制视频，但仍可查看弹幕日志。';
  return '当前没有可播放的录制视频。';
});

const danmakuItems = ref<DanmakuItem[]>([]);
const danmakuLoading = ref(false);
const danmakuError = ref<string | null>(null);
let danmakuSequence = 0;

async function loadDanmaku(session: LiveSession | null): Promise<void> {
  const current = ++danmakuSequence;
  danmakuItems.value = [];
  danmakuError.value = null;
  const value = liveDetail.value;
  if (!session || !session.danmaku || !value) {
    danmakuLoading.value = false;
    return;
  }
  danmakuLoading.value = true;
  try {
    const file = await fetchDanmaku(session.danmaku, 'live', value.id, session.id);
    if (current !== danmakuSequence) return;
    danmakuItems.value = file.items;
  } catch (cause) {
    if (current !== danmakuSequence) return;
    const appError = toAppError(cause);
    if (appError.kind === 'schema_mismatch') fatalError.value = appError;
    else danmakuError.value = appError.message;
  } finally {
    if (current === danmakuSequence) danmakuLoading.value = false;
  }
}

watch(
  [selectedSession, () => liveDetail.value?.id],
  () => {
    void loadDanmaku(selectedSession.value);
  },
  { immediate: true },
);

const upName = computed(
  () => liveDetail.value?.live.name?.trim() || liveDetail.value?.up?.name?.trim() || '未知主播',
);
const upUid = computed(() => liveDetail.value?.live.uid ?? liveDetail.value?.up?.uid ?? null);
const upAvatar = computed(() => {
  const value = liveDetail.value;
  if (!value) return null;
  const fromUp = value.up?.uid !== null && value.up?.uid !== undefined
    ? value.members?.[String(value.up.uid)]?.avatar ?? null
    : null;
  return value.live.avatar ?? fromUp ?? value.members?.[String(value.live.uid)]?.avatar ?? null;
});

function statusLabel(status: LiveSession['status']): string {
  if (status === 'failed') return '失败';
  if (status === 'partial') return '部分保存';
  return '正常';
}

function handleRetry(): void {
  fatalError.value = null;
  void reload();
}
</script>

<template>
  <div class="live-view page">
    <div class="container">
      <LoadingState v-if="loading" variant="detail" />

      <ErrorState v-else-if="pageError" :error="pageError" context="直播" @retry="handleRetry" />

      <template v-else-if="liveDetail">
        <RouterLink to="/" class="back-link">
          <span aria-hidden="true">←</span> 返回资料库
        </RouterLink>

        <header class="detail-head">
          <div class="detail-head__badges">
            <TypeBadge type="live" />
            <span v-if="liveDetail.status === 'partial'" class="status-pill status-pill--partial">部分保存</span>
            <span v-else class="status-pill status-pill--ok">已保存</span>
            <span class="detail-head__saved">保存于 {{ formatDateTime(liveDetail.saved_at) }}</span>
          </div>
          <h1>{{ liveDetail.title }}</h1>
          <div class="detail-head__meta">
            <span>主播 {{ upName }}</span>
            <span>{{ sessions.length }} 个场次</span>
            <span>直播间 ID {{ liveDetail.id }}</span>
          </div>
        </header>

        <div v-if="liveDetail.status === 'partial'" class="partial-banner live-partial" role="status">
          <span aria-hidden="true">⚠</span>
          <p><strong>部分内容保存失败。</strong> 该条目的状态为 partial，部分场次的录制或弹幕日志可能不完整。</p>
        </div>

        <div class="live-layout">
          <div class="live-main">
            <section class="player-card surface" aria-label="直播录制回放">
              <div class="player-head">
                <div class="player-head__title">
                  <h2>录制回放</h2>
                  <p v-if="selectedSession">{{ selectedSession.title || '未命名场次' }}</p>
                  <p v-else>暂无直播场次记录。</p>
                </div>
                <span
                  v-if="selectedSession"
                  class="session-status"
                  :class="`session-status--${selectedSession.status}`"
                >
                  {{ statusLabel(selectedSession.status) }}
                </span>
              </div>

              <VideoPlayer
                :src="videoSrc"
                :poster="poster"
                :items="danmakuItems"
                :loading="danmakuLoading"
                :error="danmakuError"
                :has-danmaku="hasDanmaku"
                :empty-text="playerEmptyText"
              />

              <div
                v-if="selectedSession && (selectedSession.status !== 'ok' || selectedSession.error)"
                class="session-warning"
                :class="{ 'session-warning--failed': selectedSession.status === 'failed' }"
                role="status"
              >
                <strong>{{ selectedSession.status === 'failed' ? '本场次录制失败' : '本场次部分保存' }}</strong>
                <p>{{ selectedSession.error || '该场次的状态为 partial，录制或弹幕日志可能不完整。' }}</p>
              </div>

              <dl v-if="selectedSession" class="session-info">
                <div>
                  <dt>开始时间</dt>
                  <dd>{{ formatDateTime(selectedSession.start_time) }}</dd>
                </div>
                <div>
                  <dt>结束时间</dt>
                  <dd>{{ selectedSession.end_time ? formatDateTime(selectedSession.end_time) : '未结束 / 未记录' }}</dd>
                </div>
                <div>
                  <dt>录制时长</dt>
                  <dd>{{ durationBetween(selectedSession.start_time, selectedSession.end_time) }}</dd>
                </div>
                <div>
                  <dt>录制文件</dt>
                  <dd>
                    <template v-if="selectedSession.recording">
                      {{ selectedSession.recording.mime }} · {{ formatBytes(selectedSession.recording.size) }}
                    </template>
                    <template v-else>未保存</template>
                  </dd>
                </div>
                <div>
                  <dt>弹幕日志</dt>
                  <dd>{{ selectedSession.danmaku ? '已保存，可在播放器下方打开弹幕列表' : '未保存' }}</dd>
                </div>
              </dl>
            </section>
          </div>

          <aside class="live-side">
            <UpCard
              :name="upName"
              :uid="upUid"
              :avatar="upAvatar"
              label="主播"
              :description="`直播间 ID ${liveDetail.id} · 只读回放与弹幕日志`"
            />

            <section class="sessions-card surface" aria-labelledby="live-sessions-title">
              <div class="sessions-card__head">
                <h2 id="live-sessions-title">场次列表</h2>
                <span>{{ sessions.length }} 场</span>
              </div>

              <div v-if="sessions.length === 0" class="sessions-empty">
                暂无直播场次记录。
              </div>

              <ul v-else class="session-list">
                <li v-for="session in sessions" :key="session.id">
                  <button
                    type="button"
                    class="session-item"
                    :class="{ 'is-active': selectedSession?.id === session.id }"
                    :aria-pressed="selectedSession?.id === session.id"
                    @click="selectSession(session)"
                  >
                    <span class="session-item__top">
                      <strong>{{ session.title || '未命名场次' }}</strong>
                      <span class="session-dot" :class="`session-dot--${session.status}`">{{ statusLabel(session.status) }}</span>
                    </span>
                    <span class="session-item__meta">
                      <span>{{ formatDateTime(session.start_time) }}</span>
                      <span>{{ durationBetween(session.start_time, session.end_time) }}</span>
                    </span>
                    <span class="session-item__flags">
                      <span>{{ session.recording ? '有录制' : '无录制' }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ session.danmaku ? '有弹幕日志' : '无弹幕日志' }}</span>
                    </span>
                  </button>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.detail-head {
  margin-top: 14px;
  padding-bottom: 18px;
}

.detail-head__badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
}

.status-pill--ok {
  background: #eaf8f0;
  color: var(--green);
}

.status-pill--partial {
  background: #fff4e5;
  color: var(--amber);
}

.detail-head__saved {
  color: var(--text-muted);
  font-size: 12.5px;
}

.detail-head h1 {
  margin-top: 12px;
  font-size: clamp(24px, 3vw, 34px);
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}

.detail-head__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin-top: 10px;
  color: var(--text-muted);
  font-size: 13px;
}

.live-partial {
  margin-bottom: 18px;
}

.live-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 22px;
  align-items: start;
}

.live-main {
  min-width: 0;
}

.player-card {
  overflow: hidden;
  border-radius: var(--radius-lg);
}

.player-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 15px 18px 13px;
  border-bottom: 1px solid var(--border);
}

.player-head__title h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 750;
}

.player-head__title p {
  margin: 3px 0 0;
  color: var(--text-muted);
  font-size: 12.5px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.session-status {
  flex: none;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
}

.session-status--ok {
  background: #eaf8f0;
  color: var(--green);
}

.session-status--partial {
  background: #fff4e5;
  color: var(--amber);
}

.session-status--failed {
  background: #fdecec;
  color: #b42318;
}

.session-warning {
  padding: 11px 16px;
  border-top: 1px solid #f6d9a8;
  background: #fff9ee;
  color: #8a4b06;
  font-size: 13px;
  line-height: 1.6;
}

.session-warning strong {
  font-weight: 750;
}

.session-warning p {
  margin: 2px 0 0;
}

.session-warning--failed {
  border-top-color: #f3c7c7;
  background: #fff5f5;
  color: #a1281f;
}

.session-info {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  margin: 0;
  border-top: 1px solid var(--border);
}

.session-info > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 11px 18px;
  border-bottom: 1px solid var(--border);
  min-width: 0;
}

.session-info > div:nth-child(odd) {
  border-right: 1px solid var(--border);
}

.session-info > div:last-child:nth-child(odd) {
  grid-column: 1 / -1;
  border-right: 0;
}

.session-info dt {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
}

.session-info dd {
  margin: 0;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.live-side {
  position: sticky;
  top: 84px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.sessions-card {
  padding: 16px;
}

.sessions-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.sessions-card__head h2 {
  font-size: 15px;
  font-weight: 750;
}

.sessions-card__head span {
  color: var(--text-muted);
  font-size: 12px;
}

.sessions-empty {
  padding: 18px 8px;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.session-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.session-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  text-align: left;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.session-item:hover {
  border-color: var(--border-strong);
  background: var(--bg-elevated);
}

.session-item.is-active {
  border-color: var(--accent);
  background: var(--accent-soft);
  box-shadow: 0 0 0 2px rgba(255, 90, 0, 0.08);
}

.session-item__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.session-item__top strong {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.session-dot {
  flex: none;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.5;
}

.session-dot--ok {
  background: #e3f5eb;
  color: var(--green);
}

.session-dot--partial {
  background: #fff1dc;
  color: var(--amber);
}

.session-dot--failed {
  background: #fde8e8;
  color: #b42318;
}

.session-item__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 2px 10px;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11px;
}

.session-item__flags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  color: var(--text-muted);
  font-size: 11.5px;
}

@media (max-width: 980px) {
  .live-layout {
    grid-template-columns: 1fr;
  }

  .live-side {
    position: static;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
}

@media (max-width: 640px) {
  .live-side {
    grid-template-columns: 1fr;
  }

  .session-info {
    grid-template-columns: 1fr;
  }

  .session-info > div:nth-child(odd) {
    border-right: 0;
  }
}
</style>
