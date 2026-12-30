<script setup lang="ts">
import { watch } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import { currentPageStyle, overridePageStyle, syncPageStyle } from './legacy/pageStyle';

const route = useRoute();

watch(
  [() => route.meta.css, overridePageStyle],
  ([css]) => {
    currentPageStyle.value = String(css || 'index');
    syncPageStyle();
  },
  { immediate: true },
);
</script>

<template>
  <RouterView />
</template>
