<script setup lang="ts">
import { computed } from 'vue';
import type { SaverType } from '../api/types';
import { typeLabel } from '../utils/format';
import TypeIcon from './TypeIcon.vue';

const props = withDefaults(defineProps<{ type: SaverType; size?: 'sm' | 'md' }>(), { size: 'md' });
const iconSize = computed(() => (props.size === 'sm' ? 12 : 14));
</script>

<template>
  <span class="type-badge" :class="[`type-${type}`, `type-badge--${size}`]">
    <TypeIcon :type="type" :size="iconSize" />
    <span>{{ typeLabel(type) }}</span>
  </span>
</template>

<style scoped>
.type-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 999px;
  background: var(--type-soft);
  color: var(--type-color);
  font-size: 12px;
  font-weight: 750;
  line-height: 1.35;
  white-space: nowrap;
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.05);
}

.type-badge--sm {
  padding: 2px 7px;
  font-size: 11px;
}
</style>
