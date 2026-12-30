<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { fetchIndex, fetchShard } from '../api/client';
import { toAppError, type AppError } from '../api/errors';
import { SAVER_TYPES, type LibraryIndex, type SaverType, type Shard, type ShardItem } from '../api/types';
import { useDocumentTitle } from '../composables/useDocumentTitle';
import { formatDateTime, typeLabel } from '../utils/format';
import EmptyState from '../components/EmptyState.vue';
import ErrorState from '../components/ErrorState.vue';
import LibraryCard from '../components/LibraryCard.vue';
import LoadingState from '../components/LoadingState.vue';
import TypeIcon from '../components/TypeIcon.vue';

type TypeFilter = SaverType | 'all';
type SortMode = 'recent' | 'oldest' | 'title';

const route = useRoute();
const router = useRouter();
useDocumentTitle(() => '资料库');

function queryString(key: string): string {
  const value = route.query[key];
  return typeof value === 'string' ? value : '';
}
function isTypeFilter(value: string): value is TypeFilter {
  return value === 'all' || (SAVER_TYPES as readonly string[]).includes(value);
}

const activeType = computed<TypeFilter>(() => {
  const value = queryString('type');
  return isTypeFilter(value) ? value : 'all';
});
const sortMode = computed<SortMode>(() => {
  const value = queryString('sort');
  return value === 'oldest' || value === 'title' ? value : 'recent';
});
const searchQuery = ref(queryString('q'));
watch(
  () => queryString('q'),
  (value) => {
    if (value !== searchQuery.value) searchQuery.value = value;
  },
);

const index = ref<LibraryIndex | null>(null);
const indexError = ref<AppError | null>(null);
const indexLoading = ref(true);
const shards = reactive<Partial<Record<SaverType, Shard>>>({});
const shardLoading = reactive<Record<SaverType, boolean>>({
  video: false,
  bangumi: false,
  article: false,
  moment: false,
  live: false,
  member: false,
});
const shardErrors = reactive<Partial<Record<SaverType, AppError | null>>>({});
let indexSequence = 0;
const shardSequence: Record<SaverType, number> = { video: 0, bangumi: 0, article: 0, moment: 0, live: 0, member: 0 };

async function loadIndex(): Promise<void> {
  const current = ++indexSequence;
  indexLoading.value = true;
  indexError.value = null;
  try {
    const next = await fetchIndex();
    if (current !== indexSequence) return;
    index.value = next;
  } catch (cause) {
    if (current !== indexSequence) return;
    index.value = null;
    indexError.value = toAppError(cause);
  } finally {
    if (current === indexSequence) indexLoading.value = false;
  }
}

async function ensureShard(type: SaverType, force = false): Promise<void> {
  const idx = index.value;
  if (!idx) return;
  if (!force && shards[type]) return;
  if (idx.counts[type] === 0) {
    shards[type] = { schema: 1, type, updated_at: idx.updated_at, items: [] };
    return;
  }
  if (force) delete shards[type];
  const current = ++shardSequence[type];
  shardLoading[type] = true;
  shardErrors[type] = null;
  try {
    const next = await fetchShard(type);
    if (current !== shardSequence[type]) return;
    shards[type] = next;
  } catch (cause) {
    if (current !== shardSequence[type]) return;
    shardErrors[type] = toAppError(cause);
  } finally {
    if (current === shardSequence[type]) shardLoading[type] = false;
  }
}

const baseTypes = computed<SaverType[]>(() =>
  activeType.value === 'all' ? [...SAVER_TYPES] : [activeType.value],
);
const neededTypes = computed<SaverType[]>(() => {
  const idx = index.value;
  if (!idx) return [];
  return baseTypes.value.filter((type) => idx.counts[type] > 0);
});

async function ensureShardsForActive(): Promise<void> {
  await Promise.all(neededTypes.value.map((type) => ensureShard(type)));
}

