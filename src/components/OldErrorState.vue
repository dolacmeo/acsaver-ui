<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { overridePageStyle } from '../legacy/pageStyle';

const props = withDefaults(defineProps<{ message?: string }>(), {
  message: '咦？世界线变动了，你好像来到了奇怪的地方。看看缺啥东西了~',
});

const ERROR_TITLE = '有喵病~ AcSaver - 认真你就输啦 (?ω?)ノ- ( ゜- ゜)つロ';
const text = computed(() => props.message || '咦？世界线变动了，你好像来到了奇怪的地方。看看缺啥东西了~');

onMounted(() => {
  overridePageStyle.value = 'error';
  document.title = ERROR_TITLE;
});
onBeforeUnmount(() => {
  if (overridePageStyle.value === 'error') overridePageStyle.value = null;
});
</script>

<template>
  <div class="layout">
    <main>
      <div class="page-404">
        <div class="img404">
          <div class="img-icon"></div>
          <div class="page-text">
            <span>{{ text }}</span>
            <a href="https://github.com/dolaCmeo/acfunsdk">去 AcFunSDK</a>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
