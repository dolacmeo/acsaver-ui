<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { useDocumentTitle } from '../composables/useDocumentTitle';

useDocumentTitle(() => '页面不存在');
</script>

<template>
  <div class="not-found page">
    <div class="container container--narrow">
      <section class="not-found__card surface">
        <p class="not-found__code" aria-hidden="true">404</p>
        <p class="not-found__eyebrow">PAGE NOT FOUND</p>
        <h1>这个页面不存在</h1>
        <p class="not-found__desc">
          检查一下地址是否写错，或者回到资料库继续浏览已经保存的视频、番剧、文章、动态、直播与 UP 主资料。
        </p>
        <div class="not-found__actions">
          <RouterLink to="/" class="btn btn--primary">返回资料库</RouterLink>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.not-found__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 28px;
  padding: 46px 28px 42px;
  border-radius: var(--radius-xl);
  text-align: center;
  box-shadow: var(--shadow-sm);
}

.not-found__code {
  margin: 0;
  background: linear-gradient(135deg, #ff8a3d, #e64c00 55%, #7c3aed);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  font-family: var(--font-mono);
  font-size: clamp(78px, 16vw, 138px);
  font-weight: 900;
  line-height: 0.95;
  letter-spacing: -0.08em;
}

.not-found__eyebrow {
  margin: 18px 0 0;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

.not-found__card h1 {
  margin-top: 8px;
  font-size: 25px;
  font-weight: 800;
}

.not-found__desc {
  max-width: 480px;
  margin: 10px 0 0;
  color: var(--text-soft);
  font-size: 14px;
  line-height: 1.75;
}

.not-found__actions {
  margin-top: 22px;
}
</style>