watch(
  [index, activeType],
  () => {
    void ensureShardsForActive();
  },
  { immediate: true },
);

const totalCount = computed(() => {
  const idx = index.value;
  if (!idx) return 0;
  return SAVER_TYPES.reduce((sum, type) => sum + idx.counts[type], 0);
});

const loadedItems = computed<ShardItem[]>(() => {
  const result: ShardItem[] = [];
  for (const type of baseTypes.value) {
    const shard = shards[type];
    if (shard) result.push(...shard.items);
  }
  return result;
});

const filteredItems = computed<ShardItem[]>(() => {
  const keyword = searchQuery.value.trim().toLowerCase();
  let items = loadedItems.value;
  if (keyword) {
    items = items.filter((item) => {
      const title = item.title.toLowerCase();
      const upName = (item.up?.name ?? '').toLowerCase();
      return title.includes(keyword) || upName.includes(keyword);
    });
  }
  const sorted = [...items];
  if (sortMode.value === 'title') {
    sorted.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN') || b.saved_at - a.saved_at);
  } else if (sortMode.value === 'oldest') {
    sorted.sort((a, b) => a.saved_at - b.saved_at || a.id.localeCompare(b.id));
  } else {
    sorted.sort((a, b) => b.saved_at - a.saved_at || b.id.localeCompare(a.id));
  }
  return sorted;
});

const visibleCount = ref(60);
const visibleItems = computed(() => filteredItems.value.slice(0, visibleCount.value));
const hasMore = computed(() => filteredItems.value.length > visibleCount.value);
watch([searchQuery, activeType, sortMode], () => {
  visibleCount.value = 60;
});

const anyShardLoading = computed(() => neededTypes.value.some((type) => shardLoading[type]));
const initialShardLoading = computed(() => anyShardLoading.value && loadedItems.value.length === 0);

const activeErrors = computed(() =>
  baseTypes.value
    .filter((type) => Boolean(shardErrors[type]))
    .map((type) => ({ type, error: shardErrors[type] as AppError })),
);
const schemaError = computed<AppError | null>(() => {
  for (const type of baseTypes.value) {
    const error = shardErrors[type];
    if (error?.kind === 'schema_mismatch') return error;
  }
  return null;
});

function retryActiveShards(): void {
  for (const type of neededTypes.value) void ensureShard(type, true);
}

let searchTimer: ReturnType<typeof setTimeout> | undefined;
function clearSearchTimer(): void {
  if (searchTimer !== undefined) {
    clearTimeout(searchTimer);
    searchTimer = undefined;
  }
}
function buildQuery(type: TypeFilter, q: string, sort: SortMode): Record<string, string> {
  const query: Record<string, string> = {};
  if (type !== 'all') query.type = type;
  const trimmed = q.trim();
  if (trimmed) query.q = trimmed;
  if (sort !== 'recent') query.sort = sort;
  return query;
}
function applyQuery(type: TypeFilter, q: string, sort: SortMode): void {
  clearSearchTimer();
  void router.replace({ path: '/', query: buildQuery(type, q, sort) });
}
function setType(type: TypeFilter): void {
  applyQuery(type, searchQuery.value, sortMode.value);
}
function setSort(event: Event): void {
  const value = (event.target as HTMLSelectElement).value;
  const next: SortMode = value === 'oldest' || value === 'title' ? value : 'recent';
  applyQuery(activeType.value, searchQuery.value, next);
}
function onSearchInput(): void {
  clearSearchTimer();
  searchTimer = setTimeout(() => {
    searchTimer = undefined;
    void router.replace({ path: '/', query: buildQuery(activeType.value, searchQuery.value, sortMode.value) });
  }, 240);
}
function clearFilters(): void {
  searchQuery.value = '';
  applyQuery('all', '', 'recent');
}
onBeforeUnmount(clearSearchTimer);

void loadIndex();
</script>

