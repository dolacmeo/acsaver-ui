<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import type { AppError } from '../api/errors';
import type { ArticleDetail } from '../api/types';
import { useDetail } from '../composables/useDetail';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatCount, formatDateTime } from '../utils/format';
import CommentSection from '../components/CommentSection.vue';
import ContractHtml from '../components/ContractHtml.vue';
import ErrorState from '../components/ErrorState.vue';
import ImageGallery from '../components/ImageGallery.vue';
import LoadingState from '../components/LoadingState.vue';
import MediaImage from '../components/MediaImage.vue';
import TypeBadge from '../components/TypeBadge.vue';
import UserAvatar from '../components/UserAvatar.vue';

const props = defineProps<{ type: 'article' | 'moment' }>();
const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));

const { detail, error, loading, reload } = useDetail(() => props.type, id);
const article = computed<ArticleDetail | null>(() => {
  const value = detail.value;
  return value && (value.type === 'article' || value.type === 'moment') ? (value as ArticleDetail) : null;
});

useDocumentTitle(() =>
  error.value
    ? error.value.kind === 'schema_mismatch' ? '数据契约不兼容' : '内容不存在'
    : article.value?.title ?? (props.type === 'article' ? '文章' : '动态'),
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

const up = computed(() => article.value?.up ?? null);
const upName = computed(() => up.value?.name?.trim() || '未知 UP 主');
const upAvatar = computed(() => {
  const value = up.value;
  if (!value || !article.value) return null;
  return article.value.members?.[String(value.uid)]?.avatar ?? null;
});
const upLink = computed(() => {
  const value = up.value;
  if (!value || value.uid === null || value.uid === '') return null;
  return `/member/${encodeURIComponent(String(value.uid))}`;
});
const hasHtml = computed(() => Boolean(article.value?.content.html.trim()));
const hasText = computed(() => Boolean(article.value?.content.text.trim()));
const isMoment = computed(() => props.type === 'moment');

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
  <div class="article-view page">
    <div class="container container--narrow">
      <LoadingState v-if="loading" variant="detail" />

      <ErrorState
        v-else-if="pageError"
        :error="pageError"
        :context="props.type === 'article' ? '文章' : '动态'"
        @retry="handleRetry"
      />

      <template v-else-if="article">
        <RouterLink to="/" class="back-link">
          <span aria-hidden="true">←</span> 返回资料库
        </RouterLink>

        <article class="article-shell surface" :class="{ 'article-shell--moment': isMoment }">
          <header class="article-head">
            <div class="article-head__badges">
              <TypeBadge :type="article.type" />
              <span v-if="article.status === 'partial'" class="status-pill status-pill--partial">部分保存</span>
              <span v-else class="status-pill status-pill--ok">已保存</span>
              <span class="article-head__saved">保存于 {{ formatDateTime(article.saved_at) }}</span>
            </div>

            <h1>{{ article.title }}</h1>

            <div class="article-byline">
              <UserAvatar :src="upAvatar" :name="upName" :size="40" />
              <div class="article-byline__text">
                <RouterLink v-if="upLink" :to="upLink" class="article-byline__name">{{ upName }}</RouterLink>
                <span v-else class="article-byline__name">{{ upName }}</span>
                <span class="article-byline__time">
                  发布于 {{ formatDateTime(article.meta.publish_time) }}
                </span>
              </div>
              <div class="article-stats">
                <span>{{ formatCount(article.meta.view_count) }} 阅读</span>
                <span v-if="article.meta.like_count !== undefined">{{ formatCount(article.meta.like_count) }} 点赞</span>
                <span v-if="article.meta.comment_count !== undefined">{{ formatCount(article.meta.comment_count) }} 评论</span>
              </div>
            </div>

            <div v-if="article.meta.tags.length" class="tag-list article-tags">
              <span v-for="tag in article.meta.tags" :key="tag" class="tag"># {{ tag }}</span>
            </div>
          </header>

          <div v-if="article.status === 'partial'" class="partial-banner article-partial" role="status">
            <span aria-hidden="true">⚠</span>
            <p><strong>部分内容保存失败。</strong> 该条目的状态为 partial，正文、图片或评论可能不完整。</p>
          </div>

          <div v-if="article.cover" class="article-cover">
            <MediaImage :src="article.cover" :alt="`${article.title} 封面`" :type="article.type" eager />
          </div>

          <div class="article-body">
            <ContractHtml v-if="hasHtml" :html="article.content.html" class="rich-content" />
            <p v-else-if="hasText" class="article-fallback">{{ article.content.text }}</p>
            <p v-else class="article-empty">暂无正文内容。</p>
          </div>

          <section v-if="article.images.length" class="article-images" aria-labelledby="article-images-title">
            <div class="section-heading">
              <h2 id="article-images-title">正文图片</h2>
              <span class="section-heading__hint">{{ article.images.length }} 张 · 来自本地媒体目录</span>
            </div>
            <ImageGallery :images="article.images" />
          </section>

          <footer class="article-foot">
            <span>原始链接（仅记录）：</span>
            <code>{{ article.url }}</code>
          </footer>
        </article>

        <div class="comments-wrap">
          <CommentSection
            :key="`comments-${retryTick}`"
            :path="article.comments"
            :type="article.type"
            :id="article.id"
            @fatal="onFatal"
          />
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.article-shell {
  margin-top: 14px;
  padding: 30px 36px 26px;
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-sm);
}

.article-head__badges {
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

.article-head__saved {
  color: var(--text-muted);
  font-size: 12.5px;
}

.article-head h1 {
  margin-top: 14px;
  font-size: clamp(25px, 3.2vw, 34px);
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}

.article-shell--moment .article-head h1 {
  font-size: clamp(23px, 2.8vw, 30px);
}

.article-byline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
  margin-top: 18px;
}

.article-byline__text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.article-byline__name {
  color: var(--text);
  font-size: 14px;
  font-weight: 750;
  line-height: 1.4;
}

a.article-byline__name:hover {
  color: var(--accent-strong);
}

.article-byline__time {
  color: var(--text-muted);
  font-size: 12px;
}

.article-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin-left: auto;
  color: var(--text-muted);
  font-size: 12.5px;
  white-space: nowrap;
}

.article-tags {
  margin-top: 16px;
}

.article-partial {
  margin-top: 18px;
}

.article-cover {
  margin-top: 22px;
  overflow: hidden;
  aspect-ratio: 16 / 7;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-inset);
}

.article-body {
  margin-top: 26px;
}

.article-fallback {
  margin: 0;
  color: var(--text-soft);
  font-size: 15.5px;
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.article-empty {
  margin: 0;
  padding: 28px 18px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 14px;
  text-align: center;
}

.article-images {
  margin-top: 30px;
  padding-top: 22px;
  border-top: 1px solid var(--border);
}

.article-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 8px;
  margin-top: 28px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 12px;
}

.article-foot code {
  color: var(--text-soft);
  font-family: var(--font-mono);
  font-size: 11.5px;
  overflow-wrap: anywhere;
}

.comments-wrap {
  margin-top: 22px;
}

@media (max-width: 720px) {
  .article-shell {
    padding: 20px 16px 20px;
    border-radius: var(--radius-lg);
  }

  .article-stats {
    width: 100%;
    margin-left: 0;
  }

  .article-cover {
    aspect-ratio: 16 / 9;
  }
}
</style>
