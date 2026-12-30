<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { fetchDetail, fetchShard } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { AnyDetail, ShardItem } from '../api/types';
import { formatCount } from '../utils/format';

const props = defineProps<{
  variant: 'video' | 'bangumi' | 'article';
  currentId: string;
}>();

interface Row { item: ShardItem; detail: AnyDetail | null }
const rows = ref<Row[]>([]);
let seq = 0;

const kind = computed<'video' | 'article'>(() => (props.variant === 'article' ? 'article' : 'video'));

async function load() {
  const my = ++seq;
  try {
    const shard = await fetchShard(kind.value);
    const picked = shard.items.filter((item) => String(item.id) !== String(props.currentId)).slice(0, 9);
    const details = await Promise.all(picked.map((item) => fetchDetail(item.type, item.id).catch(() => null)));
    if (my === seq) rows.value = picked.map((item, index) => ({ item, detail: details[index] }));
  } catch {
    if (my === seq) rows.value = [];
  }
}
watch(() => [props.variant, props.currentId], () => { void load(); }, { immediate: true });

function detailOf(row: Row): Record<string, any> { return (row.detail ?? {}) as Record<string, any>; }
function linkOf(row: Row): string { return `/${row.item.type}/${encodeURIComponent(row.item.id)}`; }
function coverOf(row: Row): string {
  return mediaUrl((detailOf(row).cover as string | null) ?? row.item.cover) ?? '/acassets/img/default_cover.png';
}
function upOf(row: Row): { uid?: number | string | null; name?: string } {
  return (detailOf(row).up ?? row.item.up ?? {}) as { uid?: number | string | null; name?: string };
}
function viewOf(row: Row): string { return formatCount(Number(detailOf(row).meta?.view_count ?? 0)); }
function commentOf(row: Row): string {
  const meta = detailOf(row).meta ?? {};
  return formatCount(Number(meta.comment_count ?? row.item.summary?.comments ?? 0));
}
function latestOf(row: Row): string {
  return String(detailOf(row).meta?.latest_item ?? '') || row.item.title;
}
function stowOf(row: Row): string { return formatCount(Number(detailOf(row).meta?.stow_count ?? 0)); }
</script>

<template>
  <template v-if="variant === 'article'">
    <section v-if="rows.length" class="up-contributions" id="pagelet_newrecommend">
      <div class="ctb-head">
        <h1 class="ctb-title">最新保存</h1>
        <a href="/" target="_blank" class="showall">全部</a>
      </div>
      <div id="recommends">
        <div v-for="row in rows" :key="row.item.id" class="contribution weblog-item">
          <p class="contb-title tit"><a :href="linkOf(row)">{{ row.item.title }}</a></p>
          <div class="contb-count">
            <div class="view-count"><i class="view"></i><span class="count num">{{ viewOf(row) }}</span></div>
            <div class="comm-count"><i class="commv"></i><span class="count num">{{ commentOf(row) }}</span></div>
          </div>
        </div>
      </div>
    </section>
  </template>
  <template v-else>
    <div v-if="rows.length" id="pagelet_newrecommend">
      <div class="recmd">
        <h2 class="recommend-title">最新保存</h2>
        <div class="clearfix area recommendation" id="recommends">
          <div v-for="row in rows" :key="row.item.id" class="fl block-box block-video no-animate auto-recommend block-show">
            <a class="block-img has-danmu" :href="linkOf(row)">
              <div class="action-data">
                <span class="viewCount">{{ variant === 'bangumi' ? stowOf(row) : viewOf(row) }}</span>
                <span v-if="variant === 'video'" class="commentCount">{{ commentOf(row) }}</span>
              </div>
              <img :src="coverOf(row)" alt="" @error="($event.target as HTMLImageElement).src = '/acassets/img/default_cover.png'" />
            </a>
            <figure class="block-title">
              <h3><a :title="row.item.title" :href="linkOf(row)">{{ row.item.title }}</a></h3>
              <a v-if="variant === 'bangumi'" class="uper-name" target="_blank" :href="`https://www.acfun.cn/bangumi/aa${row.item.id}`" rel="noopener">{{ latestOf(row) }}</a>
              <a v-else class="uper-name" target="_blank" :href="upOf(row).uid != null ? `https://www.acfun.cn/u/${upOf(row).uid}` : 'https://www.acfun.cn'" rel="noopener">UP：{{ upOf(row).name || 'AcFun UP主' }}</a>
            </figure>
          </div>
        </div>
      </div>
    </div>
  </template>
</template>