<template>
  <div class="home page">
    <div class="container">
      <section class="hero surface" aria-labelledby="home-title">
        <div class="hero__copy">
          <p class="hero__eyebrow">LOCAL ARCHIVE · 只读资料库</p>
          <h1 id="home-title">把喜欢的内容，安静地留在本地。</h1>
          <p class="hero__desc">
            浏览已保存的视频、番剧、文章、动态、直播回放与 UP 主资料。所有数据来自同源
            <code>/data</code> 与 <code>/media</code>，不发起下载，也不需要登录。
          </p>
        </div>
        <div class="hero__stats">
          <div class="hero-stat">
            <span>已保存内容</span>
            <strong>{{ indexLoading ? '—' : totalCount }}</strong>
          </div>
          <div class="hero-stat">
            <span>最近更新</span>
            <strong class="hero-stat__time">{{ index ? formatDateTime(index.updated_at) : '—' }}</strong>
          </div>
        </div>
      </section>

      <div v-if="indexLoading" class="home__loading">
        <LoadingState variant="grid" :count="6" />
      </div>

      <ErrorState
        v-else-if="indexError"
        :error="indexError"
        context="资料库首页"
        :home-link="false"
        @retry="loadIndex"
      />

      <template v-else-if="index">
        <section class="toolbar surface" aria-label="资料库筛选与搜索">
          <div class="filter-row">
            <div class="filter-pills" role="group" aria-label="按类型筛选">
              <button
                type="button"
                class="filter-pill"
                :class="{ 'is-active': activeType === 'all' }"
                :aria-pressed="activeType === 'all'"
                @click="setType('all')"
              >
                全部
                <span class="filter-pill__count">{{ totalCount }}</span>
              </button>
              <button
                v-for="type in SAVER_TYPES"
                :key="type"
                type="button"
                class="filter-pill"
                :class="[`type-${type}`, { 'is-active': activeType === type }]"
                :aria-pressed="activeType === type"
                @click="setType(type)"
              >
                <TypeIcon :type="type" :size="14" />
                {{ typeLabel(type) }}
                <span class="filter-pill__count">{{ index.counts[type] }}</span>
              </button>
            </div>

            <label class="sort-control">
              <span>排序</span>
              <select :value="sortMode" aria-label="排序方式" @change="setSort">
                <option value="recent">最近保存</option>
                <option value="oldest">最早保存</option>
                <option value="title">按标题</option>
              </select>
            </label>
          </div>

          <div class="search-row">
            <label class="search-box">
              <span class="sr-only">搜索标题或 UP 主</span>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m15.5 15.5 4.5 4.5" />
              </svg>
              <input
                v-model="searchQuery"
                type="search"
                placeholder="搜索标题或 UP 主…"
                autocomplete="off"
                spellcheck="false"
                @input="onSearchInput"
              />
              <button
                v-if="searchQuery"
                type="button"
                class="search-clear"
                aria-label="清空搜索"
                @click="clearFilters"
              >
                ×
              </button>
            </label>
            <p class="result-summary" aria-live="polite">
              <template v-if="searchQuery.trim()">搜索 “{{ searchQuery.trim() }}”</template>
              <template v-else>按类型浏览，或输入关键词查找</template>
            </p>
          </div>
        </section>

        <div v-if="schemaError" class="home__state">
          <ErrorState
            :error="schemaError"
            context="资料库分片"
            :home-link="false"
            @retry="retryActiveShards"
          />
        </div>

        <template v-else>
          <div v-if="activeErrors.length" class="shard-errors" role="alert">
            <div class="shard-errors__text">
              <strong>部分分片加载失败</strong>
              <p>
                <template v-for="(item, i) in activeErrors" :key="item.type">
                  <span v-if="i > 0">；</span>{{ typeLabel(item.type) }}：{{ item.error.message }}
                </template>
              </p>
            </div>
            <button type="button" class="btn btn--ghost btn--sm" @click="retryActiveShards">重试</button>
          </div>

          <div v-if="totalCount === 0" class="home__state">
            <EmptyState
              title="资料库还是空的"
              description="还没有保存任何内容。先通过 acfunsdk 的 Python API 或 CLI 保存视频、番剧、文章、动态、直播或 UP 主，再回到这里浏览。"
            >
              <button type="button" class="btn btn--ghost btn--sm" @click="loadIndex">重新加载</button>
            </EmptyState>
          </div>

          <div v-else-if="initialShardLoading" class="home__state">
            <LoadingState variant="grid" :count="6" />
          </div>

          <template v-else>
            <p v-if="anyShardLoading" class="loading-note" role="status">
              <span class="mini-spinner" aria-hidden="true"></span>
              正在加载其余分片…
            </p>

            <div v-if="filteredItems.length === 0" class="home__state">
              <EmptyState
                :title="searchQuery.trim() ? '没有找到匹配的内容' : '当前分类还没有内容'"
                :description="searchQuery.trim() ? '试试更换关键词，或清空搜索与类型筛选。' : '当前筛选下没有可显示的条目。'"
              >
                <button type="button" class="btn btn--ghost btn--sm" @click="clearFilters">清空筛选</button>
              </EmptyState>
            </div>

            <template v-else>
              <div class="result-head">
                <p>
                  共 <strong>{{ filteredItems.length }}</strong> 条
                  <template v-if="searchQuery.trim()">匹配 “{{ searchQuery.trim() }}”</template>
                </p>
                <span>{{ sortMode === 'recent' ? '按最近保存排序' : sortMode === 'oldest' ? '按最早保存排序' : '按标题排序' }} · 只读展示</span>
              </div>

              <div class="library-grid">
                <LibraryCard
                  v-for="item in visibleItems"
                  :key="`${item.type}-${item.id}`"
                  :item="item"
                />
              </div>

              <div v-if="hasMore" class="load-more">
                <button type="button" class="btn btn--ghost" @click="visibleCount += 60">
                  加载更多（还有 {{ filteredItems.length - visibleCount }} 条）
                </button>
              </div>
            </template>
          </template>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.hero {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 28px;
  overflow: hidden;
  padding: 34px 36px;
  border-radius: var(--radius-xl);
  background:
    radial-gradient(520px 260px at 94% 4%, rgba(255, 138, 61, 0.24), transparent 65%),
    linear-gradient(135deg, #ffffff 0%, #fff8f2 58%, #fff1e5 100%);
  box-shadow: var(--shadow-sm);
}

.hero::before {
  content: '';
  position: absolute;
  top: 0;
  left: 36px;
  width: 64px;
  height: 4px;
  border-radius: 0 0 4px 4px;
  background: var(--accent);
}

.hero__copy {
  max-width: 680px;
}

.hero__eyebrow {
  margin: 0;
  color: var(--accent-strong);
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.13em;
}

.hero h1 {
  margin-top: 12px;
  font-size: clamp(25px, 3.2vw, 36px);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.25;
}

.hero__desc {
  max-width: 620px;
  margin-top: 12px;
  color: var(--text-soft);
  font-size: 14px;
  line-height: 1.75;
}

.hero__desc code {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(255, 90, 0, 0.09);
  color: var(--accent-strong);
  font-family: var(--font-mono);
  font-size: 12.5px;
}

.hero__stats {
  display: flex;
  flex: none;
  gap: 12px;
}

.hero-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 126px;
  padding: 14px 16px;
  border: 1px solid rgba(255, 255, 255, 0.9);
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.72);
  box-shadow: var(--shadow-xs);
}

