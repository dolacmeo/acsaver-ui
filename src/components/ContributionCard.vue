<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { ContributionItem } from '../api/types';
import { contentPath } from '../utils/format';
import MediaImage from './MediaImage.vue';

const props = defineProps<{
  item: ContributionItem;
  kind: 'video' | 'article' | 'album';
}>();

const link = computed(() => {
  if (props.kind === 'album' || !props.item.id) return null;
  return contentPath(props.kind, props.item.id);
});
const typeForImage = computed(() => (props.kind === 'album' ? 'member' : props.kind));
const kindLabel = computed(() => (props.kind === 'video' ? '视频' : props.kind === 'article' ? '文章' : '相册'));
</script>

<template>
  <component
    :is="link ? RouterLink : 'div'"
    v-bind="link ? { to: link } : {}"
    class="contribution-card surface"
    :class="{ 'contribution-card--link': Boolean(link) }"
  >
    <div class="contribution-card__cover">
      <MediaImage :src="item.cover" :alt="`${item.title} 封面`" :type="typeForImage" />
      <span class="contribution-card__kind">{{ kindLabel }}</span>
    </div>
    <div class="contribution-card__body">
      <h3 :title="item.title">{{ item.title || '（无标题）' }}</h3>
      <p>
        <span class="contribution-card__id">ID {{ item.id || '—' }}</span>
        <span v-if="link" class="contribution-card__more">查看本地详情 →</span>
        <span v-else class="contribution-card__more">相册快照（无本地详情页）</span>
      </p>
    </div>
  </component>
</template>

<style scoped>
.contribution-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--radius-md);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.contribution-card--link:hover {
  transform: translateY(-2px);
  border-color: rgba(255, 90, 0, 0.32);
  box-shadow: var(--shadow-sm);
}

.contribution-card__cover {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--bg-inset);
}

.contribution-card__kind {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-size: 11px;
  font-weight: 650;
}

.contribution-card__body {
  padding: 11px 12px 12px;
}

.contribution-card__body h3 {
  display: -webkit-box;
  min-height: 2.8em;
  overflow: hidden;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

.contribution-card__body p {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
  margin: 8px 0 0;
  color: var(--text-muted);
  font-size: 11.5px;
}

.contribution-card__id {
  font-family: var(--font-mono);
}

.contribution-card--link:hover .contribution-card__more {
  color: var(--accent-strong);
}

.contribution-card__more {
  font-weight: 600;
}
</style>
