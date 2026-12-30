<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { mediaUrl } from '../api/paths';
import { initials } from '../utils/format';

const props = withDefaults(
  defineProps<{
    src?: string | null;
    name: string;
    size?: number;
    alt?: string;
  }>(),
  { src: null, size: 36, alt: '' },
);

const failed = ref(false);
const resolved = computed(() => mediaUrl(props.src));
const label = computed(() => props.alt || props.name || '用户头像');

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
    class="avatar avatar--image"
    :src="resolved"
    :alt="label"
    :width="size"
    :height="size"
    loading="lazy"
    decoding="async"
    @error="onError"
  />
  <span
    v-else
    class="avatar avatar--fallback"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.max(11, Math.round(size * 0.4))}px` }"
    role="img"
    :aria-label="label"
  >
    {{ initials(name) }}
  </span>
</template>

<style scoped>
.avatar {
  flex: none;
  border-radius: 50%;
}

.avatar--image {
  object-fit: cover;
  background: var(--bg-inset);
  border: 1px solid rgba(15, 23, 42, 0.06);
}

.avatar--fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #ffb27a, #e64c00);
  color: #ffffff;
  font-weight: 800;
  line-height: 1;
  user-select: none;
}
</style>