.hero-stat span {
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 650;
  letter-spacing: 0.04em;
}

.hero-stat strong {
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 27px;
  font-weight: 800;
  line-height: 1.15;
}

.hero-stat strong.hero-stat__time {
  font-size: 13px;
  line-height: 1.5;
  letter-spacing: -0.02em;
}

.home__loading,
.home__state {
  margin-top: 24px;
}

.toolbar {
  margin-top: 22px;
  padding: 18px 20px;
  border-radius: var(--radius-lg);
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 34px;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-elevated);
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 650;
  line-height: 1.3;
  white-space: nowrap;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.filter-pill:hover {
  border-color: var(--border-strong);
  color: var(--text);
}

.filter-pill.is-active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent-strong);
  box-shadow: 0 0 0 3px rgba(255, 90, 0, 0.08);
}

.filter-pill[class*='type-'].is-active {
  border-color: var(--type-color);
  background: var(--type-soft);
  color: var(--type-color);
  box-shadow: none;
}

.filter-pill__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 19px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--bg-inset);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 700;
}

.filter-pill.is-active .filter-pill__count {
  background: rgba(255, 90, 0, 0.14);
  color: var(--accent-strong);
}

.filter-pill[class*='type-'].is-active .filter-pill__count {
  background: rgba(15, 23, 42, 0.07);
  color: var(--type-color);
}

