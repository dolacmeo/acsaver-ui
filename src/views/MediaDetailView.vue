<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { fetchDanmaku } from '../api/client';
import { toAppError, type AppError } from '../api/errors';
import { mediaUrl } from '../api/paths';
import type { DanmakuItem, VideoDetail, VideoPart } from '../api/types';
import { useDetail } from '../composables/useDetail';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import {
  formatBytes,
  formatCount,
  formatDateTime,
  formatDuration,
  resolutionLabel,
} from '../utils/format';
import CommentSection from '../components/CommentSection.vue';
import ErrorState from '../components/ErrorState.vue';
import LoadingState from '../components/LoadingState.vue';
import ScenePreview from '../components/ScenePreview.vue';
import TypeBadge from '../components/TypeBadge.vue';
import UpCard from '../components/UpCard.vue';
import VideoPlayer from '../components/VideoPlayer.vue';

const props = defineProps<{ type: 'video' | 'bangumi' }>();
const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id ?? ''));

const { detail, error, loading, reload } = useDetail(() => props.type, id);
const media = computed<VideoDetail | null>(() => {
  const value = detail.value;
  return value && (value.type === 'video' || value.type === 'bangumi') ? (value as VideoDetail) : null;
});

useDocumentTitle(() =>
  error.value
    ? error.value.kind === 'schema_mismatch' ? '数据契约不兼容' : '内容不存在'
    : media.value?.title ?? (props.type === 'video' ? '视频' : '番剧'),
);

const fatalError = ref<AppError | null>(null);
const retryTick = ref(0);
const pageError = computed(() => error.value ?? fatalError.value);

watch(
  [() => props.type, id],
  () => {
    fatalError.value = null;
  },
);

function parseQueryPart(): number | null {
  const raw = route.query.part;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  return Number(value);
}

function defaultPartIndex(value: VideoDetail): number {
  const playable = value.parts.findIndex((part) => part.video !== null);
  return playable >= 0 ? playable : 0;
}

function initialPartIndex(value: VideoDetail): number {
  const fromQuery = parseQueryPart();
  if (fromQuery !== null && fromQuery >= 0 && fromQuery < value.parts.length) return fromQuery;
  return defaultPartIndex(value);
}

const selectedIndex = ref(0);
watch(
  media,
  (value) => {
    selectedIndex.value = value ? initialPartIndex(value) : 0;
  },
  { immediate: true },
);

watch(
  () => route.query.part,
  () => {
    const value = media.value;
    if (!value) return;
    const next = initialPartIndex(value);
    if (selectedIndex.value !== next) selectedIndex.value = next;
  },
);

const selectedPart = computed<VideoPart | null>(() => media.value?.parts[selectedIndex.value] ?? null);
const selectedPartTitle = computed(() => {
  const part = selectedPart.value;
  if (!part) return '';
  const short = partShortLabel(selectedIndex.value);
  const title = displayPartTitle(part, selectedIndex.value);
  return title === short ? short : `${short} · ${title}`;
});

function selectPart(index: number): void {
  const value = media.value;
  if (!value || index < 0 || index >= value.parts.length) return;
  selectedIndex.value = index;
  const query = { ...route.query };
  if (index === defaultPartIndex(value)) delete query.part;
  else query.part = String(index);
  void router.replace({ query });
}

function partShortLabel(index: number): string {
  return media.value?.type === 'bangumi' ? `EP${index + 1}` : `P${index + 1}`;
}

/** 若分P标题本身已带 "P1 ·" 前缀，避免与短标签重复显示。 */
function displayPartTitle(part: VideoPart, index: number): string {
  const short = partShortLabel(index);
  const title = part.title.trim();
  if (!title) return short;
  const prefix = new RegExp(`^${short}(?:\\s*[·:：-]\\s*|\\s+)`);
  const stripped = title.replace(prefix, '').trim();
  return stripped || short;
}

