<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchDetail, fetchShard } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { ShardItem } from '../api/types';
import { formatCount } from '../utils/format';
import { useDocumentTitle } from '../composables/useDocumentTitle';

interface Row { item: ShardItem; detail: Record<string, any> | null }
useDocumentTitle(() => 'AcFun近期保存番剧');
const rows = ref<Row[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);

function coverOf(row: Row): string {
  const d = row.detail ?? {};
  return mediaUrl((d.cover as string | null) ?? row.item.cover) ?? '/acassets/img/default_cover.png';
}
function titleOf(row: Row): string { return row.item.title; }
function latestOf(row: Row): string {
  const parts = (row.detail?.parts ?? []) as Array<{ title?: string }>;
  return parts.length ? `共 ${parts.length} 集 · ${parts[0]?.title ?? ''}` : '番剧';
}

onMounted(async () => {
  try {
    const shard = await fetchShard('bangumi');
    rows.value = shard.items.map((item) => ({ item, detail: null }));
    const details = await Promise.all(shard.items.map((item) => fetchDetail('bangumi', item.id).catch(() => null)));
    rows.value = shard.items.map((item, i) => ({ item, detail: details[i] as Record<string, any> | null }));
  } catch (cause) { error.value = cause instanceof Error ? cause.message : String(cause); }
  finally { loading.value = false; }
});
</script>

<template>
  <div class="ac-bangumi-list">
    <div id="bangumiList">
      <div v-if="loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
      <div v-else-if="error" class="ac-rank-error">加载失败：{{ error }}</div>
      <div v-else class="ac-mod-list">
        <ul class="ac-mod-ul">
          <li v-for="row in rows" :key="row.item.id" class="ac-mod-li" :data-aid="row.item.id">
            <RouterLink class="ac-mod-link" :to="`/bangumi/${encodeURIComponent(row.item.id)}`">
              <div class="ac-mod-cover-wrap">
                <img class="ac-mod-cover" :src="coverOf(row)" :alt="titleOf(row)" @error="($event.target as HTMLImageElement).src = '/acassets/img/default_cover.png'" />
                <div class="ac-mod-cover-stats ac-mod-cover-icon-zhuifan">{{ formatCount(Number(row.item.summary?.parts ?? 0)) }}</div>
              </div>
              <div class="ac-mod-title" :title="titleOf(row)">
                <span>{{ titleOf(row) }}</span><br /><em>{{ latestOf(row) }}</em>
              </div>
            </RouterLink>
          </li>
        </ul>
        <div v-if="!rows.length" class="ac-rank-empty">还没有保存任何番剧</div>
      </div>
    </div>
  </div>
</template>
