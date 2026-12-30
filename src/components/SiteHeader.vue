<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';

const route = useRoute();
const homeActive = computed(() => route.name === 'home');
</script>

<template>
  <header class="site-header">
    <div class="container header-inner">
      <RouterLink to="/" class="brand" aria-label="AcSaver 资料库首页">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
            <rect x="4" y="6" width="24" height="20" rx="4" stroke="currentColor" stroke-width="2.2" />
            <path d="M13 11.5 20.5 16 13 20.5v-9Z" fill="currentColor" />
          </svg>
        </span>
        <span class="brand-text">
          <strong>AcSaver</strong>
          <small>本地资料库</small>
        </span>
      </RouterLink>

      <nav class="site-nav" aria-label="主导航">
        <RouterLink to="/" class="nav-link" :class="{ 'is-active': homeActive }">资料库</RouterLink>
      </nav>

      <span class="schema-chip" title="当前前端支持 acfunsdk saver 数据契约 schema 1">
        <span class="schema-dot" aria-hidden="true"></span>
        schema 1 · 只读浏览
      </span>
    </div>
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 40;
  border-bottom: 1px solid rgba(228, 232, 239, 0.85);
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(14px) saturate(1.3);
}

.header-inner {
  display: flex;
  align-items: center;
  gap: 28px;
  min-height: 64px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex: none;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: linear-gradient(135deg, #ff8a3d, #ef4a00);
  color: #ffffff;
  box-shadow: 0 8px 18px -8px rgba(239, 74, 0, 0.8);
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
}

.brand-text strong {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.brand-text small {
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.site-nav {
  display: flex;
  align-items: center;
  gap: 6px;
  align-self: stretch;
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
  color: var(--text-soft);
  font-size: 14px;
  font-weight: 650;
  transition: color 0.15s ease;
}

.nav-link:hover {
  color: var(--text);
}

.nav-link.is-active {
  color: var(--text);
}

.nav-link.is-active::after {
  content: '';
  position: absolute;
  right: 12px;
  bottom: 0;
  left: 12px;
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: var(--accent);
}

.schema-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
  padding: 5px 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-subtle);
  color: var(--text-soft);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.schema-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22a06b;
  box-shadow: 0 0 0 3px rgba(34, 160, 107, 0.14);
}

@media (max-width: 640px) {
  .header-inner {
    gap: 12px;
  }

  .brand-text small {
    display: none;
  }

  .schema-chip {
    padding: 4px 9px;
    font-size: 11px;
  }

  .nav-link {
    padding: 0 8px;
  }
}
</style>
