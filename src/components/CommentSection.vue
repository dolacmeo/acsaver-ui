<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { fetchComments } from '../api/client';
import { toAppError, type AppError } from '../api/errors';
import type { CommentsFile, SaverType } from '../api/types';
import { formatCount } from '../utils/format';
import CommentItem from './CommentItem.vue';
import EmptyState from './EmptyState.vue';
import ErrorState from './ErrorState.vue';
import LoadingState from './LoadingState.vue';

const props = defineProps<{
  path: string | null;
  type: SaverType;
  id: string;
}>();

const emit = defineEmits<{ (event: 'fatal', error: AppError): void }>();

const data = ref<CommentsFile | null>(null);
const loading = ref(false);
const error = ref<AppError | null>(null);
let sequence = 0;

async function load(): Promise<void> {
  const current = ++sequence;
  data.value = null;
  error.value = null;
  if (!props.path) {
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const result = await fetchComments(props.path, props.type, props.id);
    if (current !== sequence) return;
    data.value = result;
  } catch (cause) {
    if (current !== sequence) return;
    const appError = toAppError(cause);
    if (appError.kind === 'schema_mismatch') {
      emit('fatal', appError);
    } else {
      error.value = appError;
    }
  } finally {
    if (current === sequence) loading.value = false;
  }
}

watch(
  () => [props.path, props.type, props.id] as const,
  () => {
    void load();
  },
  { immediate: true },
);

const hotIds = computed(() => new Set((data.value?.hot ?? []).map((entry) => entry.id)));
const rootOnly = computed(() => (data.value?.root ?? []).filter((entry) => !hotIds.value.has(entry.id)));
const savedCount = computed(() => {
  if (!data.value) return 0;
  return data.value.hot.length + rootOnly.value.length + Object.values(data.value.sub).reduce((n, list) => n + list.length, 0);
});
const hasAny = computed(() => savedCount.value > 0);
const totalLabel = computed(() => {
  const total = data.value?.total ?? 0;
  return total > 0 ? total : savedCount.value;
});
</script>

<template>
  <section class="comments surface" aria-labelledby="comments-heading">
    <header class="comments__head">
      <div class="comments__title-wrap">
        <h2 id="comments-heading">评论</h2>
        <span v-if="data" class="comments__count">{{ formatCount(totalLabel) }} 条</span>
      </div>
      <span v-if="data && savedCount < (data.total ?? 0)" class="comments__hint">
        已保存 {{ formatCount(savedCount) }} 条，接口总数 {{ formatCount(data.total) }} 条
      </span>
    </header>

    <div v-if="!path" class="comments__state">
      <EmptyState compact title="未保存评论" description="该内容的详情里 comments 为 null，保存时可能未抓取评论。" />
    </div>

    <div v-else-if="loading" class="comments__state">
      <LoadingState variant="compact" label="正在加载评论…" />
    </div>

    <div v-else-if="error" class="comments__state">
      <ErrorState compact :error="error" context="评论" :home-link="false" @retry="load" />
    </div>

    <div v-else-if="data && !hasAny" class="comments__state">
      <EmptyState compact title="暂无已保存的评论" description="评论文件存在，但 hot / root / sub 中还没有内容。" />
    </div>

    <template v-else-if="data">
      <div v-if="data.hot.length" class="comments__group">
        <h3 class="comments__group-title">
          <span class="comments__flame" aria-hidden="true">🔥</span>
          热门评论
        </h3>
        <div class="comments__list">
          <CommentItem v-for="comment in data.hot" :key="`hot-${comment.id}`" :comment="comment" :sub="data.sub" />
        </div>
      </div>

      <div v-if="rootOnly.length" class="comments__group">
        <h3 class="comments__group-title">
          {{ data.hot.length ? '全部评论' : '评论列表' }}
        </h3>
        <div class="comments__list">
          <CommentItem v-for="comment in rootOnly" :key="`root-${comment.id}`" :comment="comment" :sub="data.sub" />
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.comments {
  padding: 22px 24px 24px;
  border-radius: var(--radius-lg);
}

.comments__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
}

.comments__title-wrap {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.comments__title-wrap h2 {
  font-size: 19px;
  font-weight: 800;
}

.comments__count {
  color: var(--text-muted);
  font-size: 12.5px;
  font-weight: 600;
}

.comments__hint {
  color: var(--text-muted);
  font-size: 12px;
}

.comments__state {
  margin-top: 18px;
}

.comments__group {
  margin-top: 20px;
}

.comments__group + .comments__group {
  padding-top: 18px;
  border-top: 1px dashed var(--border);
}

.comments__group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 14px;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 750;
  letter-spacing: 0.02em;
}

.comments__flame {
  font-size: 14px;
}

.comments__list {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

@media (max-width: 640px) {
  .comments {
    padding: 16px 14px 18px;
  }
}
</style>