const videoSrc = computed(() => mediaUrl(selectedPart.value?.video?.path));
const poster = computed(() => mediaUrl(media.value?.cover));
const hasDanmaku = computed(() => Boolean(selectedPart.value?.danmaku));
const playerEmptyText = computed(() => {
  const part = selectedPart.value;
  if (!part) return '该条目没有可播放的分P。';
  if (part.status === 'failed') return `本分P保存失败：${part.error || '未知错误'}`;
  if (!part.video) return '本分P没有保存视频文件，但仍可查看弹幕日志。';
  return '当前没有可播放的视频。';
});

const danmakuItems = ref<DanmakuItem[]>([]);
const danmakuLoading = ref(false);
const danmakuError = ref<string | null>(null);
let danmakuSequence = 0;

async function loadDanmaku(part: VideoPart | null): Promise<void> {
  const current = ++danmakuSequence;
  danmakuItems.value = [];
  danmakuError.value = null;
  const value = media.value;
  if (!part || !part.danmaku || !value) {
    danmakuLoading.value = false;
    return;
  }
  danmakuLoading.value = true;
  try {
    const file = await fetchDanmaku(part.danmaku, value.type, value.id, part.index);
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
  [selectedPart, () => media.value?.id, () => media.value?.type],
  () => {
    void loadDanmaku(selectedPart.value);
  },
  { immediate: true },
);

const up = computed(() => media.value?.up ?? null);
const upName = computed(() => up.value?.name?.trim() || '未知 UP 主');
const upAvatar = computed(() => {
  const value = up.value;
  if (!value || !media.value) return null;
  return media.value.members[String(value.uid)]?.avatar ?? null;
});

const selectedPartMeta = computed(() => {
  const part = selectedPart.value;
  if (!part || !part.video) return '';
  const parts = [part.video.quality, resolutionLabel(part.video.width, part.video.height), formatBytes(part.video.size)].filter(Boolean);
  return parts.join(' · ');
});

function onFatal(appError: AppError): void {
  fatalError.value = appError;
}

function handleRetry(): void {
  fatalError.value = null;
  retryTick.value += 1;
  void reload();
}
</script>

<template>
  <div class="media-view page">
    <div class="container">
      <LoadingState v-if="loading" variant="detail" />

      <ErrorState
        v-else-if="pageError"
        :error="pageError"
        :context="props.type === 'video' ? '视频' : '番剧'"
        @retry="handleRetry"
      />

      <template v-else-if="media">
        <RouterLink to="/" class="back-link">
          <span aria-hidden="true">←</span> 返回资料库
        </RouterLink>

        <header class="detail-head">
          <div class="detail-head__badges">
            <TypeBadge :type="media.type" />
            <span v-if="media.status === 'partial'" class="status-pill status-pill--partial">部分保存</span>
            <span v-else class="status-pill status-pill--ok">已保存</span>
            <span class="detail-head__saved">保存于 {{ formatDateTime(media.saved_at) }}</span>
          </div>
          <h1>{{ media.title }}</h1>
          <div class="detail-head__meta">
            <span>UP {{ upName }}</span>
            <span>发布于 {{ formatDateTime(media.meta.publish_time) }}</span>
            <span>{{ formatCount(media.meta.view_count) }} 播放</span>
            <span>{{ formatCount(media.meta.like_count) }} 点赞</span>
            <span>{{ formatCount(media.meta.comment_count) }} 评论</span>
          </div>
        </header>

        <div v-if="media.status === 'partial'" class="partial-banner media-partial" role="status">
          <span aria-hidden="true">⚠</span>
          <p>
            <strong>部分内容保存失败。</strong>
            该条目状态为 partial，失败的分P/剧集不会影响其他已保存内容，可在下方分P列表查看具体状态。
          </p>
        </div>

        <div class="media-layout">
          <div class="media-main">
            <section class="player-card surface" aria-label="视频播放器">
              <div v-if="media.parts.length" class="parts-bar">
                <div class="parts-bar__head">
                  <h2>{{ media.type === 'bangumi' ? '选集' : '分P列表' }}</h2>
                  <span>{{ media.parts.length }} 个{{ media.type === 'bangumi' ? '剧集' : '分P' }}</span>
                </div>
                <div class="part-pills" role="tablist" :aria-label="media.type === 'bangumi' ? '剧集列表' : '分P列表'">
                  <button
                    v-for="(part, index) in media.parts"
                    :key="part.index"
                    type="button"
                    role="tab"
                    class="part-pill"
                    :class="{ 'is-active': selectedIndex === index, 'is-failed': part.status === 'failed' }"
                    :aria-selected="selectedIndex === index"
                    @click="selectPart(index)"
                  >
                    <span class="part-pill__index">{{ partShortLabel(index) }}</span>
                    <span v-if="displayPartTitle(part, index) !== partShortLabel(index)" class="part-pill__title">
                      {{ displayPartTitle(part, index) }}
                    </span>
                    <span class="part-pill__duration">{{ formatDuration(part.duration_ms) }}</span>
                    <span v-if="part.status === 'failed'" class="part-pill__flag">失败</span>
                  </button>
                </div>
              </div>
              <div v-else class="parts-empty">该条目没有分P / 剧集信息。</div>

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
                v-if="selectedPart && (selectedPart.status !== 'ok' || selectedPart.error)"
                class="part-warning"
                :class="{ 'part-warning--failed': selectedPart.status === 'failed' }"
                role="status"
              >
                <strong>{{ selectedPart.status === 'failed' ? '当前分P保存失败' : '当前分P部分保存' }}</strong>
                <p>{{ selectedPart.error || '该分P的状态为 partial，可能缺少视频、弹幕或场景图。' }}</p>
              </div>

              <div v-if="selectedPart" class="part-info">
                <div class="part-info__title">
                  <span>{{ selectedPartTitle }}</span>
                  <span class="part-info__duration">{{ formatDuration(selectedPart.duration_ms) }}</span>
                </div>
                <div v-if="selectedPartMeta || selectedPart.video" class="part-info__chips">
                  <span v-if="selectedPartMeta" class="chip">{{ selectedPartMeta }}</span>
                  <span v-if="selectedPart.video?.mime" class="chip">{{ selectedPart.video.mime }}</span>
                  <span class="chip">弹幕文件：{{ selectedPart.danmaku ? '已保存' : '未保存' }}</span>
                  <span class="chip">场景图：{{ selectedPart.scenes ? '已保存' : '未保存' }}</span>
                </div>
              </div>
            </section>

            <ScenePreview v-if="selectedPart?.scenes" :scenes="selectedPart.scenes" class="scene-wrap" />

            <section v-if="media.meta.description || media.meta.tags.length" class="about-card surface">
              <h2>简介</h2>
              <p v-if="media.meta.description" class="about-desc">{{ media.meta.description }}</p>
              <p v-else class="about-desc about-desc--empty">暂无简介。</p>
              <div v-if="media.meta.tags.length" class="tag-list">
                <span v-for="tag in media.meta.tags" :key="tag" class="tag"># {{ tag }}</span>
              </div>
            </section>
          </div>

          <aside class="media-side">
            <UpCard
              :name="upName"
              :uid="up?.uid ?? null"
              :avatar="upAvatar"
              :label="media.type === 'bangumi' ? '番剧 UP 主' : 'UP 主'"
            />

            <section class="info-card surface">
              <h2>保存信息</h2>
              <dl class="info-list">
                <div>
                  <dt>保存时间</dt>
                  <dd>{{ formatDateTime(media.saved_at) }}</dd>
                </div>
                <div>
                  <dt>发布时间</dt>
                  <dd>{{ formatDateTime(media.meta.publish_time) }}</dd>
                </div>
                <div>
                  <dt>视频时长</dt>
                  <dd>{{ formatDuration(media.meta.duration_ms) }}</dd>
                </div>
                <div>
                  <dt>播放 / 点赞</dt>
                  <dd>{{ formatCount(media.meta.view_count) }} / {{ formatCount(media.meta.like_count) }}</dd>
                </div>
                <div>
                  <dt>评论数</dt>
                  <dd>{{ formatCount(media.meta.comment_count) }}</dd>
                </div>
                <div>
                  <dt>类型</dt>
                  <dd>{{ media.type === 'bangumi' ? '番剧' : '视频' }}</dd>
                </div>
              </dl>
            </section>
          </aside>
        </div>

        <div class="comments-wrap">
          <CommentSection
            :key="`comments-${retryTick}`"
            :path="media.comments"
            :type="media.type"
            :id="media.id"
            @fatal="onFatal"
          />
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
  margin-left: 2px;
  color: var(--text-muted);
  font-size: 12.5px;
}

