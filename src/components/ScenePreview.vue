<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { mediaUrl } from '../api/paths';
import type { Scenes } from '../api/types';
import { formatSeconds } from '../utils/format';

const props = defineProps<{ scenes: Scenes }>();

const expanded = ref(false);
const failed = ref(false);
const spriteUrl = computed(() => mediaUrl(props.scenes.sprite));

watch(spriteUrl, () => {
  failed.value = false;
});
</script>

<template>
  <section class="scene-preview surface">
    <button type="button" class="scene-preview__toggle" :aria-expanded="expanded" @click="expanded = !expanded">
      <span class="scene-preview__title">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M3 9h18M8 4v5M16 4v5M7 14h3M12 14h5M7 17h5" />
        </svg>
        场景图预览
      </span>
      <span class="scene-preview__meta">
        每 {{ formatSeconds(scenes.interval_ms) }} 一帧
        <span class="scene-preview__chevron" :class="{ 'is-open': expanded }" aria-hidden="true">⌄</span>
      </span>
    </button>

    <div v-if="expanded" class="scene-preview__body">
      <img
        v-if="spriteUrl && !failed"
        :src="spriteUrl"
        alt="视频场景图雪碧图"
        loading="lazy"
        decoding="async"
        @error="failed = true"
      />
      <p v-else class="scene-preview__fallback">场景图文件无法加载，可能尚未生成或已被移除。</p>
      <p class="scene-preview__hint">由 SDK 生成的场景雪碧图（sprite）；前端仅展示图片，不读取 VTT 时间轴。</p>
    </div>
  </section>
</template>

<style scoped>
.scene-preview {
  overflow: hidden;
  border-radius: var(--radius-md);
}

.scene-preview__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 13px 16px;
  text-align: left;
  transition: background-color 0.15s ease;
}

.scene-preview__toggle:hover {
  background: var(--bg-subtle);
}

.scene-preview__title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
}

.scene-preview__meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text-muted);
  font-size: 12.5px;
  white-space: nowrap;
}

.scene-preview__chevron {
  display: inline-block;
  font-size: 18px;
  line-height: 1;
  transition: transform 0.18s ease;
}

.scene-preview__chevron.is-open {
  transform: rotate(180deg);
}

.scene-preview__body {
  padding: 0 16px 14px;
  border-top: 1px solid var(--border);
}

.scene-preview__body img {
  width: 100%;
  margin-top: 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: #10141d;
}

.scene-preview__fallback {
  margin: 14px 0 0;
  padding: 18px;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.scene-preview__hint {
  margin: 10px 0 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.6;
}
</style>
