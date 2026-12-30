<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { ShardItem } from '../api/types';
import { contentPath, formatCount, formatDate } from '../utils/format';
import MediaImage from './MediaImage.vue';
import TypeBadge from './TypeBadge.vue';
import UserAvatar from './UserAvatar.vue';

const props = defineProps<{ item: ShardItem }>();

const link = computed(() => contentPath(props.item.type, props.item.id));
const upName = computed(() => props.item.up?.name?.trim() || '未知 UP 主');
const summaryChips = computed<string[]>(() => {
  const item = props.item;
  const s = item.summary ?? {};
  const chips: string[] = [];
  const push = (text: string) => {
    if (text) chips.push(text);
  };
  if (item.type === 'video') {
    if ((s.parts ?? 0) > 0) push(`${s.parts} P`);
    if ((s.danmaku ?? 0) > 0) push(`弹幕 ${formatCount(s.danmaku)}`);
    if ((s.comments ?? 0) > 0) push(`评论 ${formatCount(s.comments)}`);
  } else if (item.type === 'bangumi') {
    if ((s.parts ?? 0) > 0) push(`${s.parts} 集`);
    if ((s.danmaku ?? 0) > 0) push(`弹幕 ${formatCount(s.danmaku)}`);
    if ((s.comments ?? 0) > 0) push(`评论 ${formatCount(s.comments)}`);
  } else if (item.type === 'article' || item.type === 'moment') {
    if ((s.images ?? 0) > 0) push(`图片 ${s.images}`);
    if ((s.comments ?? 0) > 0) push(`评论 ${formatCount(s.comments)}`);
  } else if (item.type === 'live') {
    if ((s.parts ?? 0) > 0) push(`${s.parts} 场`);
    if ((s.danmaku ?? 0) > 0) push(`弹幕 ${formatCount(s.danmaku)}`);
  } else {
    if ((s.videos ?? 0) > 0) push(`视频 ${s.videos}`);
    if ((s.articles ?? 0) > 0) push(`文章 ${s.articles}`);
    if ((s.albums ?? 0) > 0) push(`相册 ${s.albums}`);
  }
  return chips.slice(0, 3);
});
</script>

<template>
  <RouterLink
    :to="link"
    class="lib-card surface"
    :class="`type-${item.type}`"
    :aria-label="`${item.title}（${item.status === 'partial' ? '部分保存' : '已保存'}）`"
  >
    <div class="lib-card__cover">
      <MediaImage :src="item.cover" :alt="`${item.title} 封面`" :type="item.type" />
      <div class="lib-card__badges">
        <TypeBadge :type="item.type" size="sm" />
        <span v-if="item.status === 'partial'" class="lib-card__partial">部分保存</span>
      </div>
    </div>

    <div class="lib-card__body">
      <h3 class="lib-card__title" :title="item.title">{{ item.title }}</h3>

      <div class="lib-card__up">
        <UserAvatar :name="upName" :size="22" />
        <span class="lib-card__up-name">{{ upName }}</span>
        <span class="lib-card__dot" aria-hidden="true">·</span>
        <time class="lib-card__date">{{ formatDate(item.saved_at) }}</time>
      </div>

      <div v-if="summaryChips.length" class="lib-card__chips">
        <span v-for="chip in summaryChips" :key="chip" class="chip">{{ chip }}</span>
      </div>
    </div>
  </RouterLink>
</template>

<style scoped>
.lib-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--radius-lg);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.lib-card:hover {
  transform: translateY(-3px);
  border-color: rgba(255, 90, 0, 0.32);
  box-shadow: var(--shadow-md);
}

.lib-card__cover {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--bg-inset);
}

.lib-card__cover :deep(.media-image) {
  transition: transform 0.35s ease;
}

.lib-card:hover .lib-card__cover :deep(.media-image) {
  transform: scale(1.035);
}

.lib-card__cover::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(10, 14, 22, 0.24), transparent 34%, transparent 70%, rgba(10, 14, 22, 0.2));
  pointer-events: none;
}

.lib-card__badges {
  position: absolute;
  top: 10px;
  right: 10px;
  left: 10px;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.lib-card__partial {
  padding: 3px 8px;
  border-radius: 999px;
  background: #fff6e5;
  color: #9a5207;
  font-size: 11px;
  font-weight: 750;
  line-height: 1.4;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
}

.lib-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  padding: 14px 16px 15px;
}

.lib-card__title {
  display: -webkit-box;
  min-height: 2.6em;
  overflow: hidden;
  font-size: 16px;
  font-weight: 750;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
  transition: color 0.15s ease;
}

.lib-card:hover .lib-card__title {
  color: var(--accent-strong);
}

.lib-card__up {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin-top: 11px;
  color: var(--text-muted);
  font-size: 12.5px;
}

.lib-card__up-name {
  overflow: hidden;
  color: var(--text-soft);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lib-card__dot {
  flex: none;
}

.lib-card__date {
  flex: none;
  font-family: var(--font-mono);
  font-size: 11.5px;
}

.lib-card__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}
</style>
