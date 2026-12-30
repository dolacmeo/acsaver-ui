<script setup lang="ts">
const year = new Date().getFullYear();
</script>

<template>
  <footer class="site-footer">
    <div class="container footer-inner">
      <p><strong>AcSaver UI</strong> <span>本地只读资料库</span></p>
      <p class="footer-note">数据契约 schema 1 · 不发起下载、不写入文件、不需要登录 · © {{ year }}</p>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  border-top: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.55);
}

.footer-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 20px;
  padding-block: 20px;
  color: var(--text-muted);
  font-size: 12.5px;
}

.footer-inner p {
  margin: 0;
}

.footer-inner strong {
  color: var(--text-soft);
  font-weight: 750;
}

.footer-inner span {
  margin-left: 4px;
}

.footer-note {
  text-align: right;
}

@media (max-width: 640px) {
  .footer-note {
    text-align: left;
  }
}
</style>
