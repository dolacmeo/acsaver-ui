<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { fetchDetail, fetchIndex, fetchShard } from '../api/client';
import { mediaUrl } from '../api/paths';
import type { AnyDetail, SaverType, ShardItem } from '../api/types';
import { formatCount, formatDate, typeLabel } from '../utils/format';
import { useDocumentTitle } from '../composables/useDocumentTitle';

interface Row {
  item: ShardItem;
  detail: AnyDetail | null;
}
useDocumentTitle(() => 'AcFun近期保存内容');
const rows = ref<Row[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const TYPE_ICON: Record<string, string> = {
  video: '&#xe164;', article: '&#xe1a8;', bangumi: '&#xe3cb;', moment: '&#xe3c4;', live: '&#xe3c5;', member: '&#xe155;',
};

function detailOf(row: Row): Record<string, any> { return (row.detail ?? {}) as Record<string, any>; }
function linkOf(row: Row): string { return `/${row.item.type}/${encodeURIComponent(row.item.id)}`; }
function coverOf(row: Row): string {
  const d = detailOf(row);
  return mediaUrl(d.cover ?? row.item.cover) ?? '/acassets/img/default_cover.png';
}
function upOf(row: Row): { uid?: number | string | null; name?: string; following_count?: number; fan_count?: number; signature?: string } {
  const d = detailOf(row);
  return (d.up ?? row.item.up ?? {}) as { uid?: number | string | null; name?: string; following_count?: number; fan_count?: number; signature?: string };
}
function avatarOf(row: Row): string {
  const d = detailOf(row);
  const up = upOf(row);
  const uid = up.uid != null ? String(up.uid) : '';
  const member = uid ? (d.members?.[uid] as { avatar?: string | null } | undefined) : undefined;
  return mediaUrl(member?.avatar) ?? '/acassets/img/defaultAvatar.jpg';
}
function descriptionOf(row: Row): string {
  const d = detailOf(row);
  if (typeof d.meta?.description === 'string' && d.meta.description) return d.meta.description;
  if (typeof d.content?.text === 'string') return d.content.text;
  if (typeof d.member?.signature === 'string') return d.member.signature;
  if (row.item.type === 'live') return d.live?.name ?? '';
  return '';
}
function timeOf(row: Row): string {
  const d = detailOf(row);
  const ts = Number(d.meta?.publish_time ?? 0) || row.item.saved_at;
  return formatDate(ts);
}
function viewOf(row: Row): string {
  const d = detailOf(row);
  const n = Number(d.meta?.view_count ?? 0);
  return n > 0 ? formatCount(n) : formatCount(row.item.summary?.parts ?? 0);
}
function commentOf(row: Row): string {
  const d = detailOf(row);
  return formatCount(Number(d.meta?.comment_count ?? row.item.summary?.comments ?? 0));
}
function danmakuOf(row: Row): string {
  return formatCount(Number(row.item.summary?.danmaku ?? 0));
}
function channelOf(row: Row): string {
  const d = detailOf(row);
  const ch = d.meta?.channel;
  if (ch && typeof ch === 'object') {
    if (row.item.type === 'article') {
      const realm = d.meta?.realm?.realmName;
      return [realm, ch.name].filter(Boolean).join(' / ') || typeLabel(row.item.type);
    }
    return [ch.name, ch.parentName].filter(Boolean).join(' / ') || typeLabel(row.item.type);
  }
  return typeLabel(row.item.type);
}
function stowOf(row: Row): string {
  const d = detailOf(row);
  return formatCount(Number(d.meta?.stow_count ?? 0));
}

onMounted(async () => {
  try {
    const index = await fetchIndex();
    const types = Object.keys(index.shards) as SaverType[];
    const shards = await Promise.all(types.map((t) => fetchShard(t).catch(() => null)));
    const items: ShardItem[] = [];
    for (const shard of shards) { if (shard) items.push(...shard.items); }
    const homeItems = items.filter((item) => item.type === 'video' || item.type === 'article');
    homeItems.sort((a, b) => b.saved_at - a.saved_at);
    rows.value = homeItems.map((item) => ({ item, detail: null }));
    const details = await Promise.all(homeItems.map((item) =>
      fetchDetail(item.type, item.id).catch(() => null)));
    rows.value = homeItems.map((item, i) => ({ item, detail: details[i] }));
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="ac-rank-wrapper">
    <div class="header">
      <div class="header__content">
        <a class="header__logo"></a>
        <div class="header__rank-banner">
          <div class="text-wrapper">
            <a href="/" class="text--ac">AcFun</a>
            <span class="text--rank">Cache</span>
          </div>
          <h1>近期保存</h1>
        </div>
      </div>
    </div>
    <div v-if="loading" class="loading"><img src="/acassets/img/loading.gif" alt="" />Loading...</div>
    <div v-else-if="error" class="ac-rank-error">加载失败：{{ error }}</div>
    <div v-else class="rlist" id="ac-list">
      <div class="rlist__banner">
        <div class="rlist__title rlist__title--rank">
          <p class="rlist__text--cn">内容</p>
          <p class="rlist__text--en">Shows</p>
        </div>
        <div class="rlist__title rist__title--author">
          <p class="rlist__text--cn">Up主</p>
          <p class="rlist__text--en">Author</p>
        </div>
      </div>
      <div v-for="(row, index) in rows" :key="row.item.type + '/' + row.item.id" class="rlist__cards">
        <div class="video-card">
          <RouterLink class="video-card__img" :to="linkOf(row)">
            <img class="preview" :src="coverOf(row)" :alt="row.item.title" @error="($event.target as HTMLImageElement).src = '/acassets/img/default_cover.png'" />
            <span class="play-hover ac-icon"><i class="iconfont" v-html="TYPE_ICON[row.item.type] || '&#xe164;'"></i></span>
          </RouterLink>
          <div class="video-card__info">
            <span class="number">{{ index + 1 }}</span>
            <RouterLink class="title" :to="linkOf(row)">{{ row.item.title }}</RouterLink>
            <div class="description">{{ descriptionOf(row) }}</div>
            <div class="extra">
              <span class="pts"><span class="icon shallow-gray ac-icon"><i class="iconfont">&#xe2f5;</i></span>{{ timeOf(row) }}</span>
              <span class="pts"><span class="icon ac-icon"><i class="iconfont" v-html="TYPE_ICON[row.item.type] || '&#xe164;'"></i></span>{{ viewOf(row) }}</span>
              <span class="pts shallow-gray"><span class="icon ac-icon"><i class="iconfont">&#xe627;</i></span>{{ commentOf(row) }}</span>
              <span v-if="row.item.type === 'article'" class="pts shallow-gray"><span class="icon ac-icon"><i class="iconfont">&#xe160;</i></span>{{ stowOf(row) }}</span>
              <span v-else class="pts shallow-gray"><span class="icon ac-icon"><i class="iconfont">&#xe161;</i></span>{{ danmakuOf(row) }}</span>
              <span class="pts"><span class="icon ac-icon"><i class="iconfont">&#xe15c;</i></span>{{ channelOf(row) }}</span>
            </div>
          </div>
        </div>
        <div class="up-card">
          <a class="up-card__avatar" target="_blank" rel="noopener" :href="upOf(row).uid != null ? `https://www.acfun.cn/u/${upOf(row).uid}` : 'https://www.acfun.cn'">
            <img class="avatar" :src="avatarOf(row)" :alt="upOf(row).name || ''" @error="($event.target as HTMLImageElement).src = '/acassets/img/defaultAvatar.jpg'" />
          </a>
          <div class="up-card__info">
            <a class="name" target="_blank" rel="noopener" :href="upOf(row).uid != null ? `https://www.acfun.cn/u/${upOf(row).uid}` : 'https://www.acfun.cn'">{{ upOf(row).name || 'AcFun UP主' }}</a>
            <p class="sign">{{ upOf(row).signature || '' }}</p>
            <div class="extra">
              <span class="pts"><span class="icon ac-icon"><i class="iconfont">&#xe15b;</i></span>{{ upOf(row).following_count != null ? formatCount(upOf(row).following_count) : '' }}</span>
              <span class="pts"><span class="icon ac-icon"><i class="iconfont">&#xe155;</i></span>{{ upOf(row).fan_count != null ? formatCount(upOf(row).fan_count) : '' }}</span>
            </div>
          </div>
        </div>
      </div>
      <div v-if="!rows.length && !loading" class="ac-rank-empty">还没有保存任何内容</div>
    </div>
  </div>
</template>
