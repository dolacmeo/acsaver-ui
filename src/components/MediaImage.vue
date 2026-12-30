<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { mediaUrl } from '../api/paths';
import type { SaverType } from '../api/types';
import { typeLabel } from '../utils/format';
import TypeIcon from './TypeIcon.vue';

const props = withDefaults(
  defineProps<{
    src?: string | null;
    alt: string;
    type?: SaverType;
    eager?: boolean;
    fallbackLabel?: string;
  }>(),
  { src: null, type: 'video', eager: false, fallbackLabel: '' },
);

const failed = ref(false);
const resolved = computed(() => mediaUrl(props.src));
const label = computed(() => props.fallbackLabel || typeLabel(props.type));

watch(resolved, () => {
  failed.value = false;
});

function onError(): void {
  failed.value = true;
}
</script>

<template>
  <img
    v-if="resolved && !failed"
    class="media-image"
    :src="resolved"
    :alt="alt"
    :loading="eager ? 'eager' : 'lazy'"
    decoding="async"
    @error="onError"
  />
  <div v-else class="media-fallback" :class="`type-${type}`" role="img" :aria-label="alt">
    <TypeIcon :type="type" :size="32" />
    <span>{{ label }}</span>
  </div>
</template>

<style scoped>
.media-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: var(--bg-inset);
}

.media-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  min-height: 96px;
  background: var(--type-gradient);
  color: #ffffff;
  font-size: 13px;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.18);
}

.media-fallback::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 82% 14%, rgba(255, 255, 255, 0.28), transparent 36%),
    linear-gradient(180deg, transparent 45%, rgba(0, 0, 0, 0.18));
  pointer-events: none;
}

.media-fallback {
  position: relative;
  overflow: hidden;
}

.media-fallback > * {
  position: relative;
  z-index: 1;
}
</style>
