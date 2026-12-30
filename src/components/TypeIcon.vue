<script setup lang="ts">
import type { SaverType } from '../api/types';

withDefaults(defineProps<{ type: SaverType; size?: number }>(), { size: 16 });
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="type === 'video'">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m10 9 5 3-5 3V9Z" fill="currentColor" stroke="none" />
    </template>
    <template v-else-if="type === 'bangumi'">
      <rect x="3" y="7" width="18" height="13" rx="3" />
      <path d="m8 3 4 4 4-4" />
      <path d="M8.5 12.5h.01M15.5 12.5h.01M9 16h6" />
    </template>
    <template v-else-if="type === 'article'">
      <path d="M6 3.5h8l4 4V20a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 20V5A1.5 1.5 0 0 1 6.5 3.5Z" />
      <path d="M14 3.5V8h4M8.5 12.5h7M8.5 16h7" />
    </template>
    <template v-else-if="type === 'moment'">
      <path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 19.5l1.4-4.5A7.5 7.5 0 1 1 20 11.5Z" />
      <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" />
    </template>
    <template v-else-if="type === 'live'">
      <circle cx="12" cy="11" r="2.2" />
      <path d="M7.5 6.5a6.5 6.5 0 0 0 0 9M16.5 6.5a6.5 6.5 0 0 1 0 9M4.5 3.8a10 10 0 0 0 0 14.4M19.5 3.8a10 10 0 0 1 0 14.4" />
    </template>
    <template v-else>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </template>
  </svg>
</template>
