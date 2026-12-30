<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';

defineProps<{ message?: string }>();
let link: HTMLLinkElement | null = null;
onMounted(() => {
  if (!document.querySelector('link[data-acsaver-error-css]')) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/acassets/css/error.css';
    link.dataset.acsaverErrorCss = '1';
    document.head.appendChild(link);
  }
});
onBeforeUnmount(() => { if (link) link.remove(); });
</script>

<template>
  <div class="page-404">
    <div class="img404">
      <div class="img-icon"></div>
      <div class="page-text">
        <span>{{ message || '咦？世界线变动了，你好像来到了奇怪的地方。看看缺啥东西了~' }}</span>
        <a href="/">返回资料库</a>
      </div>
    </div>
  </div>
</template>