.sort-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text-muted);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.sort-control select {
  height: 34px;
  padding: 0 28px 0 11px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--bg-elevated);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.search-row {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.search-box {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  gap: 9px;
  min-width: 0;
  height: 42px;
  padding: 0 12px 0 13px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
  color: var(--text-muted);
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
}

.search-box:focus-within {
  border-color: var(--accent);
  background: var(--bg-elevated);
  box-shadow: 0 0 0 3px rgba(255, 90, 0, 0.1);
}

.search-box input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font-size: 14px;
}

.search-box input::placeholder {
  color: var(--text-muted);
}

.search-box input::-webkit-search-cancel-button {
  display: none;
}

.search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--bg-inset);
  color: var(--text-soft);
  font-size: 17px;
  line-height: 1;
}

.search-clear:hover {
  background: var(--accent-soft);
  color: var(--accent-strong);
}

.result-summary {
  flex: none;
  margin: 0;
  color: var(--text-muted);
  font-size: 12.5px;
  white-space: nowrap;
}

.shard-errors {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 18px;
  padding: 13px 16px;
  border: 1px solid #f6d9a8;
  border-radius: var(--radius-md);
  background: #fff9ee;
  color: #8a4b06;
  font-size: 13px;
}

.shard-errors__text strong {
  font-weight: 750;
}

.shard-errors__text p {
  margin: 2px 0 0;
  line-height: 1.6;
}

.loading-note {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 16px 0 0;
  color: var(--text-muted);
  font-size: 12.5px;
}

.mini-spinner {
  width: 13px;
  height: 13px;
  border: 2px solid var(--border-strong);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: home-spin 0.75s linear infinite;
}

@keyframes home-spin {
  to {
    transform: rotate(360deg);
  }
}

.result-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 16px;
  margin-top: 22px;
  color: var(--text-muted);
  font-size: 12.5px;
}

.result-head p {
  margin: 0;
  color: var(--text-soft);
  font-size: 13.5px;
}

.result-head strong {
  color: var(--text);
  font-weight: 800;
}

.library-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  margin-top: 14px;
}

.load-more {
  display: flex;
  justify-content: center;
  margin-top: 28px;
}

@media (max-width: 1020px) {
  .hero {
    flex-direction: column;
    align-items: stretch;
  }

  .hero__stats {
    align-self: flex-start;
  }

  .library-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .hero {
    padding: 26px 20px 22px;
  }

  .hero::before {
    left: 20px;
  }

  .hero__stats {
    align-self: stretch;
  }

  .hero-stat {
    flex: 1;
    min-width: 0;
  }

  .toolbar {
    padding: 14px;
  }

  .search-row {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .result-summary {
    white-space: normal;
  }

  .library-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .shard-errors {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