.detail-head h1 {
  max-width: 980px;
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

.media-partial {
  margin-bottom: 18px;
}

.media-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 22px;
  align-items: start;
}

.media-main {
  min-width: 0;
}

.player-card {
  overflow: hidden;
  border-radius: var(--radius-lg);
}

.parts-bar {
  padding: 14px 16px 13px;
  border-bottom: 1px solid var(--border);
}

.parts-bar__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 9px;
}

.parts-bar__head h2 {
  font-size: 15px;
  font-weight: 750;
}

.parts-bar__head span {
  color: var(--text-muted);
  font-size: 12px;
}

.part-pills {
  display: flex;
  gap: 8px;
  padding-bottom: 2px;
  overflow-x: auto;
  scrollbar-width: thin;
}

.part-pill {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 7px;
  max-width: 290px;
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  color: var(--text-soft);
  font-size: 12.5px;
  line-height: 1.4;
  text-align: left;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.part-pill:hover {
  border-color: var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text);
}

.part-pill.is-active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent-strong);
  box-shadow: 0 0 0 2px rgba(255, 90, 0, 0.08);
}

.part-pill.is-failed:not(.is-active) {
  border-color: #f3d0d0;
  background: #fff8f8;
}

.part-pill__index {
  flex: none;
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 800;
}

.part-pill__title {
  overflow: hidden;
  max-width: 170px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.part-pill__duration {
  flex: none;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
}

.part-pill__flag {
  flex: none;
  padding: 1px 5px;
  border-radius: 4px;
  background: #fde8e8;
  color: #b42318;
  font-size: 10px;
  font-weight: 700;
}

.parts-empty {
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 13px;
}

.part-warning {
  margin: 0;
  padding: 11px 16px;
  border-top: 1px solid #f6d9a8;
  background: #fff9ee;
  color: #8a4b06;
  font-size: 13px;
  line-height: 1.6;
}

.part-warning strong {
  font-weight: 750;
}

.part-warning p {
  margin: 2px 0 0;
}

.part-warning--failed {
  border-top-color: #f3c7c7;
  background: #fff5f5;
  color: #a1281f;
}

.part-info {
  padding: 12px 16px 14px;
  border-top: 1px solid var(--border);
}

.part-info__title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.part-info__duration {
  flex: none;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 500;
}

.part-info__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.scene-wrap {
  margin-top: 16px;
}

.about-card {
  margin-top: 16px;
  padding: 18px 20px;
  border-radius: var(--radius-lg);
}

.about-card h2,
.info-card h2 {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 750;
  letter-spacing: 0.01em;
}

.about-desc {
  margin: 0;
  color: var(--text-soft);
  font-size: 14px;
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.about-desc--empty {
  color: var(--text-muted);
}

.about-card .tag-list {
  margin-top: 13px;
}

.media-side {
  position: sticky;
  top: 84px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.info-card {
  padding: 18px;
}

.info-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 0;
}

.info-list > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 14px;
  font-size: 12.5px;
  line-height: 1.6;
}

.info-list dt {
  flex: none;
  color: var(--text-muted);
}

.info-list dd {
  margin: 0;
  color: var(--text-soft);
  font-weight: 600;
  text-align: right;
  overflow-wrap: anywhere;
}

.comments-wrap {
  max-width: 940px;
  margin-top: 24px;
}

@media (max-width: 980px) {
  .media-layout {
    grid-template-columns: 1fr;
  }

  .media-side {
    position: static;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .detail-head h1 {
    font-size: 23px;
  }

  .media-side {
    grid-template-columns: 1fr;
  }

  .parts-bar {
    padding: 12px 12px 11px;
  }

  .part-info {
    padding: 11px 12px 13px;
  }
}
</style>
